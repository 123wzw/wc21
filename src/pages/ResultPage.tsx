import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  Flame,
  HelpCircle,
  Link2,
  Maximize2,
  Play,
  RefreshCcw,
  Search,
  Swords,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '@/api/client';
import { EventList } from '@/components/EventList';
import { useTaskStore } from '@/store';
import {
  EVENT_TYPE_COLORS,
  EVENT_TYPE_LABELS,
  TASK_STATUS_LABELS,
  formatDuration,
  formatFileSize,
  type EventType,
} from '@shared/types.js';

const ICONS: Record<EventType, React.ComponentType<{ className?: string }>> = {
  fight: Swords,
  fire: Flame,
  gathering: Users,
  keyword: Search,
  unknown: HelpCircle,
};

export default function ResultPage() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const detail = useTaskStore((s) => s.detail);
  const setDetail = useTaskStore((s) => s.setDetail);
  const setLoading = useTaskStore((s) => s.setLoading);
  const loading = useTaskStore((s) => s.loading);
  const resetStore = useTaskStore((s) => s.reset);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [copied, setCopied] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [clipTimeBase, setClipTimeBase] = useState<number[]>([]);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!id) return;
    resetStore();
    setLoading(true);
    void (async () => {
      try {
        const d = await api.getTask(id);
        setDetail(d);
        const offsets: number[] = [];
        let t = 0;
        for (const ev of d.events) {
          offsets.push(t);
          t += ev.endTime - ev.startTime;
        }
        setClipTimeBase(offsets);
      } finally {
        setLoading(false);
      }
    })();
    document.title = `剪辑结果 · ${id?.slice(0, 8)}`;
    return () => resetStore();
  }, [id, resetStore, setDetail, setLoading]);

  const duration = detail?.duration ?? 0;
  const totalHighlightSec = useMemo(() => {
    if (!detail) return 0;
    return detail.events.reduce((sum, e) => sum + (e.endTime - e.startTime), 0);
  }, [detail]);

  const seekEvent = (idx: number) => {
    const base = clipTimeBase[idx] ?? 0;
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = base;
    v.play().catch(() => setPlaying(false));
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().then(() => setPlaying(true)).catch(() => {});
    else {
      v.pause();
      setPlaying(false);
    }
  };

  const copyUrl = () => {
    const url = `${window.location.origin}${detail?.outputUrl ?? ''}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const retry = async () => {
    if (!id) return;
    setRetrying(true);
    try {
      await api.retryTask(id);
      nav(`/task/${id}`);
    } finally {
      setRetrying(false);
    }
  };

  if (loading && !detail) {
    return (
      <div className="container py-16 text-center">
        <div className="inline-flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <div className="text-sm text-ink-200">正在加载剪辑结果...</div>
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="container py-16 text-center">
        <div className="text-danger">任务不存在或已被删除</div>
        <Link to="/history" className="btn-primary mt-6 inline-flex">返回历史记录</Link>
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
              <h2 className="truncate text-xl font-bold text-white md:text-2xl">
                {detail.fileName}
              </h2>
              <span className="chip !bg-success/15 !border-success/40 !text-success">
                {TASK_STATUS_LABELS[detail.status]}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-ink-300">
              <span>原始时长：{formatDuration(duration)}</span>
              <span>剪辑时长：{formatDuration(totalHighlightSec)}</span>
              <span>压缩比：{duration > 0 ? `${Math.round((1 - totalHighlightSec / duration) * 100)}%` : '-'}</span>
              <span>文件大小：{formatFileSize(detail.fileSize)}</span>
              {detail.searchKeywords && (
                <span className="inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 font-medium text-accent">
                  <Search className="h-3 w-3" />
                  搜索：{detail.searchKeywords}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="btn-ghost" onClick={() => retry()} disabled={retrying}>
            <RefreshCcw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} />
            重新生成
          </button>
          <button type="button" className="btn-ghost" onClick={() => copyUrl()}>
            <Link2 className="h-4 w-4" />
            {copied ? '已复制' : '复制链接'}
          </button>
          {detail.outputUrl && (
            <a className="btn-primary" href={detail.outputUrl} download>
              <Download className="h-4 w-4" />
              下载 MP4
            </a>
          )}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="glass-card overflow-hidden animate-floatIn">
            <div className="group relative aspect-video w-full overflow-hidden rounded-t-2xl bg-black">
              {detail.outputUrl ? (
                <video
                  ref={videoRef}
                  className="h-full w-full bg-black object-contain"
                  src={detail.outputUrl}
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onEnded={() => setPlaying(false)}
                  onClick={togglePlay}
                  playsInline
                  preload="metadata"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-ink-300">暂无输出视频</div>
              )}

              {!playing && detail.outputUrl && (
                <button
                  type="button"
                  className="absolute inset-0 flex items-center justify-center"
                  onClick={togglePlay}
                  aria-label="播放"
                >
                  <span className="absolute inset-0 bg-black/20 transition group-hover:bg-black/35" />
                  <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-grad-primary shadow-glow-violet transition group-hover:scale-110">
                    <Play className="h-9 w-9 translate-x-0.5 text-white" strokeWidth={2.2} fill="white" />
                  </span>
                </button>
              )}

              <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2">
                <span className="chip !bg-black/60 !border-white/10 text-white backdrop-blur">
                  <span className="dot-led h-2 w-2 text-danger animate-pulseSoft" />
                  AI 剪辑高光片段
                </span>
              </div>

              <button
                type="button"
                className="absolute right-4 top-4 rounded-lg border border-white/10 bg-black/50 p-2 text-white backdrop-blur transition hover:bg-black/70"
                onClick={() => {
                  const v = videoRef.current;
                  if (!v) return;
                  if (document.fullscreenElement) document.exitFullscreen();
                  else v.requestFullscreen?.();
                }}
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono tabular-nums text-white">
                  {formatDuration(currentTime)} / {formatDuration(totalHighlightSec)}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-ink-200 hover:text-white"
                    onClick={() => {
                      const v = videoRef.current;
                      if (!v) return;
                      v.muted = !v.muted;
                      setMuted(v.muted);
                    }}
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    声音
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-ink-200 hover:text-white"
                    onClick={togglePlay}
                  >
                    {playing ? '暂停' : '播放'}
                  </button>
                </div>
              </div>

              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                {clipTimeBase.length > 0 &&
                  detail.events.map((ev, i) => {
                    const start = clipTimeBase[i];
                    const len = ev.endTime - ev.startTime;
                    const left = totalHighlightSec > 0 ? (start / totalHighlightSec) * 100 : 0;
                    const width = totalHighlightSec > 0 ? (len / totalHighlightSec) * 100 : 0;
                    const c = EVENT_TYPE_COLORS[ev.eventType];
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        className="absolute top-0 h-full cursor-pointer border-r border-black/30 transition hover:brightness-125"
                        style={{
                          left: `${left}%`,
                          width: `${width}%`,
                          background: `linear-gradient(180deg, ${c}cc, ${c}80)`,
                          boxShadow: `inset 0 0 0 1px ${c}40`,
                        }}
                        onClick={() => seekEvent(i)}
                        title={`${EVENT_TYPE_LABELS[ev.eventType]} ${formatDuration(ev.startTime)} - ${formatDuration(ev.endTime)}`}
                      />
                    );
                  })}
                <div
                  className="pointer-events-none absolute top-0 h-full bg-white/80 mix-blend-overlay"
                  style={{
                    width: `${totalHighlightSec > 0 ? Math.min(100, (currentTime / totalHighlightSec) * 100) : 0}%`,
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] sm:grid-cols-3 md:grid-cols-6">
                {detail.events.slice(0, 6).map((ev, i) => {
                  const Icon = ICONS[ev.eventType] ?? HelpCircle;
                  const c = EVENT_TYPE_COLORS[ev.eventType];
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      className="group flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1.5 text-left transition hover:bg-white/[0.08]"
                      onClick={() => seekEvent(i)}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: c }} />
                      <span className="truncate text-ink-100 group-hover:text-white">
                        {EVENT_TYPE_LABELS[ev.eventType]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        <div className="space-y-5">
          <div className="glass-card p-5 animate-floatIn" style={{ animationDelay: '80ms' }}>
            <h3 className="text-sm font-semibold text-white">任务概览</h3>
            <dl className="mt-3 grid grid-cols-2 gap-y-3 text-sm">
              {[
                ['检测事件', `${detail.events.length} 条`],
                ['生成切片', `${detail.slices.length} 段`],
                ['压缩效率', duration > 0 ? `${Math.round((1 - totalHighlightSec / duration) * 100)}%` : '-'],
                ['处理时间', detail.completedAt
                  ? `${Math.max(1, Math.round((new Date(detail.completedAt).getTime() - new Date(detail.createdAt).getTime()) / 1000))}s`
                  : '-'],
              ].map(([k, v]) => (
                <div key={k as string} className="col-span-1">
                  <dt className="text-xs text-ink-400">{k}</dt>
                  <dd className="mt-0.5 font-semibold text-white">{v}</dd>
                </div>
              ))}
            </dl>
            <div className={`mt-5 grid gap-2 text-center text-xs ${detail.searchKeywords ? 'grid-cols-4' : 'grid-cols-3'}`}>
              {(['fight', 'fire', 'gathering', ...(detail.searchKeywords ? (['keyword'] as EventType[]) : [])] as EventType[]).map((t) => {
                const n = detail.events.filter((e) => e.eventType === t).length;
                const c = EVENT_TYPE_LABELS[t];
                const color = EVENT_TYPE_COLORS[t];
                return (
                  <div
                    key={t}
                    className="rounded-xl border border-white/10 p-3"
                    style={{ boxShadow: `inset 0 0 0 1px ${color}30` }}
                  >
                    <div className="text-[10px] uppercase tracking-wider text-ink-300">{c}</div>
                    <div className="mt-1 text-2xl font-bold tabular-nums" style={{ color }}>{n}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <EventList events={detail.events} />
        </div>
      </div>
    </div>
  );
}
