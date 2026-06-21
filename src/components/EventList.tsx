import { useEffect, useRef } from 'react';
import { Terminal, Flame, Users, Swords, HelpCircle, Search, MessageSquareQuote } from 'lucide-react';
import type { DetectedEvent, EventType } from '@shared/types.js';
import { EVENT_TYPE_COLORS, EVENT_TYPE_LABELS, formatDuration } from '@shared/types.js';

const ICON_MAP: Record<EventType, React.ComponentType<{ className?: string }>> = {
  fight: Swords,
  fire: Flame,
  gathering: Users,
  keyword: Search,
  unknown: HelpCircle,
};

export function TerminalLog({ logs }: { logs: string[] }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.scrollTop = ref.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div className="glass-card overflow-hidden animate-floatIn" style={{ animationDelay: '120ms' }}>
      <div className="flex items-center justify-between border-b border-white/5 bg-black/30 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-accent" />
          <span className="text-sm font-medium text-white">AI 推理日志</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-danger/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-warning/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-success/80" />
        </div>
      </div>
      <div ref={ref} className="terminal h-64 overflow-y-auto p-4 text-success/90">
        {logs.length === 0 ? (
          <div className="text-success/60">等待引擎输出日志...</div>
        ) : (
          logs.map((line, i) => (
            <div key={i} className="whitespace-pre-wrap animate-floatIn" style={{ animationDelay: `${Math.min(i, 15) * 10}ms` }}>
              <span className="opacity-60">» </span>
              <span>{line}</span>
            </div>
          ))
        )}
        <div className="inline-block h-4 w-2 animate-pulse bg-success/80 align-middle" />
      </div>
    </div>
  );
}

export function EventList({ events, compact = false }: { events: DetectedEvent[]; compact?: boolean }) {
  if (events.length === 0) {
    return (
      <div className="glass-card flex flex-col items-center justify-center gap-2 p-10 text-center animate-floatIn">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/[0.04]">
          <Flame className="h-6 w-6 text-ink-400" />
        </div>
        <div className="text-sm font-medium text-ink-200">尚未检测到事件</div>
        <div className="text-xs text-ink-400">AI 正在对画面、音频、字幕进行多模态扫描</div>
      </div>
    );
  }

  const anomaly = events.filter((e) => e.eventType !== 'keyword');
  const keywords = events.filter((e) => e.eventType === 'keyword');

  return (
    <div className={`space-y-4 ${compact ? '' : 'animate-floatIn'}`} style={{ animationDelay: '160ms' }}>
      {keywords.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <div className="text-sm font-semibold text-white">
              台词匹配结果
              <span className="ml-2 chip !bg-accent/15 !border-accent/40 !text-accent">
                {keywords.length} 条
              </span>
            </div>
            <div className="text-xs text-ink-300">基于 ASR 语音识别与语义匹配</div>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-1">
            {keywords.map((ev, idx) => {
              const Icon = ICON_MAP[ev.eventType] ?? HelpCircle;
              const color = EVENT_TYPE_COLORS[ev.eventType];
              return (
                <article
                  key={ev.id}
                  className="glass-card group flex gap-4 overflow-hidden p-4 transition hover:-translate-y-0.5 hover:shadow-glow animate-slideInRight"
                  style={{
                    animationDelay: `${idx * 80}ms`,
                    boxShadow: `inset 3px 0 0 ${color}80`,
                  }}
                >
                  <div className="relative shrink-0">
                    <div
                      className="flex h-14 w-24 items-center justify-center overflow-hidden rounded-xl border border-white/10"
                      style={{ background: `linear-gradient(135deg, ${color}35, transparent)` }}
                    >
                      {ev.thumbnailUrl ? (
                        <img src={ev.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <MessageSquareQuote className="h-7 w-7" style={{ color }} strokeWidth={1.8} />
                      )}
                    </div>
                    <span
                      className="absolute -right-1 -top-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-white shadow-lg"
                      style={{ background: color }}
                    >
                      {EVENT_TYPE_LABELS[ev.eventType]}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        {ev.matchedKeyword && (
                          <div className="inline-flex items-center gap-1 rounded-md border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[11px] font-semibold text-accent">
                            <Search className="h-3 w-3" />
                            匹配词：{ev.matchedKeyword}
                          </div>
                        )}
                        {ev.matchedText ? (
                          <p className="text-sm font-medium leading-snug text-white line-clamp-2">
                            「{ev.matchedText}」
                          </p>
                        ) : (
                          <p className="text-sm font-medium leading-snug text-white line-clamp-2">{ev.description}</p>
                        )}
                      </div>
                      <div className="shrink-0 text-right font-mono text-xs tabular-nums text-ink-200">
                        {formatDuration(ev.startTime)}
                        <span className="mx-1 text-ink-400">→</span>
                        {formatDuration(ev.endTime)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <div className="flex-1">
                        <div className="mb-1 flex items-center justify-between">
                          <span className="text-ink-300">语义匹配度</span>
                          <span className="font-semibold tabular-nums text-white">
                            {Math.round(ev.confidence * 100)}%
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.round(ev.confidence * 100)}%`,
                              background: `linear-gradient(90deg, ${color}, #fff8)`,
                              boxShadow: `0 0 12px ${color}`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {anomaly.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <div className="text-sm font-semibold text-white">
              异常事件检测
              <span className="ml-2 chip !bg-danger/15 !border-danger/40 !text-danger">
                {anomaly.length} 条
              </span>
            </div>
            <div className="text-xs text-ink-300">点击卡片可跳转时间轴</div>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-1">
            {anomaly.map((ev, idx) => {
              const Icon = ICON_MAP[ev.eventType] ?? HelpCircle;
              const color = EVENT_TYPE_COLORS[ev.eventType];
              return (
                <article
                  key={ev.id}
                  className="glass-card group flex gap-4 overflow-hidden p-4 transition hover:-translate-y-0.5 hover:shadow-glow animate-slideInRight"
                  style={{
                    animationDelay: `${idx * 80}ms`,
                    boxShadow: `inset 3px 0 0 ${color}80`,
                  }}
                >
                  <div className="relative shrink-0">
                    <div
                      className="flex h-14 w-24 items-center justify-center overflow-hidden rounded-xl border border-white/10"
                      style={{ background: `linear-gradient(135deg, ${color}35, transparent)` }}
                    >
                      {ev.thumbnailUrl ? (
                        <img src={ev.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <Icon className="h-7 w-7" style={{ color }} strokeWidth={1.8} />
                      )}
                    </div>
                    <span
                      className="absolute -right-1 -top-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-white shadow-lg"
                      style={{ background: color }}
                    >
                      {EVENT_TYPE_LABELS[ev.eventType]}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium leading-snug text-white line-clamp-2">{ev.description}</p>
                      <div className="shrink-0 text-right font-mono text-xs tabular-nums text-ink-200">
                        {formatDuration(ev.startTime)}
                        <span className="mx-1 text-ink-400">→</span>
                        {formatDuration(ev.endTime)}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <div className="flex-1">
                        <div className="mb-1 flex items-center justify-between">
                          <span className="text-ink-300">置信度</span>
                          <span className="font-semibold tabular-nums text-white">
                            {Math.round(ev.confidence * 100)}%
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.round(ev.confidence * 100)}%`,
                              background: `linear-gradient(90deg, ${color}, #fff8)`,
                              boxShadow: `0 0 12px ${color}`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
