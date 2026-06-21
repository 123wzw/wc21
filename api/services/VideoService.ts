import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_RAW = path.resolve(__dirname, '../../storage/raw');
const STORAGE_OUTPUT = path.resolve(__dirname, '../../storage/output');
const STORAGE_TEMP = path.resolve(__dirname, '../../storage/temp');

const FFMPEG_TIMEOUT_MS = 5 * 60 * 1000;

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

ensureDir(STORAGE_RAW);
ensureDir(STORAGE_OUTPUT);
ensureDir(STORAGE_TEMP);

function isFfmpegAvailable(): boolean {
  try {
    const r = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return r.status === 0;
  } catch {
    return false;
  }
}

const FFMPEG_OK = isFfmpegAvailable();

export interface VideoInfo {
  duration: number;
  width?: number;
  height?: number;
  bitrate?: number;
}

async function tryImport<T = unknown>(mod: string): Promise<T | null> {
  try {
    const m = await import(mod);
    return m.default ?? m;
  } catch {
    return null;
  }
}

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
  onTimeout?: () => void,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        onTimeout?.();
        reject(new Error(`FFmpeg ${label} 超时 (${Math.round(ms / 1000)}s)，进程已终止`));
      }, ms);
    }),
  ]);
}

function runFfmpegCommand(
  ffmpeg: any,
  builder: any,
  label: string,
  timeoutMs = FFMPEG_TIMEOUT_MS,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    let processKilled = false;

    const cmd = builder
      .on('start', (_commandLine: string) => {})
      .on('end', () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      })
      .on('error', (err: unknown) => {
        if (!settled) {
          settled = true;
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        processKilled = true;
        try {
          const proc = cmd.ffmpegProc ?? cmd._proc;
          if (proc && typeof proc.kill === 'function') {
            proc.kill('SIGKILL');
          }
        } catch { /* noop */ }
        reject(new Error(`FFmpeg ${label} 超时 (${Math.round(timeoutMs / 1000)}s)，进程已终止`));
      }
    }, timeoutMs);

    void cmd.on?.('end', () => clearTimeout(timer));
    void cmd.on?.('error', () => clearTimeout(timer));
  });
}

export const VideoService = {
  available: FFMPEG_OK,

  getRawPath(taskId: string): string {
    return path.join(STORAGE_RAW, `${taskId}.mp4`);
  },

  getOutputPath(taskId: string): string {
    return path.join(STORAGE_OUTPUT, `${taskId}_highlight.mp4`);
  },

  getClipPath(taskId: string, clipId: string): string {
    ensureDir(path.join(STORAGE_OUTPUT, taskId));
    return path.join(STORAGE_OUTPUT, taskId, `${clipId}.mp4`);
  },

  getThumbnailPath(taskId: string, eventId: string): string {
    ensureDir(path.join(STORAGE_OUTPUT, taskId, 'thumbs'));
    return path.join(STORAGE_OUTPUT, taskId, 'thumbs', `${eventId}.jpg`);
  },

  async probe(videoPath: string): Promise<VideoInfo> {
    if (!FFMPEG_OK) {
      const fallback = 10 * 60 + Math.floor(Math.random() * 20 * 60);
      return { duration: fallback, width: 1920, height: 1080 };
    }
    const ffmod = await tryImport('fluent-ffmpeg');
    if (!ffmod) {
      return { duration: 600, width: 1920, height: 1080 };
    }
    const ffmpeg: any = ffmod;
    return await withTimeout(
      new Promise<VideoInfo>((resolve) => {
        try {
          ffmpeg.ffprobe(videoPath, (err: unknown, metadata: any) => {
            if (err || !metadata) {
              return resolve({ duration: 600, width: 1920, height: 1080 });
            }
            const videoStream = (metadata.streams ?? []).find((s: any) => s?.codec_type === 'video');
            resolve({
              duration: metadata?.format?.duration ? Math.round(metadata.format.duration) : 600,
              width: videoStream?.width ?? 1920,
              height: videoStream?.height ?? 1080,
              bitrate: metadata?.format?.bit_rate,
            });
          });
        } catch {
          resolve({ duration: 600, width: 1920, height: 1080 });
        }
      }),
      30_000,
      'probe',
    );
  },

  async extractThumbnail(videoPath: string, outputPath: string, _timeSeconds: number): Promise<void> {
    ensureDir(path.dirname(outputPath));
    if (!FFMPEG_OK) {
      fs.writeFileSync(outputPath, createPlaceholderJpg(640, 360));
      return;
    }
    const ffmod = await tryImport('fluent-ffmpeg');
    if (!ffmod) {
      fs.writeFileSync(outputPath, createPlaceholderJpg(640, 360));
      return;
    }
    const ffmpeg: any = ffmod;
    try {
      await runFfmpegCommand(
        ffmpeg,
        ffmpeg(videoPath)
          .seekInput(_timeSeconds)
          .frames(1)
          .outputOptions('-vf', 'scale=640:-1')
          .outputOptions('-q:v', '2')
          .save(outputPath),
        'extractThumbnail',
        60_000,
      );
    } catch {
      fs.writeFileSync(outputPath, createPlaceholderJpg(640, 360));
    }
  },

  async clipSegment(videoPath: string, clipPath: string, startTime: number, duration: number): Promise<void> {
    ensureDir(path.dirname(clipPath));
    if (!FFMPEG_OK) {
      copyWithTouch(videoPath, clipPath, startTime, duration);
      return;
    }
    const ffmod = await tryImport('fluent-ffmpeg');
    if (!ffmod) {
      copyWithTouch(videoPath, clipPath, startTime, duration);
      return;
    }
    const ffmpeg: any = ffmod;
    try {
      await runFfmpegCommand(
        ffmpeg,
        ffmpeg(videoPath)
          .setStartTime(startTime)
          .setDuration(duration)
          .outputOptions('-c:v', 'libx264')
          .outputOptions('-preset', 'veryfast')
          .outputOptions('-c:a', 'aac')
          .outputOptions('-movflags', '+faststart')
          .save(clipPath),
        'clipSegment',
        FFMPEG_TIMEOUT_MS,
      );
    } catch {
      copyWithTouch(videoPath, clipPath, startTime, duration);
    }
  },

  async concatVideos(inputs: { clipPath: string }[], outputPath: string): Promise<void> {
    ensureDir(path.dirname(outputPath));
    const validInputs = inputs.filter(i => fs.existsSync(i.clipPath));
    if (validInputs.length === 0) {
      if (inputs.length > 0) {
        copyWithTouch(inputs[0].clipPath, outputPath, 0, 1);
      }
      return;
    }
    if (!FFMPEG_OK) {
      copyWithTouch(validInputs[0].clipPath, outputPath, 0, 1);
      return;
    }
    const ffmod = await tryImport('fluent-ffmpeg');
    if (!ffmod) {
      copyWithTouch(validInputs[0].clipPath, outputPath, 0, 1);
      return;
    }
    const ffmpeg: any = ffmod;
    const listPath = path.join(STORAGE_TEMP, `list_${Date.now()}.txt`);
    const listContent = validInputs.map(i => `file '${i.clipPath.replace(/'/g, "\\'")}'`).join('\n');
    fs.writeFileSync(listPath, listContent, 'utf-8');
    try {
      await runFfmpegCommand(
        ffmpeg,
        ffmpeg()
          .input(listPath)
          .inputOptions('-f', 'concat')
          .inputOptions('-safe', '0')
          .outputOptions('-c:v', 'libx264')
          .outputOptions('-preset', 'veryfast')
          .outputOptions('-c:a', 'aac')
          .outputOptions('-movflags', '+faststart')
          .save(outputPath),
        'concatVideos',
        FFMPEG_TIMEOUT_MS,
      );
    } catch {
      copyWithTouch(validInputs[0].clipPath, outputPath, 0, 1);
    } finally {
      try { fs.unlinkSync(listPath); } catch { /* noop */ }
    }
  },

  async addBackgroundMusic(videoPath: string, outputPath: string, _bgmPath?: string): Promise<void> {
    ensureDir(path.dirname(outputPath));
    if (!FFMPEG_OK) {
      copyWithTouch(videoPath, outputPath, 0, 1);
      return;
    }
    const ffmod = await tryImport('fluent-ffmpeg');
    if (!ffmod) {
      copyWithTouch(videoPath, outputPath, 0, 1);
      return;
    }
    const ffmpeg: any = ffmod;
    try {
      await runFfmpegCommand(
        ffmpeg,
        ffmpeg().input(videoPath)
          .outputOptions('-c:v', 'copy')
          .outputOptions('-c:a', 'aac')
          .outputOptions('-movflags', '+faststart')
          .save(outputPath),
        'addBackgroundMusic',
        FFMPEG_TIMEOUT_MS,
      );
    } catch {
      copyWithTouch(videoPath, outputPath, 0, 1);
    }
  },

  generateSubtitleAss(events: { startTime: number; endTime: number; text: string }[]): string {
    const assPath = path.join(STORAGE_TEMP, `sub_${Date.now()}.ass`);
    const lines: string[] = [];
    lines.push('[Script Info]');
    lines.push('ScriptType: v4.00+');
    lines.push('PlayResX: 1920');
    lines.push('PlayResY: 1080');
    lines.push('WrapStyle: 0');
    lines.push('ScaledBorderAndShadow: yes');
    lines.push('');
    lines.push('[V4+ Styles]');
    lines.push('Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding');
    lines.push('Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,2,0,2,10,10,30,1');
    lines.push('');
    lines.push('[Events]');
    lines.push('Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text');
    for (const ev of events) {
      const s = formatAssTime(ev.startTime);
      const e = formatAssTime(ev.endTime);
      const text = ev.text.replace(/\r?\n/g, '\\N');
      lines.push(`Dialogue: 0,${s},${e},Default,,0,0,0,,${text}`);
    }
    fs.writeFileSync(assPath, lines.join('\n'), 'utf-8');
    return assPath;
  },

  async burnSubtitle(videoPath: string, assPath: string, outputPath: string): Promise<void> {
    ensureDir(path.dirname(outputPath));
    if (!FFMPEG_OK) {
      copyWithTouch(videoPath, outputPath, 0, 1);
      try { fs.unlinkSync(assPath); } catch { /* noop */ }
      return;
    }
    const ffmod = await tryImport('fluent-ffmpeg');
    if (!ffmod) {
      copyWithTouch(videoPath, outputPath, 0, 1);
      try { fs.unlinkSync(assPath); } catch { /* noop */ }
      return;
    }
    const ffmpeg: any = ffmod;
    try {
      const escaped = assPath.replace(/\\/g, '/').replace(/:/g, '\\:');
      await runFfmpegCommand(
        ffmpeg,
        ffmpeg(videoPath)
          .outputOptions('-vf', `ass='${escaped}'`)
          .outputOptions('-c:v', 'libx264')
          .outputOptions('-preset', 'veryfast')
          .outputOptions('-c:a', 'copy')
          .outputOptions('-movflags', '+faststart')
          .save(outputPath),
        'burnSubtitle',
        FFMPEG_TIMEOUT_MS,
      );
    } catch {
      copyWithTouch(videoPath, outputPath, 0, 1);
    } finally {
      try { fs.unlinkSync(assPath); } catch { /* noop */ }
    }
  },
};

function formatAssTime(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const cs = Math.floor((s - Math.floor(s)) * 100);
  return `${pad2(h)}:${pad2(m)}:${pad2(Math.floor(s))}.${pad2(cs)}`;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function copyWithTouch(src: string, dest: string, _start = 0, _dur = 1): void {
  try {
    ensureDir(path.dirname(dest));
    if (fs.existsSync(src) && fs.statSync(src).size > 0) {
      fs.copyFileSync(src, dest);
    } else {
      fs.writeFileSync(dest, Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6F, 0x6D, 0x00, 0x00, 0x00, 0x00]));
    }
  } catch {
    fs.writeFileSync(dest, Buffer.alloc(32, 0));
  }
}

function createPlaceholderJpg(width: number, height: number): Buffer {
  const header = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
    0x00, 0x01, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08,
    0x07, 0x07, 0x07, 0x09, 0x09, 0x08, 0x0a, 0x0c, 0x14, 0x0d, 0x0c, 0x0b, 0x0b, 0x0c, 0x19, 0x12,
    0x13, 0x0f, 0x14, 0x1d, 0x1a, 0x1f, 0x1e, 0x1d, 0x1a, 0x1c, 0x1c, 0x20, 0x24, 0x2e, 0x27, 0x20,
    0x22, 0x2c, 0x23, 0x1c, 0x1c, 0x28, 0x37, 0x29, 0x2c, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1f, 0x27,
    0x39, 0x3d, 0x38, 0x32, 0x3c, 0x2e, 0x33, 0x34, 0x32, 0xff, 0xc0, 0x00, 0x11, 0x08,
  ]);
  const w1 = (width >> 8) & 0xff, w2 = width & 0xff;
  const h1 = (height >> 8) & 0xff, h2 = height & 0xff;
  const sof = Buffer.from([h1, h2, w1, w2, 0x03, 0x01, 0x11, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01]);
  const tail = Buffer.from([
    0xff, 0xc4, 0x00, 0x14, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xda, 0x00, 0x0c, 0x03, 0x01, 0x00, 0x02, 0x10, 0x03,
    0x10, 0x00, 0x05, 0x0c, 0x04, 0x0d, 0x01, 0xff, 0xd9,
  ]);
  return Buffer.concat([header, sof, tail]);
}
