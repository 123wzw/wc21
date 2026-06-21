import { db } from '../db/index.js';
import type { DetectedEvent, EventType } from '../../shared/types.js';

interface EventRow {
  id: string;
  task_id: string;
  event_type: EventType;
  start_time: number;
  end_time: number;
  confidence: number;
  description: string;
  matched_keyword?: string;
  matched_text?: string;
  thumbnail_url?: string;
}

function rowToEvent(row: EventRow): DetectedEvent {
  return {
    id: row.id,
    taskId: row.task_id,
    eventType: row.event_type,
    startTime: row.start_time,
    endTime: row.end_time,
    confidence: row.confidence,
    description: row.description,
    matchedKeyword: row.matched_keyword,
    matchedText: row.matched_text,
    thumbnailUrl: row.thumbnail_url,
  };
}

export const EventRepository = {
  create(event: DetectedEvent): DetectedEvent {
    const stmt = db.prepare(`
      INSERT INTO events (id, task_id, event_type, start_time, end_time, confidence, description, matched_keyword, matched_text, thumbnail_url)
      VALUES (@id, @taskId, @eventType, @startTime, @endTime, @confidence, @description, @matchedKeyword, @matchedText, @thumbnailUrl)
    `);
    stmt.run({
      id: event.id,
      taskId: event.taskId,
      eventType: event.eventType,
      startTime: event.startTime,
      endTime: event.endTime,
      confidence: event.confidence,
      description: event.description,
      matchedKeyword: event.matchedKeyword ?? null,
      matchedText: event.matchedText ?? null,
      thumbnailUrl: event.thumbnailUrl ?? null,
    });
    return event;
  },

  createBatch(events: DetectedEvent[]): void {
    const stmt = db.prepare(`
      INSERT INTO events (id, task_id, event_type, start_time, end_time, confidence, description, matched_keyword, matched_text, thumbnail_url)
      VALUES (@id, @taskId, @eventType, @startTime, @endTime, @confidence, @description, @matchedKeyword, @matchedText, @thumbnailUrl)
    `);
    const tx = db.transaction((evts: DetectedEvent[]) => {
      for (const e of evts) {
        stmt.run({
          id: e.id,
          taskId: e.taskId,
          eventType: e.eventType,
          startTime: e.startTime,
          endTime: e.endTime,
          confidence: e.confidence,
          description: e.description,
          matchedKeyword: e.matchedKeyword ?? null,
          matchedText: e.matchedText ?? null,
          thumbnailUrl: e.thumbnailUrl ?? null,
        });
      }
    });
    tx(events);
  },

  findByTaskId(taskId: string): DetectedEvent[] {
    const rows = db.prepare('SELECT * FROM events WHERE task_id = ? ORDER BY start_time ASC').all(taskId) as EventRow[];
    return rows.map(rowToEvent);
  },
};
