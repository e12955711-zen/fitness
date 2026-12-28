import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { DEFAULT_EXERCISES } from '../data/defaultExercises';
import { IronLogDB, ensureDatabaseInitialized, mergeExercisesInDb } from '../db/database';
import type { V16LogItem } from '../types/fitness';
import { detectMergeableDuplicates } from './exerciseAliases';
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

  it('auto-maps V16 aliases to built-in exercises without cross-body-part collisions', () => {
    const aliasLogs: V16LogItem[] = [
      { id: 1, date: '2026-11-16', exercise: '深蹲', type: 'strength', bodyPart: 'legs', weight: 105, reps: 4, sets: 1 },
      { id: 2, date: '2026-11-16', exercise: '後腳抬高分腿蹲', type: 'strength', bodyPart: 'legs', weight: 40, reps: 8, sets: 1 },
      { id: 3, date: '2026-11-16', exercise: '羅馬尼亞硬舉', type: 'strength', bodyPart: 'legs', weight: 85, reps: 8, sets: 1 },
      { id: 4, date: '2026-11-16', exercise: '槓鈴臥推', type: 'strength', bodyPart: 'chest', weight: 62, reps: 6, sets: 1 },
      { id: 5, date: '2026-11-16', exercise: '二頭彎矩', type: 'strength', bodyPart: 'other', weight: 7.5, reps: 10, sets: 1 },
      { id: 6, date: '2026-11-16', exercise: '啞鈴飛鳥', type: 'strength', bodyPart: 'shoulders', weight: 5, reps: 13, sets: 1 },
      { id: 7, date: '2026-11-16', exercise: '啞鈴飛鳥', type: 'strength', bodyPart: 'chest', weight: 10, reps: 12, sets: 1 },
      { id: 8, date: '2026-11-16', exercise: '坡度走', type: 'cardio', bodyPart: null, duration: 40 },
    ];

    const res = convertV16LogsToV2(aliasLogs, DEFAULT_EXERCISES);
    const ids = res.workouts[0].exercises.map((e) => e.exerciseId);

    expect(ids).toContain('ex-barbell-squat');
    expect(ids).toContain('ex-bulgarian-split-squat');
    expect(ids).toContain('ex-romanian-deadlift');
    expect(ids).toContain('ex-barbell-bench-press');
    expect(ids).toContain('ex-db-bicep-curl');
    expect(ids).toContain('ex-incline-walk');
    // 肩部「啞鈴飛鳥」應自動對齊內建肩部 ex-dumbbell-fly
    expect(ids).toContain('ex-dumbbell-fly');
    // 胸部「啞鈴飛鳥」不得誤併入肩部 ex-dumbbell-fly
    expect(res.newExercises).toHaveLength(1);
    expect(res.newExercises[0].name).toBe('啞鈴飛鳥');
    expect(res.newExercises[0].bodyPart).toBe('chest');
  });

  it('migrates legacy built-in ex-dumbbell-fly from chest to shoulders in existing databases', async () => {
    const testDb = new IronLogDB(`fly-migrate-db-${Date.now()}`);
    await testDb.settings.put({
      key: 'app_settings',
      theme: 'dark',
      weightUnit: 'kg',
      weeklyGoalDays: 3,
      defaultRestSeconds: 90,
      restSoundEnabled: true,
      restVibrateEnabled: true,
      v16Migrated: false,
      seededDefaults: true,
    });
    await testDb.exercises.put({
      id: 'ex-dumbbell-fly',
      name: '啞鈴飛鳥',
      type: 'strength',
      bodyPart: 'chest',
      equipment: 'dumbbell',
      defaultRestSeconds: 60,
      isCustom: false,
    });
    await testDb.workouts.put({
      id: 'wk-fly-1',
      date: '2026-12-20',
      name: '肩訓練',
      startedAt: 1000,
      exercises: [
        {
          id: 'we-fly-1',
          exerciseId: 'ex-dumbbell-fly',
          exerciseName: '啞鈴飛鳥',
          type: 'strength',
          bodyPart: 'chest',
          sets: [{ id: 's1', tag: 'normal', weightKg: 7.125, reps: 12, completed: true }],
        },
      ],
    });

    await ensureDatabaseInitialized(testDb);

    const updatedEx = await testDb.exercises.get('ex-dumbbell-fly');
    expect(updatedEx?.bodyPart).toBe('shoulders');
    const updatedWk = await testDb.workouts.get('wk-fly-1');
    expect(updatedWk?.exercises[0].bodyPart).toBe('shoulders');
    const updatedSettings = await testDb.settings.get('app_settings');
    expect(updatedSettings?.migratedDumbbellFlyToShoulders).toBe(true);

    await testDb.delete();
  });

  it('detects existing custom duplicates and merges workouts, routines, and favorites cleanly', async () => {
    const testDb = new IronLogDB(`merge-db-${Date.now()}`);
    await ensureDatabaseInitialized(testDb);

    // 模擬先前舊版匯入留下的自訂重複動作「深蹲」
    await testDb.exercises.put({
      id: 'ex-v16-squat',
      name: '深蹲',
      type: 'strength',
      bodyPart: 'legs',
      equipment: 'other',
      isCustom: true,
      isFavorite: true,
    });
    await testDb.workouts.put({
      id: 'wk-merge-1',
      date: '2026-11-05',
      name: '腿訓練',
      startedAt: 1000,
      finishedAt: 4600,
      exercises: [
        {
          id: 'we-a',
          exerciseId: 'ex-v16-squat',
          exerciseName: '深蹲',
          type: 'strength',
          bodyPart: 'legs',
          notes: '舊紀錄備註',
          sets: [{ id: 's1', tag: 'normal', weightKg: 105, reps: 4, completed: true }],
        },
      ],
    });

    const allEx = await testDb.exercises.toArray();
    const allWk = await testDb.workouts.toArray();
    const suggestions = detectMergeableDuplicates(allEx, allWk);
    expect(suggestions.some((s) => s.source.id === 'ex-v16-squat' && s.target.id === 'ex-barbell-squat')).toBe(true);

    const mergeRes = await mergeExercisesInDb('ex-v16-squat', 'ex-barbell-squat', testDb);
    expect(mergeRes.updatedWorkouts).toBe(1);

    // 來源已刪除、目標繼承常用星號、歷史紀錄完整轉移
    expect(await testDb.exercises.get('ex-v16-squat')).toBeUndefined();
    const target = await testDb.exercises.get('ex-barbell-squat');
    expect(target?.isFavorite).toBe(true);
    const updatedWk = await testDb.workouts.get('wk-merge-1');
    expect(updatedWk?.exercises[0].exerciseId).toBe('ex-barbell-squat');
    expect(updatedWk?.exercises[0].exerciseName).toBe('槓鈴深蹲');
    expect(updatedWk?.exercises[0].sets[0].weightKg).toBe(105);

    await testDb.delete();
  });
});
