import { create } from 'zustand';
import type {
  Task,
  TaskDetail,
  TaskProgress,
  DetectedEvent,
  EventType,
} from '@shared/types.js';

export type UploadStatus = 'idle' | 'hashing' | 'ready' | 'uploading' | 'done' | 'error';

interface UploadState {
  file: File | null;
  fileHash: string;
  uploadId: string;
  uploadStatus: UploadStatus;
  uploadProgress: number;
  uploadSpeed: number;
  error: string;
  taskId: string;
  chunkSize: number;
  existingTaskId?: string;
  shouldUpload: boolean;
  uploadedChunks: number[];
  searchKeywords: string;
  setFile: (f: File | null) => void;
  setHash: (h: string) => void;
  setInitResult: (r: { uploadId: string; existingTaskId?: string; shouldUpload: boolean; chunkSize: number }) => void;
  setUploadProgress: (value: number, speed?: number) => void;
  setUploadStatus: (s: UploadStatus, err?: string) => void;
  markChunkUploaded: (i: number) => void;
  setTaskId: (id: string) => void;
  setSearchKeywords: (kw: string) => void;
  reset: () => void;
}

export const useUploadStore = create<UploadState>((set) => ({
  file: null,
  fileHash: '',
  uploadId: '',
  uploadStatus: 'idle',
  uploadProgress: 0,
  uploadSpeed: 0,
  error: '',
  taskId: '',
  chunkSize: 5 * 1024 * 1024,
  shouldUpload: true,
  uploadedChunks: [],
  searchKeywords: '',
  setFile: (f) => set({ file: f }),
  setHash: (h) => set({ fileHash: h }),
  setInitResult: ({ uploadId, existingTaskId, shouldUpload, chunkSize }) =>
    set({ uploadId, existingTaskId, shouldUpload, chunkSize }),
  setUploadProgress: (value, speed = 0) =>
    set((s) => ({
      uploadProgress: value,
      uploadSpeed: speed > 0 ? speed : s.uploadSpeed,
    })),
  setUploadStatus: (s, err = '') =>
    set({ uploadStatus: s, error: err }),
  markChunkUploaded: (i) =>
    set((s) => {
      if (s.uploadedChunks.includes(i)) return {};
      return { uploadedChunks: [...s.uploadedChunks, i].sort((a, b) => a - b) };
    }),
  setTaskId: (id) => set({ taskId: id }),
  setSearchKeywords: (kw) => set({ searchKeywords: kw }),
  reset: () =>
    set({
      file: null,
      fileHash: '',
      uploadId: '',
      uploadStatus: 'idle',
      uploadProgress: 0,
      uploadSpeed: 0,
      error: '',
      taskId: '',
      existingTaskId: undefined,
      shouldUpload: true,
      uploadedChunks: [],
      searchKeywords: '',
    }),
}));

interface TaskState {
  detail: TaskDetail | null;
  progress: TaskProgress | null;
  events: DetectedEvent[];
  logs: string[];
  loading: boolean;
  error: string;
  setDetail: (d: TaskDetail | null) => void;
  setProgress: (p: TaskProgress | null) => void;
  addEvent: (e: DetectedEvent) => void;
  addLog: (l: string) => void;
  setLoading: (v: boolean) => void;
  setError: (s: string) => void;
  reset: () => void;
}

export const useTaskStore = create<TaskState>((set) => ({
  detail: null,
  progress: null,
  events: [],
  logs: [],
  loading: false,
  error: '',
  setDetail: (d) =>
    set({
      detail: d,
      events: d?.events ?? [],
      progress: d
        ? {
            taskId: d.id,
            status: d.status,
            percentage: d.percentage,
            stage: '',
            detectedEvents: d.events ?? [],
            logs: [],
          }
        : null,
    }),
  setProgress: (p) =>
    set((s) => ({
      progress: p,
      events: p?.detectedEvents?.length ? p.detectedEvents : s.events,
    })),
  addEvent: (e) =>
    set((s) => {
      if (s.events.some((x) => x.id === e.id)) return {};
      return { events: [...s.events, e].sort((a, b) => a.startTime - b.startTime) };
    }),
  addLog: (l) => set((s) => ({ logs: [...s.logs, l].slice(-200) })),
  setLoading: (v) => set({ loading: v }),
  setError: (s) => set({ error: s }),
  reset: () =>
    set({
      detail: null,
      progress: null,
      events: [],
      logs: [],
      loading: false,
      error: '',
    }),
}));

interface HistoryState {
  items: Task[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  statusFilter?: Task['status'];
  keyword: string;
  eventFilter?: EventType[];
  loading: boolean;
  setPage: (p: number) => void;
  setFilters: (f: Partial<{ status: Task['status']; keyword: string; events: EventType[] }>) => void;
  setList: (payload: { items: Task[]; total: number; page: number; pageSize: number; totalPages: number }) => void;
  setLoading: (v: boolean) => void;
}

export const useHistoryStore = create<HistoryState>((set) => ({
  items: [],
  total: 0,
  page: 1,
  pageSize: 10,
  totalPages: 0,
  statusFilter: undefined,
  keyword: '',
  eventFilter: undefined,
  loading: false,
  setPage: (p) => set({ page: p }),
  setFilters: (f) =>
    set((s) => ({
      statusFilter: f.status ?? s.statusFilter,
      keyword: f.keyword ?? s.keyword,
      eventFilter: f.events ?? s.eventFilter,
      page: 1,
    })),
  setList: (p) =>
    set({
      items: p.items,
      total: p.total,
      page: p.page,
      pageSize: p.pageSize,
      totalPages: p.totalPages,
    }),
  setLoading: (v) => set({ loading: v }),
}));
