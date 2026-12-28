import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookmarkPlus,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Plus,
  RotateCcw,
  StickyNote,
  Trash2,
  Trophy,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useWorkout } from '@/context/WorkoutContext';
import { BODY_PART_LABELS, ROUTINE_COLORS, SET_TAG_LABELS } from '@/data/defaultExercises';
import { createId, db } from '@/db/database';
import { cn } from '@/lib/utils';
import type { Workout } from '@/types/fitness';
import {
  calculateOneRM,
  calculateSetVolume,
  calculateWorkoutSummary,
  formatDate,
  formatDuration,
  formatSetBrief,
  formatWeight,
  round1,
} from '@/utils/calculations';

interface WorkoutPRInfo {
  count: number;
  exerciseIds: Set<string>;
}

export const HistoryPage: React.FC = () => {
  const { settings, startBlankWorkout, startRepeatWorkout, editExistingWorkout, showToast } =
    useWorkout();

  const workouts = useLiveQuery(() => db.workouts.toArray(), []) ?? [];
  const todayStr = formatDate(new Date());

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [viewMode, setViewMode] = useState<'calendar' | 'all'>('calendar');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const workoutsByDate = useMemo(() => {
    const map = new Map<string, Workout[]>();
    for (const w of workouts) {
      if (!map.has(w.date)) map.set(w.date, []);
      map.get(w.date)!.push(w);
    }
    return map;
  }, [workouts]);

  /** O(N) chronological pass matching detectNewPRs semantics to highlight PR sessions & exercises */
  const workoutPRMap = useMemo(() => {
    const result = new Map<string, WorkoutPRInfo>();
    const chronological = [...workouts].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.startedAt - b.startedAt;
    });

    const runningBest = new Map<
      string,
      { maxWeight: number; maxOneRM: number; maxVolume: number; sessions: number }
    >();

    for (const wk of chronological) {
      const prExIds = new Set<string>();
      let prCount = 0;

      for (const ex of wk.exercises) {
        if (ex.type === 'cardio') continue;
        const completed = ex.sets.filter((s) => s.completed);
        if (completed.length === 0) continue;

        let curWeight = 0;
        let curOneRM = 0;
        let curVolume = 0;

        for (const s of completed) {
          const w = s.weightKg ?? 0;
          const r = s.reps ?? 0;
          if (w > curWeight) curWeight = round1(w);
          const est = calculateOneRM(w, r);
          if (est > curOneRM) curOneRM = est;
          curVolume = round1(curVolume + calculateSetVolume(s));
        }

        const key = ex.exerciseId || ex.exerciseName.trim();
        const prev = runningBest.get(key);

        if (prev && prev.sessions > 0) {
          let hit = false;
          if (curWeight > prev.maxWeight && prev.maxWeight > 0) {
            prCount += 1;
            hit = true;
          } else if (curOneRM > prev.maxOneRM && prev.maxOneRM > 0) {
            prCount += 1;
            hit = true;
          }
          if (curVolume > prev.maxVolume && prev.maxVolume > 0) {
            prCount += 1;
            hit = true;
          }
          if (hit) {
            prExIds.add(ex.id);
          }
        }

        runningBest.set(key, {
          maxWeight: Math.max(prev?.maxWeight ?? 0, curWeight),
          maxOneRM: Math.max(prev?.maxOneRM ?? 0, curOneRM),
          maxVolume: Math.max(prev?.maxVolume ?? 0, curVolume),
          sessions: (prev?.sessions ?? 0) + 1,
        });
      }

      if (prCount > 0) {
        result.set(wk.id, { count: prCount, exerciseIds: prExIds });
      }
    }

    return result;
  }, [workouts]);

  const monthPrefix = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, '0')}`;
  const monthStats = useMemo(() => {
    const days = new Set<string>();
    let volume = 0;
    for (const w of workouts) {
      if (w.date.startsWith(monthPrefix)) {
        days.add(w.date);
        volume += calculateWorkoutSummary(w).totalVolumeKg;
      }
    }
    return { days: days.size, volume: Math.round(volume * 1000) / 1000 };
  }, [monthPrefix, workouts]);

  const displayedWorkouts = useMemo(() => {
    const list = viewMode === 'calendar' ? (workoutsByDate.get(selectedDate) ?? []) : workouts;
    return [...list].sort((a, b) => {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.startedAt - a.startedAt;
    });
  }, [selectedDate, viewMode, workouts, workoutsByDate]);

  const handleSaveAsRoutine = async (wk: Workout) => {
    const routineCount = await db.routines.count();
    await db.routines.put({
      id: createId('routine'),
      name: `${wk.name} 課表`,
      description: `建立自 ${wk.date}`,
      color: ROUTINE_COLORS[routineCount % ROUTINE_COLORS.length],
      sortOrder: routineCount,
      updatedAt: Date.now(),
      exercises: wk.exercises.map((ex) => ({
        id: createId('re'),
        exerciseId: ex.exerciseId,
        targetSets: Math.max(1, ex.sets.filter((s) => s.completed).length),
        defaultRestSeconds: ex.restSeconds,
        supersetGroupId: ex.supersetGroupId ?? null,
        notes: ex.notes,
      })),
    });
    showToast(`已存為課表「${wk.name} 課表」`);
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    await db.workouts.delete(deleteId);
    setDeleteId(null);
    showToast('已刪除紀錄');
  };

  const daysInMonth = new Date(
    currentMonth.getFullYear(),
    currentMonth.getMonth() + 1,
    0,
  ).getDate();
  const firstDayOfWeek = new Date(
    currentMonth.getFullYear(),
    currentMonth.getMonth(),
    1,
  ).getDay();

  const isViewingCurrentMonth =
    currentMonth.getFullYear() === new Date().getFullYear() &&
    currentMonth.getMonth() === new Date().getMonth();

  const handleJumpToday = () => {
    const now = new Date();
    setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDate(todayStr);
  };

  return (
    <div className="space-y-5 animate-enter">
      {/* Sticky Header: Title + Segmented Toggle + Compact Monthly Summary Strip */}
      <header className="sticky top-14 lg:top-0 z-10 -mx-4 sm:-mx-6 px-4 sm:px-6 pt-1 pb-3 bg-background border-b border-border/60 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">歷史</h1>
          <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as 'calendar' | 'all')}>
            <TabsList className="bg-surface-well border border-border/60 p-1">
              <TabsTrigger value="calendar" className="px-3 text-xs">
                月曆
              </TabsTrigger>
              <TabsTrigger value="all" className="px-3 text-xs tabular-nums">
                全部 ({workouts.length})
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div className="rounded-xl bg-surface-well border border-border/60 px-3.5 py-2 flex items-center justify-between gap-2">
          <p className="text-xs sm:text-sm font-medium text-foreground tabular-nums truncate">
            {currentMonth.getFullYear()}年 {currentMonth.getMonth() + 1}月 · 訓練 {monthStats.days}{' '}
            天 · {formatWeight(monthStats.volume, settings.weightUnit)}
          </p>
          <Button
            size="sm"
            className="h-8 rounded-full px-3 text-xs shrink-0 shadow-xs"
            onClick={() => void startBlankWorkout(viewMode === 'calendar' ? selectedDate : todayStr)}
          >
            <Plus className="w-3.5 h-3.5" /> 補記當日
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {viewMode === 'calendar' && (
          <Card className="lg:col-span-5 bg-card border-border/80 shadow-xs">
            <CardContent className="p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 rounded-lg hover:bg-surface-well"
                  onClick={() =>
                    setCurrentMonth(
                      new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1),
                    )
                  }
                  aria-label="上個月"
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <div className="text-center flex flex-col items-center">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-foreground tabular-nums">
                      {currentMonth.getFullYear()}年 {currentMonth.getMonth() + 1}月
                    </span>
                    {!isViewingCurrentMonth && (
                      <button
                        type="button"
                        onClick={handleJumpToday}
                        className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-highlight-soft text-highlight-text hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        今天
                      </button>
                    )}
                  </div>
                  <div className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                    {monthStats.days} 天 · {formatWeight(monthStats.volume, settings.weightUnit)}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 rounded-lg hover:bg-surface-well"
                  onClick={() =>
                    setCurrentMonth(
                      new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1),
                    )
                  }
                  aria-label="下個月"
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center">
                {['日', '一', '二', '三', '四', '五', '六'].map((d) => (
                  <div key={d} className="text-[11px] font-medium text-muted-foreground py-1">
                    {d}
                  </div>
                ))}
                {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                  <div key={`e-${i}`} className="h-10" />
                ))}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const day = idx + 1;
                  const dateStr = `${monthPrefix}-${String(day).padStart(2, '0')}`;
                  const dayWorkouts = workoutsByDate.get(dateStr) ?? [];
                  const hasStrength = dayWorkouts.some((w) =>
                    w.exercises.some((e) => e.type === 'strength'),
                  );
                  const hasCardio = dayWorkouts.some((w) =>
                    w.exercises.some((e) => e.type === 'cardio'),
                  );
                  const hasInterval = dayWorkouts.some((w) =>
                    w.exercises.some((e) => e.type === 'interval'),
                  );
                  const isSelected = dateStr === selectedDate;
                  const isToday = dateStr === todayStr;

                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedDate(dateStr)}
                      className={cn(
                        'h-10 rounded-lg flex flex-col items-center justify-center relative transition-all tabular-nums cursor-pointer',
                        isSelected
                          ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                          : dayWorkouts.length > 0
                          ? 'bg-highlight-soft text-highlight-text border border-highlight/35 font-semibold hover:bg-highlight/20'
                          : 'text-muted-foreground hover:bg-surface-well hover:text-foreground',
                        isToday && !isSelected && 'ring-2 ring-primary/50',
                      )}
                    >
                      <span className="text-xs leading-none">{day}</span>
                      {dayWorkouts.length > 0 && (
                        <div className="flex gap-0.5 mt-1">
                          {hasStrength && (
                            <span
                              className={cn(
                                'w-1.5 h-1.5 rounded-full',
                                isSelected ? 'bg-primary-foreground' : 'bg-primary',
                              )}
                            />
                          )}
                          {hasCardio && (
                            <span
                              className={cn(
                                'w-1.5 h-1.5 rounded-full',
                                isSelected ? 'bg-primary-foreground/80' : 'bg-highlight',
                              )}
                            />
                          )}
                          {hasInterval && (
                            <span
                              className={cn(
                                'w-1.5 h-1.5 rounded-full',
                                isSelected ? 'bg-primary-foreground/60' : 'bg-success',
                              )}
                            />
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-center gap-4 text-[11px] text-muted-foreground pt-2 border-t border-border">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-primary" /> 重訓
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-highlight" /> 有氧
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-success" /> 計時
                </span>
              </div>
            </CardContent>
          </Card>
        )}

        <div
          className={
            viewMode === 'calendar'
              ? 'lg:col-span-7 space-y-4'
              : 'lg:col-span-12 space-y-4'
          }
        >
          {viewMode === 'calendar' && (
            <div className="flex items-center justify-between px-0.5">
              <div className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-primary" />
                <span>{selectedDate}</span>
                {selectedDate === todayStr && (
                  <span className="px-1.5 py-0.5 rounded bg-highlight-soft text-highlight-text text-[10px] font-semibold">
                    今天
                  </span>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => void startBlankWorkout(selectedDate)}
              >
                <Plus className="w-3.5 h-3.5" /> 補記當日
              </Button>
            </div>
          )}

          {displayedWorkouts.length === 0 ? (
            <Card className="bg-card border-border/80">
              <CardContent className="p-10 text-center space-y-3">
                <p className="text-xs text-muted-foreground">
                  {viewMode === 'calendar' ? `${selectedDate} 無訓練紀錄` : '尚無歷史紀錄'}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void startBlankWorkout(viewMode === 'calendar' ? selectedDate : todayStr)
                  }
                >
                  <Plus className="w-3.5 h-3.5" /> 新增紀錄
                </Button>
              </CardContent>
            </Card>
          ) : (
            displayedWorkouts.map((wk) => {
              const sum = calculateWorkoutSummary(wk);
              const prInfo = workoutPRMap.get(wk.id);

              return (
                <Card
                  key={wk.id}
                  className="overflow-hidden bg-card border-border/80 shadow-xs"
                >
                  <div className="p-4 sm:p-5 border-b border-border space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-base text-foreground truncate">
                            {wk.name}
                          </h3>
                          {prInfo && prInfo.count > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-highlight-soft text-highlight-text border border-highlight/25 text-[11px] font-semibold tabular-nums shrink-0">
                              <Trophy className="w-3 h-3 text-highlight" />
                              {prInfo.count} 項新 PR
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-2 mt-1 tabular-nums">
                          <span>{wk.date}</span>
                          {wk.durationSec ? (
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {formatDuration(wk.durationSec)}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {/* Anti-Accidental-Delete Action Bar with vertical divider */}
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-surface-well text-muted-foreground hover:text-foreground hover:bg-accent"
                          onClick={() => void editExistingWorkout(wk)}
                          title="編輯"
                          aria-label="編輯紀錄"
                        >
                          <Edit3 className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-surface-well text-primary hover:bg-primary/10"
                          onClick={() => void startRepeatWorkout(wk)}
                          title="再練一次"
                          aria-label="再練一次"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg bg-surface-well text-muted-foreground hover:text-foreground hover:bg-accent"
                          onClick={() => void handleSaveAsRoutine(wk)}
                          title="存成課表"
                          aria-label="存成課表"
                        >
                          <BookmarkPlus className="w-4 h-4" />
                        </Button>
                        <span
                          className="w-px h-5 bg-border mx-1 shrink-0"
                          aria-hidden="true"
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          onClick={() => setDeleteId(wk.id)}
                          title="刪除"
                          aria-label="刪除紀錄"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>

                    {/* Recessed Summary Stat Strip */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 rounded-lg bg-surface-well border border-border/50 text-xs tabular-nums">
                      {sum.totalVolumeKg > 0 && (
                        <>
                          <span className="font-mono font-semibold text-foreground">
                            總容量 {formatWeight(sum.totalVolumeKg, settings.weightUnit)}
                          </span>
                          <span className="text-muted-foreground/50" aria-hidden="true">
                            ·
                          </span>
                        </>
                      )}
                      <span className="font-mono font-medium text-foreground">
                        有效組數 {sum.effectiveSets} 組
                      </span>
                      {sum.totalCardioMin > 0 && (
                        <>
                          <span className="text-muted-foreground/50" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-medium text-success">
                            有氧 {sum.totalCardioMin} 分
                          </span>
                        </>
                      )}
                    </div>

                    {wk.notes && (
                      <p className="text-xs text-muted-foreground bg-surface-well px-3 py-2 rounded-lg leading-relaxed">
                        {wk.notes}
                      </p>
                    )}
                  </div>

                  {/* Per-Exercise Breakdown & Highlighted Inline Notes */}
                  <div className="divide-y divide-border/70">
                    {wk.exercises.map((ex, eIdx) => {
                      const isPrExercise = prInfo?.exerciseIds.has(ex.id) ?? false;
                      const completedSets = ex.sets.filter((s) => s.completed);

                      return (
                        <div key={ex.id} className="px-4 sm:px-5 py-3.5 space-y-2.5">
                          <div className="flex items-center gap-2 min-w-0 flex-wrap">
                            <span className="text-xs font-mono text-muted-foreground w-4 shrink-0 tabular-nums">
                              {eIdx + 1}.
                            </span>
                            <span className="font-semibold text-sm text-foreground truncate">
                              {ex.exerciseName}
                            </span>
                            <Badge variant="secondary" className="shrink-0 text-[11px]">
                              {BODY_PART_LABELS[ex.bodyPart]}
                            </Badge>
                            {isPrExercise && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-highlight-soft text-highlight-text text-[10px] font-bold tracking-wide shrink-0">
                                PR
                              </span>
                            )}
                          </div>

                          {completedSets.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pl-6">
                              {completedSets.map((s, sIdx) => (
                                <div
                                  key={s.id}
                                  className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums"
                                >
                                  <span
                                    className={cn(
                                      'font-mono w-6 text-[11px] shrink-0',
                                      s.tag !== 'normal'
                                        ? 'font-semibold text-highlight-text'
                                        : 'text-muted-foreground',
                                    )}
                                  >
                                    {s.tag !== 'normal'
                                      ? SET_TAG_LABELS[s.tag].short
                                      : `#${sIdx + 1}`}
                                  </span>
                                  <span className="font-mono font-medium text-foreground">
                                    {formatSetBrief(s, ex.type, settings.weightUnit)}
                                  </span>
                                  {s.rpe ? (
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] px-1.5 py-0 font-mono"
                                    >
                                      RPE {s.rpe}
                                    </Badge>
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Carbon-inspired Highlighted Per-Exercise Inline Notes */}
                          {ex.notes && (
                            <div className="ml-6 flex items-start gap-2 bg-surface-well border-l-2 border-highlight px-2.5 py-1.5 rounded-r-md text-xs text-highlight-text">
                              <StickyNote className="w-3.5 h-3.5 shrink-0 mt-0.5 text-highlight" />
                              <span className="leading-relaxed">{ex.notes}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      </div>

      <Dialog open={Boolean(deleteId)} onOpenChange={(open) => !open && setDeleteId(null)}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>刪除訓練紀錄？</DialogTitle>
            <DialogDescription>此操作無法復原。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>
              取消
            </Button>
            <Button variant="destructive" onClick={() => void confirmDelete()}>
              確認刪除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
