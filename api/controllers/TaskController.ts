import type { Request, Response } from 'express';
import { TaskService } from '../services/TaskService.js';
import type { ApiResponse, TaskListQuery, Task, PaginatedResponse, TaskDetail } from '../../shared/types.js';

function ok<T>(res: Response, data: T, message = 'ok'): void {
  res.json({ code: 0, message, data, timestamp: Date.now() } as ApiResponse<T>);
}

function fail(res: Response, message: string, code = 500, statusCode = 500): void {
  res.status(statusCode);
  res.json({ code, message, data: null, timestamp: Date.now() });
}

export const TaskController = {
  list(req: Request, res: Response): void {
    const query = req.query as unknown as Record<string, string>;
    const page = Math.max(1, Number(query.page ?? '1'));
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize ?? '10')));
    const status = (query.status as Task['status']) || undefined;
    const keyword = query.keyword || undefined;

    const q: TaskListQuery = { page, pageSize, status, keyword };
    const { items, total } = TaskService.list(q);
    const payload: PaginatedResponse<Task> = {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
    ok(res, payload);
  },

  get(req: Request, res: Response): void {
    const { id } = req.params as { id: string };
    const detail = TaskService.getDetail(id);
    if (!detail) {
      fail(res, '任务不存在', 404, 404);
      return;
    }
    const payload: TaskDetail = detail;
    ok(res, payload);
  },

  retry(req: Request, res: Response): void {
    const { id } = req.params as { id: string };
    const okFlag = TaskService.retry(id);
    if (!okFlag) {
      fail(res, '任务不存在或无法重试', 404, 404);
      return;
    }
    ok(res, { taskId: id, retried: true }, '已重新入队');
  },

  cancel(req: Request, res: Response): void {
    const { id } = req.params as { id: string };
    const okFlag = TaskService.cancel(id);
    if (!okFlag) {
      fail(res, '任务不存在或不在运行中', 404, 404);
      return;
    }
    ok(res, { taskId: id, cancelled: true }, '任务已取消');
  },
};
