import { v4 as uuidv4 } from 'uuid';
import type { DetectedEvent, VideoSlice, TaskProgress } from '../../shared/types.js';
import { EVENT_TYPE_LABELS } from '../../shared/types.js';
import { VideoService } from './VideoService.js';
import { appendTaskLog, setTaskProgress } from '../cache/index.js';

export interface ComposeOptions {
  onProgress?: (percent: number, stage: string) => void;
  onLog?: (message: string) => void;
  searchKeywords?: string;
}

export const ComposeService = {
  async process(
    taskId: string,
    events: DetectedEvent[],
    opts: ComposeOptions = {},
  ): Promise<{ slices: VideoSlice[]; outputUrl: string }> {
    const { onProgress, onLog, searchKeywords } = opts;
    const rawPath = VideoService.getRawPath(taskId);

    const pushLog = (msg: string) => {
      appendTaskLog(taskId, msg);
      onLog?.(msg);
    };

    const updateProg = (p: number, stage: string) => {
      const clamped = Math.min(98, Math.max(0, Math.round(p)));
      setTaskProgress({
        taskId,
        status: clamped < 60 ? 'slicing' : 'compositing',
        percentage: clamped,
        stage,
        detectedEvents: events,
        logs: [],
      });
      onProgress?.(clamped, stage);
    };

    updateProg(2, '准备切片任务');
    pushLog(`共 ${events.length} 个异常事件，启动切片处理流水线`);

    const slices: VideoSlice[] = [];
    const eventCount = events.length || 1;

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const pct = 3 + ((i + 1) / eventCount) * 50;
      updateProg(pct, `切片 [${i + 1}/${events.length}] ${EVENT_TYPE_LABELS[ev.eventType]}`);

      const clipDuration = ev.endTime - ev.startTime;
      const sliceId = uuidv4();
      const clipPath = VideoService.getClipPath(taskId, sliceId);
      pushLog(`[切片] t=${ev.startTime}s ~ ${ev.endTime}s 时长 ${clipDuration}s → ${sliceId}`);
      try {
        await VideoService.clipSegment(rawPath, clipPath, ev.startTime, clipDuration);
      } catch (e) {
        pushLog(`[切片] ${sliceId} 出错，跳过该片段: ${(e as Error).message}`);
        continue;
      }

      const thumbPath = VideoService.getThumbnailPath(taskId, ev.id);
      try {
        await VideoService.extractThumbnail(rawPath, thumbPath, ev.startTime);
      } catch {
        pushLog(`[缩略图] ${ev.id} 提取失败，使用占位图`);
      }
      ev.thumbnailUrl = `/api/assets/thumbs/${taskId}/${ev.id}.jpg`;

      slices.push({
        id: sliceId,
        eventId: ev.id,
        taskId,
        startTime: ev.startTime,
        endTime: ev.endTime,
        clipUrl: `/api/assets/clips/${taskId}/${sliceId}.mp4`,
      });

      await delay(100);
    }

    if (slices.length === 0) {
      pushLog('所有切片均失败，生成空结果');
      return {
        slices: [],
        outputUrl: '',
      };
    }

    updateProg(55, '合并片段序列');
    pushLog('执行片段合并，生成高光视频...');
    const concatPath = VideoService.getOutputPath(taskId).replace('_highlight.mp4', '_concat.mp4');
    try {
      await VideoService.concatVideos(
        slices.map((s) => ({ clipPath: VideoService.getClipPath(taskId, s.id) })),
        concatPath,
      );
    } catch (e) {
      pushLog(`[合并] 失败: ${(e as Error).message}，使用第一个切片作为降级结果`);
      const firstClip = VideoService.getClipPath(taskId, slices[0].id);
      const fs = await import('node:fs');
      if (fs.existsSync(firstClip)) {
        fs.copyFileSync(firstClip, concatPath);
      }
    }

    updateProg(72, '合成背景音乐');
    pushLog('叠加紧急气氛BGM...');
    const withBgmPath = VideoService.getOutputPath(taskId).replace('_highlight.mp4', '_bgm.mp4');
    try {
      await VideoService.addBackgroundMusic(concatPath, withBgmPath);
    } catch (e) {
      pushLog(`[BGM] 失败: ${(e as Error).message}，跳过BGM`);
      const fs = await import('node:fs');
      if (fs.existsSync(concatPath)) {
        fs.copyFileSync(concatPath, withBgmPath);
      }
    }

    updateProg(85, '烧录字幕');
    const subEvents = slices.map((s, idx) => {
      const ev = events.find(e => e.id === s.eventId) ?? events[0];
      const dur = s.endTime - s.startTime;
      let cumStart = 0;
      for (let k = 0; k < idx; k++) {
        cumStart += slices[k].endTime - slices[k].startTime;
      }
      const label = ev.eventType === 'keyword' && ev.matchedText
        ? `【台词匹配·${ev.matchedKeyword ?? '关键词'}】${ev.matchedText}`
        : `【${EVENT_TYPE_LABELS[ev.eventType]}】${ev.description}`;
      return {
        startTime: cumStart + 0.3,
        endTime: cumStart + Math.max(1.5, dur - 0.3),
        text: label,
      };
    });
    pushLog(`生成 ${subEvents.length} 条字幕，渲染中...`);
    let assPath = '';
    try {
      assPath = VideoService.generateSubtitleAss(subEvents);
    } catch (e) {
      pushLog(`[字幕] ASS生成失败: ${(e as Error).message}`);
    }

    const finalPath = VideoService.getOutputPath(taskId);
    if (assPath) {
      try {
        await VideoService.burnSubtitle(withBgmPath, assPath, finalPath);
      } catch (e) {
        pushLog(`[字幕烧录] 失败: ${(e as Error).message}，使用无字幕版本`);
        const fs = await import('node:fs');
        if (fs.existsSync(withBgmPath)) {
          fs.copyFileSync(withBgmPath, finalPath);
        }
        try { fs.unlinkSync(assPath); } catch { /* noop */ }
      }
    } else {
      const fs = await import('node:fs');
      if (fs.existsSync(withBgmPath)) {
        fs.copyFileSync(withBgmPath, finalPath);
      }
    }

    updateProg(98, '写入结果元数据');
    pushLog(`输出MP4: ${finalPath}`);
    await delay(200);

    return {
      slices,
      outputUrl: `/api/videos/output/${taskId}_highlight.mp4`,
    };
  },
};

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
