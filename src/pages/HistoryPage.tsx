import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  HelpCircle,
  PlayCircle,
  RefreshCcw,
  Search,
  Swords,
  Users,
  XCircle,
  Filter,
} from 'lucide-react';
import { api } from '@/api/client';
import { useHistoryStore } from '@/store';
import {
  EVENT_TYPE_COLORS,
  EVENT_TYPE_LABELS,
  TASK_STATUS_LABELS,
  formatDuration,
  formatFileSize,
  type EventType,
  type Task,
  type TaskStatus,
} from '@shared/types.js';

const STATUS_ICONS: Record<TaskStatus, React.ComponentType<{ className?: string }>> = {
  pending: Clock,
  uploading: Clock,
  decoding: Clock,
  analyzing: Clock,
  slicing: Clock,
  compositing: Clock,
  completed: CheckCircle2,
  failed: XCircle,
};

const STATUS_COLORS: Record<TaskStatus, string> = {
  pending: '#64748b',
  uploading: '#00D4FF',
  decoding: '#00D4FF',
  analyzing: '#7C3AED',
  slicing: '#F59E0B',
  compositing: '#F97316',
  completed: '#10B981',
  failed: '#EF4444',
};

const STATUS_TABS: { key?: TaskStatus; label: string }[] = [
  { label: '全部' },
  { key: 'completed', label: '已完成' },
  { key: 'analyzing', label: '处理中' },
  { key: 'failed', label: '失败' },
  { key: 'pending', label: '队列中' },
];

const EVENT_FILTERS: { key: EventType; label: string }[] = [
  { key: 'fight', label: '打架' },
  { key: 'fire', label: '火灾' },
  { key: 'gathering', label: '聚集' },
];

export default function HistoryPage() {
  const items = useHistoryStore((s) => s.items);
  const total = useHistoryStore((s) => s.total);
  const page = useHistoryStore((s) => s.page);
  const pageSize = useHistoryStore((s) => s.pageSize);
  const totalPages = useHistoryStore((s) => s.totalPages);
  const statusFilter = useHistoryStore((s) => s.statusFilter);
  const keyword = useHistoryStore((s) => s.keyword);
  const eventFilter = useHistoryStore((s) => s.eventFilter);
  const loading = useHistoryStore((s) => s.loading);
  const setList = useHistoryStore((s) => s.setList);
  const setLoading = useHistoryStore((s) => s.setLoading);
  const setFilters = useHistoryStore((s) => s.setFilters);
  const setPage = useHistoryStore((s) => s.setPage);

  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    setLoading(true);
    const controller = new AbortController();
    void (async () => {
      try {
        const r = await api.listTasks({ page, pageSize, status: statusFilter, keyword });
        if (!controller.signal.aborted) setList(r);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [page, pageSize, statusFilter, keyword, refreshTick, setList, setLoading]);

  useEffect(() => {
    document.title = '任务历史 · WatchClip AI';
  }, []);

  const filtered = useMemo(() => {
    if (!eventFilter || eventFilter.length === 0) return items;
    // Event filter is UI-only; backend doesn't support it yet. Keep items.
    return items;
  }, [items, eventFilter]);

  void EVENT_FILTERS; // will be used in UI chips below to hint about future filter

  return (
    <div className="container space-y-6 py-8 md:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 animate-floatIn">
        <div>
          <h2 className="text-2xl font-bold text-white md:text-3xl">任务历史</h2>
          <p className="mt-1 text-sm text-ink-200">
            共 <span className="font-semibold text-white">{total}</span> 条任务记录，支持状态筛选和文件名搜索
          </p>
        </div>
        <Link to="/" className="btn-primary">
          <PlayCircle className="h-4 w-4" />
          新建任务
        </Link>
      </div>

      <div className="glass-card space-y-4 p-5 animate-floatIn" style={{ animationDelay: '60ms' }}>
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_TABS.map((t) => {
            const active = (t.key ?? undefined) === statusFilter;
            return (
              <button
                key={t.label}
                type="button"
                onClick={() => setFilters({ status: t.key })}
                className={`relative rounded-full px-4 py-1.5 text-sm transition ${
                  active
                    ? 'text-white'
                    : 'text-ink-200 hover:text-white'
                }`}
              >
                {active && <span className="absolute inset-0 -z-0 rounded-full bg-grad-primary shadow-glow" />}
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
          <div className="mx-2 hidden h-6 w-px bg-white/10 sm:block" />
          <div className="flex items-center gap-1.5 text-xs text-ink-300">
            <Filter className="h-3.5 w-3.5" />
            事件类型:
          </div>
          {(['fight', 'fire', 'gathering'] as EventType[]).map((t) => {
            const active = eventFilter?.includes(t) ?? false;
            const c = EVENT_TYPE_COLORS[t];
            return (
              <button
                key={t}
                type="button"
                className={`chip transition ${active ? '!text-white' : ''}`}
                style={{
                  borderColor: active ? c : undefined,
                  background: active ? `${c}30` : undefined,
                }}
                onClick={() => {
                  const cur = eventFilter ?? [];
                  const next = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t];
                  setFilters({ events: next });
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: c, boxShadow: `0 0 8px ${c}` }}
                />
                {EVENT_TYPE_LABELS[t]}
              </button>
            );
          })}
          <div className="ml-auto flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-300" />
              <input
                className="input-base pl-9 !h-9"
                placeholder="搜索文件名..."
                defaultValue={keyword}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setFilters({ keyword: (e.target as HTMLInputElement).value.trim() });
                  }
                }}
              />
            </div>
            <button
              type="button"
              className="btn-ghost !h-9"
              onClick={() => setRefreshTick((x) => x + 1)}
            >
              <RefreshCcw className="h-4 w-4" />
              刷新
            </button>
          </div>
        </div>
      </div>

      {loading && filtered.length === 0 ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="glass-card h-56 animate-pulse border-white/5 bg-white/[0.02] before:!content-none"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card flex flex-col items-center justify-center gap-3 p-16 text-center animate-floatIn">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/[0.04]">
            <AlertTriangle className="h-7 w-7 text-ink-400" />
          </div>
          <div className="text-lg font-semibold text-white">暂无任务记录</div>
          <p className="text-sm text-ink-300">还没有分析过的视频，去上传一个吧！</p>
          <Link to="/" className="btn-primary mt-2">
            <PlayCircle className="h-4 w-4" />
            立即上传视频
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((t, i) => (
            <TaskCard key={t.id} task={t} index={i} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-4 animate-floatIn">
          <div className="text-xs text-ink-300">
            第 {page} / {totalPages} 页 · 共 {total} 条
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="btn-ghost !h-9 !w-9 !p-0"
              disabled={page <= 1}
              onClick={() => setPage(Math.max(1, page - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            {Array.from({ length: Math.min(5, totalPages) }).map((_, i) => {
              const start = Math.max(1, Math.min(page - 2, totalPages - 4));
              const n = start + i;
              if (n > totalPages) return null;
              const active = n === page;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPage(n)}
                  className={`h-9 min-w-9 rounded-lg px-3 text-sm transition ${
                    active
                      ? 'bg-grad-primary text-white shadow-glow'
                      : 'border border-white/10 bg-white/[0.03] text-ink-100 hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  {n}
                </button>
              );
            })}
            <button
              type="button"
              className="btn-ghost !h-9 !w-9 !p-0"
              disabled={page >= totalPages}
              onClick={() => setPage(Math.min(totalPages, page + 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function TaskCard({ task, index }: { task: Task; index: number }) {
  const StatusIcon = STATUS_ICONS[task.status] ?? Clock;
  const sc = STATUS_COLORS[task.status];
  const completed = task.status === 'completed';
  const failed = task.status === 'failed';
  const target = completed ? `/result/${task.id}` : `/task/${task.id}`;

  return (
    <Link
      to={target}
      className="glass-card group block overflow-hidden p-0 text-left transition hover:-translate-y-1 hover:shadow-glow animate-floatIn"
      style={{ animationDelay: `${Math.min(index, 10) * 60}ms` }}
    >
      <div className="relative aspect-video w-full overflow-hidden bg-black">
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            background: `
              radial-gradient(circle at 30% 20%, ${sc}55, transparent 55%),
              radial-gradient(circle at 80% 90%, rgba(124,58,237,0.45), transparent 55%),
              linear-gradient(135deg, rgba(0,0,0,0.5), rgba(0,0,0,0.2))`,
          }}
        >
          <div className="text-center">
            <div className="font-mono text-xs text-white/70">
              {formatDuration(task.duration)}
            </div>
            <div className="mt-2 flex items-center justify-center gap-2 text-white">
              {completed ? (
                <PlayCircle className="h-12 w-12 drop-shadow-[0_0_12px_rgba(0,212,255,0.6)] transition group-hover:scale-110" />
              ) : failed ? (
                <XCircle className="h-12 w-12 text-danger drop-shadow-[0_0_12px_rgba(239,68,68,0.6)]" />
              ) : (
                <div className="h-12 w-12 animate-spin rounded-full border-[3px] border-white/30 border-t-white" />
              )}
            </div>
          </div>
        </div>
        <div className="absolute left-3 top-3 flex items-center gap-2">
          <span
            className="chip !border-white/15 !bg-black/50 !text-white backdrop-blur"
            style={{ color: sc }}
          >
            <StatusIcon className="h-3 w-3" />
            {TASK_STATUS_LABELS[task.status]}
          </span>
        </div>
        {task.percentage > 0 && !completed && !failed && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/10">
            <div
              className="h-full bg-grad-primary"
              style={{
                width: `${task.percentage}%`,
                boxShadow: '0 0 12px rgba(0,212,255,0.6)',
              }}
            />
          </div>
        )}
      </div>

      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-white group-hover:text-accent">
              {task.fileName}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-300">
              <span>{formatFileSize(task.fileSize)}</span>
              <span>·</span>
              <span>{formatDuration(task.duration)}</span>
            </div>
          </div>
          {completed && (
            <span className="shrink-0 rounded-lg border border-success/40 bg-success/10 px-2 py-0.5 text-[10px] font-bold text-success">
              {task.percentage}%
            </span>
          )}
          {!completed && !failed && (
            <span className="shrink-0 rounded-lg border border-accent/40 bg-accent/10 px-2 py-0.5 text-[10px] font-bold tabular-nums text-accent">
              {task.percentage}%
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {(['fight', 'fire', 'gathering'] as EventType[]).map((t) => {
            const Icon = t === 'fight' ? Swords : t === 'fire' ? Flame : Users;
            const c = EVENT_TYPE_COLORS[t];
            return (
              <div
                key={t}
                className="flex items-center gap-1 rounded-md border border-white/5 bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-ink-200"
                title={EVENT_TYPE_LABELS[t]}
              >
                <Icon className="h-3 w-3" style={{ color: c }} />
                <span>
                  {t === 'fight' ? '斗' : t === 'fire' ? '火' : t === 'gathering' ? '聚' : '?'}
                </span>
              </div>
            );
          })}
          <div className="ml-auto text-[11px] text-ink-400">
            {new Date(task.createdAt).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })}{' '}
            {new Date(task.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
          </div>
        </div>
      </div>
    </Link>
  );
}


