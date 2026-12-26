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

  const firstIncompleteIdx = exercise.sets.findIndex((s) => !s.completed);
  const allCompleted = exercise.sets.length > 0 && firstIncompleteIdx === -1;

  // 非對稱行動優先組數欄寬：重量與次數優先取得 1fr 1fr，390px 零水平捲動
  const gridColsClass =
    exercise.type === 'strength' && exercise.showRpe
      ? 'grid-cols-[34px_minmax(46px,58px)_1fr_1fr_44px_44px_24px] gap-1'
      : exercise.type === 'interval'
      ? 'grid-cols-[36px_minmax(48px,60px)_minmax(56px,0.8fr)_1.2fr_44px_28px] gap-1.5'
      : 'grid-cols-[36px_minmax(52px,68px)_1fr_1fr_44px_28px] gap-1.5';

  let normalCounter = 0;

  return (
    <Card
      className="overflow-hidden border-border/90 shadow-xs"
      style={supersetColor ? { borderLeftWidth: 3, borderLeftColor: supersetColor } : undefined}
    >
      {/* 動作標題列 */}
      <div className="px-3.5 py-3 flex items-center justify-between gap-2 border-b border-border/80">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={cn(
              'w-6 h-6 rounded-full text-xs font-mono font-bold tabular-nums inline-flex items-center justify-center shrink-0 transition-colors',
              allCompleted
                ? 'bg-success text-success-foreground'
                : 'bg-primary text-primary-foreground',
            )}
          >
            {index + 1}
          </span>
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <h3 className="font-semibold text-sm sm:text-base text-foreground truncate">
              {exercise.exerciseName}
            </h3>
            <Badge variant="secondary" className="text-[11px]">
              {BODY_PART_LABELS[exercise.bodyPart]}
            </Badge>
            {exercise.supersetGroupId && (
              <Badge className="bg-highlight-soft text-highlight-text border-highlight/30 text-[11px]">
                超級組
              </Badge>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {exercise.type !== 'cardio' && (
            <button
              type="button"
              onClick={() => setRestEditOpen((v) => !v)}
              className={cn(
                'h-8 px-2.5 rounded-lg border text-xs font-mono font-medium tabular-nums inline-flex items-center gap-1 transition-colors cursor-pointer',
                restEditOpen
                  ? 'bg-highlight-soft border-highlight/40 text-highlight-text'
                  : 'bg-surface-well border-border/70 text-muted-foreground hover:text-foreground',
              )}
              title="設定休息時間"
            >
              <Timer className="w-3.5 h-3.5" />
              {exercise.restSeconds ?? 90}s
            </button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" className="h-9 w-9" title="動作選項">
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
        <div className="px-3.5 py-2.5 bg-surface-well/70 border-b border-border/80 flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-medium text-muted-foreground mr-1">組間休息</span>
          {[45, 60, 90, 120, 150, 180].map((sec) => (
            <Button
              key={sec}
              type="button"
              size="sm"
              variant={(exercise.restSeconds ?? 90) === sec ? 'default' : 'outline'}
              className="h-8 px-2.5 text-xs font-mono tabular-nums"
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
      <div
        className={cn(
          'px-2.5 py-2 grid items-center text-[11px] font-semibold text-muted-foreground border-b border-border/80 bg-surface-well/50 text-center',
          gridColsClass,
        )}
      >
        <div>組別</div>
        <div>上次</div>
        {exercise.type === 'strength' && (
          <>
            <div>重量 ({unit})</div>
            <div>次數</div>
            {exercise.showRpe && <div>RPE</div>}
          </>
        )}
        {exercise.type === 'cardio' && (
          <>
            <div>時間 (分)</div>
            <div>距離 (km)</div>
          </>
        )}
        {exercise.type === 'interval' && (
          <>
            <div>重量 ({unit})</div>
            <div>做 / 休 (秒)</div>
          </>
        )}
        <div>完成</div>
        <div aria-hidden="true" />
      </div>

      {/* 組數列 */}
      <div className="divide-y divide-border/70">
        {exercise.sets.map((set, sIdx) => {
          const isWarmup = set.tag === 'warmup';
          if (!isWarmup) normalCounter += 1;
          const displayNum = isWarmup
            ? 'W'
            : set.tag === 'normal'
            ? String(normalCounter)
            : SET_TAG_LABELS[set.tag].short;
          const prevRef = previousSets?.[sIdx] ?? null;
          const isActiveNext = !set.completed && sIdx === firstIncompleteIdx;

          const inputWellClass = cn(
            'w-full h-10 px-1.5 rounded-lg bg-surface-well border text-center font-semibold text-sm text-foreground tabular-nums transition-colors focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:border-transparent disabled:bg-transparent disabled:text-foreground/80',
            isActiveNext ? 'border-highlight/55' : 'border-border/80',
          );

          return (
            <div
              key={set.id}
              className={cn(
                'px-2.5 py-2 grid items-center transition-colors',
                gridColsClass,
                set.completed
                  ? 'bg-success/10'
                  : isActiveNext
                  ? 'bg-highlight-soft/30 border-l-2 border-l-highlight'
                  : 'bg-card',
              )}
            >
              {/* 組別標籤切換（正式 / W 熱身 / D 遞減 / F 力竭） */}
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => handleCycleTag(sIdx)}
                  title="切換：正式組 / W 熱身 / D 遞減 / F 力竭"
                  className={cn(
                    'w-8 h-9 rounded-lg text-xs font-mono font-bold tabular-nums border transition-colors flex items-center justify-center cursor-pointer',
                    set.tag === 'normal'
                      ? isActiveNext
                        ? 'bg-highlight-soft border-highlight/50 text-highlight-text'
                        : 'bg-surface-well border-border/70 text-foreground'
                      : set.tag === 'warmup'
                      ? 'bg-highlight-soft border-highlight/40 text-highlight-text'
                      : SET_TAG_LABELS[set.tag].colorClass,
                  )}
                >
                  {displayNum}
                </button>
              </div>

              {/* 上次參考值（點擊直接帶入） */}
              <div className="text-center min-w-0">
                {prevRef ? (
                  <button
                    type="button"
                    onClick={() => handleApplyPrevious(sIdx, prevRef)}
                    disabled={set.completed}
                    title="點擊套用上次數值"
                    className="text-[11px] font-mono text-muted-foreground hover:text-foreground disabled:hover:text-muted-foreground tabular-nums truncate max-w-full px-1 py-1 rounded cursor-pointer disabled:cursor-default"
                  >
                    {formatSetBrief(prevRef, exercise.type, unit)}
                  </button>
                ) : (
                  <span className="text-xs text-muted-foreground/45 font-mono">-</span>
                )}
              </div>

              {/* 重訓輸入槽 */}
              {exercise.type === 'strength' && (
                <>
                  <div className="min-w-0">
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
                      aria-label={`第 ${sIdx + 1} 組重量`}
                      className={inputWellClass}
                    />
                  </div>
                  <div className="min-w-0">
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
                      aria-label={`第 ${sIdx + 1} 組次數`}
                      className={inputWellClass}
                    />
                  </div>
                  {exercise.showRpe && (
                    <div className="min-w-0">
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
                        aria-label={`第 ${sIdx + 1} 組 RPE`}
                        className={cn(inputWellClass, 'px-0.5 text-xs')}
                      />
                    </div>
                  )}
                </>
              )}

              {/* 有氧輸入槽 */}
              {exercise.type === 'cardio' && (
                <>
                  <div className="min-w-0">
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
                      aria-label={`第 ${sIdx + 1} 組時間`}
                      className={inputWellClass}
                    />
                  </div>
                  <div className="min-w-0">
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
                      aria-label={`第 ${sIdx + 1} 組距離`}
                      className={inputWellClass}
                    />
                  </div>
                </>
              )}

              {/* 間歇輸入槽 */}
              {exercise.type === 'interval' && (
                <>
                  <div className="min-w-0">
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
                            e.target.value === ''
                              ? null
                              : displayToKg(parseFloat(e.target.value), unit),
                        })
                      }
                      placeholder="0"
                      aria-label={`第 ${sIdx + 1} 組重量`}
                      className={cn(inputWellClass, 'px-1 text-xs')}
                    />
                  </div>
                  <div className="flex items-center gap-1 min-w-0">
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
                      aria-label={`第 ${sIdx + 1} 組工作秒數`}
                      className={cn(inputWellClass, 'px-0.5 text-xs')}
                    />
                    <span className="text-muted-foreground text-xs shrink-0">/</span>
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
                      aria-label={`第 ${sIdx + 1} 組休息秒數`}
                      className={cn(inputWellClass, 'px-0.5 text-xs')}
                    />
                  </div>
                </>
              )}

              {/* 44×40px 大面積完成切換鍵 */}
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => handleToggleComplete(sIdx)}
                  aria-label={set.completed ? `取消完成第 ${sIdx + 1} 組` : `標記第 ${sIdx + 1} 組完成`}
                  title={set.completed ? '解鎖編輯' : '標記完成'}
                  className={cn(
                    'h-10 w-11 rounded-lg flex items-center justify-center transition-all active:scale-95 shrink-0 cursor-pointer border',
                    set.completed
                      ? 'bg-success border-success text-success-foreground shadow-xs'
                      : 'bg-surface-well border-border hover:border-success/60 text-muted-foreground/45 hover:text-success',
                  )}
                >
                  <Check
                    className={cn(
                      set.completed ? 'w-5 h-5 stroke-[2.5]' : 'w-4 h-4 stroke-[2]',
                    )}
                  />
                </button>
              </div>

              {/* 刪除此組 */}
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => handleDeleteSet(sIdx)}
                  aria-label={`刪除第 ${sIdx + 1} 組`}
                  title="刪除此組"
                  className="h-10 w-7 rounded-md flex items-center justify-center text-muted-foreground/45 hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* 新增組數按鈕 */}
      <button
        type="button"
        onClick={handleAddSet}
        className="w-full min-h-[40px] py-2.5 border-t border-border/80 bg-surface-well/45 hover:bg-secondary/70 text-foreground font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" /> 新增組數
      </button>

      {/* 常駐動作備註（始終釘選於動作卡底部內凹槽） */}
      <div className="border-t border-border/80 px-3 py-2.5 bg-card">
        <label className="flex items-center gap-2 rounded-lg bg-surface-well border border-border/80 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary px-3 py-2 transition-colors">
          <StickyNote className="w-3.5 h-3.5 text-highlight-text shrink-0" />
          <input
            type="text"
            aria-label={`${exercise.exerciseName}備註`}
            value={exercise.notes ?? ''}
            onChange={(e) => onChange({ ...exercise, notes: e.target.value })}
            placeholder={
              previousNote
                ? `上次備註：${previousNote}`
                : '動作備註（例：椅背格數、握距、體感...）'
            }
            className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground/75 focus:outline-none"
          />
        </label>
      </div>
    </Card>
  );
};
