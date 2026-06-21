import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, RefreshCcw, Eye, XCircle, Search } from 'lucide-react';
import { api } from '@/api/client';
import { useTaskStore } from '@/store';
import { useTaskSocket } from '@/hooks/useTaskSocket';
import ProgressTimeline from '@/components/ProgressTimeline';
import { TerminalLog, EventList } from '@/components/EventList';
import { TASK_STATUS_LABELS, formatFileSize, formatDuration } from '@shared/types.js';
import type { TaskStatus } from '@shared/types.js';

export default function TaskPage() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const detail = useTaskStore((s) => s.detail);
  const progress = useTaskStore((s) => s.progress);
  const events = useTaskStore((s) => s.events);
  const logs = useTaskStore((s) => s.logs);
  const loading = useTaskStore((s) => s.loading);
  const error = useTaskStore((s) => s.error);
  const setDetail = useTaskStore((s) => s.setDetail);
  const setLoading = useTaskStore((s) => s.setLoading);
  const setError = useTaskStore((s) => s.setError);
  const resetStore = useTaskStore((s) => s.reset);
  const addLog = useTaskStore((s) => s.addLog);

  const [retrying, setRetrying] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useTaskSocket(id);

  useEffect(() => {
    if (!id) return;
    resetStore();
    setLoading(true);
    void (async () => {
      try {
        const d = await api.getTask(id);
        setDetail(d);
        if (d.outputUrl && d.status === 'completed') {
          setTimeout(() => nav(`/result/${id}`), 400);
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    })();
    document.title = `任务处理 · ${id.slice(0, 8)}`;
    return () => resetStore();
  }, [id, nav, resetStore, setDetail, setError, setLoading]);

  useEffect(() => {
    if (detail && detail.status === 'completed' && detail.outputUrl) {
      addLog('任务已完成，自动跳转到结果页...');
      const t = setTimeout(() => nav(`/result/${detail.id}`), 1200);
      return () => clearTimeout(t);
    }
  }, [detail, addLog, nav]);

  const status: TaskStatus =
    progress?.status ?? detail?.status ?? 'pending';
  const pct = progress?.percentage ?? detail?.percentage ?? 0;
  const stage = progress?.stage ?? '初始化中...';
  const showEvents = events.length > 0 ? events : detail?.events ?? [];
  const isRunning = !['completed', 'failed', 'pending'].includes(status);

  const retry = async () => {
    if (!id) return;
    setRetrying(true);
    try {
      await api.retryTask(id);
      addLog('用户发起重试，任务已重新入队');
      setTimeout(async () => {
        const d = await api.getTask(id);
        setDetail(d);
      }, 500);
    } finally {
      setRetrying(false);
    }
  };

  const cancel = async () => {
    if (!id) return;
    setCancelling(true);
    try {
      await api.cancelTask(id);
      addLog('用户取消任务');
      setTimeout(async () => {
        const d = await api.getTask(id);
        setDetail(d);
      }, 500);
    } catch {
      addLog('取消失败，任务可能已结束');
    } finally {
      setCancelling(false);
    }
  };

  if (loading && !detail) {
    return (
      <div className="container py-16 text-center">
        <div className="inline-flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <div className="text-sm text-ink-200">正在加载任务信息...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="container space-y-6 py-8 md:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3 animate-floatIn">
        <div className="flex items-center gap-3">
          <button className="btn-ghost" type="button" onClick={() => nav(-1)}>
            <ArrowLeft className="h-4 w-4" />
            返回
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-white md:text-2xl">
                {detail?.fileName ?? `任务 ${id}`}
              </h2>
              <span
                className={`chip ${
                  status === 'completed'
                    ? '!bg-success/15 !border-success/40 !text-success'
                    : status === 'failed'
                    ? '!bg-danger/15 !border-danger/40 !text-danger'
                    : '!bg-accent/15 !border-accent/40 !text-accent'
                }`}
              >
                {TASK_STATUS_LABELS[status]}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-ink-300">
              <span>任务ID：{detail?.id ?? id}</span>
              {detail && (
                <>
                  <span>大小：{formatFileSize(detail.fileSize)}</span>
                  {detail.duration > 0 && <span>时长：{formatDuration(detail.duration)}</span>}
                  <span>创建于：{new Date(detail.createdAt).toLocaleString('zh-CN')}</span>
                  {detail.searchKeywords && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 font-medium text-accent">
                      <Search className="h-3 w-3" />
                      搜索：{detail.searchKeywords}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isRunning && (
            <button
              type="button"
              className="btn-ghost !text-danger !border-danger/40 hover:!bg-danger/10"
              onClick={() => cancel()}
              disabled={cancelling}
            >
              <XCircle className={`h-4 w-4 ${cancelling ? 'animate-pulse' : ''}`} />
              取消任务
            </button>
          )}
          {status === 'failed' && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => retry()}
              disabled={retrying}
            >
              <RefreshCcw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} />
              重试任务
            </button>
          )}
          {status === 'completed' && detail?.outputUrl && (
            <Link to={`/result/${id}`} className="btn-primary">
              <Eye className="h-4 w-4" />
              查看结果
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger/90 animate-floatIn">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <div className="space-y-5">
          <ProgressTimeline status={status} percentage={pct} stage={stage} />
          <TerminalLog logs={logs} />
        </div>
        <div className="space-y-5">
          <EventList events={showEvents} />
        </div>
      </div>
    </div>
  );
}
