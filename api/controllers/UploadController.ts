import type { Request, Response } from 'express';
import { UploadService } from '../services/UploadService.js';
import { TaskService } from '../services/TaskService.js';
import type { ApiResponse, UploadInitRequest, UploadInitResponse, UploadChunkResponse, UploadCompleteResponse } from '../../shared/types.js';

function ok<T>(res: Response, data: T, message = 'ok'): void {
  const body: ApiResponse<T> = { code: 0, message, data, timestamp: Date.now() };
  res.json(body);
}

function fail(res: Response, message: string, code = 500, statusCode = 500): void {
  res.status(statusCode);
  res.json({ code, message, data: null, timestamp: Date.now() });
}

export const UploadController = {
  async init(req: Request, res: Response): Promise<void> {
    const body = req.body as UploadInitRequest;
    if (!body?.fileName || !body?.fileHash || !body?.fileSize) {
      fail(res, '缺少必填参数 fileName/fileHash/fileSize', 400, 400);
      return;
    }
    const result = UploadService.initUpload({
      fileName: body.fileName,
      fileSize: body.fileSize,
      fileHash: body.fileHash,
      chunkCount: body.chunkCount ?? Math.ceil(body.fileSize / UploadService.CHUNK_SIZE),
      searchKeywords: body.searchKeywords,
    });
    const payload: UploadInitResponse = {
      uploadId: result.uploadId,
      shouldUpload: result.shouldUpload,
      existingTaskId: result.existingTaskId,
      chunkSize: result.chunkSize,
    };
    ok(res, payload, result.shouldUpload ? '可以开始上传分片' : '命中去重缓存，直接返回历史任务');
  },

  async chunk(req: Request, res: Response): Promise<void> {
    try {
      const multiparty = await import('multiparty');
      const Form = (multiparty.default ?? multiparty).Form;
      const form = new Form({ autoFiles: true, maxFilesSize: 200 * 1024 * 1024 });
      form.parse(req, (err: unknown, fields: Record<string, string[]>, files: Record<string, any[]>) => {
        if (err) {
          return fail(res, `解析表单失败: ${(err as Error).message}`);
        }
        const uploadId = fields.uploadId?.[0] ?? '';
        const chunkIndexStr = fields.chunkIndex?.[0] ?? '0';
        const chunkHash = fields.chunkHash?.[0] ?? '';
        const chunkIndex = Number(chunkIndexStr);
        const file = files.file?.[0] ?? files.chunk?.[0];
        if (!uploadId || !file) {
          return fail(res, '缺少 uploadId 或 file 字段', 400, 400);
        }
        try {
          const fs = require('node:fs') as typeof import('node:fs');
          const buffer: Buffer = fs.readFileSync(file.path);
          const r = UploadService.saveChunk(uploadId, chunkIndex, buffer, chunkHash);
          try { fs.unlinkSync(file.path); } catch { /* noop */ }
          const payload: UploadChunkResponse = {
            received: r.ok,
            chunkIndex,
            uploadedChunks: r.uploaded,
          };
          return ok(res, payload, `分片 ${chunkIndex} 上传成功`);
        } catch (e) {
          return fail(res, (e as Error).message, 400, 400);
        }
      });
    } catch (e) {
      fail(res, `解析请求失败: ${(e as Error).message}`);
    }
  },

  async complete(req: Request, res: Response): Promise<void> {
    try {
      const { uploadId } = req.body as { uploadId: string };
      if (!uploadId) {
        return fail(res, '缺少 uploadId 字段', 400, 400);
      }
      const merged = await UploadService.completeUpload(uploadId);
      const fs = await import('node:fs');
      const task = TaskService.createNew({
        fileName: merged.fileName,
        fileSize: fs.statSync(merged.mergedPath).size,
        fileHash: merged.fileHash,
        rawVideoPath: merged.mergedPath,
        searchKeywords: merged.searchKeywords,
      });
      const payload: UploadCompleteResponse = {
        taskId: task.id,
        status: task.status,
      };
      return ok(res, payload, '上传完成，任务已启动');
    } catch (e) {
      return fail(res, (e as Error).message);
    }
  },
};
