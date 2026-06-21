import { useEffect, useRef, useCallback } from 'react';
import type { TaskProgress, DetectedEvent } from '@shared/types.js';
import { useTaskStore } from '@/store';

type EventMap = {
  'task:progress': TaskProgress;
  'task:log': { taskId: string; log: string; time: number };
  'task:event': { taskId: string; event: DetectedEvent; time: number };
  'task:complete': { taskId: string; outputUrl: string; time: number };
  'task:failed': { taskId: string; error: string; time: number };
};

let socketSingleton: any = null;
let socketLoading = false;
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 10;
const eventListeners = new Map<string, Set<(payload: any) => void>>();

async function getSocket() {
  if (socketSingleton?.connected) return socketSingleton;
  if (socketLoading) {
    await new Promise<void>((r) => {
      const t = setInterval(() => {
        if (socketSingleton) {
          clearInterval(t);
          r();
        }
      }, 50);
    });
    return socketSingleton;
  }
  socketLoading = true;
  const { io } = await import('socket.io-client');
  const socket = io(window.location.origin, {
    transports: ['websocket', 'polling'],
    path: '/socket.io',
    withCredentials: true,
    reconnection: true,
    reconnectionAttempts: MAX_RECONNECT_ATTEMPTS,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 30000,
    timeout: 20000,
  });

  socket.on('connect', () => {
    reconnectAttempts = 0;
    for (const [ev, cbs] of eventListeners.entries()) {
      for (const cb of cbs) {
        socket.on(ev, cb);
      }
    }
  });

  socket.on('disconnect', (reason: string) => {
    if (reason === 'io server disconnect') {
      setTimeout(() => socket.connect(), 1000);
    }
  });

  socket.on('reconnect_attempt', (attempt: number) => {
    reconnectAttempts = attempt;
  });

  (['task:progress', 'task:log', 'task:event', 'task:complete', 'task:failed'] as const).forEach((ev) => {
    socket.on(ev, (payload: unknown) => {
      const cbs = eventListeners.get(ev);
      if (cbs) {
        for (const cb of cbs) cb(payload);
      }
    });
  });
  socketSingleton = socket;
  socketLoading = false;
  return socket;
}

function onSocketEvent<K extends keyof EventMap>(event: K, cb: (payload: EventMap[K]) => void): () => void {
  let set = eventListeners.get(event);
  if (!set) {
    set = new Set();
    eventListeners.set(event, set);
  }
  set.add(cb as any);
  return () => set!.delete(cb as any);
}

const STUCK_THRESHOLD_MS = 60_000;

export function useTaskSocket(taskId: string | undefined): void {
  const setProgress = useTaskStore((s) => s.setProgress);
  const addEvent = useTaskStore((s) => s.addEvent);
  const addLog = useTaskStore((s) => s.addLog);
  const setDetail = useTaskStore((s) => s.setDetail);
  const currentDetail = useTaskStore((s) => s.detail);
  const joined = useRef<string | null>(null);
  const lastProgressTime = useRef<number>(Date.now());
  const stuckCheckRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const checkStuck = useCallback(() => {
    if (!taskId) return;
    const now = Date.now();
    const elapsed = now - lastProgressTime.current;
    if (elapsed > STUCK_THRESHOLD_MS) {
      void (async () => {
        const { api } = await import('@/api/client');
        try {
          const detail = await api.getTask(taskId);
          setDetail(detail);
          lastProgressTime.current = now;
        } catch {
          /* noop */
        }
      })();
    }
  }, [taskId, setDetail]);

  useEffect(() => {
    let unsubs: (() => void)[] = [];

    void (async () => {
      if (!taskId) return;
      const socket = await getSocket();
      if (joined.current !== taskId) {
        if (joined.current && socket.connected) {
          socket.emit('leave-task', joined.current);
        }
        joined.current = taskId;
        socket.emit('join-task', taskId);
      }

      unsubs.push(
        onSocketEvent('task:progress', (payload) => {
          if (payload.taskId !== taskId) return;
          lastProgressTime.current = Date.now();
          setProgress(payload);
        }),
      );
      unsubs.push(
        onSocketEvent('task:event', (payload) => {
          if (payload.taskId !== taskId) return;
          addEvent(payload.event);
        }),
      );
      unsubs.push(
        onSocketEvent('task:log', (payload) => {
          if (payload.taskId !== taskId) return;
          addLog(payload.log);
        }),
      );
      unsubs.push(
        onSocketEvent('task:complete', (payload) => {
          if (payload.taskId !== taskId) return;
          lastProgressTime.current = Date.now();
          if (!currentDetail || currentDetail.status !== 'completed') {
            void (async () => {
              const { api } = await import('@/api/client');
              try {
                const detail = await api.getTask(payload.taskId);
                setDetail(detail);
              } catch {
                /* noop */
              }
            })();
          }
        }),
      );
      unsubs.push(
        onSocketEvent('task:failed', (payload) => {
          if (!taskId) return;
          lastProgressTime.current = Date.now();
          void (async () => {
            const { api } = await import('@/api/client');
            try {
              const detail = await api.getTask(taskId);
              setDetail(detail);
            } catch {
              /* noop */
            }
          })();
        }),
      );
    });

    lastProgressTime.current = Date.now();
    stuckCheckRef.current = setInterval(checkStuck, 15_000);

    return () => {
      for (const u of unsubs) u();
      if (stuckCheckRef.current) {
        clearInterval(stuckCheckRef.current);
        stuckCheckRef.current = null;
      }
      if (taskId && socketSingleton?.connected) {
        socketSingleton.emit('leave-task', taskId);
      }
      joined.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);
}
