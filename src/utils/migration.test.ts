import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { DEFAULT_EXERCISES } from '../data/defaultExercises';
import { IronLogDB, ensureDatabaseInitialized } from '../db/database';
import type { V16LogItem } from '../types/fitness';
import {
  convertV16LogsToV2,
  exportV2BackupPayload,
  generateWorkoutsCsv,
  importAnyBackupJson,
  importV16LogsIntoDb,
} from './migration';

const SAMPLE_V16_LOGS: V16LogItem[] = [
  {
    id: 1001,
    date: '2026-03-01',
    exercise: '槓鈴平板臥推',
    type: 'strength',
    bodyPart: 'chest',
    weight: 60,
    reps: 10,
    sets: 1,
  },
  {
    id: 1002,
    date: '2026-03-01',
    exercise: '槓鈴平板臥推',
    type: 'strength',
    bodyPart: 'chest',
    weight: 65,
    reps: 8,
    sets: 2, // 舊版單筆多組，應展開成 2 組
  },
  {
    id: 1003,
    date: '2026-03-01',
    exercise: '我的獨門夾胸',
    type: 'strength',
    bodyPart: 'chest',
    weight: 25,
    reps: 12,
    sets: 1,
  },
  {
    id: 1004,
    date: '2026-03-03',
    exercise: '跑步機',
    type: 'cardio',
    bodyPart: null,
    duration: 30,
    distance: 4.5,
  },
  {
    id: 1005,
    date: '2026-03-03',
    exercise: '壺鈴擺盪',
    type: 'interval',
    bodyPart: null,
    weight: 16,
    workTime: 30,
    restTime: 60,
    sets: 3,
  },
];

describe('V16 migration & V2 backup roundtrip', () => {
  it('converts V16 flat logs into structured V2 workouts and expands legacy sets > 1', () => {
    const result = convertV16LogsToV2(SAMPLE_V16_LOGS, DEFAULT_EXERCISES);

    expect(result.workouts).toHaveLength(2);
    // 只有「我的獨門夾胸」不在預設動作庫中，其餘應自動匹配內建動作 ID
    expect(result.newExercises).toHaveLength(1);
    expect(result.newExercises[0].name).toBe('我的獨門夾胸');
    expect(result.newExercises[0].isCustom).toBe(true);

    const day1 = result.workouts[0];
    expect(day1.date).toBe('2026-03-01');
    expect(day1.exercises).toHaveLength(2);
    expect(day1.exercises[0].exerciseId).toBe('ex-barbell-bench-press');
    expect(day1.exercises[0].sets).toHaveLength(3); // 1 + 2 expanded
    expect(day1.exercises[0].sets[1].weightKg).toBe(65);
    expect(day1.exercises[0].sets[2].weightKg).toBe(65);

    const day2 = result.workouts[1];
    expect(day2.date).toBe('2026-03-03');
    expect(day2.exercises).toHaveLength(2);
    expect(day2.exercises[0].type).toBe('cardio');
    expect(day2.exercises[0].sets[0].durationMin).toBe(30);
    expect(day2.exercises[0].sets[0].distanceKm).toBe(4.5);
    expect(day2.exercises[1].type).toBe('interval');
    expect(day2.exercises[1].sets).toHaveLength(3);
    expect(day2.exercises[1].sets[0].workSec).toBe(30);
    expect(day2.exercises[1].sets[0].restSec).toBe(60);
  });

  it('deduplicates repeated V16 imports and supports V2 JSON & CSV export/import', async () => {
    const testDb = new IronLogDB(`test-db-${Date.now()}`);
    await ensureDatabaseInitialized(testDb);

    const firstImport = await importV16LogsIntoDb(SAMPLE_V16_LOGS, testDb);
    expect(firstImport.addedWorkouts).toBe(2);
    expect(firstImport.addedExercises).toBe(1);

    // 再次匯入相同 V16 資料應自動去重
    const secondImport = await importV16LogsIntoDb(SAMPLE_V16_LOGS, testDb);
    expect(secondImport.addedWorkouts).toBe(0);
    expect(secondImport.skippedWorkouts).toBe(2);

    // 匯出 V2 JSON 並還原至另一個乾淨資料庫
    const payload = await exportV2BackupPayload(testDb);
    const csv = generateWorkoutsCsv(payload.workouts, 'kg');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('槓鈴平板臥推');
    expect(csv).toContain('我的獨門夾胸');

    const restoreDb = new IronLogDB(`restore-db-${Date.now()}`);
    await ensureDatabaseInitialized(restoreDb);
    const restoreSummary = await importAnyBackupJson(JSON.stringify(payload), restoreDb);
    expect(restoreSummary.format).toBe('v2');
    expect(restoreSummary.addedWorkouts).toBe(2);
    expect(restoreSummary.addedExercises).toBe(1);

    await testDb.delete();
    await restoreDb.delete();
  });
});
