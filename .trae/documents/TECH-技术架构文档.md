## 1. 架构设计

```mermaid
graph TB
    subgraph "前端层 (Frontend)"
        FE["React 18 + Vite SPA"]
        FE --> ROUTER["React Router 路由"]
        FE --> UI["Tailwind CSS + 自定义组件库"]
        FE --> WS["WebSocket 客户端"]
        FE --> UPLOADER["分片上传组件"]
    end

    subgraph "后端服务层 (Backend)"
        API["Express.js REST API"]
        WS_SERVER["Socket.IO 服务端"]
        QUEUE["BullMQ 任务队列"]
        WORKER["任务工作进程"]
        API --> AUTH["鉴权中间件"]
        API --> UPLOAD["上传控制器(分片合并)"]
        API --> TASK["任务控制器(CRUD)"]
        QUEUE --> WORKER
    end

    subgraph "AI处理层 (AI Pipeline)"
        DECODER["FFmpeg 视频解码模块"]
        MULTIMODAL["多模态理解模块(模拟)"]
        DETECTOR["异常事件检测器"]
        SLICER["视频切片引擎"]
        COMPOSER["合成引擎(BGM+字幕)"]
        DECODER --> MULTIMODAL
        MULTIMODAL --> DETECTOR
        DETECTOR --> SLICER
        SLICER --> COMPOSER
    end

    subgraph "数据层 (Data Layer)"
        DB["SQLite3 数据库"]
        CACHE["Redis/Memory 缓存"]
        STORAGE["本地文件存储"]
        DB --> MODELS["任务/事件/切片 ORM"]
        CACHE --> HASH["视频哈希去重"]
        CACHE --> PROGRESS["任务进度缓存"]
        STORAGE --> RAW["原始视频存储"]
        STORAGE --> OUTPUT["输出视频存储"]
    end

    FE --> API
    FE --> WS_SERVER
    WS_SERVER --> WORKER
    API --> QUEUE
    API --> CACHE
    WORKER --> DB
    WORKER --> CACHE
    WORKER --> STORAGE
    WORKER --> DECODER
```

## 2. 技术描述

- **前端技术栈**：React@18.2.0 + React Router@6 + Tailwind CSS@3.4 + Vite@5
- **状态管理**：React Context + useReducer（轻量级场景），WebSocket事件驱动更新
- **初始化工具**：Vite 脚手架 (react-ts 模板)
- **后端技术栈**：Node.js@20 + Express@4.18 + Socket.IO@4.7 + BullMQ@5
- **视频处理**：fluent-ffmpeg + FFmpeg 二进制
- **数据库**：SQLite3 + better-sqlite3（同步API，高性能，无需额外服务）
- **缓存层**：Node.js 内存 Map（开发环境），可无缝切换至 ioredis
- **任务队列**：BullMQ（基于 Redis 的分布式队列，支持重试、优先级、延迟）
- **文件上传**：multiparty（支持GB级大文件分片上传与断点续传）
- **文件校验**：MD5 文件哈希计算（spark-md5 浏览器端，crypto 服务端）

## 3. 路由定义

| 路由路径 | 页面组件 | 用途说明 |
|----------|----------|----------|
| / | 首页/上传页 | 视频上传入口，拖拽选择，去重检测 |
| /task/:id | 任务处理页 | 实时进度展示，AI分析日志，阶段状态 |
| /result/:id | 结果展示页 | 剪辑视频播放，事件时间轴，详情卡，导出 |
| /history | 任务历史页 | 任务列表，筛选搜索，状态管理，详情跳转 |
| /api/upload/init | - | POST 初始化分片上传，返回uploadId |
| /api/upload/chunk | - | POST 上传单个分片，按序合并 |
| /api/upload/complete | - | POST 完成上传，触发任务入队 |
| /api/tasks | - | GET 查询任务列表（分页+筛选） |
| /api/tasks/:id | - | GET 查询单个任务详情+事件切片数据 |
| /api/tasks/:id/retry | - | POST 重新发起失败任务 |
| /api/videos/:filename | - | GET 静态视频文件流式输出 |

## 4. API 定义（TypeScript 类型）

```typescript
// ==== 请求类型 ====
interface UploadInitRequest {
  fileName: string;
  fileSize: number;
  fileHash: string;  // 前端计算的完整MD5
  chunkCount: number;
  mimeType: string;
}

interface UploadChunkRequest {
  uploadId: string;
  chunkIndex: number;
  chunkHash: string;
  file: File;
}

interface UploadCompleteRequest {
  uploadId: string;
}

interface TaskListQuery {
  page: number;
  pageSize: number;
  status?: TaskStatus;
  keyword?: string;
  eventTypes?: EventType[];
}

// ==== 响应类型 ====
interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
  timestamp: number;
}

interface UploadInitResponse {
  uploadId: string;
  shouldUpload: boolean;  // false表示命中去重缓存
  existingTaskId?: string;
  chunkSize: number;
}

interface UploadChunkResponse {
  received: boolean;
  chunkIndex: number;
  uploadedChunks: number[];  // 支持断点续传
}

interface UploadCompleteResponse {
  taskId: string;
  status: TaskStatus;
}

type TaskStatus = 
  | 'pending'      // 队列中等待
  | 'uploading'    // 上传中
  | 'decoding'     // 解码抽帧
  | 'analyzing'    // AI分析中
  | 'slicing'      // 切片处理中
  | 'compositing'  // 合成渲染中
  | 'completed'    // 处理完成
  | 'failed';      // 处理失败

type EventType = 'fight' | 'fire' | 'gathering' | 'unknown';

interface TaskProgress {
  taskId: string;
  status: TaskStatus;
  percentage: number;          // 0-100 总进度
  stage: string;               // 当前阶段描述
  detectedEvents: DetectedEvent[];  // 已检测到的事件(流式推送)
  logs: string[];              // 最近10条日志
}

interface DetectedEvent {
  id: string;
  taskId: string;
  eventType: EventType;
  startTime: number;   // 秒
  endTime: number;     // 秒
  confidence: number;  // 0-1
  description: string;
  thumbnailUrl?: string;
}

interface TaskDetail {
  id: string;
  fileName: string;
  fileSize: number;
  fileHash: string;
  duration: number;    // 总时长秒
  status: TaskStatus;
  percentage: number;
  createdAt: string;
  completedAt?: string;
  outputVideoUrl?: string;
  events: DetectedEvent[];
  slices: VideoSlice[];
}

interface VideoSlice {
  id: string;
  eventId: string;
  startTime: number;
  endTime: number;
  clipUrl: string;
}
```

## 5. 服务端内部架构图

```mermaid
graph LR
    subgraph "Controller 控制层"
        C1["UploadController 上传控制器"]
        C2["TaskController 任务控制器"]
        C3["VideoController 视频流控制器"]
    end

    subgraph "Service 服务层"
        S1["UploadService 分片合并+去重"]
        S2["TaskService 任务生命周期管理"]
        S3["VideoService FFmpeg编解码"]
        S4["AIService 多模态分析引擎"]
        S5["ComposeService BGM+字幕合成"]
        S6["NotifyService WebSocket推送"]
    end

    subgraph "Repository 数据层"
        R1["TaskRepository 任务DAO"]
        R2["EventRepository 事件DAO"]
        R3["SliceRepository 切片DAO"]
    end

    subgraph "Infrastructure 基础设施"
        INF1["SQLite DB 连接池"]
        INF2["MemoryCache 缓存管理器"]
        INF3["BullMQ Queue 任务队列"]
        INF4["FileStorage 文件存储"]
        INF5["FFmpeg 进程管理器"]
    end

    C1 --> S1
    C2 --> S2
    C3 --> S3
    S1 --> S2
    S2 --> S3
    S2 --> S4
    S2 --> S5
    S2 --> S6
    S1 --> R1
    S2 --> R1
    S2 --> R2
    S2 --> R3
    S3 --> INF5
    S4 --> INF2
    S5 --> INF5
    S6 --> INF3
    R1 --> INF1
    R2 --> INF1
    R3 --> INF1
```

## 6. 数据模型

### 6.1 ER 关系图

```mermaid
erDiagram
    TASK ||--o{ EVENT : contains
    EVENT ||--o{ SLICE : produces
    TASK {
        string id PK "任务ID"
        string file_name "原始文件名"
        integer file_size "文件大小字节"
        string file_hash UK "MD5哈希(去重)"
        integer duration "总时长秒"
        string status "状态枚举"
        integer percentage "进度0-100"
        string output_url "输出MP4路径"
        datetime created_at "创建时间"
        datetime updated_at "更新时间"
        datetime completed_at "完成时间"
        text error_message "失败日志"
    }
    EVENT {
        string id PK "事件ID"
        string task_id FK "任务ID"
        string event_type "fight/fire/gathering"
        integer start_time "开始时间秒"
        integer end_time "结束时间秒"
        real confidence "置信度0-1"
        string description "事件描述"
        string thumbnail_url "缩略图路径"
    }
    SLICE {
        string id PK "切片ID"
        string event_id FK "事件ID"
        string task_id FK "任务ID(冗余)"
        integer start_time "开始秒"
        integer end_time "结束秒"
        string clip_url "独立切片URL"
    }
    UPLOAD_SESSION {
        string id PK "上传会话ID"
        string file_hash UK "文件哈希"
        string file_name "文件名"
        integer total_chunks "总分片数"
        integer uploaded_chunks "已上传分片"
        string temp_dir "临时目录"
        datetime created_at "创建时间"
        datetime expired_at "过期时间"
    }
```

### 6.2 DDL 语句（SQLite 方言）

```sql
-- 任务表
CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    file_name TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    file_hash TEXT NOT NULL UNIQUE,
    duration INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    percentage INTEGER NOT NULL DEFAULT 0,
    output_url TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME,
    error_message TEXT
);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_created_at ON tasks(created_at);

-- 事件表
CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    start_time INTEGER NOT NULL,
    end_time INTEGER NOT NULL,
    confidence REAL NOT NULL DEFAULT 0.0,
    description TEXT,
    thumbnail_url TEXT,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_events_task_id ON events(task_id);
CREATE INDEX IF NOT EXISTS idx_events_type ON events(event_type);

-- 切片表
CREATE TABLE IF NOT EXISTS slices (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    start_time INTEGER NOT NULL,
    end_time INTEGER NOT NULL,
    clip_url TEXT NOT NULL,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_slices_task_id ON slices(task_id);

-- 上传会话表（支持断点续传）
CREATE TABLE IF NOT EXISTS upload_sessions (
    id TEXT PRIMARY KEY,
    file_hash TEXT NOT NULL UNIQUE,
    file_name TEXT NOT NULL,
    total_chunks INTEGER NOT NULL DEFAULT 0,
    uploaded_chunks TEXT NOT NULL DEFAULT '[]',
    temp_dir TEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expired_at DATETIME NOT NULL
);
```
