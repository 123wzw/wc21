import { db } from '../db/index.js';
import type { Task, TaskStatus } from '../../shared/types.js';

interface TaskRow {
  id: string;
  file_name: string;
  file_size: number;
  file_hash: string;
  duration: number;
  status: TaskStatus;
  percentage: number;
  output_url?: string;
  search_keywords?: string;
  created_at: string;
  updated_at: string;
  completed_at?: string;
  error_message?: string;
}

function rowToTask(row: TaskRow): Task {
  return {
    id: row.id,
    fileName: row.file_name,
    fileSize: row.file_size,
    fileHash: row.file_hash,
    duration: row.duration,
    status: row.status,
    percentage: row.percentage,
    searchKeywords: row.search_keywords,
    outputUrl: row.output_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
    errorMessage: row.error_message,
  };
}

export const TaskRepository = {
  create(task: Task): Task {
    const stmt = db.prepare(`
      INSERT INTO tasks (id, file_name, file_size, file_hash, duration, status, percentage, output_url, search_keywords, created_at, updated_at, completed_at, error_message)
      VALUES (@id, @fileName, @fileSize, @fileHash, @duration, @status, @percentage, @outputUrl, @searchKeywords, @createdAt, @updatedAt, @completedAt, @errorMessage)
    `);
    stmt.run({
      id: task.id,
      fileName: task.fileName,
      fileSize: task.fileSize,
      fileHash: task.fileHash,
      duration: task.duration,
      status: task.status,
      percentage: task.percentage,
      outputUrl: task.outputUrl ?? null,
      searchKeywords: task.searchKeywords ?? null,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
      completedAt: task.completedAt ?? null,
      errorMessage: task.errorMessage ?? null,
    });
    return task;
  },

  findById(id: string): Task | undefined {
    const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined;
    return row ? rowToTask(row) : undefined;
  },

  findByHash(fileHash: string): Task | undefined {
    const row = db.prepare('SELECT * FROM tasks WHERE file_hash = ?').get(fileHash) as TaskRow | undefined;
    return row ? rowToTask(row) : undefined;
  },

  update(id: string, updates: Partial<Omit<Task, 'id' | 'fileHash' | 'createdAt'>>): void {
    const fields: string[] = [];
    const values: Record<string, unknown> = { id };

    const mapping: Record<string, string> = {
      fileName: 'file_name',
      fileSize: 'file_size',
      duration: 'duration',
      status: 'status',
      percentage: 'percentage',
      outputUrl: 'output_url',
      searchKeywords: 'search_keywords',
      updatedAt: 'updated_at',
      completedAt: 'completed_at',
      errorMessage: 'error_message',
    };

    for (const [key, col] of Object.entries(mapping)) {
      if (key in updates && updates[key as keyof typeof updates] !== undefined) {
        fields.push(`${col} = @${key}`);
        values[key] = updates[key as keyof typeof updates];
      }
    }

    if (fields.length === 0) return;

    const stmt = db.prepare(`UPDATE tasks SET ${fields.join(', ')} WHERE id = @id`);
    stmt.run(values);
  },

  list(query: { page: number; pageSize: number; status?: TaskStatus; keyword?: string }): {
    items: Task[];
    total: number;
  } {
    const where: string[] = [];
    const params: Record<string, unknown> = {};

    if (query.status) {
      where.push('status = @status');
      params.status = query.status;
    }
    if (query.keyword) {
      where.push('file_name LIKE @keyword');
      params.keyword = `%${query.keyword}%`;
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const totalRow = db.prepare(`SELECT COUNT(*) as count FROM tasks ${whereSql}`).get(params) as { count: number };
    const total = totalRow.count;

    const offset = (query.page - 1) * query.pageSize;
    const rows = db.prepare(`
      SELECT * FROM tasks ${whereSql}
      ORDER BY created_at DESC
      LIMIT @pageSize OFFSET @offset
    `).all({ ...params, pageSize: query.pageSize, offset }) as TaskRow[];

    return {
      items: rows.map(rowToTask),
      total,
    };
  },
};
