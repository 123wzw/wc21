import type { Request, Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE = path.resolve(__dirname, '../../storage');

function safeSend(res: Response, filePath: string): void {
  if (!fs.existsSync(filePath)) {
    res.status(404).end();
    return;
  }
  res.sendFile(filePath, { dotfiles: 'deny', maxAge: '7d' });
}

export const VideoController = {
  streamOutput(req: Request, res: Response): void {
    const { filename } = req.params as { filename: string };
    const safeName = String(filename).replace(/[^a-zA-Z0-9_.-]/g, '');
    if (!safeName) { res.status(400).end(); return; }
    const full = path.join(STORAGE, 'output', safeName);
    safeSend(res, full);
  },

  streamClip(req: Request, res: Response): void {
    const { taskId, filename } = req.params as { taskId: string; filename: string };
    const safeTask = String(taskId).replace(/[^a-zA-Z0-9-]/g, '');
    const safeName = String(filename).replace(/[^a-zA-Z0-9_.-]/g, '');
    if (!safeTask || !safeName) { res.status(400).end(); return; }
    const full = path.join(STORAGE, 'output', safeTask, safeName);
    safeSend(res, full);
  },

  thumbnail(req: Request, res: Response): void {
    const { taskId, filename } = req.params as { taskId: string; filename: string };
    const safeTask = String(taskId).replace(/[^a-zA-Z0-9-]/g, '');
    const safeName = String(filename).replace(/[^a-zA-Z0-9_.-]/g, '');
    if (!safeTask || !safeName) { res.status(400).end(); return; }
    const full = path.join(STORAGE, 'output', safeTask, 'thumbs', safeName);
    safeSend(res, full);
  },
};
