import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Link2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  StickyNote,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { BODY_PART_LABELS, SET_TAG_LABELS } from '@/data/defaultExercises';
import { createId } from '@/db/database';
import { cn } from '@/lib/utils';
import type { SetTag, WeightUnit, WorkoutExercise, WorkoutSet } from '@/types/fitness';
import { displayToKg, formatSetBrief, kgToDisplay } from '@/utils/calculations';

interface ExerciseCardProps {
  exercise: WorkoutExercise;
  index: number;
  unit: WeightUnit;
  previousSets: WorkoutSet[] | null;
  previousNote?: string;
  supersetColor?: string | null;
  onChange: (updated: WorkoutExercise) => void;
  onRemove: () => void;
  onReplace: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onToggleSuperset: () => void;
  onSetCompleted: (restSeconds: number, exerciseName: string) => void;
}

const TAG_CYCLE: SetTag[] = ['normal', 'warmup', 'drop', 'failure'];

export const ExerciseCard: React.FC<ExerciseCardProps> = ({
  exercise,
  index,
  unit,
  previousSets,
  previousNote,
  supersetColor,
  onChange,
  onRemove,
  onReplace,
  onMoveUp,
  onMoveDown,
  onToggleSuperset,
  onSetCompleted,
}) => {
  const [restEditOpen, setRestEditOpen] = useState(false);

  const updateSet = (setIdx: number, patch: Partial<WorkoutSet>) => {
    const nextSets = exercise.sets.map((s, i) => (i === setIdx ? { ...s, ...patch } : s));
    onChange({ ...exercise, sets: nextSets });
  };

  const handleToggleComplete = (setIdx: number) => {
    const target = exercise.sets[setIdx];
    const nextCompleted = !target.completed;
    updateSet(setIdx, { completed: nextCompleted });
    if (nextCompleted && exercise.type !== 'cardio') {
      onSetCompleted(exercise.restSeconds ?? 90, exercise.exerciseName);
    }
  };

  const handleCycleTag = (setIdx: number) => {
    const target = exercise.sets[setIdx];
    const nextIdx = (TAG_CYCLE.indexOf(target.tag) + 1) % TAG_CYCLE.length;
    updateSet(setIdx, { tag: TAG_CYCLE[nextIdx] });
  };

  const handleApplyPrevious = (setIdx: number, prev: WorkoutSet) => {
    if (exercise.sets[setIdx].completed) return;
    updateSet(setIdx, {
      weightKg: prev.weightKg ?? null,
      reps: prev.reps ?? null,
      durationMin: prev.durationMin ?? null,
      distanceKm: prev.distanceKm ?? null,
      workSec: prev.workSec ?? null,
      restSec: prev.restSec ?? null,
    });
  };

  const handleAddSet = () => {
    const last = exercise.sets[exercise.sets.length - 1];
    const newSet: WorkoutSet = {
      id: createId('set'),
      tag: 'normal',
      weightKg: last?.weightKg ?? null,
      reps: last?.reps ?? null,
      rpe: null,
      durationMin: last?.durationMin ?? null,
      distanceKm: last?.distanceKm ?? null,
      workSec: last?.workSec ?? 30,
      restSec: last?.restSec ?? 60,
      completed: false,
    };
    onChange({ ...exercise, sets: [...exercise.sets, newSet] });
  };

  const handleDeleteSet = (setIdx: number) => {
    const next = exercise.sets.filter((_, i) => i !== setIdx);
    if (next.length === 0) {
      onRemove();
    } else {
      onChange({ ...exercise, sets: next });
    }
  };

  let normalCounter = 0;

  return (
    <Card
      className="overflow-hidden"
      style={supersetColor ? { borderLeftWidth: 3, borderLeftColor: supersetColor } : undefined}
    >
      {/* 標題列 */}
      <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-border">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-xs font-mono font-semibold text-muted-foreground tabular-nums w-5 text-center shrink-0">
            {index + 1}
          </span>
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <h3 className="font-semibold text-sm text-foreground truncate">
              {exercise.exerciseName}
            </h3>
            <Badge variant="secondary">{BODY_PART_LABELS[exercise.bodyPart]}</Badge>
            {exercise.supersetGroupId && <Badge variant="outline">超級組</Badge>}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {exercise.type !== 'cardio' && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRestEditOpen((v) => !v)}
              className="h-7 px-2 text-xs text-muted-foreground tabular-nums"
              title="設定休息時間"
            >
              <Timer className="w-3.5 h-3.5" />
              {exercise.restSeconds ?? 90}s
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" title="動作選項">
                <MoreHorizontal className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {exercise.type === 'strength' && (
                <DropdownMenuItem
                  onClick={() => onChange({ ...exercise, showRpe: !exercise.showRpe })}
                >
                  <span className="w-3.5 text-center text-[10px] font-semibold">R</span>
                  {exercise.showRpe ? '隱藏 RPE' : '顯示 RPE'}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={onToggleSuperset}>
                <Link2 />
                {exercise.supersetGroupId ? '解除超級組' : '與下一動作組超級組'}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onReplace}>
                <RefreshCw />
                替換動作
              </DropdownMenuItem>
              {onMoveUp && (
                <DropdownMenuItem onClick={onMoveUp}>
                  <ChevronUp />
                  上移
                </DropdownMenuItem>
              )}
              {onMoveDown && (
                <DropdownMenuItem onClick={onMoveDown}>
                  <ChevronDown />
                  下移
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={onRemove}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 />
                移除動作
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* 休息時間快選 */}
      {restEditOpen && exercise.type !== 'cardio' && (
        <div className="px-4 py-2 bg-muted/40 border-b border-border flex items-center gap-1.5 flex-wrap">
          <span className="text-xs text-muted-foreground mr-1">組間休息</span>
          {[45, 60, 90, 120, 150, 180].map((sec) => (
            <Button
              key={sec}
              type="button"
              size="sm"
              variant={(exercise.restSeconds ?? 90) === sec ? 'default' : 'outline'}
              className="h-7 px-2.5 text-xs tabular-nums"
              onClick={() => {
                onChange({ ...exercise, restSeconds: sec });
                setRestEditOpen(false);
              }}
            >
              {sec}s
            </Button>
          ))}
        </div>
      )}

      {/* 組數表頭 */}
      <div className="px-3 py-2 grid grid-cols-12 items-center text-[11px] font-medium text-muted-foreground border-b border-border bg-muted/25">
        <div className="col-span-2 text-center">組別</div>
        <div className="col-span-3 text-center">上次</div>
        {exercise.type === 'strength' && (
          <>
            <div className={exercise.showRpe ? 'col-span-2 text-center' : 'col-span-3 text-center'}>
              重量 ({unit})
            </div>
            <div className="col-span-2 text-center">次數</div>
            {exercise.showRpe && <div className="col-span-1 text-center">RPE</div>}
          </>
        )}
        {exercise.type === 'cardio' && (
          <>
            <div className="col-span-3 text-center">時間 (分)</div>
            <div className="col-span-2 text-center">距離 (km)</div>
          </>
        )}
        {exercise.type === 'interval' && (
          <>
            <div className="col-span-2 text-center">重量 ({unit})</div>
            <div className="col-span-3 text-center">做 / 休 (秒)</div>
          </>
        )}
        <div className="col-span-2 text-center">完成</div>
      </div>

      {/* 組數列 */}
      <div className="divide-y divide-border">
        {exercise.sets.map((set, sIdx) => {
          const isWarmup = set.tag === 'warmup';
          if (!isWarmup) normalCounter += 1;
          const displayNum = isWarmup
            ? 'W'
            : set.tag === 'normal'
            ? String(normalCounter)
            : SET_TAG_LABELS[set.tag].short;
          const prevRef = previousSets?.[sIdx] ?? null;

          return (
            <div
              key={set.id}
              className={cn(
                'px-3 py-2 grid grid-cols-12 items-center gap-1.5 transition-colors',
                set.completed && 'bg-emerald-500/[0.06]',
              )}
            >
              <div className="col-span-2 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => handleCycleTag(sIdx)}
                  title="切換：正式組 / W 熱身 / D 遞減 / F 力竭"
                  className={cn(
                    'w-7 h-7 rounded-md text-xs font-semibold tabular-nums border transition-colors flex items-center justify-center cursor-pointer',
                    set.tag === 'normal'
                      ? 'bg-secondary border-transparent text-secondary-foreground'
                      : SET_TAG_LABELS[set.tag].colorClass,
                  )}
                >
                  {displayNum}
                </button>
              </div>

              <div className="col-span-3 text-center">
                {prevRef ? (
                  <button
                    type="button"
                    onClick={() => handleApplyPrevious(sIdx, prevRef)}
                    disabled={set.completed}
                    title="套用上次數值"
                    className="text-xs text-muted-foreground hover:text-foreground disabled:hover:text-muted-foreground tabular-nums truncate max-w-full px-1 py-0.5 rounded cursor-pointer disabled:cursor-default"
                  >
                    {formatSetBrief(prevRef, exercise.type, unit)}
                  </button>
                ) : (
                  <span className="text-xs text-muted-foreground/50">-</span>
                )}
              </div>

              {exercise.type === 'strength' && (
                <>
                  <div className={exercise.showRpe ? 'col-span-2' : 'col-span-3'}>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      min="0"
                      disabled={set.completed}
                      value={kgToDisplay(set.weightKg, unit) ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        updateSet(sIdx, {
                          weightKg: raw === '' ? null : displayToKg(parseFloat(raw), unit),
                        });
                      }}
                      placeholder="0"
                      className="w-full h-8 px-1 rounded-md border border-input bg-background text-center font-medium text-sm text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:border-transparent disabled:bg-transparent disabled:text-muted-foreground"
                    />
                  </div>
                  <div className="col-span-2">
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      disabled={set.completed}
                      value={set.reps ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        updateSet(sIdx, { reps: raw === '' ? null : parseInt(raw, 10) });
                      }}
                      placeholder="0"
                      className="w-full h-8 px-1 rounded-md border border-input bg-background text-center font-medium text-sm text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:border-transparent disabled:bg-transparent disabled:text-muted-foreground"
                    />
                  </div>
                  {exercise.showRpe && (
                    <div className="col-span-1">
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.5"
                        min="5"
                        max="10"
                        disabled={set.completed}
                        value={set.rpe ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          updateSet(sIdx, { rpe: raw === '' ? null : parseFloat(raw) });
                        }}
                        placeholder="-"
                        className="w-full h-8 px-0.5 rounded-md border border-input bg-background text-center font-medium text-xs text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:border-transparent disabled:bg-transparent"
                      />
                    </div>
                  )}
                </>
              )}

              {exercise.type === 'cardio' && (
                <>
                  <div className="col-span-3">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="1"
                      min="0"
                      disabled={set.completed}
                      value={set.durationMin ?? ''}
                      onChange={(e) =>
                        updateSet(sIdx, {
                          durationMin: e.target.value === '' ? null : parseFloat(e.target.value),
                        })
                      }
                      placeholder="分"
                      className="w-full h-8 px-1 rounded-md border border-input bg-background text-center font-medium text-sm text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:border-transparent disabled:bg-transparent"
                    />
                  </div>
                  <div className="col-span-2">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min="0"
                      disabled={set.completed}
                      value={set.distanceKm ?? ''}
                      onChange={(e) =>
                        updateSet(sIdx, {
                          distanceKm: e.target.value === '' ? null : parseFloat(e.target.value),
                        })
                      }
                      placeholder="km"
                      className="w-full h-8 px-1 rounded-md border border-input bg-background text-center font-medium text-sm text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:border-transparent disabled:bg-transparent"
                    />
                  </div>
                </>
              )}

              {exercise.type === 'interval' && (
                <>
                  <div className="col-span-2">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      min="0"
                      disabled={set.completed}
                      value={kgToDisplay(set.weightKg, unit) ?? ''}
                      onChange={(e) =>
                        updateSet(sIdx, {
                          weightKg:
                            e.target.value === '' ? null : displayToKg(parseFloat(e.target.value), unit),
                        })
                      }
                      placeholder="0"
                      className="w-full h-8 px-1 rounded-md border border-input bg-background text-center font-medium text-xs text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:border-transparent disabled:bg-transparent"
                    />
                  </div>
                  <div className="col-span-3 flex items-center gap-1">
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      disabled={set.completed}
                      value={set.workSec ?? ''}
                      onChange={(e) =>
                        updateSet(sIdx, {
                          workSec: e.target.value === '' ? null : parseInt(e.target.value, 10),
                        })
                      }
                      placeholder="做"
                      className="w-full h-8 px-0.5 rounded-md border border-input bg-background text-center font-medium text-xs text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:border-transparent disabled:bg-transparent"
                    />
                    <span className="text-muted-foreground text-xs">/</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      disabled={set.completed}
                      value={set.restSec ?? ''}
                      onChange={(e) =>
                        updateSet(sIdx, {
                          restSec: e.target.value === '' ? null : parseInt(e.target.value, 10),
                        })
                      }
                      placeholder="休"
                      className="w-full h-8 px-0.5 rounded-md border border-input bg-background text-center font-medium text-xs text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:border-transparent disabled:bg-transparent"
                    />
                  </div>
                </>
              )}

              <div className="col-span-2 flex items-center justify-end gap-1">
                <button
                  type="button"
                  onClick={() => handleToggleComplete(sIdx)}
                  title={set.completed ? '解鎖編輯' : '標記完成'}
                  className={cn(
                    'w-8 h-8 rounded-md flex items-center justify-center transition-colors shrink-0 cursor-pointer border',
                    set.completed
                      ? 'bg-success border-success text-success-foreground'
                      : 'bg-secondary border-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Check className="w-4 h-4 stroke-[2.25]" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteSet(sIdx)}
                  title="刪除此組"
                  className="p-1 text-muted-foreground/40 hover:text-destructive transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={handleAddSet}
        className="w-full py-2.5 border-t border-border bg-muted/20 hover:bg-muted/60 text-muted-foreground hover:text-foreground font-medium text-xs flex items-center justify-center gap-1 transition-colors cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" /> 新增組數
      </button>

      {/* 動作備註（常駐於每個動作底部） */}
      <div className="border-t border-border px-4 py-2.5 bg-muted/15 flex items-center gap-2">
        <StickyNote className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        <input
          type="text"
          value={exercise.notes ?? ''}
          onChange={(e) => onChange({ ...exercise, notes: e.target.value })}
          placeholder={
            previousNote
              ? `上次備註：${previousNote}`
              : '動作備註（例：椅背格數、握距、體感...）'
          }
          className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground/75 focus:outline-none py-0.5"
        />
      </div>
    </Card>
  );
};
