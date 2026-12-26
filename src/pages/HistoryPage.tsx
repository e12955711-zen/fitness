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
  calculateWorkoutSummary,
  formatDate,
  formatDuration,
  formatSetBrief,
  formatWeight,
} from '@/utils/calculations';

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
    return { days: days.size, volume: Math.round(volume * 10) / 10 };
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

  return (
    <div className="space-y-5 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">歷史</h1>
        <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as 'calendar' | 'all')}>
          <TabsList>
            <TabsTrigger value="calendar">月曆</TabsTrigger>
            <TabsTrigger value="all">全部 ({workouts.length})</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {viewMode === 'calendar' && (
          <Card className="lg:col-span-5">
            <CardContent className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() =>
                    setCurrentMonth(
                      new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1),
                    )
                  }
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <div className="text-center">
                  <div className="font-semibold text-sm text-foreground tabular-nums">
                    {currentMonth.getFullYear()}年 {currentMonth.getMonth() + 1}月
                  </div>
                  <div className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                    {monthStats.days} 天 · {formatWeight(monthStats.volume, settings.weightUnit)}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() =>
                    setCurrentMonth(
                      new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1),
                    )
                  }
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center">
                {['日', '一', '二', '三', '四', '五', '六'].map((d) => (
                  <div key={d} className="text-[11px] font-medium text-muted-foreground py-1">
                    {d}
                  </div>
                ))}
                {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                  <div key={`e-${i}`} className="h-9" />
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
                        'h-9 rounded-lg flex flex-col items-center justify-center relative transition-colors tabular-nums cursor-pointer',
                        isSelected
                          ? 'bg-primary text-primary-foreground font-semibold'
                          : dayWorkouts.length > 0
                          ? 'bg-secondary text-foreground font-medium hover:bg-accent'
                          : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                        isToday && !isSelected && 'ring-1 ring-foreground/40',
                      )}
                    >
                      <span className="text-xs leading-none">{day}</span>
                      {dayWorkouts.length > 0 && !isSelected && (
                        <div className="flex gap-0.5 mt-1">
                          {hasStrength && <span className="w-1 h-1 rounded-full bg-emerald-500" />}
                          {hasCardio && <span className="w-1 h-1 rounded-full bg-amber-500" />}
                          {hasInterval && <span className="w-1 h-1 rounded-full bg-violet-500" />}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-center gap-4 text-[11px] text-muted-foreground pt-1 border-t border-border">
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> 重訓
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> 有氧
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-violet-500" /> 計時
                </span>
              </div>
            </CardContent>
          </Card>
        )}

        <div className={viewMode === 'calendar' ? 'lg:col-span-7 space-y-3.5' : 'lg:col-span-12 space-y-3.5'}>
          {viewMode === 'calendar' && (
            <div className="flex items-center justify-between">
              <div className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 tabular-nums">
                <Calendar className="w-3.5 h-3.5" /> {selectedDate}
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => void startBlankWorkout(selectedDate)}
              >
                <Plus className="w-3.5 h-3.5" /> 補記當日
              </Button>
            </div>
          )}

          {displayedWorkouts.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center space-y-3">
                <p className="text-xs text-muted-foreground">
                  {viewMode === 'calendar' ? `${selectedDate} 無訓練紀錄` : '尚無歷史紀錄'}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void startBlankWorkout(viewMode === 'calendar' ? selectedDate : todayStr)}
                >
                  <Plus className="w-3.5 h-3.5" /> 新增紀錄
                </Button>
              </CardContent>
            </Card>
          ) : (
            displayedWorkouts.map((wk) => {
              const sum = calculateWorkoutSummary(wk);
              return (
                <Card key={wk.id} className="overflow-hidden">
                  <div className="p-4 border-b border-border space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-base text-foreground">{wk.name}</h3>
                        <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5 tabular-nums">
                          <span>{wk.date}</span>
                          {wk.durationSec ? (
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {formatDuration(wk.durationSec)}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => void editExistingWorkout(wk)}
                          title="編輯"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => void startRepeatWorkout(wk)}
                          title="再練一次"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => void handleSaveAsRoutine(wk)}
                          title="存成課表"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setDeleteId(wk.id)}
                          className="hover:text-destructive"
                          title="刪除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 tabular-nums">
                      {sum.totalVolumeKg > 0 && (
                        <Badge variant="secondary">
                          總容量 {formatWeight(sum.totalVolumeKg, settings.weightUnit)}
                        </Badge>
                      )}
                      <Badge variant="outline">有效組數 {sum.effectiveSets}</Badge>
                      {sum.totalCardioMin > 0 && (
                        <Badge variant="outline">有氧 {sum.totalCardioMin} 分</Badge>
                      )}
                    </div>

                    {wk.notes && (
                      <p className="text-xs text-muted-foreground bg-muted/40 px-3 py-2 rounded-lg">
                        {wk.notes}
                      </p>
                    )}
                  </div>

                  <div className="divide-y divide-border">
                    {wk.exercises.map((ex, eIdx) => (
                      <div key={ex.id} className="px-4 py-3 space-y-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-mono text-muted-foreground w-4 shrink-0">
                            {eIdx + 1}.
                          </span>
                          <span className="font-medium text-sm text-foreground truncate">
                            {ex.exerciseName}
                          </span>
                          <Badge variant="outline" className="shrink-0">
                            {BODY_PART_LABELS[ex.bodyPart]}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pl-6">
                          {ex.sets
                            .filter((s) => s.completed)
                            .map((s, sIdx) => (
                              <div
                                key={s.id}
                                className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums"
                              >
                                <span className="font-mono w-6">
                                  {s.tag !== 'normal' ? SET_TAG_LABELS[s.tag].short : `#${sIdx + 1}`}
                                </span>
                                <span className="font-medium text-foreground">
                                  {formatSetBrief(s, ex.type, settings.weightUnit)}
                                </span>
                                {s.rpe ? <Badge variant="outline">RPE {s.rpe}</Badge> : null}
                              </div>
                            ))}
                        </div>

                        {ex.notes && (
                          <div className="pl-6 pt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                            <StickyNote className="w-3 h-3 shrink-0" />
                            <span>{ex.notes}</span>
                          </div>
                        )}
                      </div>
                    ))}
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
