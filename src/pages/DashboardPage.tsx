import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  Calendar,
  Dumbbell,
  Flame,
  Play,
  Plus,
  RotateCcw,
  Scale,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type { NavTab } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useWorkout } from '@/context/WorkoutContext';
import { db, updateAppSettings } from '@/db/database';
import { cn } from '@/lib/utils';
import {
  calculateWeeklyProgress,
  calculateWorkoutSummary,
  detectNewPRs,
  formatDuration,
  formatWeight,
  kgToDisplay,
} from '@/utils/calculations';
import { detectV16LocalStorage, importV16LogsIntoDb } from '@/utils/migration';

interface DashboardPageProps {
  onNavigate: (tab: NavTab) => void;
}

const WEEKDAYS = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

const ROUTINE_PILL_STYLES: Record<string, string> = {
  '#3b82f6':
    'bg-blue-500/12 text-blue-700 border-blue-500/30 hover:bg-blue-500/20 dark:bg-blue-500/18 dark:text-blue-300 dark:border-blue-400/35 dark:hover:bg-blue-500/28',
  '#10b981':
    'bg-emerald-500/12 text-emerald-800 border-emerald-500/30 hover:bg-emerald-500/20 dark:bg-emerald-500/18 dark:text-emerald-300 dark:border-emerald-400/35 dark:hover:bg-emerald-500/28',
  '#f59e0b':
    'bg-amber-500/14 text-amber-800 border-amber-500/35 hover:bg-amber-500/22 dark:bg-amber-500/18 dark:text-amber-300 dark:border-amber-400/35 dark:hover:bg-amber-500/28',
  '#8b5cf6':
    'bg-violet-500/12 text-violet-700 border-violet-500/30 hover:bg-violet-500/20 dark:bg-violet-500/18 dark:text-violet-300 dark:border-violet-400/35 dark:hover:bg-violet-500/28',
  '#ec4899':
    'bg-pink-500/12 text-pink-700 border-pink-500/30 hover:bg-pink-500/20 dark:bg-pink-500/18 dark:text-pink-300 dark:border-pink-400/35 dark:hover:bg-pink-500/28',
  '#06b6d4':
    'bg-cyan-500/12 text-cyan-800 border-cyan-500/30 hover:bg-cyan-500/20 dark:bg-cyan-500/18 dark:text-cyan-300 dark:border-cyan-400/35 dark:hover:bg-cyan-500/28',
  '#f97316':
    'bg-orange-500/12 text-orange-800 border-orange-500/30 hover:bg-orange-500/20 dark:bg-orange-500/18 dark:text-orange-300 dark:border-orange-400/35 dark:hover:bg-orange-500/28',
  '#ef4444':
    'bg-red-500/12 text-red-700 border-red-500/30 hover:bg-red-500/20 dark:bg-red-500/18 dark:text-red-300 dark:border-red-400/35 dark:hover:bg-red-500/28',
};

function getRoutinePillClass(color: string): string {
  return (
    ROUTINE_PILL_STYLES[color.toLowerCase()] ??
    'bg-primary/10 text-primary border-primary/25 hover:bg-primary/18'
  );
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const { settings, startBlankWorkout, startFromRoutine, startRepeatWorkout, showToast } =
    useWorkout();

  const workouts = useLiveQuery(() => db.workouts.toArray(), []) ?? [];
  const routines = useLiveQuery(() => db.routines.orderBy('sortOrder').toArray(), []) ?? [];
  const bodyMetrics =
    useLiveQuery(() => db.bodyMetrics.orderBy('date').reverse().toArray(), []) ?? [];
  const [migrating, setMigrating] = useState(false);

  const todayLabel = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 ${WEEKDAYS[now.getDay()]}`;
  }, []);

  const v16Detected = useMemo(() => detectV16LocalStorage(), []);
  const showMigrationBanner = v16Detected.count > 0 && !settings.v16Migrated;

  const weekly = useMemo(
    () => calculateWeeklyProgress(workouts, settings.weeklyGoalDays),
    [workouts, settings.weeklyGoalDays],
  );

  const recentWorkouts = useMemo(
    () =>
      [...workouts]
        .sort((a, b) => {
          if (b.date !== a.date) return b.date.localeCompare(a.date);
          return b.startedAt - a.startedAt;
        })
        .slice(0, 4),
    [workouts],
  );

  const recentPRCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const wk of recentWorkouts) {
      const earlier = workouts.filter(
        (w) =>
          w.id !== wk.id &&
          (w.date < wk.date || (w.date === wk.date && w.startedAt < wk.startedAt)),
      );
      counts.set(wk.id, detectNewPRs(wk, earlier).length);
    }
    return counts;
  }, [recentWorkouts, workouts]);

  const latestMetric = bodyMetrics[0] ?? null;

  // Kinetic 3-ring concentric gauge metrics (0-100%)
  const goalPct = Math.min(100, Math.round((weekly.thisWeekDays / weekly.weeklyGoalDays) * 100));
  const volumeRatioPct = useMemo(() => {
    if (weekly.lastWeekVolumeKg > 0) {
      return Math.min(100, Math.round((weekly.thisWeekVolumeKg / weekly.lastWeekVolumeKg) * 100));
    }
    return weekly.thisWeekVolumeKg > 0 ? 100 : 0;
  }, [weekly.thisWeekVolumeKg, weekly.lastWeekVolumeKg]);
  const streakMomentumPct = useMemo(() => {
    if (weekly.streakWeeks <= 0) return 0;
    return Math.min(100, Math.round((weekly.streakWeeks / 4) * 100));
  }, [weekly.streakWeeks]);

  const outerR = 52;
  const middleR = 42.5;
  const innerR = 34;
  const outerCirc = 2 * Math.PI * outerR;
  const middleCirc = 2 * Math.PI * middleR;
  const innerCirc = 2 * Math.PI * innerR;
  const outerOffset = outerCirc * (1 - goalPct / 100);
  const middleOffset = middleCirc * (1 - volumeRatioPct / 100);
  const innerOffset = innerCirc * (1 - streakMomentumPct / 100);

  const handleMigrateV16 = async () => {
    setMigrating(true);
    try {
      const res = await importV16LogsIntoDb(v16Detected.logs);
      await updateAppSettings({ v16Migrated: true });
      showToast(`已匯入 ${res.addedWorkouts} 場 V16 紀錄`);
    } catch {
      showToast('匯入失敗，請至設定頁手動操作');
    } finally {
      setMigrating(false);
    }
  };

  return (
    <div className="space-y-6 animate-enter">
      {/* 頁首 */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-muted-foreground tabular-nums">{todayLabel}</p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground mt-0.5">總覽</h1>
        </div>
        <Button
          onClick={() => void startBlankWorkout()}
          className="sm:w-auto w-full min-h-[42px] rounded-full px-5 font-semibold"
        >
          <Plus className="w-4 h-4" /> 開始空白訓練
        </Button>
      </div>

      {/* V16 舊資料遷移橫幅 */}
      {showMigrationBanner && (
        <Card className="border-highlight/40 bg-card">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-foreground">
                偵測到 {v16Detected.count} 筆 V16 舊版紀錄
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                轉換寫入本機資料庫，原有 localStorage 備份不會被移除。
              </p>
            </div>
            <Button
              size="sm"
              disabled={migrating}
              onClick={handleMigrateV16}
              className="shrink-0 min-h-[38px]"
            >
              {migrating ? '轉換中...' : '匯入舊紀錄'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Hero Athletic Card：Kinetic 三環同心進度儀表 + 連續週數 + 容量 + 身體數據快覽條 */}
      <Card className="overflow-hidden border-border bg-card shadow-xs">
        <CardContent className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            {/* 左側：Kinetic 3-Ring Concentric SVG Gauge */}
            <div className="flex items-center gap-4 sm:gap-5">
              <div
                className="relative w-32 h-32 sm:w-36 sm:h-36 shrink-0 flex items-center justify-center"
                role="img"
                aria-label={`本週目標達成 ${goalPct}%，已完成 ${weekly.thisWeekDays} / ${weekly.weeklyGoalDays} 天，容量動能 ${volumeRatioPct}%，連續達標 ${weekly.streakWeeks} 週`}
              >
                <svg className="w-full h-full -rotate-90" viewBox="0 0 124 124" aria-hidden="true">
                  {/* Outer Ring: Weekly Days Goal */}
                  <circle
                    cx="62"
                    cy="62"
                    r={outerR}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="7.5"
                    className="text-secondary dark:text-surface-well"
                  />
                  <circle
                    cx="62"
                    cy="62"
                    r={outerR}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="7.5"
                    strokeLinecap="round"
                    strokeDasharray={outerCirc}
                    strokeDashoffset={outerOffset}
                    strokeOpacity={goalPct > 0 ? 1 : 0}
                    className="text-[#3B6E8C] dark:text-sky-400 transition-[stroke-dashoffset] duration-500"
                  />

                  {/* Middle Ring: Weekly Volume Ratio vs Last Week */}
                  <circle
                    cx="62"
                    cy="62"
                    r={middleR}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6.5"
                    className="text-secondary dark:text-surface-well"
                  />
                  <circle
                    cx="62"
                    cy="62"
                    r={middleR}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeDasharray={middleCirc}
                    strokeDashoffset={middleOffset}
                    strokeOpacity={volumeRatioPct > 0 ? 1 : 0}
                    className="text-success transition-[stroke-dashoffset] duration-500"
                  />

                  {/* Inner Ring: Weekly Streak Momentum */}
                  <circle
                    cx="62"
                    cy="62"
                    r={innerR}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="5.5"
                    className="text-secondary dark:text-surface-well"
                  />
                  <circle
                    cx="62"
                    cy="62"
                    r={innerR}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="5.5"
                    strokeLinecap="round"
                    strokeDasharray={innerCirc}
                    strokeDashoffset={innerOffset}
                    strokeOpacity={streakMomentumPct > 0 ? 1 : 0}
                    className="text-highlight transition-[stroke-dashoffset] duration-500"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-2xl font-bold tracking-tight text-foreground tabular-nums leading-none">
                    {goalPct}%
                  </span>
                  <span className="text-[11px] font-mono font-semibold text-muted-foreground tabular-nums mt-1">
                    {weekly.thisWeekDays} / {weekly.weeklyGoalDays} 天
                  </span>
                </div>
              </div>

              {/* 手機版精簡環圖例（桌機改顯示於右側底部） */}
              <div className="flex flex-col gap-2 sm:hidden flex-1 min-w-0">
                <div className="text-xs font-medium text-muted-foreground">本週目標</div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-highlight-soft text-highlight-text border border-highlight/25 text-xs font-semibold w-fit tabular-nums">
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                  <span>連續達標 {weekly.streakWeeks} 週</span>
                </div>
                <div className="pt-2 border-t border-border/70 space-y-0.5">
                  <div className="text-[11px] text-muted-foreground">本週總容量</div>
                  <div className="text-xl font-bold font-mono tracking-tight text-foreground tabular-nums">
                    {formatWeight(weekly.thisWeekVolumeKg, settings.weightUnit)}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs tabular-nums">
                    {weekly.volumeDeltaPct !== null && (
                      <span
                        className={cn(
                          'inline-flex items-center gap-0.5 font-semibold',
                          weekly.volumeDeltaPct >= 0 ? 'text-success' : 'text-destructive',
                        )}
                      >
                        {weekly.volumeDeltaPct >= 0 ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : (
                          <TrendingDown className="w-3 h-3" />
                        )}
                        {weekly.volumeDeltaPct >= 0 ? '+' : ''}
                        {weekly.volumeDeltaPct}% 較上週
                      </span>
                    )}
                    <span className="text-muted-foreground">
                      {weekly.volumeDeltaPct !== null ? '· ' : ''}累計 {workouts.length} 場
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 桌機／平板右側主數據欄 */}
            <div className="hidden sm:flex flex-1 flex-col justify-between gap-3.5 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-medium text-muted-foreground">本週訓練焦點</span>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-highlight-soft text-highlight-text border border-highlight/25 text-xs font-semibold tabular-nums">
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                  <span>連續達標 {weekly.streakWeeks} 週</span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-xs text-muted-foreground">本週總容量</div>
                <div className="flex items-baseline gap-3 flex-wrap">
                  <span className="text-3xl font-bold font-mono tracking-tight text-foreground tabular-nums">
                    {formatWeight(weekly.thisWeekVolumeKg, settings.weightUnit)}
                  </span>
                  {weekly.volumeDeltaPct !== null && (
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 text-xs font-semibold tabular-nums',
                        weekly.volumeDeltaPct >= 0 ? 'text-success' : 'text-destructive',
                      )}
                    >
                      {weekly.volumeDeltaPct >= 0 ? (
                        <TrendingUp className="w-3.5 h-3.5" />
                      ) : (
                        <TrendingDown className="w-3.5 h-3.5" />
                      )}
                      {weekly.volumeDeltaPct >= 0 ? '+' : ''}
                      {weekly.volumeDeltaPct}% 較上週
                    </span>
                  )}
                </div>
                <div className="text-xs text-muted-foreground tabular-nums">
                  累計 {workouts.length} 場訓練
                </div>
              </div>

              {/* 三環色碼說明 */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-muted-foreground tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#3B6E8C] dark:bg-sky-400" />
                  目標 {goalPct}%
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-success" />
                  容量動能 {volumeRatioPct}%
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-highlight" />
                  連續 {weekly.streakWeeks} 週
                </span>
              </div>
            </div>
          </div>

          {/* 手機三環色碼精簡條 */}
          <div className="flex sm:hidden items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#3B6E8C] dark:bg-sky-400" />
              目標 {goalPct}%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-success" />
              容量動能 {volumeRatioPct}%
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-highlight" />
              連續 {weekly.streakWeeks} 週
            </span>
          </div>

          {/* 整合底部身體數據快覽條 */}
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="w-full rounded-xl bg-surface-well border border-border/80 hover:border-foreground/25 hover:bg-accent/60 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-card border border-border/70 flex items-center justify-center shrink-0 text-muted-foreground">
                <Scale className="w-3.5 h-3.5" />
              </div>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                <span className="text-xs font-medium text-muted-foreground shrink-0">身體數據</span>
                {latestMetric ? (
                  <span className="text-sm font-mono font-semibold text-foreground tabular-nums truncate">
                    {latestMetric.weightKg != null
                      ? `${kgToDisplay(latestMetric.weightKg, settings.weightUnit)} ${settings.weightUnit}`
                      : '-'}
                    {latestMetric.bodyFatPct != null && (
                      <span className="text-muted-foreground font-medium">
                        {' '}
                        · {latestMetric.bodyFatPct}%
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="text-xs font-medium text-muted-foreground">尚未記錄</span>
                )}
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-primary shrink-0 tabular-nums">
              {latestMetric ? `更新於 ${latestMetric.date}` : '新增體重與體脂'}
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>
        </CardContent>
      </Card>

      {/* 課表模板 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">課表模板</h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigate('workout')}
            className="text-xs text-muted-foreground hover:text-foreground h-8 px-2"
          >
            管理課表 <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>

        {routines.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-center space-y-2">
              <p className="text-xs text-muted-foreground">尚未建立課表模板</p>
              <Button variant="outline" size="sm" onClick={() => onNavigate('workout')}>
                前往建立課表 <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {routines.map((routine) => (
              <Card
                key={routine.id}
                className="flex flex-col justify-between transition-colors hover:border-foreground/25"
              >
                <CardContent className="p-4 flex items-center sm:flex-col sm:items-stretch justify-between gap-3 h-full">
                  <div className="flex items-stretch gap-3 min-w-0 flex-1">
                    <span
                      className="w-1.5 rounded-full shrink-0 self-stretch min-h-[42px]"
                      style={{ backgroundColor: routine.color }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 flex flex-col justify-center">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-foreground truncate">
                          {routine.name}
                        </h3>
                        <Badge
                          variant="secondary"
                          className="shrink-0 tabular-nums text-[11px] font-medium px-1.5 py-0"
                        >
                          {routine.exercises.length} 動作
                        </Badge>
                      </div>
                      {routine.description && (
                        <p className="text-xs text-muted-foreground truncate mt-1">
                          {routine.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void startFromRoutine(routine)}
                    className={cn(
                      'shrink-0 sm:w-full inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      getRoutinePillClass(routine.color),
                    )}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>開始訓練</span>
                  </button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* 近期紀錄 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">近期紀錄</h2>
          {workouts.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate('history')}
              className="text-xs text-muted-foreground hover:text-foreground h-8 px-2"
            >
              全部歷史 <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>

        {recentWorkouts.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center space-y-1.5">
              <Dumbbell className="w-6 h-6 text-muted-foreground/50 mx-auto" />
              <div className="text-sm font-medium text-foreground">尚無訓練紀錄</div>
              <p className="text-xs text-muted-foreground">
                從上方課表開始記錄，或於設定頁匯入 V16 備份檔。
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recentWorkouts.map((wk) => {
              const sum = calculateWorkoutSummary(wk);
              const prCount = recentPRCounts.get(wk.id) ?? 0;
              return (
                <Card
                  key={wk.id}
                  className="transition-colors hover:border-foreground/25"
                >
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-foreground truncate">
                          {wk.name}
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5 tabular-nums">
                          <Calendar className="w-3 h-3 shrink-0" />
                          <span>{wk.date}</span>
                          {wk.durationSec ? <span>· {formatDuration(wk.durationSec)}</span> : null}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void startRepeatWorkout(wk)}
                        className="shrink-0 inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full bg-surface-well border border-border hover:bg-accent hover:border-foreground/25 text-xs font-medium text-foreground transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>再練一次</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                      {sum.totalVolumeKg > 0 && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-surface-well border border-border/60 text-xs font-mono font-semibold text-foreground">
                          {formatWeight(sum.totalVolumeKg, settings.weightUnit)}
                        </span>
                      )}
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-surface-well border border-border/60 text-xs font-mono text-muted-foreground">
                        {sum.effectiveSets} 組
                      </span>
                      {sum.totalCardioMin > 0 && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-success/12 text-success border border-success/25 text-xs font-medium">
                          有氧 {sum.totalCardioMin} 分
                        </span>
                      )}
                      {prCount > 0 && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-highlight-soft text-highlight-text border border-highlight/25 text-xs font-semibold">
                          <Trophy className="w-3 h-3 shrink-0" />
                          <span>{prCount > 1 ? `${prCount} 項 PR` : '新 PR'}</span>
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                      {wk.exercises.map((e) => e.exerciseName).join(' · ')}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
