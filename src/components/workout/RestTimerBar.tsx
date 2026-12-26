import React from 'react';
import { Minus, Pause, Play, Plus, RotateCcw, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWorkout } from '@/context/WorkoutContext';
import { cn } from '@/lib/utils';
import { formatTimer } from '@/utils/calculations';

export const RestTimerBar: React.FC = () => {
  const {
    restTimer,
    toggleRestPause,
    adjustRestSeconds,
    resetRestTimer,
    switchRestMode,
  } = useWorkout();

  const progressPct =
    restTimer.mode === 'countdown' && restTimer.totalSeconds > 0
      ? Math.max(0, Math.min(100, (restTimer.remainingSeconds / restTimer.totalSeconds) * 100))
      : 100;

  const isFinished =
    restTimer.mode === 'countdown' && restTimer.remainingSeconds === 0 && !restTimer.isRunning;

  return (
    <div
      className={cn(
        'rounded-xl border bg-card overflow-hidden transition-colors',
        isFinished
          ? 'border-emerald-500/60'
          : restTimer.isRunning
          ? 'border-foreground/30'
          : 'border-border',
      )}
    >
      {restTimer.mode === 'countdown' && (
        <div className="h-1 w-full bg-muted">
          <div
            className={cn(
              'h-full transition-all duration-300',
              isFinished ? 'bg-emerald-500' : 'bg-foreground',
            )}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      <div className="px-4 py-3.5 space-y-2.5">
        {/* 上排：狀態與模式切換 */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={cn(
                'w-2 h-2 rounded-full shrink-0',
                isFinished
                  ? 'bg-emerald-500'
                  : restTimer.isRunning
                  ? 'bg-emerald-500 animate-pulse'
                  : 'bg-muted-foreground/40',
              )}
            />
            <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5 truncate">
              <Timer className="w-3.5 h-3.5 shrink-0" />
              {isFinished
                ? '休息結束'
                : restTimer.isRunning
                ? '組間休息中'
                : '組間計時器'}
              {restTimer.exerciseLabel && (
                <span className="text-muted-foreground/70 truncate">
                  · {restTimer.exerciseLabel}
                </span>
              )}
            </span>
          </div>

          <div className="inline-flex rounded-md bg-muted p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => switchRestMode('stopwatch')}
              className={cn(
                'px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer',
                restTimer.mode === 'stopwatch'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              正計時
            </button>
            <button
              type="button"
              onClick={() => switchRestMode('countdown')}
              className={cn(
                'px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer',
                restTimer.mode === 'countdown'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              倒計時
            </button>
          </div>
        </div>

        {/* 下排：超大字體時間 + 好按的控制鈕 */}
        <div className="flex items-center justify-between gap-3">
          <div
            className={cn(
              'text-4xl sm:text-5xl font-bold font-mono tabular-nums tracking-tight leading-none select-none',
              isFinished ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground',
            )}
          >
            {formatTimer(
              restTimer.mode === 'countdown'
                ? restTimer.remainingSeconds
                : restTimer.elapsedSeconds,
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {restTimer.mode === 'countdown' && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => adjustRestSeconds(-15)}
                  className="h-10 px-2.5 text-xs tabular-nums"
                  title="減少 15 秒"
                >
                  <Minus className="w-3.5 h-3.5" />
                  15s
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => adjustRestSeconds(15)}
                  className="h-10 px-2.5 text-xs tabular-nums"
                  title="增加 15 秒"
                >
                  <Plus className="w-3.5 h-3.5" />
                  15s
                </Button>
              </>
            )}

            <Button
              variant={restTimer.isRunning ? 'secondary' : 'default'}
              size="icon"
              onClick={toggleRestPause}
              className="h-10 w-10"
              title={restTimer.isRunning ? '暫停' : '開始'}
            >
              {restTimer.isRunning ? (
                <Pause className="w-4.5 h-4.5" />
              ) : (
                <Play className="w-4.5 h-4.5 fill-current" />
              )}
            </Button>

            <Button
              variant="outline"
              size="icon"
              onClick={resetRestTimer}
              className="h-10 w-10"
              title="歸零重置"
            >
              <RotateCcw className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
