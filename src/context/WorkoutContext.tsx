import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BODY_PART_LABELS } from '../data/defaultExercises';
import { createId, db, DEFAULT_APP_SETTINGS, updateAppSettings } from '../db/database';
import type {
  AppSettings,
  Exercise,
  PRRecord,
  Routine,
  SetTag,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from '../types/fitness';
import { detectNewPRs, formatDate, getPreviousExerciseSets } from '../utils/calculations';

export interface RestTimerState {
  mode: 'countdown' | 'stopwatch';
  isRunning: boolean;
  totalSeconds: number; // 倒數模式設定的總秒數
  remainingSeconds: number; // 倒數剩餘秒數
  elapsedSeconds: number; // 正計時已過秒數
  targetEndAt: number | null; // 時間戳：倒數結束時刻
  startedAt: number | null; // 時間戳：正計時開始時刻
  pausedRemaining: number;
  pausedElapsed: number;
  exerciseLabel?: string;
}

export interface CompletedWorkoutSummary {
  workout: Workout;
  prs: PRRecord[];
}

interface WorkoutContextValue {
  settings: AppSettings;
  activeWorkout: Workout | null;
  editingWorkoutId: string | null;
  isOverlayOpen: boolean;
  openOverlay: () => void;
  minimizeOverlay: () => void;
  startBlankWorkout: (date?: string) => Promise<void>;
  startWithExercise: (exercise: Exercise, date?: string) => Promise<void>;
  startFromRoutine: (routine: Routine, date?: string) => Promise<void>;
  startRepeatWorkout: (source: Workout, date?: string) => Promise<void>;
  editExistingWorkout: (workout: Workout) => Promise<void>;
  updateActiveWorkout: (updater: (prev: Workout) => Workout) => void;
  addExercisesToActive: (exercises: Exercise[]) => Promise<void>;
  finishActiveWorkout: (overrides?: { name?: string; notes?: string; date?: string }) => Promise<CompletedWorkoutSummary | null>;
  discardActiveWorkout: () => Promise<void>;
  restTimer: RestTimerState;
  triggerRestTimer: (seconds: number, label?: string) => void;
  startRestCountdown: (seconds: number, label?: string) => void;
  startRestStopwatch: (label?: string) => void;
  toggleRestPause: () => void;
  adjustRestSeconds: (delta: number) => void;
  resetRestTimer: () => void;
  switchRestMode: (mode: 'countdown' | 'stopwatch') => void;
  lastCompleted: CompletedWorkoutSummary | null;
  dismissCompletedSummary: () => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const WorkoutContext = createContext<WorkoutContextValue | null>(null);

function playRestFinishBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + duration);
    };
    playTone(880, 0, 0.16);
    playTone(1174.66, 0.2, 0.24);
    setTimeout(() => ctx.close().catch(() => {}), 800);
  } catch {
    // 忽略未授權音訊環境
  }
}

function buildInitialSetsForExercise(
  ex: Exercise,
  targetSets: number,
  previousSets: WorkoutSet[] | null,
): WorkoutSet[] {
  const count = Math.max(1, previousSets ? Math.max(targetSets, previousSets.length) : targetSets);
  const rows: WorkoutSet[] = [];
  for (let i = 0; i < count; i++) {
    const prev = previousSets?.[i] ?? previousSets?.[previousSets.length - 1];
    rows.push({
      id: createId('set'),
      tag: (prev?.tag as SetTag) ?? 'normal',
      weightKg: ex.type === 'cardio' ? null : (prev?.weightKg ?? null),
      reps: ex.type === 'strength' ? (prev?.reps ?? null) : null,
      rpe: null,
      durationMin: ex.type === 'cardio' ? (prev?.durationMin ?? null) : null,
      distanceKm: ex.type === 'cardio' ? (prev?.distanceKm ?? null) : null,
      workSec: ex.type === 'interval' ? (prev?.workSec ?? 30) : null,
      restSec: ex.type === 'interval' ? (prev?.restSec ?? 60) : null,
      completed: false,
    });
  }
  return rows;
}

export const WorkoutProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const liveSettings = useLiveQuery(() => db.settings.get('app_settings'), []);
  const settings = liveSettings ?? DEFAULT_APP_SETTINGS;

  const [activeWorkout, setActiveWorkout] = useState<Workout | null>(null);
  const [editingWorkoutId, setEditingWorkoutId] = useState<string | null>(null);
  const [isOverlayOpen, setIsOverlayOpen] = useState(false);
  const [lastCompleted, setLastCompleted] = useState<CompletedWorkoutSummary | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [restTimer, setRestTimer] = useState<RestTimerState>({
    mode: 'stopwatch',
    isRunning: false,
    totalSeconds: 90,
    remainingSeconds: 90,
    elapsedSeconds: 0,
    targetEndAt: null,
    startedAt: null,
    pausedRemaining: 90,
    pausedElapsed: 0,
  });

  // 啟動時套用使用者偏好的計時模式（預設正計時）
  const modeSyncedRef = useRef(false);
  useEffect(() => {
    if (liveSettings && !modeSyncedRef.current) {
      modeSyncedRef.current = true;
      const preferred = liveSettings.restTimerMode ?? 'stopwatch';
      setRestTimer((prev) =>
        prev.isRunning
          ? prev
          : {
              ...prev,
              mode: preferred,
              totalSeconds: liveSettings.defaultRestSeconds,
              remainingSeconds: liveSettings.defaultRestSeconds,
              pausedRemaining: liveSettings.defaultRestSeconds,
            },
      );
    }
  }, [liveSettings]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2400);
  }, []);

  // 啟動時恢復未完成的訓練草稿（防誤滑／重整遺失）
  useEffect(() => {
    let mounted = true;
    db.drafts.get('active_workout').then((draft) => {
      if (mounted && draft?.workout) {
        setActiveWorkout(draft.workout);
        setEditingWorkoutId(draft.editingWorkoutId ?? null);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // 監聽主題切換
  useEffect(() => {
    const applyTheme = () => {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldDark = settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
      document.documentElement.classList.toggle('dark', shouldDark);
      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', shouldDark ? '#09090b' : '#fafafa');
      }
    };
    applyTheme();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [settings.theme]);

  // 時間戳精準驅動休息計時器（鎖屏或切回分頁自動校正不漂移）
  useEffect(() => {
    if (!restTimer.isRunning) return;

    const tick = () => {
      const now = Date.now();
      setRestTimer((prev) => {
        if (!prev.isRunning) return prev;
        if (prev.mode === 'countdown' && prev.targetEndAt) {
          const left = Math.ceil((prev.targetEndAt - now) / 1000);
          if (left <= 0) {
            if (settings.restSoundEnabled) playRestFinishBeep();
            if (settings.restVibrateEnabled && 'vibrate' in navigator) {
              navigator.vibrate?.([180, 90, 180]);
            }
            return {
              ...prev,
              isRunning: false,
              remainingSeconds: 0,
              targetEndAt: null,
              pausedRemaining: 0,
            };
          }
          if (left === prev.remainingSeconds) return prev;
          return { ...prev, remainingSeconds: left };
        }
        if (prev.mode === 'stopwatch' && prev.startedAt) {
          const elapsed = Math.floor((now - prev.startedAt) / 1000);
          if (elapsed === prev.elapsedSeconds) return prev;
          return { ...prev, elapsedSeconds: elapsed };
        }
        return prev;
      });
    };

    const id = window.setInterval(tick, 250);
    window.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('visibilitychange', tick);
    };
  }, [restTimer.isRunning, settings.restSoundEnabled, settings.restVibrateEnabled]);

  const persistDraft = useCallback(async (workout: Workout | null, editId: string | null) => {
    if (!workout) {
      await db.drafts.delete('active_workout');
    } else {
      await db.drafts.put({ key: 'active_workout', workout, editingWorkoutId: editId });
    }
  }, []);

  const updateActiveWorkout = useCallback(
    (updater: (prev: Workout) => Workout) => {
      setActiveWorkout((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        void persistDraft(next, editingWorkoutId);
        return next;
      });
    },
    [editingWorkoutId, persistDraft],
  );

  const startBlankWorkout = useCallback(
    async (date?: string) => {
      const targetDate = date ?? formatDate(new Date());
      const workout: Workout = {
        id: createId('wk'),
        date: targetDate,
        name: '自由訓練',
        routineId: null,
        startedAt: Date.now(),
        finishedAt: null,
        exercises: [],
      };
      setActiveWorkout(workout);
      setEditingWorkoutId(null);
      setIsOverlayOpen(true);
      await persistDraft(workout, null);
    },
    [persistDraft],
  );

  const startWithExercise = useCallback(
    async (exercise: Exercise, date?: string) => {
      if (activeWorkout) {
        const alreadyIn = activeWorkout.exercises.some((e) => e.exerciseId === exercise.id);
        if (!alreadyIn) {
          const pastWorkouts = await db.workouts.toArray();
          const prev = getPreviousExerciseSets(
            exercise.id,
            exercise.name,
            pastWorkouts,
            editingWorkoutId,
          );
          const newBlock: WorkoutExercise = {
            id: createId('we'),
            exerciseId: exercise.id,
            exerciseName: exercise.name,
            type: exercise.type,
            bodyPart: exercise.bodyPart,
            restSeconds: exercise.defaultRestSeconds ?? settings.defaultRestSeconds,
            sets: buildInitialSetsForExercise(
              exercise,
              prev ? prev.sets.length : 1,
              prev?.sets ?? null,
            ),
          };
          updateActiveWorkout((prevW) => ({
            ...prevW,
            exercises: [...prevW.exercises, newBlock],
          }));
          showToast(`已加入「${exercise.name}」`);
        }
        setIsOverlayOpen(true);
        return;
      }

      const targetDate = date ?? formatDate(new Date());
      const pastWorkouts = await db.workouts.toArray();
      const prev = getPreviousExerciseSets(exercise.id, exercise.name, pastWorkouts);
      const block: WorkoutExercise = {
        id: createId('we'),
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        type: exercise.type,
        bodyPart: exercise.bodyPart,
        restSeconds: exercise.defaultRestSeconds ?? settings.defaultRestSeconds,
        sets: buildInitialSetsForExercise(
          exercise,
          prev ? prev.sets.length : 1,
          prev?.sets ?? null,
        ),
      };
      const defaultName =
        exercise.type === 'cardio'
          ? exercise.name
          : `${BODY_PART_LABELS[exercise.bodyPart]}訓練`;

      const workout: Workout = {
        id: createId('wk'),
        date: targetDate,
        name: defaultName,
        routineId: null,
        startedAt: Date.now(),
        finishedAt: null,
        exercises: [block],
      };
      setActiveWorkout(workout);
      setEditingWorkoutId(null);
      setIsOverlayOpen(true);
      await persistDraft(workout, null);
    },
    [
      activeWorkout,
      editingWorkoutId,
      persistDraft,
      settings.defaultRestSeconds,
      showToast,
      updateActiveWorkout,
    ],
  );

  const startFromRoutine = useCallback(
    async (routine: Routine, date?: string) => {
      const targetDate = date ?? formatDate(new Date());
      const [allExercises, pastWorkouts] = await Promise.all([
        db.exercises.toArray(),
        db.workouts.toArray(),
      ]);
      const exMap = new Map(allExercises.map((e) => [e.id, e]));

      const workoutExercises: WorkoutExercise[] = [];
      for (const re of routine.exercises) {
        const ex = exMap.get(re.exerciseId);
        if (!ex) continue;
        const prev = getPreviousExerciseSets(ex.id, ex.name, pastWorkouts);
        workoutExercises.push({
          id: createId('we'),
          exerciseId: ex.id,
          exerciseName: ex.name,
          type: ex.type,
          bodyPart: ex.bodyPart,
          restSeconds: re.defaultRestSeconds ?? ex.defaultRestSeconds ?? settings.defaultRestSeconds,
          supersetGroupId: re.supersetGroupId ?? null,
          notes: re.notes,
          sets: buildInitialSetsForExercise(ex, re.targetSets, prev?.sets ?? null),
        });
      }

      const workout: Workout = {
        id: createId('wk'),
        date: targetDate,
        name: routine.name,
        routineId: routine.id,
        startedAt: Date.now(),
        finishedAt: null,
        exercises: workoutExercises,
      };
      setActiveWorkout(workout);
      setEditingWorkoutId(null);
      setIsOverlayOpen(true);
      await persistDraft(workout, null);
    },
    [persistDraft, settings.defaultRestSeconds],
  );

  const startRepeatWorkout = useCallback(
    async (source: Workout, date?: string) => {
      const targetDate = date ?? formatDate(new Date());
      const workout: Workout = {
        id: createId('wk'),
        date: targetDate,
        name: source.name,
        routineId: source.routineId ?? null,
        startedAt: Date.now(),
        finishedAt: null,
        exercises: source.exercises.map((ex) => ({
          ...ex,
          id: createId('we'),
          sets: ex.sets.map((s) => ({
            ...s,
            id: createId('set'),
            completed: false,
          })),
        })),
      };
      setActiveWorkout(workout);
      setEditingWorkoutId(null);
      setIsOverlayOpen(true);
      await persistDraft(workout, null);
    },
    [persistDraft],
  );

  const editExistingWorkout = useCallback(
    async (workout: Workout) => {
      const cloned: Workout = JSON.parse(JSON.stringify(workout));
      setActiveWorkout(cloned);
      setEditingWorkoutId(workout.id);
      setIsOverlayOpen(true);
      await persistDraft(cloned, workout.id);
    },
    [persistDraft],
  );

  const addExercisesToActive = useCallback(
    async (exercisesToAdd: Exercise[]) => {
      if (exercisesToAdd.length === 0) return;
      const pastWorkouts = await db.workouts.toArray();
      const newBlocks: WorkoutExercise[] = exercisesToAdd.map((ex) => {
        const prev = getPreviousExerciseSets(ex.id, ex.name, pastWorkouts, editingWorkoutId);
        return {
          id: createId('we'),
          exerciseId: ex.id,
          exerciseName: ex.name,
          type: ex.type,
          bodyPart: ex.bodyPart,
          restSeconds: ex.defaultRestSeconds ?? settings.defaultRestSeconds,
          sets: buildInitialSetsForExercise(ex, prev ? prev.sets.length : 1, prev?.sets ?? null),
        };
      });

      updateActiveWorkout((prev) => ({
        ...prev,
        exercises: [...prev.exercises, ...newBlocks],
      }));
    },
    [editingWorkoutId, settings.defaultRestSeconds, updateActiveWorkout],
  );

  const resetRestTimer = useCallback(() => {
    setRestTimer((prev) => ({
      ...prev,
      isRunning: false,
      remainingSeconds: prev.totalSeconds,
      elapsedSeconds: 0,
      targetEndAt: null,
      startedAt: null,
      pausedRemaining: prev.totalSeconds,
      pausedElapsed: 0,
    }));
  }, []);

  const finishActiveWorkout = useCallback(
    async (overrides?: { name?: string; notes?: string; date?: string }) => {
      if (!activeWorkout) return null;
      const now = Date.now();
      const cleanedExercises = activeWorkout.exercises
        .map((ex) => ({
          ...ex,
          sets: ex.sets.filter((s) => s.completed),
        }))
        .filter((ex) => ex.sets.length > 0);

      const durationSec = editingWorkoutId
        ? (activeWorkout.durationSec ?? Math.max(60, Math.floor(((activeWorkout.finishedAt ?? now) - activeWorkout.startedAt) / 1000)))
        : Math.max(60, Math.floor((now - activeWorkout.startedAt) / 1000));

      const finalWorkout: Workout = {
        ...activeWorkout,
        name: overrides?.name?.trim() || activeWorkout.name || '訓練紀錄',
        notes: overrides?.notes !== undefined ? overrides.notes.trim() : activeWorkout.notes,
        date: overrides?.date || activeWorkout.date,
        finishedAt: editingWorkoutId ? (activeWorkout.finishedAt ?? now) : now,
        durationSec,
        exercises: cleanedExercises,
      };

      const historical = await db.workouts.toArray();
      const prs = editingWorkoutId ? [] : detectNewPRs(finalWorkout, historical);

      await db.workouts.put(finalWorkout);
      await persistDraft(null, null);
      setActiveWorkout(null);
      setEditingWorkoutId(null);
      setIsOverlayOpen(false);
      resetRestTimer();

      const summary: CompletedWorkoutSummary = { workout: finalWorkout, prs };
      if (!editingWorkoutId) {
        setLastCompleted(summary);
      } else {
        showToast('已更新訓練紀錄');
      }
      return summary;
    },
    [activeWorkout, editingWorkoutId, persistDraft, resetRestTimer, showToast],
  );

  const discardActiveWorkout = useCallback(async () => {
    await persistDraft(null, null);
    setActiveWorkout(null);
    setEditingWorkoutId(null);
    setIsOverlayOpen(false);
    resetRestTimer();
  }, [persistDraft, resetRestTimer]);

  const triggerRestTimer = useCallback((seconds: number, label?: string) => {
    const safeSec = Math.max(10, seconds);
    const now = Date.now();
    setRestTimer((prev) => {
      if (prev.mode === 'stopwatch') {
        return {
          ...prev,
          mode: 'stopwatch',
          isRunning: true,
          elapsedSeconds: 0,
          startedAt: now,
          targetEndAt: null,
          pausedElapsed: 0,
          exerciseLabel: label,
        };
      }
      return {
        ...prev,
        mode: 'countdown',
        isRunning: true,
        totalSeconds: safeSec,
        remainingSeconds: safeSec,
        elapsedSeconds: 0,
        targetEndAt: now + safeSec * 1000,
        startedAt: null,
        pausedRemaining: safeSec,
        pausedElapsed: 0,
        exerciseLabel: label,
      };
    });
  }, []);

  const startRestCountdown = useCallback((seconds: number, label?: string) => {
    const safeSec = Math.max(10, seconds);
    const now = Date.now();
    setRestTimer({
      mode: 'countdown',
      isRunning: true,
      totalSeconds: safeSec,
      remainingSeconds: safeSec,
      elapsedSeconds: 0,
      targetEndAt: now + safeSec * 1000,
      startedAt: null,
      pausedRemaining: safeSec,
      pausedElapsed: 0,
      exerciseLabel: label,
    });
  }, []);

  const startRestStopwatch = useCallback((label?: string) => {
    const now = Date.now();
    setRestTimer((prev) => ({
      ...prev,
      mode: 'stopwatch',
      isRunning: true,
      elapsedSeconds: 0,
      startedAt: now,
      targetEndAt: null,
      pausedElapsed: 0,
      exerciseLabel: label ?? prev.exerciseLabel,
    }));
  }, []);

  const toggleRestPause = useCallback(() => {
    const now = Date.now();
    setRestTimer((prev) => {
      if (prev.isRunning) {
        return {
          ...prev,
          isRunning: false,
          targetEndAt: null,
          startedAt: null,
          pausedRemaining: prev.remainingSeconds,
          pausedElapsed: prev.elapsedSeconds,
        };
      }
      if (prev.mode === 'countdown') {
        const resumeSec = prev.pausedRemaining > 0 ? prev.pausedRemaining : prev.totalSeconds;
        return {
          ...prev,
          isRunning: true,
          remainingSeconds: resumeSec,
          targetEndAt: now + resumeSec * 1000,
        };
      }
      return {
        ...prev,
        isRunning: true,
        startedAt: now - prev.pausedElapsed * 1000,
      };
    });
  }, []);

  const adjustRestSeconds = useCallback((delta: number) => {
    const now = Date.now();
    setRestTimer((prev) => {
      if (prev.mode !== 'countdown') return prev;
      const nextRem = Math.max(5, prev.remainingSeconds + delta);
      const nextTotal = Math.max(nextRem, prev.totalSeconds + (delta > 0 ? delta : 0));
      return {
        ...prev,
        totalSeconds: nextTotal,
        remainingSeconds: nextRem,
        pausedRemaining: nextRem,
        targetEndAt: prev.isRunning ? now + nextRem * 1000 : null,
      };
    });
  }, []);

  const switchRestMode = useCallback(
    (mode: 'countdown' | 'stopwatch') => {
      void updateAppSettings({ restTimerMode: mode });
      const now = Date.now();
      setRestTimer((prev) => {
        if (mode === 'stopwatch') {
          return {
            ...prev,
            mode: 'stopwatch',
            isRunning: prev.isRunning,
            elapsedSeconds: 0,
            startedAt: prev.isRunning ? now : null,
            targetEndAt: null,
            pausedElapsed: 0,
          };
        }
        const sec = Math.max(10, settings.defaultRestSeconds);
        return {
          ...prev,
          mode: 'countdown',
          isRunning: prev.isRunning,
          totalSeconds: sec,
          remainingSeconds: sec,
          elapsedSeconds: 0,
          targetEndAt: prev.isRunning ? now + sec * 1000 : null,
          startedAt: null,
          pausedRemaining: sec,
          pausedElapsed: 0,
        };
      });
    },
    [settings.defaultRestSeconds],
  );

  const value = useMemo<WorkoutContextValue>(
    () => ({
      settings,
      activeWorkout,
      editingWorkoutId,
      isOverlayOpen,
      openOverlay: () => setIsOverlayOpen(true),
      minimizeOverlay: () => setIsOverlayOpen(false),
      startBlankWorkout,
      startWithExercise,
      startFromRoutine,
      startRepeatWorkout,
      editExistingWorkout,
      updateActiveWorkout,
      addExercisesToActive,
      finishActiveWorkout,
      discardActiveWorkout,
      restTimer,
      triggerRestTimer,
      startRestCountdown,
      startRestStopwatch,
      toggleRestPause,
      adjustRestSeconds,
      resetRestTimer,
      switchRestMode,
      lastCompleted,
      dismissCompletedSummary: () => setLastCompleted(null),
      toastMessage,
      showToast,
    }),
    [
      settings,
      activeWorkout,
      editingWorkoutId,
      isOverlayOpen,
      startBlankWorkout,
      startWithExercise,
      startFromRoutine,
      startRepeatWorkout,
      editExistingWorkout,
      updateActiveWorkout,
      addExercisesToActive,
      finishActiveWorkout,
      discardActiveWorkout,
      restTimer,
      triggerRestTimer,
      startRestCountdown,
      startRestStopwatch,
      toggleRestPause,
      adjustRestSeconds,
      resetRestTimer,
      switchRestMode,
      lastCompleted,
      toastMessage,
      showToast,
    ],
  );

  return <WorkoutContext.Provider value={value}>{children}</WorkoutContext.Provider>;
};

export function useWorkout() {
  const ctx = useContext(WorkoutContext);
  if (!ctx) throw new Error('useWorkout must be used within WorkoutProvider');
  return ctx;
}
