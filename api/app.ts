import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDatabase } from './db/index.js';
import { UploadController } from './controllers/UploadController.js';
import { TaskController } from './controllers/TaskController.js';
import { VideoController } from './controllers/VideoController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

initDatabase();

const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ts: Date.now(), env: process.env.NODE_ENV ?? 'development' });
});

app.post('/api/upload/init', (req, res) => void UploadController.init(req, res));
app.post('/api/upload/chunk', (req, res) => void UploadController.chunk(req, res));
app.post('/api/upload/complete', (req, res) => void UploadController.complete(req, res));

app.get('/api/tasks', (req, res) => TaskController.list(req, res));
app.get('/api/tasks/:id', (req, res) => TaskController.get(req, res));
app.post('/api/tasks/:id/retry', (req, res) => TaskController.retry(req, res));
app.post('/api/tasks/:id/cancel', (req, res) => TaskController.cancel(req, res));

app.get('/api/videos/output/:filename', (req, res) => VideoController.streamOutput(req, res));
app.get('/api/assets/clips/:taskId/:filename', (req, res) => VideoController.streamClip(req, res));
app.get('/api/assets/thumbs/:taskId/:filename', (req, res) => VideoController.thumbnail(req, res));

const publicDir = path.resolve(__dirname, '../dist');
app.use(express.static(publicDir, { maxAge: '1h', index: false }));
app.get('*', (_req, res, next) => {
  const idx = path.join(publicDir, 'index.html');
  if (idx.startsWith(publicDir)) {
    res.sendFile(idx, (err) => { if (err) next(); });
  } else {
    next();
  }
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[API] Unhandled error:', err);
  res.status(500).json({ code: 500, message: (err as Error).message ?? 'Server Error', data: null, timestamp: Date.now() });
});

export default app;
