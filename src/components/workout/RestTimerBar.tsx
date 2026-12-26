import React from 'react';
import { Minus, Pause, Play, Plus, RotateCcw, Timer } from 'lucide-react';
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

  const isIdle =
    !restTimer.isRunning &&
    !isFinished &&
    ((restTimer.mode === 'stopwatch' && restTimer.elapsedSeconds === 0) ||
      (restTimer.mode === 'countdown' &&
        restTimer.remainingSeconds === restTimer.totalSeconds &&
        restTimer.remainingSeconds > 0));

  const displaySeconds =
    restTimer.mode === 'countdown' ? restTimer.remainingSeconds : restTimer.elapsedSeconds;

  const modeSwitch = (
    <div
      role="tablist"
      aria-label="計時器模式"
      className="inline-flex rounded-lg bg-timer-fg/10 p-0.5 border border-timer-fg/15 shrink-0"
    >
      <button
        role="tab"
        aria-selected={restTimer.mode === 'stopwatch'}
        type="button"
        onClick={() => switchRestMode('stopwatch')}
        className={cn(
          'px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer',
          restTimer.mode === 'stopwatch'
            ? 'bg-timer-fg text-timer-bg shadow-xs'
            : 'text-timer-muted hover:text-timer-fg',
        )}
      >
        正計時
      </button>
      <button
        role="tab"
        aria-selected={restTimer.mode === 'countdown'}
        type="button"
        onClick={() => switchRestMode('countdown')}
        className={cn(
          'px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer',
          restTimer.mode === 'countdown'
            ? 'bg-timer-fg text-timer-bg shadow-xs'
            : 'text-timer-muted hover:text-timer-fg',
        )}
      >
        倒計時
      </button>
    </div>
  );

  // 閒置收合條：一鍵直接啟動正計時／倒計時，減少待命時佔用高度
  if (isIdle) {
    return (
      <div className="rounded-xl bg-timer-bg text-timer-fg border border-highlight/30 shadow-sm px-3.5 py-2.5 transition-colors">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 shrink-0">
            <Timer className="w-4 h-4 text-timer-muted shrink-0" />
            <div className="flex flex-col">
              <span className="text-[10px] leading-tight font-medium text-timer-muted whitespace-nowrap">
                組間計時
              </span>
              <span className="font-mono text-lg font-bold tabular-nums leading-tight text-timer-fg">
                {formatTimer(displaySeconds)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {modeSwitch}
            <button
              type="button"
              onClick={toggleRestPause}
              aria-label={restTimer.mode === 'stopwatch' ? '開始正計時' : '開始倒計時'}
              className="h-9 px-3 rounded-lg bg-timer-fg text-timer-bg font-semibold text-xs inline-flex items-center gap-1.5 shadow-xs hover:opacity-90 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              開始
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'rounded-xl bg-timer-bg text-timer-fg border overflow-hidden shadow-md transition-colors',
        isFinished
          ? 'border-success'
          : restTimer.isRunning
          ? 'border-highlight/55'
          : 'border-highlight/30',
      )}
    >
      {restTimer.mode === 'countdown' && (
        <div className="h-1 w-full bg-timer-fg/15">
          <div
            className={cn(
              'h-full transition-all duration-300',
              isFinished ? 'bg-success' : 'bg-highlight',
            )}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      <div className="px-3.5 py-3 space-y-2.5">
        {/* 上排：狀態指示燈 + 動作名稱 + 正／倒計時切換 */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={cn(
                'w-2.5 h-2.5 rounded-full shrink-0',
                isFinished
                  ? 'bg-success'
                  : restTimer.isRunning
                  ? 'bg-highlight animate-pulse'
                  : 'bg-timer-muted/50',
              )}
              aria-hidden="true"
            />
            <span className="text-xs font-medium text-timer-muted flex items-center gap-1.5 min-w-0">
              <Timer className="w-3.5 h-3.5 shrink-0" />
              <span className="shrink-0">
                {isFinished
                  ? '休息結束'
                  : restTimer.isRunning
                  ? '組間休息中'
                  : '已暫停'}
              </span>
              {restTimer.exerciseLabel && (
                <span className="text-timer-fg/80 truncate">
                  · {restTimer.exerciseLabel}
                </span>
              )}
            </span>
          </div>

          {modeSwitch}
        </div>

        {/* 下排：48px 遠距大字 + 48×44px 單手大按鍵 */}
        <div className="flex items-center justify-between gap-3">
          <div
            className={cn(
              'text-5xl font-mono font-bold tracking-tight tabular-nums leading-none select-none',
              isFinished ? 'text-success' : 'text-timer-fg dark:text-highlight-text',
            )}
          >
            {formatTimer(displaySeconds)}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleRestPause}
              aria-label={restTimer.isRunning ? '暫停計時' : '繼續計時'}
              title={restTimer.isRunning ? '暫停' : '繼續'}
              className="h-11 w-12 rounded-xl bg-timer-fg text-timer-bg inline-flex items-center justify-center shadow-xs hover:opacity-90 active:scale-95 transition-all cursor-pointer"
            >
              {restTimer.isRunning ? (
                <Pause className="w-5 h-5" />
              ) : (
                <Play className="w-5 h-5 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={resetRestTimer}
              aria-label="歸零重設計時"
              title="歸零重置"
              className="h-11 w-12 rounded-xl bg-timer-fg/12 text-timer-fg border border-timer-fg/20 inline-flex items-center justify-center hover:bg-timer-fg/20 active:scale-95 transition-all cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 倒計時模式微調條：精簡收納於下方，確保 390px 絕不擠壓 48px 主數字 */}
        {restTimer.mode === 'countdown' && (
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-timer-fg/10">
            <span className="text-[11px] font-mono text-timer-muted tabular-nums">
              目標 {formatTimer(restTimer.totalSeconds)}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => adjustRestSeconds(-15)}
                title="減少 15 秒"
                className="h-8 px-2.5 rounded-lg bg-timer-fg/10 hover:bg-timer-fg/20 border border-timer-fg/15 text-timer-fg text-xs font-mono font-semibold tabular-nums inline-flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
              >
                <Minus className="w-3 h-3" />
                15s
              </button>
              <button
                type="button"
                onClick={() => adjustRestSeconds(15)}
                title="增加 15 秒"
                className="h-8 px-2.5 rounded-lg bg-timer-fg/10 hover:bg-timer-fg/20 border border-timer-fg/15 text-timer-fg text-xs font-mono font-semibold tabular-nums inline-flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                15s
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
