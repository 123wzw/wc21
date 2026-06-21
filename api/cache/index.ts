import type { TaskProgress, DetectedEvent } from '../../shared/types.js';

interface CacheEntry<T> {
  value: T;
  expireAt?: number;
}

class MemoryCache {
  private store = new Map<string, CacheEntry<unknown>>();

  set<T>(key: string, value: T, ttlMs?: number): void {
    const entry: CacheEntry<T> = {
      value,
      expireAt: ttlMs ? Date.now() + ttlMs : undefined,
    };
    this.store.set(key, entry as CacheEntry<unknown>);
  }

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;
    if (!entry) return undefined;
    if (entry.expireAt && Date.now() > entry.expireAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  del(key: string): boolean {
    return this.store.delete(key);
  }

  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  clear(): void {
    this.store.clear();
  }
}

export const cache = new MemoryCache();

const HASH_CACHE_PREFIX = 'video_hash:';
const PROGRESS_CACHE_PREFIX = 'task_progress:';
const LOGS_CACHE_PREFIX = 'task_logs:';

export function getTaskByHash(hash: string): string | undefined {
  return cache.get<string>(HASH_CACHE_PREFIX + hash);
}

export function setTaskHashMapping(hash: string, taskId: string): void {
  cache.set(HASH_CACHE_PREFIX + hash, taskId);
}

export function getTaskProgress(taskId: string): TaskProgress | undefined {
  return cache.get<TaskProgress>(PROGRESS_CACHE_PREFIX + taskId);
}

export function setTaskProgress(progress: TaskProgress): void {
  cache.set(PROGRESS_CACHE_PREFIX + progress.taskId, progress);
}

export function appendTaskLog(taskId: string, log: string): string[] {
  const key = LOGS_CACHE_PREFIX + taskId;
  const logs = cache.get<string[]>(key) ?? [];
  logs.push(`[${new Date().toLocaleTimeString('zh-CN')}] ${log}`);
  const recent = logs.slice(-50);
  cache.set(key, recent);
  return recent;
}

export function getTaskLogs(taskId: string): string[] {
  return cache.get<string[]>(LOGS_CACHE_PREFIX + taskId) ?? [];
}

export function appendDetectedEvent(taskId: string, event: DetectedEvent): DetectedEvent[] {
  const progress = getTaskProgress(taskId);
  if (!progress) {
    const initial: TaskProgress = {
      taskId,
      status: 'analyzing',
      percentage: 0,
      stage: 'AI分析中',
      detectedEvents: [event],
      logs: [],
    };
    setTaskProgress(initial);
    return [event];
  }
  const exists = progress.detectedEvents.some(e => e.id === event.id);
  if (!exists) {
    progress.detectedEvents.push(event);
  }
  setTaskProgress(progress);
  return progress.detectedEvents;
}
