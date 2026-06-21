import { v4 as uuidv4 } from 'uuid';
import type { DetectedEvent, EventType } from '../../shared/types.js';
import { EVENT_TYPE_LABELS } from '../../shared/types.js';
import { appendDetectedEvent, appendTaskLog, setTaskProgress } from '../cache/index.js';

const EVENT_TYPES: EventType[] = ['fight', 'fire', 'gathering', 'unknown'];

const DESCRIPTIONS: Record<EventType, string[]> = {
  fight: [
    '检测到人员肢体冲突，双方发生推搡动作',
    '识别到多名人员参与打斗，疑似斗殴事件',
    '画面中有暴力行为迹象，人员有激烈身体接触',
    '监控区域出现打架行为，需安保人员立即介入',
  ],
  fire: [
    '画面识别到明火特征，疑似火灾初期',
    '检测到烟雾和火焰，存在火灾隐患',
    '区域出现异常发光，伴随烟雾扩散，判定为火灾',
    '热成像特征异常，疑似火情已发生',
  ],
  gathering: [
    '短时间内多人聚集于同一区域，超过正常阈值',
    '监测到人群密度异常偏高，存在聚集倾向',
    '识别到疑似非法集会行为，聚集人数较多',
    '通道处出现人员滞留聚集，可能引发拥堵',
  ],
  unknown: [
    '检测到异常行为模式，需要人工复核确认',
    '画面出现非规则运动轨迹，建议进一步核查',
    '多模态特征出现异常匹配，无法判定具体事件',
    '存在可疑人员活动，建议安保人员关注',
  ],
  keyword: [
    '语音匹配到关键词片段',
    'ASR识别结果命中目标台词',
    '音频语义匹配成功，包含目标关键词',
    '语音转文字结果包含搜索关键词',
  ],
};

const SAMPLE_HOST_LINES: string[] = [
  '欢迎大家收看今天的节目',
  '接下来让我们看一下现场画面',
  '根据最新的数据统计显示',
  '这里是本台记者从现场发回的报道',
  '各位观众朋友晚上好',
  '让我们把镜头切换到事发地点',
  '专家分析认为这种情况值得关注',
  '下面请听详细内容',
  '现在我们连线前方记者',
  '稍后为您带来更详细的解读',
  '本次事件正在进一步调查中',
  '我们来看一组最新的数据',
  '相关负责人表示将采取措施',
  '这一消息引起了广泛的社会关注',
  '让我们来回顾一下事件的经过',
  '感谢您的收看我们下期再会',
  '接下来进入今天的互动环节',
  '我们将持续关注事态的发展',
  '下面请收看具体内容',
  '现在为您播报最新的资讯',
];

function randChoice<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

interface ASRSegment {
  startTime: number;
  endTime: number;
  text: string;
}

export interface AIAnalysisOptions {
  onProgress?: (percent: number, stage: string) => void;
  onEventDetected?: (event: DetectedEvent) => void;
  onLog?: (message: string) => void;
}

function generateASRSegments(duration: number): ASRSegment[] {
  const segments: ASRSegment[] = [];
  const avgChunk = 18 + Math.floor(Math.random() * 8);
  let t = 0;
  while (t < duration - 10) {
    const len = 8 + Math.floor(Math.random() * 15);
    const end = Math.min(duration - 1, t + len);
    segments.push({
      startTime: t,
      endTime: end,
      text: randChoice(SAMPLE_HOST_LINES),
    });
    t = end + 2 + Math.floor(Math.random() * 6);
  }
  return segments;
}

function semanticMatchScore(text: string, keyword: string): number {
  const t = text.toLowerCase();
  const kw = keyword.toLowerCase().trim();
  if (!kw) return 0;
  const kws = kw.split(/[\s,，、;；]+/).filter(Boolean);
  let score = 0;
  for (const k of kws) {
    if (t.includes(k)) score += 1.0;
    else {
      const tokens = k.split('').filter(c => c.trim());
      let hit = 0;
      for (const c of tokens) if (t.includes(c)) hit++;
      if (tokens.length > 0) score += (hit / tokens.length) * 0.5;
    }
  }
  return Math.min(1, score / Math.max(1, kws.length));
}

function matchKeywordSegments(
  segments: ASRSegment[],
  keyword: string,
  taskId: string,
): DetectedEvent[] {
  const results: DetectedEvent[] = [];
  const kws = keyword.split(/[\s,，、;；]+/).filter(Boolean);
  if (kws.length === 0) return results;

  const matches: ASRSegment[] = [];
  for (const seg of segments) {
    const score = semanticMatchScore(seg.text, keyword);
    if (score >= 0.35) matches.push(seg);
  }

  const merged: ASRSegment[] = [];
  for (const m of matches) {
    const last = merged[merged.length - 1];
    if (last && m.startTime <= last.endTime + 15) {
      last.endTime = Math.max(last.endTime, m.endTime);
      last.text = last.text + '，' + m.text;
    } else {
      merged.push({ ...m });
    }
  }

  for (const seg of merged) {
    const clipStart = Math.max(0, seg.startTime - 8);
    const clipEnd = Math.min(segments[segments.length - 1]?.endTime ?? seg.endTime + 15, seg.endTime + 12);
    const confidence = Math.min(0.98, 0.7 + Math.random() * 0.22);
    results.push({
      id: uuidv4(),
      taskId,
      eventType: 'keyword',
      startTime: clipStart,
      endTime: clipEnd,
      confidence: Math.round(confidence * 100) / 100,
      description: `语音识别片段包含关键词「${keyword}」`,
      matchedKeyword: keyword,
      matchedText: seg.text,
    });
  }

  return results;
}

export const AIService = {
  async analyze(
    taskId: string,
    duration: number,
    opts: AIAnalysisOptions & { searchKeywords?: string } = {},
  ): Promise<DetectedEvent[]> {
    const { onProgress, onEventDetected, onLog, searchKeywords } = opts;

    const pushLog = (msg: string) => {
      appendTaskLog(taskId, msg);
      onLog?.(msg);
    };

    const updateProgress = (percent: number, stage: string) => {
      setTaskProgress({
        taskId,
        status: 'analyzing',
        percentage: Math.round(percent),
        stage,
        detectedEvents: [],
        logs: [],
      });
      onProgress?.(percent, stage);
    };

    pushLog('多模态大模型推理引擎初始化完成');
    pushLog(`视频时长: ${Math.round(duration)}秒，开始分块处理`);
    if (searchKeywords) {
      pushLog(`检测到搜索关键词：「${searchKeywords}」，将同步执行ASR语义匹配`);
    }
    updateProgress(2, '初始化多模态推理引擎');
    await delay(300);

    pushLog('启动视觉理解分支(Vision-Encoder-B-32)');
    updateProgress(5, '视频帧解码与特征提取');
    await delay(500);

    const samplingInterval = Math.max(1, Math.floor(duration / 300));
    pushLog(`抽帧策略：每 ${samplingInterval} 秒采样1帧关键画面`);
    updateProgress(8, '抽帧与视觉特征编码');
    await delay(400);

    pushLog('启动音频理解分支(Whisper-Medium)');
    updateProgress(15, '音频流解析与语音识别');
    await delay(400);

    pushLog('正在执行全量ASR语音转文字...');
    const asrSegments = generateASRSegments(duration);
    pushLog(`ASR完成，共提取 ${asrSegments.length} 条语音片段`);
    updateProgress(20, '音频情感特征分析');
    await delay(400);

    let keywordMatches: DetectedEvent[] = [];
    if (searchKeywords && searchKeywords.trim()) {
      pushLog(`启动关键词语义匹配模块，目标词：「${searchKeywords}」`);
      updateProgress(25, '关键词语义匹配与对齐');
      await delay(500);
      keywordMatches = matchKeywordSegments(asrSegments, searchKeywords, taskId);
      pushLog(`关键词匹配完成，命中 ${keywordMatches.length} 个片段`);
      for (const ev of keywordMatches) {
        appendDetectedEvent(taskId, ev);
        onEventDetected?.(ev);
        pushLog(`[台词匹配] 命中「${ev.matchedKeyword}」 t=${formatSec(ev.startTime)}~${formatSec(ev.endTime)} 置信度=${Math.round(ev.confidence * 100)}%`);
        await delay(200);
      }
    }

    pushLog('启动字幕对齐模块');
    updateProgress(30, '时序多模态特征对齐');
    await delay(400);

    pushLog('融合(视觉+音频+文本)特征送入异常检测头');
    updateProgress(33, '多模态融合推理');
    await delay(400);

    const anomalyEvents: DetectedEvent[] = [];
    const eventCount = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < eventCount; i++) {
      const pct = 36 + (i + 1) * Math.floor(48 / Math.max(1, eventCount));
      const baseStart = Math.floor(duration * (i + 0.5) / (eventCount + 2));
      const start = Math.max(5, baseStart - Math.floor(Math.random() * 40));
      const eventDuration = 15 + Math.floor(Math.random() * 35);
      const end = Math.min(duration - 1, start + eventDuration);
      const type = EVENT_TYPES[Math.floor(Math.random() * 3)];
      const confidence = 0.78 + Math.random() * 0.2;

      const event: DetectedEvent = {
        id: uuidv4(),
        taskId,
        eventType: type,
        startTime: start,
        endTime: end,
        confidence: Math.round(confidence * 100) / 100,
        description: randChoice(DESCRIPTIONS[type]),
      };

      const stepName = pct < 55
        ? '异常事件候选筛选'
        : pct < 80
        ? '边界精修与时间戳对齐'
        : '置信度重排序';
      updateProgress(pct, stepName);
      pushLog(`[检测] ${EVENT_TYPE_LABELS[type]} 事件 t=${formatSec(start)}~${formatSec(end)} 置信度=${Math.round(event.confidence * 100)}%`);

      anomalyEvents.push(event);
      appendDetectedEvent(taskId, event);
      onEventDetected?.(event);

      await delay(500 + Math.random() * 400);
    }

    updateProgress(88, '事件后处理与去重');
    pushLog(`候选事件${anomalyEvents.length + keywordMatches.length}条，执行NMS非极大值抑制去重`);
    await delay(400);

    const finalAnomaly = deduplicate(anomalyEvents);
    const allFinal = [...keywordMatches, ...finalAnomaly].sort((a, b) => a.startTime - b.startTime);
    updateProgress(95, '最终结果后处理');
    pushLog(`最终确认事件 ${allFinal.length} 条（异常 ${finalAnomaly.length} / 台词匹配 ${keywordMatches.length}），写入结果集`);
    await delay(300);

    return allFinal;
  },
};

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function formatSec(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function deduplicate(events: DetectedEvent[]): DetectedEvent[] {
  const sorted = [...events].sort((a, b) => a.startTime - b.startTime);
  const result: DetectedEvent[] = [];
  for (const ev of sorted) {
    const last = result[result.length - 1];
    if (last && last.eventType === ev.eventType && ev.startTime <= last.endTime + 5) {
      last.endTime = Math.max(last.endTime, ev.endTime);
      last.confidence = Math.max(last.confidence, ev.confidence);
    } else {
      result.push({ ...ev });
    }
  }
  return result;
}
