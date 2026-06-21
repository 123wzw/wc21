import { v4 as uuidv4 } from 'uuid';
import type {
  Task,
  TaskDetail,
  TaskStatus,
  DetectedEvent,
  VideoSlice,
  TaskProgress,
} from '../../shared/types.js';
import { TaskRepository } from '../repositories/TaskRepository.js';
import { EventRepository } from '../repositories/EventRepository.js';
import { SliceRepository } from '../repositories/SliceRepository.js';
import { VideoService } from './VideoService.js';
import { AIService } from './AIService.js';
import { ComposeService } from './ComposeService.js';
import { NotifyService } from './NotifyService.js';
import {
  appendTaskLog,
  getTaskProgress,
  setTaskProgress,
  setTaskHashMapping,
  getTaskByHash,
} from '../cache/index.js';

const PIPELINE_TIMEOUT_MS = 30 * 60 * 1000;

const runningTasks = new Map<string, { controller: AbortController; timer: ReturnType<typeof setTimeout> }>();

export const TaskService = {
  createNew(params: {
    fileName: string;
    fileSize: number;
    fileHash: string;
    rawVideoPath: string;
    searchKeywords?: string;
  }): Task {
    const cachedId = getTaskByHash(params.fileHash);
    if (cachedId) {
      const existing = TaskRepository.findById(cachedId);
      if (existing) return existing;
    }
    const task: Task = {
      id: uuidv4(),
      fileName: params.fileName,
      fileSize: params.fileSize,
      fileHash: params.fileHash,
      duration: 0,
      status: 'pending',
      percentage: 0,
      searchKeywords: params.searchKeywords,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    TaskRepository.create(task);
    setTaskHashMapping(params.fileHash, task.id);
    void TaskService.runPipeline(task.id, params.rawVideoPath);
    return task;
  },

  getById(id: string): Task | undefined {
    return TaskRepository.findById(id);
  },

  getDetail(id: string): TaskDetail | undefined {
    const task = TaskRepository.findById(id);
    if (!task) return undefined;
    const events = EventRepository.findByTaskId(id);
    const slices = SliceRepository.findByTaskId(id);
    return { ...task, events, slices };
  },

  list(query: { page: number; pageSize: number; status?: TaskStatus; keyword?: string }): {
    items: Task[];
    total: number;
  } {
    return TaskRepository.list(query);
  },

  updateStatus(id: string, status: TaskStatus, percentage?: number, stage?: string): void {
    const updates: Partial<Task> = {
      status,
      updatedAt: new Date().toISOString(),
    };
    if (percentage !== undefined) updates.percentage = percentage;
    TaskRepository.update(id, updates);
    const current = getTaskProgress(id) ?? {
      taskId: id,
      status,
      percentage: percentage ?? 0,
      stage: '',
      detectedEvents: [],
      logs: [],
    };
    if (percentage !== undefined) current.percentage = percentage;
    current.status = status;
    if (stage) current.stage = stage;
    setTaskProgress(current);
    NotifyService.pushProgress(current);
  },

  cancel(id: string): boolean {
    const entry = runningTasks.get(id);
    if (!entry) return false;
    entry.controller.abort();
    clearTimeout(entry.timer);
    runningTasks.delete(id);

    TaskRepository.update(id, {
      status: 'failed',
      errorMessage: '用户取消任务',
      updatedAt: new Date().toISOString(),
    });
    NotifyService.pushFailed(id, '用户取消任务');
    return true;
  },

  async runPipeline(taskId: string, rawVideoPath: string): Promise<void> {
    if (runningTasks.has(taskId)) return;
    const controller = new AbortController();
    const signal = controller.signal;

    const pipelineTimer = setTimeout(() => {
      controller.abort();
    }, PIPELINE_TIMEOUT_MS);

    runningTasks.set(taskId, { controller, timer: pipelineTimer });

    const task = TaskRepository.findById(taskId);
    const searchKeywords = task?.searchKeywords;

    const log = (msg: string) => {
      appendTaskLog(taskId, msg);
      NotifyService.pushLog(taskId, msg);
    };

    const checkAborted = () => {
      if (signal.aborted) throw new Error('任务被取消或超时');
    };

    try {
      TaskService.updateStatus(taskId, 'decoding', 5, '视频解码与元数据提取');
      log('开始读取视频文件，提取音视频元数据...');
      checkAborted();
      const info = await VideoService.probe(rawVideoPath);
      TaskRepository.update(taskId, { duration: info.duration, updatedAt: new Date().toISOString() });
      log(`视频元数据：时长 ${info.duration}s，分辨率 ${info.width}x${info.height}`);
      await delay(250);
      checkAborted();

      TaskService.updateStatus(taskId, 'analyzing', 10, '多模态大模型分析中');
      if (searchKeywords) {
        log(`检测到用户指定关键词「${searchKeywords}」，将执行ASR语音匹配`);
      }
      log('启动多模态AI分析引擎，等待推理结果...');
      const detected: DetectedEvent[] = [];
      const events = await AIService.analyze(taskId, info.duration, {
        searchKeywords,
        onProgress: (pct, stage) => {
          if (signal.aborted) return;
          const scaled = 10 + Math.floor(pct * 0.55);
          TaskService.updateStatus(taskId, 'analyzing', scaled, stage);
        },
        onEventDetected: (ev) => {
          NotifyService.pushEvent(taskId, ev);
          detected.push(ev);
        },
        onLog: (m) => log(m),
      });
      checkAborted();
      EventRepository.createBatch(events);
      log(`AI分析完成，检出 ${events.length} 个事件`);

      TaskService.updateStatus(taskId, 'slicing', 65, '异常片段切片');
      log(`开始切片、合并、合成BGM与字幕...`);
      checkAborted();

      const { slices, outputUrl } = await ComposeService.process(taskId, events, {
        searchKeywords,
        onProgress: (pct, stage) => {
          if (signal.aborted) return;
          const scaled = 65 + Math.floor(pct * 0.33);
          TaskService.updateStatus(taskId, pct < 60 ? 'slicing' : 'compositing', scaled, stage);
        },
        onLog: (m) => log(m),
      });
      checkAborted();
      SliceRepository.createBatch(slices);

      TaskRepository.update(taskId, {
        status: 'completed',
        percentage: 100,
        outputUrl,
        updatedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
      });
      const finalProgress: TaskProgress = {
        taskId,
        status: 'completed',
        percentage: 100,
        stage: '处理完成',
        detectedEvents: events,
        logs: [],
      };
      setTaskProgress(finalProgress);
      NotifyService.pushProgress(finalProgress);
      NotifyService.pushComplete(taskId, { outputUrl });
      log(`全部任务完成！输出文件: ${outputUrl}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isAbort = signal.aborted && (msg.includes('取消') || msg.includes('超时') || msg.includes('abort'));
      const displayMsg = isAbort ? msg : (err instanceof Error ? err.stack ?? err.message : String(err));
      TaskRepository.update(taskId, {
        status: 'failed',
        updatedAt: new Date().toISOString(),
        errorMessage: displayMsg,
      });
      NotifyService.pushFailed(taskId, displayMsg);
      log(`任务失败：${displayMsg}`);
    } finally {
      clearTimeout(pipelineTimer);
      runningTasks.delete(taskId);
    }
  },

  retry(id: string): boolean {
    const task = TaskRepository.findById(id);
    if (!task) return false;

    const entry = runningTasks.get(id);
    if (entry) {
      entry.controller.abort();
      clearTimeout(entry.timer);
      runningTasks.delete(id);
    }

    const rawPath = VideoService.getRawPath(id);
    TaskRepository.update(id, {
      status: 'pending',
      percentage: 0,
      updatedAt: new Date().toISOString(),
      errorMessage: undefined,
      completedAt: undefined,
    });
    void TaskService.runPipeline(id, rawPath);
    return true;
  },
};

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
