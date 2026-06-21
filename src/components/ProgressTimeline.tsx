import { Check, Loader2 } from 'lucide-react';
import type { TaskStatus } from '@shared/types.js';
import { TASK_STATUS_LABELS } from '@shared/types.js';

const STAGES: { key: TaskStatus; label: string; icon?: string }[] = [
  { key: 'uploading', label: '视频上传' },
  { key: 'decoding', label: '解码抽帧' },
  { key: 'analyzing', label: 'AI 多模态分析' },
  { key: 'slicing', label: '关键片段切片' },
  { key: 'compositing', label: 'BGM + 字幕合成' },
  { key: 'completed', label: '生成完成' },
];

interface Props {
  status: TaskStatus;
  percentage: number;
  stage: string;
  compact?: boolean;
}

export default function ProgressTimeline({ status, percentage, stage, compact }: Props) {
  const activeIndex = Math.max(
    0,
    STAGES.findIndex((s) => s.key === status),
  );
  const statusOrder: TaskStatus[] = ['pending', 'uploading', 'decoding', 'analyzing', 'slicing', 'compositing', 'completed', 'failed'];
  const rank = statusOrder.indexOf(status);

  return (
    <div className={`space-y-4 ${compact ? '' : 'p-5'} glass-card ${compact ? '!p-0 !border-0 !bg-transparent !shadow-none before:hidden' : 'animate-floatIn'}`}>
      <div className="flex items-end justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-ink-300">处理进度</div>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="text-4xl font-bold tabular-nums heading-gradient">{percentage}</span>
            <span className="text-xl font-semibold text-ink-200">%</span>
            <span className="text-sm text-ink-200">{TASK_STATUS_LABELS[status] ?? status}</span>
          </div>
          <div className="mt-1 text-xs text-accent/90">{stage || '正在处理中...'}</div>
        </div>
        <div className={`dot-led ${status === 'completed' ? 'text-success' : status === 'failed' ? 'text-danger' : 'text-accent animate-pulseSoft'}`} />
      </div>

      <div className="progress-track h-3">
        <div
          className="progress-fill"
          style={{ transform: `scaleX(${Math.max(0.001, percentage / 100)})` }}
        />
      </div>

      <div className="relative">
        <div className="absolute left-3 top-3 h-[calc(100%-24px)] w-px bg-gradient-to-b from-accent/60 via-violet/40 to-transparent" />
        <ol className="space-y-3">
          {STAGES.map((s, i) => {
            const sRank = statusOrder.indexOf(s.key);
            const done = sRank < rank || status === 'completed';
            const active = s.key === status && status !== 'completed' && status !== 'failed';
            return (
              <li key={s.key} className="relative flex items-start gap-3">
                <div
                  className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold transition-all ${
                    done
                      ? 'border-success/60 bg-success/15 text-success'
                      : active
                      ? 'border-accent bg-accent/20 text-accent shadow-glow'
                      : 'border-white/15 bg-white/[0.04] text-ink-300'
                  }`}
                >
                  {done ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  ) : active ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    i + 1
                  )}
                </div>
                <div className="flex-1 pb-0.5">
                  <div className={`text-sm font-medium ${done || active ? 'text-white' : 'text-ink-300'}`}>
                    {s.label}
                  </div>
                  <div className="text-xs text-ink-400">
                    {active && stage ? stage : done ? '已完成' : '等待中'}
                  </div>
                </div>
                {active && (
                  <div className="animate-pulseSoft rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
                    Running
                  </div>
                )}
                {done && <div className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">OK</div>}
              </li>
            );
          })}
          {status === 'failed' && (
            <li className="relative flex items-start gap-3 animate-floatIn">
              <div className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-danger/60 bg-danger/15 text-danger">
                !
              </div>
              <div className="flex-1">
                <div className="text-sm font-medium text-danger">处理失败</div>
                <div className="text-xs text-danger/70">可尝试点击下方「重试」按钮重新提交</div>
              </div>
            </li>
          )}
        </ol>
      </div>
    </div>
  );
}
