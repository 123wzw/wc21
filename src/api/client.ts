import type {
  ApiResponse,
  UploadInitRequest,
  UploadInitResponse,
  UploadChunkResponse,
  UploadCompleteResponse,
  TaskDetail,
  Task,
  PaginatedResponse,
} from '@shared/types.js';

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers ?? {});
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...init, headers });
  const payload = (await res.json()) as ApiResponse<T>;
  if (payload.code !== 0) {
    throw new Error(payload.message || 'Request failed');
  }
  return payload.data;
}

export const api = {
  async health(): Promise<{ ok: boolean; ts: number }> {
    const r = await fetch('/api/health');
    return r.json();
  },

  async uploadInit(body: UploadInitRequest): Promise<UploadInitResponse> {
    return request<UploadInitResponse>('/api/upload/init', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async uploadChunk(form: FormData): Promise<UploadChunkResponse> {
    return request<UploadChunkResponse>('/api/upload/chunk', {
      method: 'POST',
      body: form,
    });
  },

  async uploadComplete(uploadId: string): Promise<UploadCompleteResponse> {
    return request<UploadCompleteResponse>('/api/upload/complete', {
      method: 'POST',
      body: JSON.stringify({ uploadId }),
    });
  },

  async getTask(id: string): Promise<TaskDetail> {
    return request<TaskDetail>(`/api/tasks/${id}`);
  },

  async listTasks(query: {
    page?: number;
    pageSize?: number;
    status?: Task['status'];
    keyword?: string;
  }): Promise<PaginatedResponse<Task>> {
    const p = new URLSearchParams();
    if (query.page) p.set('page', String(query.page));
    if (query.pageSize) p.set('pageSize', String(query.pageSize));
    if (query.status) p.set('status', query.status);
    if (query.keyword) p.set('keyword', query.keyword);
    return request<PaginatedResponse<Task>>(`/api/tasks?${p.toString()}`);
  },

  async retryTask(id: string): Promise<{ taskId: string; retried: boolean }> {
    return request(`/api/tasks/${id}/retry`, { method: 'POST' });
  },

  async cancelTask(id: string): Promise<{ taskId: string; cancelled: boolean }> {
    return request(`/api/tasks/${id}/cancel`, { method: 'POST' });
  },
};

export async function computeFileMD5(file: File, onProgress?: (pct: number) => void): Promise<string> {
  const chunkSize = 8 * 1024 * 1024;
  const chunks = Math.ceil(file.size / chunkSize);
  const SparkMD5 = (await import('spark-md5')).default;
  const md5 = new SparkMD5.ArrayBuffer();
  for (let i = 0; i < chunks; i++) {
    const start = i * chunkSize;
    const end = Math.min(start + chunkSize, file.size);
    const buf = await file.slice(start, end).arrayBuffer();
    md5.append(buf);
    onProgress?.(Math.round(((i + 1) / chunks) * 100));
  }
  return md5.end();
}
