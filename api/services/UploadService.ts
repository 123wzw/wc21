import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import type { UploadInitResponse } from '../../shared/types.js';
import { db } from '../db/index.js';
import { VideoService } from './VideoService.js';

interface UploadSessionRow {
  id: string;
  file_hash: string;
  file_name: string;
  total_chunks: number;
  uploaded_chunks: string;
  temp_dir: string;
  created_at: string;
  expired_at: string;
}

export const CHUNK_SIZE = 5 * 1024 * 1024;

function getTempDir(uploadId: string): string {
  const dir = path.resolve('storage/temp/uploads', uploadId);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

async function streamMergeWithHash(
  chunkDir: string,
  totalChunks: number,
  outputPath: string,
): Promise<string> {
  const hash = crypto.createHash('md5');
  const writeStream = fs.createWriteStream(outputPath);

  try {
    for (let i = 0; i < totalChunks; i++) {
      const chunkPath = path.join(chunkDir, `${i}.chunk`);
      if (!fs.existsSync(chunkPath)) {
        throw new Error(`分片 ${i} 文件缺失`);
      }

      await new Promise<void>((resolve, reject) => {
        const readStream = fs.createReadStream(chunkPath, {
          highWaterMark: 1024 * 1024,
        });
        readStream.on('data', (data: Buffer) => {
          hash.update(data);
        });
        readStream.pipe(writeStream, { end: false });
        readStream.on('end', resolve);
        readStream.on('error', reject);
      });

      try {
        fs.unlinkSync(chunkPath);
      } catch {
        /* noop */
      }

      if (i % 20 === 0 && global.gc) {
        global.gc();
      }
    }

    await new Promise<void>((resolve, reject) => {
      writeStream.end(() => resolve());
      writeStream.on('error', reject);
    });
  } catch (err) {
    writeStream.destroy();
    throw err;
  }

  return hash.digest('hex');
}

export const UploadService = {
  CHUNK_SIZE,

  initUpload(params: {
    fileName: string;
    fileSize: number;
    fileHash: string;
    chunkCount: number;
    searchKeywords?: string;
  }): UploadInitResponse & { tempDir: string } {
    const existingTask = db
      .prepare("SELECT id, status FROM tasks WHERE file_hash = ? AND status IN ('completed','analyzing','slicing','compositing','pending')")
      .get(params.fileHash) as { id: string; status: string } | undefined;

    if (existingTask) {
      return {
        uploadId: uuidv4(),
        shouldUpload: false,
        existingTaskId: existingTask.id,
        chunkSize: CHUNK_SIZE,
        tempDir: '',
      };
    }

    const existingSession = db
      .prepare('SELECT id, temp_dir, uploaded_chunks FROM upload_sessions WHERE file_hash = ? AND expired_at > CURRENT_TIMESTAMP')
      .get(params.fileHash) as { id: string; temp_dir: string } | undefined;

    if (existingSession) {
      if (params.searchKeywords) {
        db.prepare('UPDATE upload_sessions SET search_keywords = ? WHERE id = ?').run(params.searchKeywords, existingSession.id);
      }
      return {
        uploadId: existingSession.id,
        shouldUpload: true,
        chunkSize: CHUNK_SIZE,
        tempDir: existingSession.temp_dir,
      };
    }

    const uploadId = uuidv4();
    const tempDir = getTempDir(uploadId);
    const expiredAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

    db.prepare(`
      INSERT INTO upload_sessions (id, file_hash, file_name, total_chunks, uploaded_chunks, temp_dir, search_keywords, created_at, expired_at)
      VALUES (?, ?, ?, ?, '[]', ?, ?, CURRENT_TIMESTAMP, ?)
    `).run(uploadId, params.fileHash, params.fileName, params.chunkCount, tempDir, params.searchKeywords ?? null, expiredAt);

    return {
      uploadId,
      shouldUpload: true,
      chunkSize: CHUNK_SIZE,
      tempDir,
    };
  },

  saveChunk(uploadId: string, chunkIndex: number, chunkBuffer: Buffer, chunkHash: string): {
    ok: boolean;
    uploaded: number[];
  } {
    const row = db.prepare('SELECT * FROM upload_sessions WHERE id = ?').get(uploadId) as UploadSessionRow | undefined;
    if (!row) {
      throw new Error('上传会话不存在');
    }
    const receivedHash = crypto.createHash('md5').update(chunkBuffer).digest('hex');
    if (chunkHash && chunkHash !== receivedHash) {
      throw new Error('分片校验失败，请重传');
    }
    const tempDir = row.temp_dir || getTempDir(uploadId);
    const chunkPath = path.join(tempDir, `${chunkIndex}.chunk`);
    fs.writeFileSync(chunkPath, chunkBuffer);

    let uploaded: number[] = JSON.parse(row.uploaded_chunks || '[]');
    if (!uploaded.includes(chunkIndex)) {
      uploaded.push(chunkIndex);
    }
    uploaded = uploaded.sort((a, b) => a - b);
    db.prepare('UPDATE upload_sessions SET uploaded_chunks = ? WHERE id = ?').run(
      JSON.stringify(uploaded),
      uploadId,
    );
    return { ok: true, uploaded };
  },

  getUploadedChunks(uploadId: string): number[] {
    const row = db.prepare('SELECT uploaded_chunks FROM upload_sessions WHERE id = ?').get(uploadId) as
      | { uploaded_chunks: string }
      | undefined;
    return row ? JSON.parse(row.uploaded_chunks || '[]') : [];
  },

  async completeUpload(uploadId: string): Promise<{
    mergedPath: string;
    fileHash: string;
    fileName: string;
    searchKeywords: string | undefined;
  }> {
    const row = db.prepare('SELECT * FROM upload_sessions WHERE id = ?').get(uploadId) as (UploadSessionRow & { search_keywords?: string }) | undefined;
    if (!row) {
      throw new Error('上传会话不存在');
    }
    const uploaded: number[] = JSON.parse(row.uploaded_chunks || '[]');
    const total = row.total_chunks;
    if (uploaded.length < total) {
      throw new Error(`分片缺失，已上传 ${uploaded.length}/${total}`);
    }
    const tempDir = row.temp_dir || getTempDir(uploadId);

    const taskId = uuidv4();
    const finalDir = path.dirname(VideoService.getRawPath(taskId));
    if (!fs.existsSync(finalDir)) {
      fs.mkdirSync(finalDir, { recursive: true });
    }

    const mergedTempPath = path.join(tempDir, `${uploadId}.mp4`);
    const fileHash = await streamMergeWithHash(tempDir, total, mergedTempPath);

    const finalPath = VideoService.getRawPath(taskId);
    fs.renameSync(mergedTempPath, finalPath);

    db.prepare('DELETE FROM upload_sessions WHERE id = ?').run(uploadId);
    setTimeout(() => {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        /* noop */
      }
    }, 30_000);

    return {
      mergedPath: finalPath,
      fileHash,
      fileName: row.file_name,
      searchKeywords: row.search_keywords,
    };
  },
};
