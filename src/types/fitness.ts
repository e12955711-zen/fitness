export type WorkoutType = 'strength' | 'cardio' | 'interval';

export type BodyPart =
  | 'chest'
  | 'back'
  | 'legs'
  | 'glutes'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'core'
  | 'cardio'
  | 'full_body'
  | 'other';

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'cable'
  | 'bodyweight'
  | 'kettlebell'
  | 'band'
  | 'other';

export type SetTag = 'normal' | 'warmup' | 'drop' | 'failure';

export type ThemeMode = 'system' | 'light' | 'dark';
export type WeightUnit = 'kg' | 'lb';

export interface Exercise {
  id: string;
  name: string;
  type: WorkoutType;
  bodyPart: BodyPart;
  equipment: Equipment;
  defaultRestSeconds?: number;
  isCustom: boolean;
  isFavorite?: boolean;
  notes?: string;
  createdAt?: number;
}

export interface WorkoutSet {
  id: string;
  tag: SetTag;
  weightKg?: number | null;
  reps?: number | null;
  rpe?: number | null;
  durationMin?: number | null;
  distanceKm?: number | null;
  workSec?: number | null;
  restSec?: number | null;
  completed: boolean;
}

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  exerciseName: string;
  type: WorkoutType;
  bodyPart: BodyPart;
  restSeconds?: number;
  supersetGroupId?: string | null;
  notes?: string;
  showRpe?: boolean;
  sets: WorkoutSet[];
}

export interface Workout {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  routineId?: string | null;
  startedAt: number;
  finishedAt?: number | null;
  durationSec?: number;
  notes?: string;
  exercises: WorkoutExercise[];
  sourceSignature?: string;
}

export interface RoutineExercise {
  id: string;
  exerciseId: string;
  targetSets: number;
  defaultRestSeconds?: number;
  supersetGroupId?: string | null;
  notes?: string;
}

export interface Routine {
  id: string;
  name: string;
  description?: string;
  color: string;
  exercises: RoutineExercise[];
  sortOrder: number;
  updatedAt: number;
}

export interface BodyMetric {
  id: string;
  date: string; // YYYY-MM-DD
  weightKg?: number | null;
  bodyFatPct?: number | null;
  chestCm?: number | null;
  waistCm?: number | null;
  hipsCm?: number | null;
  armCm?: number | null;
  thighCm?: number | null;
  notes?: string;
}

export interface AppSettings {
  key: 'app_settings';
  theme: ThemeMode;
  weightUnit: WeightUnit;
  weeklyGoalDays: number;
  defaultRestSeconds: number;
  restTimerMode?: 'stopwatch' | 'countdown';
  restSoundEnabled: boolean;
  restVibrateEnabled: boolean;
  v16Migrated: boolean;
  seededDefaults?: boolean;
  migratedDumbbellFlyToShoulders?: boolean;
}

export interface ActiveDraftRecord {
  key: 'active_workout';
  workout: Workout;
  editingWorkoutId?: string | null;
}

/** 舊版 V16 localStorage['fitnessLogs'] 的單筆紀錄結構 */
export interface V16LogItem {
  id: number | string;
  date: string;
  exercise: string;
  type: WorkoutType;
  bodyPart?: string | null;
  weight?: number | null;
  reps?: number | null;
  sets?: number | null;
  duration?: number | null;
  distance?: number | null;
  workTime?: number | null;
  restTime?: number | null;
}

export interface V2BackupPayload {
  version: 2;
  appName: 'IronLog';
  exportedAt: string;
  exercises: Exercise[];
  routines: Routine[];
  workouts: Workout[];
  bodyMetrics: BodyMetric[];
  settings?: Partial<AppSettings>;
}

export interface PRRecord {
  exerciseId: string;
  exerciseName: string;
  metric: 'maxWeight' | 'oneRM' | 'sessionVolume';
  newValue: number;
  previousValue: number;
}
