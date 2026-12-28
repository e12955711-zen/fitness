import type {
  BodyPart,
  PRRecord,
  WeightUnit,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from '../types/fitness';

const KG_TO_LB = 2.2046226218;

export function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** 取得該日期所屬週的星期一 (YYYY-MM-DD) */
export function getWeekStart(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  const day = d.getDay(); // 0=Sun, 1=Mon...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return formatDate(d);
}

export function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  if (mins > 0) {
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${secs}s`;
}

export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function round3(val: number): number {
  return Math.round(val * 1000) / 1000;
}

export function kgToDisplay(kg: number | null | undefined, unit: WeightUnit): number | null {
  if (kg === null || kg === undefined || Number.isNaN(kg)) return null;
  if (unit === 'lb') {
    return round3(kg * KG_TO_LB);
  }
  return round3(kg);
}

export function displayToKg(val: number | null | undefined, unit: WeightUnit): number | null {
  if (val === null || val === undefined || Number.isNaN(val)) return null;
  if (unit === 'lb') {
    return Math.round((val / KG_TO_LB) * 10000) / 10000;
  }
  return round3(val);
}

export function formatWeight(kg: number | null | undefined, unit: WeightUnit): string {
  const num = kgToDisplay(kg, unit);
  if (num === null) return '-';
  return `${num.toLocaleString('zh-TW', { maximumFractionDigits: 3 })} ${unit}`;
}

/** Epley 1RM 估算公式，與 V16 口徑一致 */
export function calculateOneRM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return round3(weightKg);
  return round1(weightKg * (1 + reps / 30));
}

/** 計算單組有效訓練容量 (熱身組不計入正式容量) */
export function calculateSetVolume(set: WorkoutSet): number {
  if (!set.completed || set.tag === 'warmup') return 0;
  const w = set.weightKg ?? 0;
  const r = set.reps ?? 0;
  if (w <= 0 || r <= 0) return 0;
  return round3(w * r);
}

export interface WorkoutSummary {
  totalVolumeKg: number;
  effectiveSets: number;
  warmupSets: number;
  totalCardioMin: number;
  totalDistanceKm: number;
  exerciseCount: number;
}

export function calculateWorkoutSummary(workout: Workout): WorkoutSummary {
  let totalVolumeKg = 0;
  let effectiveSets = 0;
  let warmupSets = 0;
  let totalCardioMin = 0;
  let totalDistanceKm = 0;

  for (const ex of workout.exercises) {
    for (const set of ex.sets) {
      if (!set.completed) continue;
      if (ex.type === 'cardio') {
        totalCardioMin += set.durationMin ?? 0;
        totalDistanceKm += set.distanceKm ?? 0;
      } else if (ex.type === 'interval') {
        effectiveSets += 1;
      } else {
        if (set.tag === 'warmup') {
          warmupSets += 1;
        } else {
          effectiveSets += 1;
          totalVolumeKg += calculateSetVolume(set);
        }
      }
    }
  }

  return {
    totalVolumeKg: round3(totalVolumeKg),
    effectiveSets,
    warmupSets,
    totalCardioMin: round3(totalCardioMin),
    totalDistanceKm: round3(totalDistanceKm),
    exerciseCount: workout.exercises.length,
  };
}

/** 尋找某動作最近一次已完成訓練的組數紀錄，用於「上次紀錄」對照 */
export function getPreviousExerciseSets(
  exerciseId: string,
  exerciseName: string,
  workouts: Workout[],
  excludeWorkoutId?: string | null,
): { date: string; sets: WorkoutSet[]; notes?: string } | null {
  const sorted = [...workouts]
    .filter((w) => w.id !== excludeWorkoutId)
    .sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return (b.startedAt ?? 0) - (a.startedAt ?? 0);
    });

  for (const w of sorted) {
    const matched = w.exercises.find(
      (ex) => ex.exerciseId === exerciseId || ex.exerciseName.trim() === exerciseName.trim(),
    );
    if (matched) {
      const completedSets = matched.sets.filter((s) => s.completed);
      if (completedSets.length > 0) {
        return { date: w.date, sets: completedSets, notes: matched.notes };
      }
    }
  }

  return null;
}

export interface ExerciseDailyPoint {
  date: string;
  workoutId: string;
  maxWeightKg: number;
  volumeKg: number;
  maxOneRMKg: number;
  effectiveSets: number;
  durationMin: number;
  distanceKm: number;
  sets: WorkoutSet[];
}

export interface ExerciseAnalysisResult {
  points: ExerciseDailyPoint[];
  prWeightKg: number;
  prVolumeKg: number;
  prOneRMKg: number;
  prDurationMin: number;
  prDistanceKm: number;
  totalSessions: number;
}

export function getExerciseHistoryStats(
  exerciseId: string,
  exerciseName: string,
  workouts: Workout[],
): ExerciseAnalysisResult {
  const byDate = new Map<string, ExerciseDailyPoint>();

  const sorted = [...workouts].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.startedAt - b.startedAt;
  });

  for (const w of sorted) {
    const matches = w.exercises.filter(
      (ex) => ex.exerciseId === exerciseId || ex.exerciseName.trim() === exerciseName.trim(),
    );
    if (matches.length === 0) continue;

    for (const ex of matches) {
      const completed = ex.sets.filter((s) => s.completed);
      if (completed.length === 0) continue;

      const existing = byDate.get(w.date) ?? {
        date: w.date,
        workoutId: w.id,
        maxWeightKg: 0,
        volumeKg: 0,
        maxOneRMKg: 0,
        effectiveSets: 0,
        durationMin: 0,
        distanceKm: 0,
        sets: [],
      };

      for (const s of completed) {
        existing.sets.push(s);
        if (ex.type === 'cardio') {
          existing.durationMin = round3(existing.durationMin + (s.durationMin ?? 0));
          existing.distanceKm = round3(existing.distanceKm + (s.distanceKm ?? 0));
        } else {
          const weight = s.weightKg ?? 0;
          const reps = s.reps ?? 0;
          if (s.tag !== 'warmup') {
            existing.effectiveSets += 1;
            existing.volumeKg = round3(existing.volumeKg + weight * reps);
          }
          if (weight > existing.maxWeightKg) existing.maxWeightKg = round3(weight);
          const oneRM = calculateOneRM(weight, reps);
          if (oneRM > existing.maxOneRMKg) existing.maxOneRMKg = oneRM;
        }
      }

      byDate.set(w.date, existing);
    }
  }

  const points = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  let prWeightKg = 0;
  let prVolumeKg = 0;
  let prOneRMKg = 0;
  let prDurationMin = 0;
  let prDistanceKm = 0;

  for (const p of points) {
    if (p.maxWeightKg > prWeightKg) prWeightKg = p.maxWeightKg;
    if (p.volumeKg > prVolumeKg) prVolumeKg = p.volumeKg;
    if (p.maxOneRMKg > prOneRMKg) prOneRMKg = p.maxOneRMKg;
    if (p.durationMin > prDurationMin) prDurationMin = p.durationMin;
    if (p.distanceKm > prDistanceKm) prDistanceKm = p.distanceKm;
  }

  return {
    points,
    prWeightKg,
    prVolumeKg,
    prOneRMKg,
    prDurationMin,
    prDistanceKm,
    totalSessions: points.length,
  };
}

/** 偵測本次訓練相較於歷史紀錄所打破的所有 PR */
export function detectNewPRs(workout: Workout, historicalWorkouts: Workout[]): PRRecord[] {
  const pastWorkouts = historicalWorkouts.filter((w) => w.id !== workout.id);
  const prs: PRRecord[] = [];

  for (const ex of workout.exercises) {
    if (ex.type === 'cardio') continue;
    const completed = ex.sets.filter((s) => s.completed);
    if (completed.length === 0) continue;

    const history = getExerciseHistoryStats(ex.exerciseId, ex.exerciseName, pastWorkouts);
    if (history.totalSessions === 0) continue; // 首次做該動作不算破紀錄，避免洗版

    let curWeight = 0;
    let curOneRM = 0;
    let curVolume = 0;

    for (const s of completed) {
      const w = s.weightKg ?? 0;
      const r = s.reps ?? 0;
      if (w > curWeight) curWeight = round3(w);
      const est = calculateOneRM(w, r);
      if (est > curOneRM) curOneRM = est;
      curVolume = round3(curVolume + calculateSetVolume(s));
    }

    if (curWeight > history.prWeightKg && history.prWeightKg > 0) {
      prs.push({
        exerciseId: ex.exerciseId,
        exerciseName: ex.exerciseName,
        metric: 'maxWeight',
        newValue: curWeight,
        previousValue: history.prWeightKg,
      });
    } else if (curOneRM > history.prOneRMKg && history.prOneRMKg > 0) {
      prs.push({
        exerciseId: ex.exerciseId,
        exerciseName: ex.exerciseName,
        metric: 'oneRM',
        newValue: curOneRM,
        previousValue: history.prOneRMKg,
      });
    }

    if (curVolume > history.prVolumeKg && history.prVolumeKg > 0) {
      prs.push({
        exerciseId: ex.exerciseId,
        exerciseName: ex.exerciseName,
        metric: 'sessionVolume',
        newValue: curVolume,
        previousValue: history.prVolumeKg,
      });
    }
  }

  return prs;
}

export interface WeeklyProgress {
  thisWeekDays: number;
  weeklyGoalDays: number;
  streakWeeks: number;
  thisWeekVolumeKg: number;
  lastWeekVolumeKg: number;
  volumeDeltaPct: number | null;
}

export function calculateWeeklyProgress(
  workouts: Workout[],
  weeklyGoalDays: number,
  todayStr: string = formatDate(new Date()),
): WeeklyProgress {
  const goal = Math.max(1, weeklyGoalDays);
  const currentWeekStart = getWeekStart(todayStr);

  // 計算每週不重複訓練天數與總容量
  const weekDaysMap = new Map<string, Set<string>>();
  const weekVolumeMap = new Map<string, number>();

  for (const w of workouts) {
    const wk = getWeekStart(w.date);
    if (!weekDaysMap.has(wk)) weekDaysMap.set(wk, new Set());
    weekDaysMap.get(wk)!.add(w.date);

    const summary = calculateWorkoutSummary(w);
    weekVolumeMap.set(wk, round1((weekVolumeMap.get(wk) ?? 0) + summary.totalVolumeKg));
  }

  const thisWeekDays = weekDaysMap.get(currentWeekStart)?.size ?? 0;
  const thisWeekVolumeKg = weekVolumeMap.get(currentWeekStart) ?? 0;

  const lastWeekDate = parseLocalDate(currentWeekStart);
  lastWeekDate.setDate(lastWeekDate.getDate() - 7);
  const lastWeekStart = formatDate(lastWeekDate);
  const lastWeekVolumeKg = weekVolumeMap.get(lastWeekStart) ?? 0;

  const volumeDeltaPct =
    lastWeekVolumeKg > 0
      ? Math.round(((thisWeekVolumeKg - lastWeekVolumeKg) / lastWeekVolumeKg) * 100)
      : null;

  // 計算連續達標週數（若本週已達標從本週算起，否則從上週往回算）
  let streakWeeks = 0;
  const cursor = parseLocalDate(currentWeekStart);
  if (thisWeekDays >= goal) {
    streakWeeks = 1;
  }
  cursor.setDate(cursor.getDate() - 7);

  for (let i = 0; i < 104; i++) {
    const wkKey = formatDate(cursor);
    const daysCount = weekDaysMap.get(wkKey)?.size ?? 0;
    if (daysCount >= goal) {
      streakWeeks += 1;
      cursor.setDate(cursor.getDate() - 7);
    } else {
      break;
    }
  }

  return {
    thisWeekDays,
    weeklyGoalDays: goal,
    streakWeeks,
    thisWeekVolumeKg,
    lastWeekVolumeKg,
    volumeDeltaPct,
  };
}

export interface MuscleDistributionItem {
  bodyPart: BodyPart;
  sets: number;
  volumeKg: number;
}

export function calculateMuscleDistribution(
  workouts: Workout[],
  cutoffDate?: string,
): MuscleDistributionItem[] {
  const map = new Map<BodyPart, { sets: number; volumeKg: number }>();

  for (const w of workouts) {
    if (cutoffDate && w.date < cutoffDate) continue;
    for (const ex of w.exercises) {
      const completed = ex.sets.filter((s) => s.completed && s.tag !== 'warmup');
      if (completed.length === 0) continue;
      const cur = map.get(ex.bodyPart) ?? { sets: 0, volumeKg: 0 };
      cur.sets += completed.length;
      for (const s of completed) {
        cur.volumeKg = round1(cur.volumeKg + calculateSetVolume(s));
      }
      map.set(ex.bodyPart, cur);
    }
  }

  return Array.from(map.entries())
    .map(([bodyPart, data]) => ({ bodyPart, ...data }))
    .sort((a, b) => b.sets - a.sets);
}

export interface WeeklyVolumePoint {
  weekStart: string;
  label: string;
  volumeKg: number;
  sessions: number;
}

export function calculateWeeklyVolumeSeries(
  workouts: Workout[],
  weeksCount = 8,
  todayStr: string = formatDate(new Date()),
): WeeklyVolumePoint[] {
  const currentWeek = parseLocalDate(getWeekStart(todayStr));
  const buckets = new Map<string, WeeklyVolumePoint>();

  for (let i = weeksCount - 1; i >= 0; i--) {
    const d = new Date(currentWeek);
    d.setDate(d.getDate() - i * 7);
    const key = formatDate(d);
    buckets.set(key, {
      weekStart: key,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      volumeKg: 0,
      sessions: 0,
    });
  }

  for (const w of workouts) {
    const key = getWeekStart(w.date);
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket.sessions += 1;
    bucket.volumeKg = round1(bucket.volumeKg + calculateWorkoutSummary(w).totalVolumeKg);
  }

  return Array.from(buckets.values());
}

/** 統計每個動作被使用過的次數，用於動作選擇器「最常練」排序 */
export function getExerciseUsageCounts(workouts: Workout[]): Map<string, { count: number; lastDate: string }> {
  const usage = new Map<string, { count: number; lastDate: string }>();
  for (const w of workouts) {
    const seenInWorkout = new Set<string>();
    for (const ex of w.exercises) {
      if (seenInWorkout.has(ex.exerciseId)) continue;
      seenInWorkout.add(ex.exerciseId);
      const prev = usage.get(ex.exerciseId);
      if (!prev) {
        usage.set(ex.exerciseId, { count: 1, lastDate: w.date });
      } else {
        usage.set(ex.exerciseId, {
          count: prev.count + 1,
          lastDate: w.date > prev.lastDate ? w.date : prev.lastDate,
        });
      }
    }
  }
  return usage;
}

export function formatSetBrief(set: WorkoutSet, type: WorkoutExercise['type'], unit: WeightUnit): string {
  if (type === 'cardio') {
    const dur = set.durationMin ? `${set.durationMin}分` : '-';
    return set.distanceKm ? `${dur} / ${set.distanceKm}km` : dur;
  }
  if (type === 'interval') {
    const w = set.weightKg ? `${kgToDisplay(set.weightKg, unit)}${unit} · ` : '';
    return `${w}${set.workSec ?? 0}s/${set.restSec ?? 0}s`;
  }
  const w = kgToDisplay(set.weightKg ?? 0, unit) ?? 0;
  return `${w}${unit}×${set.reps ?? 0}`;
}
