import { BODY_PART_LABELS } from '../data/defaultExercises';
import { createId, db, type IronLogDB } from '../db/database';
import type {
  BodyPart,
  Exercise,
  V16LogItem,
  V2BackupPayload,
  WeightUnit,
  Workout,
  WorkoutExercise,
  WorkoutSet,
  WorkoutType,
} from '../types/fitness';
import { formatDate, kgToDisplay } from './calculations';

const VALID_BODY_PARTS = new Set<string>(Object.keys(BODY_PART_LABELS));

function normalizeBodyPart(raw: string | null | undefined, type: WorkoutType): BodyPart {
  if (type === 'cardio') return 'cardio';
  if (raw && VALID_BODY_PARTS.has(raw)) return raw as BodyPart;
  return 'other';
}

function normalizeWorkoutType(raw: string | undefined): WorkoutType {
  if (raw === 'cardio' || raw === 'interval' || raw === 'strength') return raw;
  return 'strength';
}

export function isV16LogArray(data: unknown): data is V16LogItem[] {
  if (!Array.isArray(data)) return false;
  if (data.length === 0) return true;
  const first = data[0] as Record<string, unknown>;
  return (
    typeof first === 'object' &&
    first !== null &&
    typeof first.date === 'string' &&
    typeof first.exercise === 'string'
  );
}

export function isV2BackupPayload(data: unknown): data is V2BackupPayload {
  if (typeof data !== 'object' || data === null) return false;
  const obj = data as Record<string, unknown>;
  return (
    obj.version === 2 &&
    Array.isArray(obj.workouts) &&
    Array.isArray(obj.exercises) &&
    Array.isArray(obj.routines) &&
    Array.isArray(obj.bodyMetrics)
  );
}

export function detectV16LocalStorage(): { count: number; logs: V16LogItem[] } {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { count: 0, logs: [] };
    }
    const raw = window.localStorage.getItem('fitnessLogs');
    if (!raw) return { count: 0, logs: [] };
    const parsed = JSON.parse(raw);
    if (isV16LogArray(parsed) && parsed.length > 0) {
      return { count: parsed.length, logs: parsed };
    }
  } catch {
    // 忽略格式異常的舊資料
  }
  return { count: 0, logs: [] };
}

export interface V16ConversionResult {
  newExercises: Exercise[];
  workouts: Workout[];
  sourceLogCount: number;
}

/**
 * 純函式：將 V16 扁平的 fitnessLogs 陣列無損轉換為 V2 的 Workout 與自訂 Exercise
 * - 依 date 分組為單日 Workout
 * - 保留同日動作執行順序與各組順序
 * - 相容舊版單筆 sets > 1 自動展開成多組
 */
export function convertV16LogsToV2(
  v16Logs: V16LogItem[],
  existingExercises: Exercise[],
): V16ConversionResult {
  const byName = new Map<string, Exercise>();
  for (const ex of existingExercises) {
    byName.set(ex.name.trim().toLowerCase(), ex);
  }

  const newExercises: Exercise[] = [];
  const logsByDate = new Map<string, V16LogItem[]>();

  for (const item of v16Logs) {
    if (!item.date || !item.exercise) continue;
    if (!logsByDate.has(item.date)) logsByDate.set(item.date, []);
    logsByDate.get(item.date)!.push(item);
  }

  const workouts: Workout[] = [];

  const sortedDates = Array.from(logsByDate.keys()).sort((a, b) => a.localeCompare(b));

  for (const date of sortedDates) {
    const dayLogs = [...logsByDate.get(date)!].sort((a, b) => Number(a.id) - Number(b.id));
    const exerciseMap = new Map<string, WorkoutExercise>();
    const partCounts = new Map<BodyPart, number>();
    const sigIds: string[] = [];

    for (const log of dayLogs) {
      sigIds.push(String(log.id));
      const exName = log.exercise.trim();
      const type = normalizeWorkoutType(log.type);
      const bodyPart = normalizeBodyPart(log.bodyPart, type);

      // 查找或建立動作定義
      const nameKey = exName.toLowerCase();
      let matchedEx = byName.get(nameKey);
      if (!matchedEx) {
        matchedEx = {
          id: createId('ex-v16'),
          name: exName,
          type,
          bodyPart,
          equipment: 'other',
          defaultRestSeconds: type === 'strength' ? 90 : undefined,
          isCustom: true,
          isFavorite: false,
          createdAt: Date.now(),
        };
        byName.set(nameKey, matchedEx);
        newExercises.push(matchedEx);
      }

      const groupKey = `${matchedEx.id}::${type}`;
      let wEx = exerciseMap.get(groupKey);
      if (!wEx) {
        wEx = {
          id: createId('we'),
          exerciseId: matchedEx.id,
          exerciseName: matchedEx.name,
          type,
          bodyPart: matchedEx.bodyPart,
          restSeconds: matchedEx.defaultRestSeconds,
          sets: [],
        };
        exerciseMap.set(groupKey, wEx);
      }

      const repeatCount = Math.max(1, Math.floor(Number(log.sets) || 1));
      for (let i = 0; i < repeatCount; i++) {
        const set: WorkoutSet = {
          id: `v16-${log.id}-${i}`,
          tag: 'normal',
          weightKg:
            type === 'strength' || type === 'interval'
              ? log.weight !== null && log.weight !== undefined
                ? Number(log.weight)
                : null
              : null,
          reps:
            type === 'strength'
              ? log.reps !== null && log.reps !== undefined
                ? Number(log.reps)
                : null
              : null,
          durationMin:
            type === 'cardio'
              ? log.duration !== null && log.duration !== undefined
                ? Number(log.duration)
                : null
              : null,
          distanceKm:
            type === 'cardio' && log.distance !== null && log.distance !== undefined
              ? Number(log.distance)
              : null,
          workSec:
            type === 'interval'
              ? log.workTime !== null && log.workTime !== undefined
                ? Number(log.workTime)
                : null
              : null,
          restSec:
            type === 'interval'
              ? log.restTime !== null && log.restTime !== undefined
                ? Number(log.restTime)
                : null
              : null,
          completed: true,
        };
        wEx.sets.push(set);
        partCounts.set(wEx.bodyPart, (partCounts.get(wEx.bodyPart) ?? 0) + 1);
      }
    }

    const exercises = Array.from(exerciseMap.values());
    if (exercises.length === 0) continue;

    // 依當日主要肌群自動產生易讀訓練標題
    const topParts = Array.from(partCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([part]) => BODY_PART_LABELS[part]);
    const workoutName = topParts.length > 0 ? `${topParts.join('・')}訓練` : '歷史訓練（V16）';

    const dateEpoch = new Date(`${date}T12:00:00`).getTime();
    const signature = `v16:${date}:${sigIds.sort().join(',')}`;

    workouts.push({
      id: createId('wk-v16'),
      date,
      name: workoutName,
      routineId: null,
      startedAt: Number.isNaN(dateEpoch) ? Date.now() : dateEpoch,
      finishedAt: Number.isNaN(dateEpoch) ? Date.now() : dateEpoch + 3600_000,
      durationSec: 3600,
      notes: '從 V16 舊版紀錄自動轉換匯入',
      exercises,
      sourceSignature: signature,
    });
  }

  return {
    newExercises,
    workouts,
    sourceLogCount: v16Logs.length,
  };
}

export interface ImportSummary {
  format: 'v16' | 'v2';
  addedWorkouts: number;
  skippedWorkouts: number;
  addedExercises: number;
  addedRoutines: number;
  addedBodyMetrics: number;
}

export async function importV16LogsIntoDb(
  v16Logs: V16LogItem[],
  targetDb: IronLogDB = db,
): Promise<ImportSummary> {
  const existingExercises = await targetDb.exercises.toArray();
  const existingWorkouts = await targetDb.workouts.toArray();
  const existingSigs = new Set(existingWorkouts.map((w) => w.sourceSignature).filter(Boolean));

  const { newExercises, workouts } = convertV16LogsToV2(v16Logs, existingExercises);

  const uniqueWorkouts = workouts.filter((w) => !w.sourceSignature || !existingSigs.has(w.sourceSignature));
  const skippedWorkouts = workouts.length - uniqueWorkouts.length;

  await targetDb.transaction('rw', [targetDb.exercises, targetDb.workouts], async () => {
    if (newExercises.length > 0) {
      await targetDb.exercises.bulkPut(newExercises);
    }
    if (uniqueWorkouts.length > 0) {
      await targetDb.workouts.bulkPut(uniqueWorkouts);
    }
  });

  return {
    format: 'v16',
    addedWorkouts: uniqueWorkouts.length,
    skippedWorkouts,
    addedExercises: newExercises.length,
    addedRoutines: 0,
    addedBodyMetrics: 0,
  };
}

export async function exportV2BackupPayload(targetDb: IronLogDB = db): Promise<V2BackupPayload> {
  const [exercises, routines, workouts, bodyMetrics, settings] = await Promise.all([
    targetDb.exercises.toArray(),
    targetDb.routines.toArray(),
    targetDb.workouts.toArray(),
    targetDb.bodyMetrics.toArray(),
    targetDb.settings.get('app_settings'),
  ]);

  return {
    version: 2,
    appName: 'IronLog',
    exportedAt: new Date().toISOString(),
    exercises,
    routines,
    workouts,
    bodyMetrics,
    settings,
  };
}

export async function importAnyBackupJson(
  rawText: string,
  targetDb: IronLogDB = db,
): Promise<ImportSummary> {
  const parsed: unknown = JSON.parse(rawText);

  if (isV16LogArray(parsed)) {
    return importV16LogsIntoDb(parsed, targetDb);
  }

  if (isV2BackupPayload(parsed)) {
    const [curExIds, curRoutineIds, curWorkoutIds, curMetricIds] = await Promise.all([
      targetDb.exercises.toCollection().primaryKeys().then((k) => new Set(k)),
      targetDb.routines.toCollection().primaryKeys().then((k) => new Set(k)),
      targetDb.workouts.toCollection().primaryKeys().then((k) => new Set(k)),
      targetDb.bodyMetrics.toCollection().primaryKeys().then((k) => new Set(k)),
    ]);

    const newEx = parsed.exercises.filter((e) => !curExIds.has(e.id));
    const newRoutines = parsed.routines.filter((r) => !curRoutineIds.has(r.id));
    const newWorkouts = parsed.workouts.filter((w) => !curWorkoutIds.has(w.id));
    const newMetrics = parsed.bodyMetrics.filter((m) => !curMetricIds.has(m.id));

    await targetDb.transaction(
      'rw',
      [targetDb.exercises, targetDb.routines, targetDb.workouts, targetDb.bodyMetrics],
      async () => {
        if (newEx.length > 0) await targetDb.exercises.bulkPut(newEx);
        if (newRoutines.length > 0) await targetDb.routines.bulkPut(newRoutines);
        if (newWorkouts.length > 0) await targetDb.workouts.bulkPut(newWorkouts);
        if (newMetrics.length > 0) await targetDb.bodyMetrics.bulkPut(newMetrics);
      },
    );

    return {
      format: 'v2',
      addedWorkouts: newWorkouts.length,
      skippedWorkouts: parsed.workouts.length - newWorkouts.length,
      addedExercises: newEx.length,
      addedRoutines: newRoutines.length,
      addedBodyMetrics: newMetrics.length,
    };
  }

  throw new Error('不支援的備份檔案格式（請上傳 IronLog V2 或舊版 V16 的 JSON 備份檔）');
}

function escapeCsvCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateWorkoutsCsv(workouts: Workout[], unit: WeightUnit): string {
  const header = [
    '日期',
    '訓練名稱',
    '動作名稱',
    '部位',
    '類型',
    '組序',
    '組別標記',
    `重量(${unit})`,
    '次數',
    'RPE',
    '有氧時間(分)',
    '距離(km)',
    '間歇做(秒)',
    '間歇休(秒)',
    '備註',
  ];

  const rows: string[] = [header.join(',')];
  const sorted = [...workouts].sort((a, b) => b.date.localeCompare(a.date));

  for (const w of sorted) {
    for (const ex of w.exercises) {
      ex.sets.forEach((set, idx) => {
        if (!set.completed) return;
        rows.push(
          [
            w.date,
            w.name,
            ex.exerciseName,
            BODY_PART_LABELS[ex.bodyPart] ?? ex.bodyPart,
            ex.type,
            idx + 1,
            set.tag,
            kgToDisplay(set.weightKg, unit),
            set.reps ?? '',
            set.rpe ?? '',
            set.durationMin ?? '',
            set.distanceKm ?? '',
            set.workSec ?? '',
            set.restSec ?? '',
            ex.notes ?? '',
          ]
            .map(escapeCsvCell)
            .join(','),
        );
      });
    }
  }

  // 加上 UTF-8 BOM 讓 Excel 直接打開不亂碼
  return '\uFEFF' + rows.join('\r\n');
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function getBackupFilename(ext: 'json' | 'csv'): string {
  return `ironlog_backup_${formatDate(new Date())}.${ext}`;
}
