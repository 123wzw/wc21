import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Navbar from '@/components/Navbar';
import Home from '@/pages/Home';
import TaskPage from '@/pages/TaskPage';
import ResultPage from '@/pages/ResultPage';
import HistoryPage from '@/pages/HistoryPage';

export default function App() {
  return (
    <Router>
      <div className="flex min-h-screen flex-col">
        <Navbar />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/task/:id" element={<TaskPage />} />
            <Route path="/result/:id" element={<ResultPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </main>
        <footer className="border-t border-white/5 py-6 text-center text-xs text-ink-400">
          © {new Date().getFullYear()} WatchClip AI · 多模态智能视频剪辑引擎 · Powered by React + Express + SQLite
        </footer>
      </div>
    </Router>
  );
}
