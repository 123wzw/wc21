import { useEffect } from 'react';
import { AlertTriangle, Brain, Scissors, Video } from 'lucide-react';
import DropZone from '@/components/DropZone';

const capabilities = [
  {
    title: '多模态理解',
    desc: '视觉+音频+字幕三路特征融合，大模型整体语义理解',
    icon: Brain,
    tint: 'from-accent/40 to-violet/40',
  },
  {
    title: '异常事件检测',
    desc: '打架斗殴、火灾险情、异常聚集，精准时间戳定位',
    icon: AlertTriangle,
    tint: 'from-danger/40 to-warning/40',
  },
  {
    title: '智能切片合成',
    desc: '自动抽取关键片段，叠加 BGM 与烧录字幕合成短视频',
    icon: Scissors,
    tint: 'from-warning/40 to-success/40',
  },
  {
    title: '去重防重复扣费',
    desc: '视频指纹 MD5 + 任务缓存，相同视频免重复推理',
    icon: Video,
    tint: 'from-success/40 to-accent/40',
  },
];

export default function Home() {
  useEffect(() => {
    document.title = 'WatchClip AI · 智能视频剪辑引擎';
  }, []);

  return (
    <div className="container py-10 md:py-14">
      <section className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-8">
          <div className="space-y-4 animate-floatIn">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-ink-100">
              <span className="dot-led h-2 w-2 text-success animate-pulseSoft" />
              v1.0 · 多模态大模型已接入 · 实时推理进度推送
            </div>
            <h1 className="text-3xl font-black leading-tight tracking-tight text-white md:text-5xl">
              <span className="heading-gradient">超长监控视频</span>
              <br />
              一键智能剪辑与异常洞察
            </h1>
            <p className="max-w-2xl text-base text-ink-200 md:text-lg">
              上传数十小时的监控原始视频，我们的 AI 引擎会自动完成画面/音频/字幕三路多模态理解，
              定位打架斗殴、火灾险情、异常聚集等关键片段，并合成带背景音乐与字幕的短视频摘要。
            </p>
          </div>

          <DropZone />

          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {capabilities.map((c, i) => {
              const Icon = c.icon;
              return (
                <div
                  key={c.title}
                  className="glass-card group p-4 animate-floatIn transition hover:-translate-y-1"
                  style={{ animationDelay: `${80 + i * 70}ms` }}
                >
                  <div
                    className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${c.tint} shadow-md transition group-hover:scale-105`}
                  >
                    <Icon className="h-5 w-5 text-white" strokeWidth={2} />
                  </div>
                  <div className="text-sm font-semibold text-white">{c.title}</div>
                  <p className="mt-1 text-xs leading-relaxed text-ink-200">{c.desc}</p>
                </div>
              );
            })}
          </section>
        </div>

        <aside className="space-y-4">
          <div className="glass-card p-5 animate-floatIn" style={{ animationDelay: '120ms' }}>
            <h3 className="text-sm font-semibold text-white">支持的事件类型</h3>
            <p className="mt-1 text-xs text-ink-300">模型可自动识别以下三类重点异常</p>
            <ul className="mt-4 space-y-3">
              {[
                { label: '打架斗殴', c: '#EF4444', desc: '肢体冲突、推搡、多人打斗' },
                { label: '火灾险情', c: '#F97316', desc: '明火、烟雾、异常热成像' },
                { label: '异常聚集', c: '#F59E0B', desc: '人群密度超阈值、非法集会' },
                { label: '台词匹配', c: '#06B6D4', desc: 'ASR语音识别 + 关键词语义搜索' },
              ].map((it) => (
                <li key={it.label} className="flex items-start gap-3">
                  <span
                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                    style={{ background: it.c, boxShadow: `0 0 10px ${it.c}` }}
                  />
                  <div>
                    <div className="text-sm font-medium text-white">{it.label}</div>
                    <div className="text-xs text-ink-300">{it.desc}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="glass-card overflow-hidden animate-floatIn" style={{ animationDelay: '180ms' }}>
            <div className="border-b border-white/5 bg-grad-primary-soft px-5 py-3">
              <div className="text-xs uppercase tracking-widest text-white/80">Pipeline</div>
              <div className="text-sm font-semibold text-white">AI 处理流水线</div>
            </div>
            <ol className="space-y-0 px-5 py-4 text-xs">
              {['上传校验 & MD5 去重', '视频解码 & 抽帧/提音频', '多模态大模型推理', '异常事件 & 时间戳提取', '切片 + BGM + 字幕合成'].map(
                (step, i, arr) => (
                  <li key={step} className="flex items-start gap-3 py-1.5">
                    <span className="relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-grad-primary text-[10px] font-bold text-white shadow-glow">
                      {i + 1}
                    </span>
                    <span className="pt-0.5 text-ink-100">{step}</span>
                    {i < arr.length - 1 && (
                      <span className="absolute left-8 ml-[22px] mt-5 h-5 w-px bg-gradient-to-b from-accent/50 to-transparent" />
                    )}
                  </li>
                ),
              )}
            </ol>
          </div>
        </aside>
      </section>
    </div>
  );
}
