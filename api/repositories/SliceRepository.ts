import { db } from '../db/index.js';
import type { VideoSlice } from '../../shared/types.js';

interface SliceRow {
  id: string;
  event_id: string;
  task_id: string;
  start_time: number;
  end_time: number;
  clip_url: string;
}

function rowToSlice(row: SliceRow): VideoSlice {
  return {
    id: row.id,
    eventId: row.event_id,
    taskId: row.task_id,
    startTime: row.start_time,
    endTime: row.end_time,
    clipUrl: row.clip_url,
  };
}

export const SliceRepository = {
  create(slice: VideoSlice): VideoSlice {
    const stmt = db.prepare(`
      INSERT INTO slices (id, event_id, task_id, start_time, end_time, clip_url)
      VALUES (@id, @eventId, @taskId, @startTime, @endTime, @clipUrl)
    `);
    stmt.run({
      id: slice.id,
      eventId: slice.eventId,
      taskId: slice.taskId,
      startTime: slice.startTime,
      endTime: slice.endTime,
      clipUrl: slice.clipUrl,
    });
    return slice;
  },

  createBatch(slices: VideoSlice[]): void {
    const stmt = db.prepare(`
      INSERT INTO slices (id, event_id, task_id, start_time, end_time, clip_url)
      VALUES (@id, @eventId, @taskId, @startTime, @endTime, @clipUrl)
    `);
    const tx = db.transaction((arr: VideoSlice[]) => {
      for (const s of arr) {
        stmt.run({
          id: s.id,
          eventId: s.eventId,
          taskId: s.taskId,
          startTime: s.startTime,
          endTime: s.endTime,
          clipUrl: s.clipUrl,
        });
      }
    });
    tx(slices);
  },

  findByTaskId(taskId: string): VideoSlice[] {
    const rows = db.prepare('SELECT * FROM slices WHERE task_id = ? ORDER BY start_time ASC').all(taskId) as SliceRow[];
    return rows.map(rowToSlice);
  },
};
