export type TaskStatus =
  | 'pending'
  | 'uploading'
  | 'decoding'
  | 'analyzing'
  | 'slicing'
  | 'compositing'
  | 'completed'
  | 'failed';

export type EventType = 'fight' | 'fire' | 'gathering' | 'keyword' | 'unknown';

export interface Task {
  id: string;
  fileName: string;
  fileSize: number;
  fileHash: string;
  duration: number;
  status: TaskStatus;
  percentage: number;
  searchKeywords?: string;
  outputUrl?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  errorMessage?: string;
}

export interface DetectedEvent {
  id: string;
  taskId: string;
  eventType: EventType;
  startTime: number;
  endTime: number;
  confidence: number;
  description: string;
  matchedKeyword?: string;
  matchedText?: string;
  thumbnailUrl?: string;
}

export interface VideoSlice {
  id: string;
  eventId: string;
  taskId: string;
  startTime: number;
  endTime: number;
  clipUrl: string;
}

export interface TaskProgress {
  taskId: string;
  status: TaskStatus;
  percentage: number;
  stage: string;
  detectedEvents: DetectedEvent[];
  logs: string[];
}

export interface TaskDetail extends Task {
  events: DetectedEvent[];
  slices: VideoSlice[];
}

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
  timestamp: number;
}

export interface UploadInitRequest {
  fileName: string;
  fileSize: number;
  fileHash: string;
  chunkCount: number;
  mimeType: string;
  searchKeywords?: string;
}

export interface UploadInitResponse {
  uploadId: string;
  shouldUpload: boolean;
  existingTaskId?: string;
  chunkSize: number;
}

export interface UploadChunkResponse {
  received: boolean;
  chunkIndex: number;
  uploadedChunks: number[];
}

export interface UploadCompleteResponse {
  taskId: string;
  status: TaskStatus;
}

export interface TaskListQuery {
  page: number;
  pageSize: number;
  status?: TaskStatus;
  keyword?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  fight: '打架斗殴',
  fire: '火灾险情',
  gathering: '异常聚集',
  keyword: '台词匹配',
  unknown: '其他异常',
};

export const EVENT_TYPE_COLORS: Record<EventType, string> = {
  fight: '#EF4444',
  fire: '#F97316',
  gathering: '#F59E0B',
  keyword: '#06B6D4',
  unknown: '#6366F1',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  pending: '等待中',
  uploading: '上传中',
  decoding: '解码处理中',
  analyzing: 'AI分析中',
  slicing: '切片处理中',
  compositing: '合成渲染中',
  completed: '已完成',
  failed: '处理失败',
};

export function formatDuration(seconds: number): string {
  if (!seconds || seconds < 0) return '00:00';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes < 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i++;
  }
  return `${size.toFixed(size < 10 && i > 0 ? 2 : 1)} ${units[i]}`;
}
