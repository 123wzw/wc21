import { NavLink, useLocation } from 'react-router-dom';
import { Film, History, Upload, Sparkles } from 'lucide-react';

const links = [
  { to: '/', label: '上传分析', icon: Upload, exact: true },
  { to: '/history', label: '任务历史', icon: History, exact: false },
];

export default function Navbar() {
  const loc = useLocation();
  return (
    <header className="sticky top-0 z-40 border-b border-white/5 bg-ink-900/70 backdrop-blur-xl">
      <div className="container flex h-16 items-center justify-between">
        <NavLink to="/" className="group flex items-center gap-3">
          <div className="relative h-10 w-10 rounded-xl bg-grad-primary p-[2px] shadow-glow">
            <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-ink-900">
              <Film className="h-5 w-5 text-white transition-transform group-hover:rotate-[-6deg]" strokeWidth={2.2} />
            </div>
            <span className="pointer-events-none absolute inset-0 rounded-xl animate-pulseSoft bg-radar" />
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-base font-bold tracking-wide heading-gradient">WatchClip AI</span>
            <span className="text-[11px] text-ink-300">多模态智能视频剪辑引擎</span>
          </div>
        </NavLink>

        <nav className="flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.035] p-1 backdrop-blur">
          {links.map(({ to, label, icon: Icon, exact }) => {
            const active = exact ? loc.pathname === to : loc.pathname.startsWith(to);
            return (
              <NavLink
                key={to}
                to={to}
                className={`relative inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm transition-all ${
                  active
                    ? 'text-white'
                    : 'text-ink-200 hover:text-white'
                }`}
              >
                {active && (
                  <span className="absolute inset-0 -z-0 rounded-full bg-grad-primary shadow-glow" />
                )}
                <Icon className="relative z-10 h-4 w-4" />
                <span className="relative z-10 font-medium">{label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <div className="chip !gap-1.5 text-success">
            <span className="dot-led text-success animate-pulseSoft" />
            模型服务在线
          </div>
          <button className="btn-ghost !py-2" type="button">
            <Sparkles className="h-4 w-4 text-accent" />
            <span>使用指南</span>
          </button>
        </div>
      </div>
    </header>
  );
}
