import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, Clock, Dumbbell, Plus, Trash2, Trophy } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { useWorkout } from '@/context/WorkoutContext';
import { createId, db } from '@/db/database';
import type { Exercise } from '@/types/fitness';
import {
  calculateWorkoutSummary,
  formatDuration,
  formatWeight,
  getPreviousExerciseSets,
} from '@/utils/calculations';
import { ExerciseCard } from './ExerciseCard';
import { ExercisePickerModal } from './ExercisePickerModal';
import { RestTimerBar } from './RestTimerBar';

const SUPERSET_PALETTE = ['#8b5cf6', '#0ea5e9', '#f59e0b', '#ec4899'];

export const ActiveWorkoutOverlay: React.FC = () => {
  const {
    settings,
    activeWorkout,
    editingWorkoutId,
    isOverlayOpen,
    minimizeOverlay,
    updateActiveWorkout,
    addExercisesToActive,
    finishActiveWorkout,
    discardActiveWorkout,
    triggerRestTimer,
    showToast,
  } = useWorkout();

  const historicalWorkouts = useLiveQuery(() => db.workouts.toArray(), []) ?? [];

  const [elapsedSec, setElapsedSec] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [finishName, setFinishName] = useState('');
  const [finishDate, setFinishDate] = useState('');

  useEffect(() => {
    if (!activeWorkout) return;
    const tick = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - activeWorkout.startedAt) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeWorkout?.startedAt, activeWorkout]);

  const summary = useMemo(
    () => (activeWorkout ? calculateWorkoutSummary(activeWorkout) : null),
    [activeWorkout],
  );

  const supersetColorMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!activeWorkout) return map;
    let colorIdx = 0;
    for (const ex of activeWorkout.exercises) {
      if (ex.supersetGroupId && !map.has(ex.supersetGroupId)) {
        map.set(ex.supersetGroupId, SUPERSET_PALETTE[colorIdx % SUPERSET_PALETTE.length]);
        colorIdx += 1;
      }
    }
    return map;
  }, [activeWorkout]);

  if (!activeWorkout || !isOverlayOpen || !summary) return null;

  const openFinishDialog = () => {
    const completedCount = activeWorkout.exercises.reduce(
      (acc, ex) => acc + ex.sets.filter((s) => s.completed).length,
      0,
    );
    if (completedCount === 0) {
      showToast('請至少完成一組後再儲存');
      return;
    }
    setFinishName(activeWorkout.name);
    setFinishDate(activeWorkout.date);
    setFinishModalOpen(true);
  };

  const handleConfirmFinish = async () => {
    setFinishModalOpen(false);
    await finishActiveWorkout({
      name: finishName,
      date: finishDate,
    });
  };

  const handleMoveExercise = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= activeWorkout.exercises.length) return;
    updateActiveWorkout((prev) => {
      const next = [...prev.exercises];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, exercises: next };
    });
  };

  const handleToggleSuperset = (idx: number) => {
    updateActiveWorkout((prev) => {
      const next = [...prev.exercises];
      const cur = next[idx];
      if (cur.supersetGroupId) {
        const gid = cur.supersetGroupId;
        const members = next.filter((e) => e.supersetGroupId === gid);
        next[idx] = { ...cur, supersetGroupId: null };
        if (members.length <= 2) {
          for (let i = 0; i < next.length; i++) {
            if (next[i].supersetGroupId === gid) {
              next[i] = { ...next[i], supersetGroupId: null };
            }
          }
        }
      } else if (idx + 1 < next.length) {
        const gid = next[idx + 1].supersetGroupId ?? createId('ss');
        next[idx] = { ...cur, supersetGroupId: gid };
        next[idx + 1] = { ...next[idx + 1], supersetGroupId: gid };
      } else {
        showToast('需在下方再加入一個動作才能配對超級組');
      }
      return { ...prev, exercises: next };
    });
  };

  const handlePickerConfirm = async (picked: Exercise[]) => {
    if (replaceIndex !== null && picked[0]) {
      const ex = picked[0];
      updateActiveWorkout((prev) => {
        const next = [...prev.exercises];
        const old = next[replaceIndex];
        next[replaceIndex] = {
          ...old,
          exerciseId: ex.id,
          exerciseName: ex.name,
          type: ex.type,
          bodyPart: ex.bodyPart,
          restSeconds: ex.defaultRestSeconds ?? settings.defaultRestSeconds,
        };
        return { ...prev, exercises: next };
      });
      setReplaceIndex(null);
    } else {
      await addExercisesToActive(picked);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-background overflow-y-auto animate-enter">
      <div className="min-h-full flex flex-col">
        {/* 一體化 Sticky 頁首（頂部控制列 + 組間休息計時器合體，捲動絕不漂移重疊） */}
        <header className="sticky top-0 z-30 bg-background border-b border-border/90 shadow-xs">
          <div className="max-w-3xl mx-auto px-4 pt-3 pb-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={minimizeOverlay}
                  aria-label="縮小訓練視窗"
                  title="縮小至背景"
                  className="h-10 w-10 rounded-xl bg-surface-well border border-border/80 text-foreground inline-flex items-center justify-center shrink-0 hover:bg-secondary active:scale-95 transition-all cursor-pointer"
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
                <div className="min-w-0 flex-1">
                  <input
                    type="text"
                    aria-label="訓練名稱"
                    value={activeWorkout.name}
                    onChange={(e) =>
                      updateActiveWorkout((prev) => ({ ...prev, name: e.target.value }))
                    }
                    className="font-bold text-base text-foreground bg-transparent hover:bg-surface-well/60 focus:bg-surface-well focus:outline-none focus:ring-1 focus:ring-primary rounded-md px-1.5 -ml-1.5 py-0.5 w-full truncate transition-colors"
                  />
                  <div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground tabular-nums mt-0.5 truncate">
                    <span className="inline-flex items-center gap-1 text-highlight-text font-medium shrink-0">
                      <Clock className="w-3 h-3" />
                      {editingWorkoutId ? '編輯模式' : formatDuration(elapsedSec)}
                    </span>
                    <span className="text-border">·</span>
                    <span className="shrink-0">{summary.effectiveSets} 組</span>
                    {summary.totalVolumeKg > 0 && (
                      <>
                        <span className="text-border">·</span>
                        <span className="truncate">
                          {formatWeight(summary.totalVolumeKg, settings.weightUnit)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <Button
                variant="default"
                onClick={openFinishDialog}
                className="min-h-[40px] px-4 rounded-xl font-semibold shadow-xs shrink-0"
              >
                {editingWorkoutId ? '儲存修改' : '完成訓練'}
              </Button>
            </div>

            <RestTimerBar />
          </div>
        </header>

        {/* 內容列表 */}
        <main className="flex-1 px-4 py-4">
          <div className="max-w-3xl mx-auto space-y-4 pb-24">
            {activeWorkout.exercises.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center space-y-2">
                <div className="w-12 h-12 rounded-xl bg-surface-well border border-border/80 flex items-center justify-center mx-auto">
                  <Dumbbell className="w-6 h-6 text-highlight-text" />
                </div>
                <div className="text-sm font-semibold text-foreground">尚未加入動作</div>
                <p className="text-xs text-muted-foreground">
                  可從動作庫選擇、使用常用動作，或直接空白建立自訂動作。
                </p>
              </div>
            ) : (
              activeWorkout.exercises.map((ex, idx) => {
                const prev = getPreviousExerciseSets(
                  ex.exerciseId,
                  ex.exerciseName,
                  historicalWorkouts,
                  editingWorkoutId,
                );
                return (
                  <ExerciseCard
                    key={ex.id}
                    exercise={ex}
                    index={idx}
                    unit={settings.weightUnit}
                    previousSets={prev?.sets ?? null}
                    previousNote={prev?.notes}
                    supersetColor={
                      ex.supersetGroupId ? supersetColorMap.get(ex.supersetGroupId) : null
                    }
                    onChange={(updated) =>
                      updateActiveWorkout((p) => ({
                        ...p,
                        exercises: p.exercises.map((item, i) => (i === idx ? updated : item)),
                      }))
                    }
                    onRemove={() =>
                      updateActiveWorkout((p) => ({
                        ...p,
                        exercises: p.exercises.filter((_, i) => i !== idx),
                      }))
                    }
                    onReplace={() => {
                      setReplaceIndex(idx);
                      setPickerOpen(true);
                    }}
                    onMoveUp={idx > 0 ? () => handleMoveExercise(idx, -1) : undefined}
                    onMoveDown={
                      idx < activeWorkout.exercises.length - 1
                        ? () => handleMoveExercise(idx, 1)
                        : undefined
                    }
                    onToggleSuperset={() => handleToggleSuperset(idx)}
                    onSetCompleted={(restSec, label) => triggerRestTimer(restSec, label)}
                  />
                );
              })
            )}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <Button
                size="lg"
                className="min-h-[44px] rounded-xl font-semibold"
                onClick={() => {
                  setReplaceIndex(null);
                  setPickerOpen(true);
                }}
              >
                <Plus className="w-4 h-4" /> 加入動作
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="min-h-[44px] rounded-xl border-destructive/35 text-destructive hover:bg-destructive/10 hover:text-destructive font-semibold"
                onClick={() => setDiscardConfirmOpen(true)}
              >
                <Trash2 className="w-4 h-4" /> {editingWorkoutId ? '放棄修改' : '取消訓練'}
              </Button>
            </div>
          </div>
        </main>
      </div>

      {/* 動作選擇 Dialog */}
      <ExercisePickerModal
        isOpen={pickerOpen}
        onClose={() => {
          setPickerOpen(false);
          setReplaceIndex(null);
        }}
        onConfirm={handlePickerConfirm}
        multiSelect={replaceIndex === null}
        title={replaceIndex !== null ? '替換動作' : '加入動作'}
      />

      {/* 儲存訓練 Dialog（僅保留名稱與日期，不設整場備註） */}
      <Dialog open={finishModalOpen} onOpenChange={setFinishModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingWorkoutId ? '儲存修改' : '儲存訓練紀錄'}</DialogTitle>
            <DialogDescription>未勾選完成的組數不會計入紀錄。</DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-border/80 bg-surface-well p-3 text-center">
              <div className="text-[11px] text-muted-foreground">有效組數</div>
              <div className="text-base font-bold font-mono tabular-nums text-foreground mt-0.5">
                {summary.effectiveSets}
              </div>
            </div>
            <div className="rounded-xl border border-border/80 bg-surface-well p-3 text-center">
              <div className="text-[11px] text-muted-foreground">總容量</div>
              <div className="text-base font-bold font-mono tabular-nums text-foreground mt-0.5">
                {formatWeight(summary.totalVolumeKg, settings.weightUnit)}
              </div>
            </div>
            <div className="rounded-xl border border-border/80 bg-surface-well p-3 text-center">
              <div className="text-[11px] text-muted-foreground">時長</div>
              <div className="text-base font-bold font-mono tabular-nums text-foreground mt-0.5">
                {formatDuration(elapsedSec)}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="finish-name">名稱</Label>
              <Input
                id="finish-name"
                value={finishName}
                onChange={(e) => setFinishName(e.target.value)}
                className="h-10 bg-surface-well border-border/80 focus-visible:border-primary"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="finish-date">日期</Label>
              <Input
                id="finish-date"
                type="date"
                value={finishDate}
                onChange={(e) => setFinishDate(e.target.value)}
                className="h-10 bg-surface-well border-border/80 focus-visible:border-primary tabular-nums"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="min-h-[40px]"
              onClick={() => setFinishModalOpen(false)}
            >
              繼續訓練
            </Button>
            <Button
              variant="success"
              className="min-h-[40px] font-semibold"
              onClick={handleConfirmFinish}
            >
              確認存檔
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 放棄確認 Dialog */}
      <Dialog open={discardConfirmOpen} onOpenChange={setDiscardConfirmOpen}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>{editingWorkoutId ? '放棄修改？' : '取消本次訓練？'}</DialogTitle>
            <DialogDescription>尚未儲存的組數將會移除且無法復原。</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="min-h-[40px]"
              onClick={() => setDiscardConfirmOpen(false)}
            >
              返回
            </Button>
            <Button
              variant="destructive"
              className="min-h-[40px]"
              onClick={() => {
                setDiscardConfirmOpen(false);
                void discardActiveWorkout();
              }}
            >
              確定放棄
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

/** 訓練儲存結算 Dialog */
export const WorkoutCompleteModal: React.FC = () => {
  const { lastCompleted, dismissCompletedSummary, settings } = useWorkout();
  if (!lastCompleted) return null;

  const { workout, prs } = lastCompleted;
  const summary = calculateWorkoutSummary(workout);

  const metricLabel = (m: 'maxWeight' | 'oneRM' | 'sessionVolume') =>
    m === 'maxWeight' ? '最大重量' : m === 'oneRM' ? '預估 1RM' : '單次容量';

  return (
    <Dialog open={Boolean(lastCompleted)} onOpenChange={(open) => !open && dismissCompletedSummary()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>訓練已儲存</DialogTitle>
          <DialogDescription>
            {workout.name} · {workout.date}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-border/80 bg-surface-well p-3 text-center">
            <div className="text-[11px] text-muted-foreground">有效組數</div>
            <div className="text-base font-bold font-mono tabular-nums text-foreground mt-0.5">
              {summary.effectiveSets}
            </div>
          </div>
          <div className="rounded-xl border border-border/80 bg-surface-well p-3 text-center">
            <div className="text-[11px] text-muted-foreground">總容量</div>
            <div className="text-base font-bold font-mono tabular-nums text-foreground mt-0.5">
              {formatWeight(summary.totalVolumeKg, settings.weightUnit)}
            </div>
          </div>
          <div className="rounded-xl border border-border/80 bg-surface-well p-3 text-center">
            <div className="text-[11px] text-muted-foreground">時長</div>
            <div className="text-base font-bold font-mono tabular-nums text-foreground mt-0.5">
              {formatDuration(workout.durationSec ?? 0)}
            </div>
          </div>
        </div>

        {prs.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-highlight-text flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-highlight" /> 新紀錄 ({prs.length})
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {prs.map((pr, i) => (
                <div
                  key={i}
                  className="px-3 py-2.5 rounded-xl border border-highlight/35 bg-surface-well flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold text-foreground truncate">
                      {pr.exerciseName}
                    </span>
                    <Badge className="bg-highlight-soft text-highlight-text border-highlight/30">
                      {metricLabel(pr.metric)}
                    </Badge>
                  </div>
                  <span className="font-bold font-mono text-highlight-text tabular-nums shrink-0 ml-2">
                    {formatWeight(pr.newValue, settings.weightUnit)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button className="w-full min-h-[42px] font-semibold" onClick={dismissCompletedSummary}>
            完成
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
