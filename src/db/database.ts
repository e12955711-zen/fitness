import Dexie, { type Table } from 'dexie';
import { DEFAULT_EXERCISES, DEFAULT_ROUTINES } from '../data/defaultExercises';
import type {
  ActiveDraftRecord,
  AppSettings,
  BodyMetric,
  BodyPart,
  Equipment,
  Exercise,
  Routine,
  Workout,
  WorkoutType,
} from '../types/fitness';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  key: 'app_settings',
  theme: 'system',
  weightUnit: 'kg',
  weeklyGoalDays: 3,
  defaultRestSeconds: 90,
  restTimerMode: 'stopwatch',
  restSoundEnabled: true,
  restVibrateEnabled: true,
  v16Migrated: false,
  seededDefaults: false,
  migratedDumbbellFlyToShoulders: false,
};

export class IronLogDB extends Dexie {
  exercises!: Table<Exercise, string>;
  routines!: Table<Routine, string>;
  workouts!: Table<Workout, string>;
  bodyMetrics!: Table<BodyMetric, string>;
  settings!: Table<AppSettings, string>;
  drafts!: Table<ActiveDraftRecord, string>;

  constructor(name = 'IronLogDB') {
    super(name);
    this.version(1).stores({
      exercises: 'id, name, type, bodyPart, equipment, isCustom, isFavorite',
      routines: 'id, sortOrder, updatedAt',
      workouts: 'id, date, startedAt, routineId, sourceSignature',
      bodyMetrics: 'id, date',
      settings: 'key',
      drafts: 'key',
    });
  }
}

export const db = new IronLogDB();

let initPromise: Promise<void> | null = null;

export function ensureDatabaseInitialized(targetDb: IronLogDB = db): Promise<void> {
  if (targetDb === db && initPromise) {
    return initPromise;
  }

  const run = async () => {
    const existingSettings = await targetDb.settings.get('app_settings');
    if (!existingSettings) {
      await targetDb.settings.put({
        ...DEFAULT_APP_SETTINGS,
        seededDefaults: true,
        migratedDumbbellFlyToShoulders: true,
      });
      await targetDb.exercises.bulkPut(DEFAULT_EXERCISES);
      await targetDb.routines.bulkPut(DEFAULT_ROUTINES);
      return;
    }

    // 確保後續新增的內建動作不會遺漏，但不覆蓋使用者已修改或釘選的紀錄
    const existingIds = new Set(await targetDb.exercises.toCollection().primaryKeys());
    const missingBuiltIns = DEFAULT_EXERCISES.filter((ex) => !existingIds.has(ex.id));
    if (missingBuiltIns.length > 0) {
      await targetDb.exercises.bulkPut(missingBuiltIns);
    }

    // 一次性遷移：將內建「啞鈴飛鳥」(ex-dumbbell-fly) 由胸修正為肩，並同步既有訓練紀錄與草稿
    if (!existingSettings.migratedDumbbellFlyToShoulders) {
      await targetDb.transaction(
        'rw',
        [targetDb.exercises, targetDb.workouts, targetDb.drafts, targetDb.settings],
        async () => {
          const fly = await targetDb.exercises.get('ex-dumbbell-fly');
          if (fly && !fly.isCustom && fly.bodyPart === 'chest') {
            await targetDb.exercises.update('ex-dumbbell-fly', { bodyPart: 'shoulders' });
          }

          const allWorkouts = await targetDb.workouts.toArray();
          for (const wk of allWorkouts) {
            let changed = false;
            const nextExercises = wk.exercises.map((item) => {
              if (item.exerciseId === 'ex-dumbbell-fly' && item.bodyPart === 'chest') {
                changed = true;
                return { ...item, bodyPart: 'shoulders' as BodyPart };
              }
              return item;
            });
            if (changed) {
              await targetDb.workouts.put({ ...wk, exercises: nextExercises });
            }
          }

          const draft = await targetDb.drafts.get('active_workout');
          if (draft?.workout) {
            let changed = false;
            const nextExercises = draft.workout.exercises.map((item) => {
              if (item.exerciseId === 'ex-dumbbell-fly' && item.bodyPart === 'chest') {
                changed = true;
                return { ...item, bodyPart: 'shoulders' as BodyPart };
              }
              return item;
            });
            if (changed) {
              await targetDb.drafts.put({
                ...draft,
                workout: { ...draft.workout, exercises: nextExercises },
              });
            }
          }

          await targetDb.settings.update('app_settings', {
            migratedDumbbellFlyToShoulders: true,
          });
        },
      );
    }

    if (!existingSettings.seededDefaults) {
      const routineCount = await targetDb.routines.count();
      if (routineCount === 0) {
        await targetDb.routines.bulkPut(DEFAULT_ROUTINES);
      }
      await targetDb.settings.update('app_settings', { seededDefaults: true });
    }
  };

  const promise = run();
  if (targetDb === db) {
    initPromise = promise;
  }
  return promise;
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export async function createCustomExercise(
  input: {
    name: string;
    type: WorkoutType;
    bodyPart: BodyPart;
    equipment: Equipment;
    defaultRestSeconds?: number;
    isFavorite?: boolean;
    notes?: string;
  },
  targetDb: IronLogDB = db,
): Promise<Exercise> {
  const trimmed = input.name.trim();
  const exercise: Exercise = {
    id: createId('ex-custom'),
    name: trimmed,
    type: input.type,
    bodyPart: input.bodyPart,
    equipment: input.equipment,
    defaultRestSeconds: input.defaultRestSeconds ?? (input.type === 'strength' ? 90 : undefined),
    isCustom: true,
    isFavorite: input.isFavorite ?? true, // 使用者自己新建的動作預設標為常用方便取用
    notes: input.notes?.trim() || undefined,
    createdAt: Date.now(),
  };
  await targetDb.exercises.put(exercise);
  return exercise;
}

export async function toggleExerciseFavorite(
  exerciseId: string,
  targetDb: IronLogDB = db,
): Promise<boolean> {
  const existing = await targetDb.exercises.get(exerciseId);
  if (!existing) return false;
  const next = !existing.isFavorite;
  await targetDb.exercises.update(exerciseId, { isFavorite: next });
  return next;
}

export async function updateAppSettings(
  patch: Partial<Omit<AppSettings, 'key'>>,
  targetDb: IronLogDB = db,
): Promise<void> {
  const current = (await targetDb.settings.get('app_settings')) ?? DEFAULT_APP_SETTINGS;
  await targetDb.settings.put({ ...current, ...patch, key: 'app_settings' });
}

export interface MergeExerciseResult {
  updatedWorkouts: number;
  updatedRoutines: number;
}

/**
 * 將 sourceId 動作的所有歷史訓練、課表模板與草稿無損合併至 targetId，並移除 sourceId
 */
export async function mergeExercisesInDb(
  sourceId: string,
  targetId: string,
  targetDb: IronLogDB = db,
): Promise<MergeExerciseResult> {
  if (sourceId === targetId) {
    throw new Error('來源與目標動作不可相同');
  }

  let updatedWorkouts = 0;
  let updatedRoutines = 0;

  await targetDb.transaction(
    'rw',
    [targetDb.exercises, targetDb.workouts, targetDb.routines, targetDb.drafts],
    async () => {
      const [source, target] = await Promise.all([
        targetDb.exercises.get(sourceId),
        targetDb.exercises.get(targetId),
      ]);
      if (!source || !target) {
        throw new Error('找不到要合併的動作');
      }

      // 保留雙邊的常用釘選狀態
      if (source.isFavorite && !target.isFavorite) {
        await targetDb.exercises.update(targetId, { isFavorite: true });
      }

      // 更新所有歷史訓練紀錄
      const allWorkouts = await targetDb.workouts.toArray();
      const rewriteExercisesList = (list: Workout['exercises']) => {
        let changed = false;
        const nextList: Workout['exercises'] = [];
        for (const item of list) {
          if (item.exerciseId === sourceId) {
            changed = true;
            const existingTarget = nextList.find((x) => x.exerciseId === targetId);
            if (existingTarget) {
              existingTarget.sets = [...existingTarget.sets, ...item.sets];
              if (item.notes) {
                existingTarget.notes = existingTarget.notes
                  ? `${existingTarget.notes}；${item.notes}`
                  : item.notes;
              }
            } else {
              nextList.push({
                ...item,
                exerciseId: target.id,
                exerciseName: target.name,
                bodyPart: target.bodyPart,
                type: target.type,
              });
            }
          } else {
            const existingTarget =
              item.exerciseId === targetId
                ? nextList.find((x) => x.exerciseId === targetId)
                : undefined;
            if (existingTarget) {
              changed = true;
              existingTarget.sets = [...existingTarget.sets, ...item.sets];
              if (item.notes) {
                existingTarget.notes = existingTarget.notes
                  ? `${existingTarget.notes}；${item.notes}`
                  : item.notes;
              }
            } else {
              nextList.push({ ...item });
            }
          }
        }
        return { changed, nextList };
      };

      for (const wk of allWorkouts) {
        const { changed, nextList } = rewriteExercisesList(wk.exercises);
        if (changed) {
          await targetDb.workouts.put({ ...wk, exercises: nextList });
          updatedWorkouts += 1;
        }
      }

      // 更新進行中草稿（若有）
      const draft = await targetDb.drafts.get('active_workout');
      if (draft?.workout) {
        const { changed, nextList } = rewriteExercisesList(draft.workout.exercises);
        if (changed) {
          await targetDb.drafts.put({
            ...draft,
            workout: { ...draft.workout, exercises: nextList },
          });
        }
      }

      // 更新所有課表模板
      const allRoutines = await targetDb.routines.toArray();
      for (const routine of allRoutines) {
        let changed = false;
        const seen = new Set<string>();
        const nextExercises = [];
        for (const re of routine.exercises) {
          const mappedId = re.exerciseId === sourceId ? targetId : re.exerciseId;
          if (re.exerciseId === sourceId) changed = true;
          if (seen.has(mappedId)) {
            changed = true;
            continue;
          }
          seen.add(mappedId);
          nextExercises.push({ ...re, exerciseId: mappedId });
        }
        if (changed) {
          await targetDb.routines.put({
            ...routine,
            exercises: nextExercises,
            updatedAt: Date.now(),
          });
          updatedRoutines += 1;
        }
      }

      // 刪除已被合併的來源動作
      await targetDb.exercises.delete(sourceId);
    },
  );

  return { updatedWorkouts, updatedRoutines };
}

export async function clearAllData(targetDb: IronLogDB = db): Promise<void> {
  await targetDb.transaction(
    'rw',
    [targetDb.workouts, targetDb.routines, targetDb.bodyMetrics, targetDb.drafts, targetDb.exercises],
    async () => {
      await targetDb.workouts.clear();
      await targetDb.bodyMetrics.clear();
      await targetDb.drafts.clear();
      await targetDb.routines.clear();
      await targetDb.exercises.clear();
      await targetDb.exercises.bulkPut(DEFAULT_EXERCISES);
      await targetDb.routines.bulkPut(DEFAULT_ROUTINES);
    },
  );
}
