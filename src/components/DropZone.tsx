import { useCallback, useRef, useState } from 'react';
import { Upload, FileVideo, AlertTriangle, CheckCircle2, Loader2, Search, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useUploadStore } from '@/store';
import { api, computeFileMD5 } from '@/api/client';
import { formatFileSize } from '@shared/types.js';

export default function DropZone() {
  const nav = useNavigate();
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const file = useUploadStore((s) => s.file);
  const uploadStatus = useUploadStore((s) => s.uploadStatus);
  const uploadProgress = useUploadStore((s) => s.uploadProgress);
  const uploadSpeed = useUploadStore((s) => s.uploadSpeed);
  const error = useUploadStore((s) => s.error);
  const existingTaskId = useUploadStore((s) => s.existingTaskId);
  const searchKeywords = useUploadStore((s) => s.searchKeywords);
  const setFile = useUploadStore((s) => s.setFile);
  const setHash = useUploadStore((s) => s.setHash);
  const setInitResult = useUploadStore((s) => s.setInitResult);
  const setUploadStatus = useUploadStore((s) => s.setUploadStatus);
  const setUploadProgress = useUploadStore((s) => s.setUploadProgress);
  const markChunkUploaded = useUploadStore((s) => s.markChunkUploaded);
  const setTaskId = useUploadStore((s) => s.setTaskId);
  const setSearchKeywords = useUploadStore((s) => s.setSearchKeywords);
  const reset = useUploadStore((s) => s.reset);
  const shouldUpload = useUploadStore((s) => s.shouldUpload);
  const chunkSize = useUploadStore((s) => s.chunkSize);
  const fileHash = useUploadStore((s) => s.fileHash);

  const handleFiles = useCallback(
    async (fl: FileList | null) => {
      if (!fl || fl.length === 0) return;
      const f = fl[0];
      if (!f.type.startsWith('video/')) {
        setUploadStatus('error', '请选择视频文件（mp4/mov/avi/mkv 等）');
        return;
      }
      if (f.size < 1024 * 64) {
        setUploadStatus('error', '视频文件过小，请上传有效监控视频');
        return;
      }
      reset();
      setFile(f);
      setUploadStatus('hashing');

      try {
        const hash = await computeFileMD5(f, (p) => {
          setUploadProgress(p * 0.05);
        });
        setHash(hash);

        const chunkCount = Math.ceil(f.size / chunkSize);
        const init = await api.uploadInit({
          fileName: f.name,
          fileSize: f.size,
          fileHash: hash,
          chunkCount,
          mimeType: f.type,
          searchKeywords: searchKeywords.trim() || undefined,
        });
        setInitResult({
          uploadId: init.uploadId,
          existingTaskId: init.existingTaskId,
          shouldUpload: init.shouldUpload,
          chunkSize: init.chunkSize,
        });

        if (!init.shouldUpload && init.existingTaskId) {
          setUploadStatus('done', '命中缓存，已定位到历史任务');
          setTimeout(() => nav(`/task/${init.existingTaskId}`), 600);
          return;
        }
        setUploadStatus('ready');
      } catch (e) {
        setUploadStatus('error', (e as Error).message);
      }
    },
    [chunkSize, nav, reset, searchKeywords, setFile, setHash, setInitResult, setTaskId, setUploadProgress, setUploadStatus],
  );

  const startUpload = useCallback(async () => {
    if (!file || !fileHash) return;
    setUploadStatus('uploading');
    const uploadId = useUploadStore.getState().uploadId;
    const cs = useUploadStore.getState().chunkSize;
    const total = Math.ceil(file.size / cs);
    const uploaded = useUploadStore.getState().uploadedChunks;

    let bytesSent = 0;
    let lastT = performance.now();
    let lastBytes = 0;

    const concurrency = 3;
    const queue: number[] = [];
    for (let i = 0; i < total; i++) if (!uploaded.includes(i)) queue.push(i);

    const sendOne = async (idx: number): Promise<void> => {
      const start = idx * cs;
      const end = Math.min(start + cs, file.size);
      const blob = file.slice(start, end);
      const buf = await blob.arrayBuffer();
      const spark = (await import('spark-md5')).default.ArrayBuffer;
      const hash = spark.hash(buf);
      const fd = new FormData();
      fd.append('uploadId', uploadId);
      fd.append('chunkIndex', String(idx));
      fd.append('chunkHash', hash);
      fd.append('file', blob, `${idx}.chunk`);
      const r = await api.uploadChunk(fd);
      markChunkUploaded(r.chunkIndex);
      bytesSent += end - start;
      const now = performance.now();
      if (now - lastT > 400) {
        const speed = ((bytesSent - lastBytes) * 1000) / Math.max(1, now - lastT);
        lastT = now;
        lastBytes = bytesSent;
        const pct = 5 + Math.round((bytesSent / file.size) * 85);
        setUploadProgress(pct, speed);
      } else {
        const pct = 5 + Math.round((bytesSent / file.size) * 85);
        setUploadProgress(pct);
      }
    };

    try {
      const workers: Promise<void>[] = [];
      const running = new Set<Promise<void>>();
      for (const idx of queue) {
        const task = sendOne(idx).finally(() => running.delete(task));
        workers.push(task);
        running.add(task);
        if (running.size >= concurrency) {
          await Promise.race(running);
        }
      }
      await Promise.all(workers);
      setUploadProgress(92);
      const done = await api.uploadComplete(uploadId);
      setTaskId(done.taskId);
      setUploadProgress(100);
      setUploadStatus('done');
      setTimeout(() => nav(`/task/${done.taskId}`), 500);
    } catch (e) {
      setUploadStatus('error', (e as Error).message);
    }
    void shouldUpload;
  }, [file, fileHash, markChunkUploaded, nav, setTaskId, setUploadProgress, setUploadStatus, shouldUpload]);

  const onDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    if (e.type === 'dragleave') setDragActive(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="space-y-5 animate-floatIn">
      <div
        className={`relative cursor-pointer overflow-hidden rounded-3xl border-2 border-dashed transition-all duration-300 ${
          dragActive
            ? 'border-accent/80 bg-grad-primary-soft shadow-glow'
            : 'border-white/15 hover:border-white/30 hover:bg-white/[0.03]'
        }`}
        onDragEnter={onDrag}
        onDragLeave={onDrag}
        onDragOver={onDrag}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
      >
        {dragActive && (
          <>
            <div className="pointer-events-none absolute inset-0 animate-pulseSoft bg-radar" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full animate-radar border border-accent/60" />
          </>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />

        <div className="relative flex flex-col items-center justify-center gap-5 px-6 py-16 md:py-24">
          <div className="relative">
            <div className="absolute inset-0 -z-10 animate-pulseSoft rounded-full bg-grad-primary blur-2xl opacity-60" />
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-grad-primary shadow-glow-violet">
              {uploadStatus === 'hashing' ? (
                <Loader2 className="h-10 w-10 animate-spin text-white" />
              ) : (
                <Upload className="h-10 w-10 text-white" strokeWidth={2} />
              )}
            </div>
          </div>
          <div className="space-y-2 text-center">
            <h3 className="text-xl font-semibold text-white md:text-2xl">
              {file ? file.name : '拖拽超长监控视频到此处'}
            </h3>
            <p className="text-sm text-ink-200">
              {file
                ? `${formatFileSize(file.size)} · ${file.type || 'video/mp4'}`
                : '或点击选择文件 · 支持 mp4 / mov / mkv / avi · 分片断点续传 · MD5 去重防扣费'}
            </p>
          </div>
          {!file && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2 text-xs">
              <span className="chip">
                <FileVideo className="h-3 w-3 text-accent" /> 最长支持 10 小时
              </span>
              <span className="chip">
                <AlertTriangle className="h-3 w-3 text-warning" /> 异常事件自动识别
              </span>
              <span className="chip">
                <CheckCircle2 className="h-3 w-3 text-success" /> 多模态大模型分析
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="glass-card p-4 animate-floatIn" style={{ animationDelay: '30ms' }}>
        <label className="flex items-center gap-2 pb-2 text-xs font-semibold uppercase tracking-wider text-ink-100">
          <Search className="h-3.5 w-3.5 text-accent" />
          关键词台词搜索 <span className="font-normal normal-case tracking-normal text-ink-300">（可选，匹配主持人说的特定台词）</span>
        </label>
        <div className="relative">
          <Sparkles className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-accent/60" />
          <input
            type="text"
            className="input-base pl-9"
            placeholder="例如：紧急通知、现场画面、各位观众、火灾险情…多个关键词用逗号分隔"
            value={searchKeywords}
            onChange={(e) => setSearchKeywords(e.target.value)}
            disabled={uploadStatus === 'uploading' || uploadStatus === 'hashing' || uploadStatus === 'done'}
          />
        </div>
        {searchKeywords && (
          <p className="mt-2 flex flex-wrap gap-1.5 text-xs text-ink-200">
            <span>已识别搜索词：</span>
            {searchKeywords.split(/[\s,，、;；]+/).filter(Boolean).map((kw, i) => (
              <span key={i} className="inline-flex items-center rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[11px] text-accent">
                #{kw}
              </span>
            ))}
          </p>
        )}
      </div>

      {(uploadStatus !== 'idle' || error) && (
        <div className="glass-card p-5 animate-floatIn" style={{ animationDelay: '60ms' }}>
          <div className="flex items-center justify-between gap-3 pb-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-grad-primary-soft text-accent">
                <FileVideo className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-white">
                  {file?.name ?? '准备文件...'}
                </div>
                <div className="text-xs text-ink-300">
                  {uploadStatus === 'hashing' && '正在计算文件指纹...'}
                  {uploadStatus === 'ready' && '就绪，等待开始上传'}
                  {uploadStatus === 'uploading' &&
                    `上传中 ${formatFileSize(uploadSpeed)}/s，请勿关闭页面`}
                  {uploadStatus === 'done' && (existingTaskId ? '命中缓存' : '上传完成，启动AI分析...')}
                  {uploadStatus === 'error' && '处理失败'}
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-lg font-bold tabular-nums text-white">
                {Math.round(uploadProgress)}
                <span className="text-sm text-ink-200">%</span>
              </div>
              <div className="text-xs text-ink-300">{formatFileSize(file?.size ?? 0)}</div>
            </div>
          </div>

          <div className="progress-track h-2.5">
            <div
              className="progress-fill"
              style={{ transform: `scaleX(${Math.max(0.001, uploadProgress / 100)})` }}
            />
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <div className="min-h-5 text-xs">
              {error ? (
                <span className="text-danger">{error}</span>
              ) : existingTaskId ? (
                <span className="text-accent">发现相同视频历史任务，正在跳转...</span>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-ghost"
                disabled={uploadStatus === 'uploading' || uploadStatus === 'hashing'}
                onClick={() => reset()}
              >
                重置
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={
                  uploadStatus === 'uploading' ||
                  uploadStatus === 'hashing' ||
                  uploadStatus === 'done' ||
                  uploadStatus !== 'ready'
                }
                onClick={startUpload}
              >
                {uploadStatus === 'uploading' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                <span>
                  {uploadStatus === 'hashing'
                    ? '校验中...'
                    : uploadStatus === 'uploading'
                    ? '上传中...'
                    : uploadStatus === 'ready'
                    ? '开始上传并分析'
                    : uploadStatus === 'done'
                    ? '跳转分析页'
                    : '等待'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
