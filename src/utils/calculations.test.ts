import { describe, expect, it } from 'vitest';
import type { Workout } from '../types/fitness';
import {
  calculateMuscleDistribution,
  calculateOneRM,
  calculateSetVolume,
  calculateWeeklyProgress,
  calculateWorkoutSummary,
  detectNewPRs,
  displayToKg,
  getExerciseHistoryStats,
  getPreviousExerciseSets,
  kgToDisplay,
} from './calculations';

describe('calculations', () => {
  it('calculates Epley 1RM accurately', () => {
    expect(calculateOneRM(100, 1)).toBe(100);
    expect(calculateOneRM(100, 10)).toBe(133.3);
    expect(calculateOneRM(60, 12)).toBe(84);
    expect(calculateOneRM(0, 10)).toBe(0);
    expect(calculateOneRM(80, 0)).toBe(0);
  });

  it('excludes warmup and incomplete sets from volume', () => {
    expect(calculateSetVolume({ id: '1', tag: 'normal', weightKg: 80, reps: 10, completed: true })).toBe(800);
    expect(calculateSetVolume({ id: '2', tag: 'warmup', weightKg: 40, reps: 12, completed: true })).toBe(0);
    expect(calculateSetVolume({ id: '3', tag: 'normal', weightKg: 80, reps: 10, completed: false })).toBe(0);
    expect(calculateSetVolume({ id: '4', tag: 'failure', weightKg: 70, reps: 8, completed: true })).toBe(560);
  });

  it('converts between kg and lb consistently and preserves up to 3 decimals', () => {
    expect(kgToDisplay(100, 'kg')).toBe(100);
    expect(kgToDisplay(7.125, 'kg')).toBe(7.125);
    expect(kgToDisplay(7.505, 'kg')).toBe(7.505);
    expect(kgToDisplay(7.1256, 'kg')).toBe(7.126);
    expect(kgToDisplay(100, 'lb')).toBe(220.462);
    expect(displayToKg(220.462, 'lb')).toBeCloseTo(100, 2);
    expect(calculateSetVolume({ id: 'd1', tag: 'normal', weightKg: 7.125, reps: 10, completed: true })).toBe(71.25);
  });

  it('summarizes mixed strength + cardio workouts and detects PRs', () => {
    const pastWorkout: Workout = {
      id: 'wk-1',
      date: '2026-12-10',
      name: '推日',
      startedAt: 1000,
      finishedAt: 4600,
      exercises: [
        {
          id: 'we-1',
          exerciseId: 'ex-barbell-bench-press',
          exerciseName: '槓鈴平板臥推',
          type: 'strength',
          bodyPart: 'chest',
          sets: [
            { id: 's1', tag: 'warmup', weightKg: 40, reps: 10, completed: true },
            { id: 's2', tag: 'normal', weightKg: 80, reps: 8, completed: true },
            { id: 's3', tag: 'normal', weightKg: 80, reps: 8, completed: true },
          ],
        },
        {
          id: 'we-2',
          exerciseId: 'ex-treadmill',
          exerciseName: '跑步機',
          type: 'cardio',
          bodyPart: 'cardio',
          sets: [{ id: 's4', tag: 'normal', durationMin: 20, distanceKm: 3.2, completed: true }],
        },
      ],
    };

    const summary = calculateWorkoutSummary(pastWorkout);
    expect(summary.totalVolumeKg).toBe(1280); // 80*8*2, excludes warmup
    expect(summary.effectiveSets).toBe(2);
    expect(summary.warmupSets).toBe(1);
    expect(summary.totalCardioMin).toBe(20);
    expect(summary.totalDistanceKm).toBe(3.2);

    const newWorkout: Workout = {
      id: 'wk-2',
      date: '2026-12-17',
      name: '推日',
      startedAt: 2000,
      finishedAt: 5600,
      exercises: [
        {
          id: 'we-3',
          exerciseId: 'ex-barbell-bench-press',
          exerciseName: '槓鈴平板臥推',
          type: 'strength',
          bodyPart: 'chest',
          sets: [
            { id: 's5', tag: 'normal', weightKg: 85, reps: 8, completed: true },
            { id: 's6', tag: 'normal', weightKg: 85, reps: 8, completed: true },
          ],
        },
      ],
    };

    const prs = detectNewPRs(newWorkout, [pastWorkout]);
    expect(prs.some((p) => p.metric === 'maxWeight' && p.newValue === 85)).toBe(true);
    expect(prs.some((p) => p.metric === 'sessionVolume' && p.newValue === 1360)).toBe(true);

    const prev = getPreviousExerciseSets('ex-barbell-bench-press', '槓鈴平板臥推', [pastWorkout, newWorkout], 'wk-2');
    expect(prev?.date).toBe('2026-12-10');
    expect(prev?.sets.length).toBe(3);

    const history = getExerciseHistoryStats('ex-barbell-bench-press', '槓鈴平板臥推', [pastWorkout, newWorkout]);
    expect(history.totalSessions).toBe(2);
    expect(history.prWeightKg).toBe(85);
    expect(history.prVolumeKg).toBe(1360);
  });

  it('computes weekly progress, streaks and muscle distribution', () => {
    const mkWorkout = (id: string, date: string, bodyPart: 'chest' | 'back', weightKg: number): Workout => ({
      id,
      date,
      name: '訓練',
      startedAt: 1000,
      exercises: [
        {
          id: `we-${id}`,
          exerciseId: `ex-${bodyPart}`,
          exerciseName: bodyPart,
          type: 'strength',
          bodyPart,
          sets: [
            { id: `s-${id}-1`, tag: 'normal', weightKg, reps: 10, completed: true },
            { id: `s-${id}-2`, tag: 'normal', weightKg, reps: 10, completed: true },
          ],
        },
      ],
    });

    // Today is Sat 2026-12-26 (week Mon 2026-12-21)
    // Last week Mon 2026-12-14 -> 2 days
    // 2 weeks ago Mon 2026-12-07 -> 2 days
    const workouts: Workout[] = [
      mkWorkout('1', '2026-12-08', 'chest', 50),
      mkWorkout('2', '2026-12-10', 'back', 50),
      mkWorkout('3', '2026-12-15', 'chest', 60),
      mkWorkout('4', '2026-12-17', 'back', 60),
      mkWorkout('5', '2026-12-22', 'chest', 70),
      mkWorkout('6', '2026-12-24', 'chest', 70),
    ];

    const progress = calculateWeeklyProgress(workouts, 2, '2026-12-26');
    expect(progress.thisWeekDays).toBe(2);
    expect(progress.streakWeeks).toBe(3);
    expect(progress.thisWeekVolumeKg).toBe(2800);
    expect(progress.lastWeekVolumeKg).toBe(2400);
    expect(progress.volumeDeltaPct).toBe(17);

    const dist = calculateMuscleDistribution(workouts);
    expect(dist[0].bodyPart).toBe('chest');
    expect(dist[0].sets).toBe(8);
    expect(dist[1].bodyPart).toBe('back');
    expect(dist[1].sets).toBe(4);
  });
});
