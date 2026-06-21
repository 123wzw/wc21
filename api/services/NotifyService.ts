import type { Server as HTTPServer } from 'node:http';
import type { Server as HTTPSServer } from 'node:https';
import type { TaskProgress, DetectedEvent } from '../../shared/types.js';

type AnyServer = HTTPServer | HTTPSServer;

let ioInstance: any = null;

async function getSocketIO(): Promise<any> {
  const mod = await import('socket.io');
  return (mod as any).Server ?? mod.default?.Server ?? (mod as any).default ?? (mod as any);
}

export function initWebSocket(server: AnyServer): void {
  if (ioInstance) return;
  void (async () => {
    const ServerCtor = await getSocketIO();
    const io = new ServerCtor(server, {
      cors: { origin: '*', methods: ['GET', 'POST'] },
      path: '/socket.io',
      serveClient: false,
    });

    io.on('connection', (socket: any) => {
      socket.on('join-task', (taskId: string) => {
        socket.join(`task:${taskId}`);
      });
      socket.on('leave-task', (taskId: string) => {
        socket.leave(`task:${taskId}`);
      });
    });

    ioInstance = io;
  })();
}

export const NotifyService = {
  pushProgress(progress: TaskProgress): void {
    if (!ioInstance) return;
    ioInstance.to(`task:${progress.taskId}`).emit('task:progress', progress);
  },

  pushLog(taskId: string, log: string): void {
    if (!ioInstance) return;
    ioInstance.to(`task:${taskId}`).emit('task:log', { taskId, log, time: Date.now() });
  },

  pushEvent(taskId: string, event: DetectedEvent): void {
    if (!ioInstance) return;
    ioInstance.to(`task:${taskId}`).emit('task:event', { taskId, event, time: Date.now() });
  },

  pushComplete(taskId: string, payload: { outputUrl: string }): void {
    if (!ioInstance) return;
    ioInstance.to(`task:${taskId}`).emit('task:complete', { taskId, ...payload, time: Date.now() });
  },

  pushFailed(taskId: string, error: string): void {
    if (!ioInstance) return;
    ioInstance.to(`task:${taskId}`).emit('task:failed', { taskId, error, time: Date.now() });
  },
};
