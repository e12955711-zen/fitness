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
  TrendingUp,
} from 'lucide-react';
import type { NavTab } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useWorkout } from '@/context/WorkoutContext';
import { db, updateAppSettings } from '@/db/database';
import {
  calculateWeeklyProgress,
  calculateWorkoutSummary,
  formatDuration,
  formatWeight,
  kgToDisplay,
} from '@/utils/calculations';
import { detectV16LocalStorage, importV16LogsIntoDb } from '@/utils/migration';

interface DashboardPageProps {
  onNavigate: (tab: NavTab) => void;
}

const WEEKDAYS = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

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

  const latestMetric = bodyMetrics[0] ?? null;
  const goalPct = Math.min(100, Math.round((weekly.thisWeekDays / weekly.weeklyGoalDays) * 100));
  const ringCircumference = 2 * Math.PI * 22;
  const ringOffset = ringCircumference * (1 - goalPct / 100);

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
          <p className="text-xs text-muted-foreground tabular-nums">{todayLabel}</p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground mt-0.5">總覽</h1>
        </div>
        <Button onClick={() => void startBlankWorkout()} className="sm:w-auto w-full">
          <Plus className="w-4 h-4" /> 開始空白訓練
        </Button>
      </div>

      {/* V16 舊資料遷移橫幅 */}
      {showMigrationBanner && (
        <Card className="border-foreground/20">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-foreground">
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
              className="shrink-0"
            >
              {migrating ? '轉換中...' : '匯入舊紀錄'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* KPI 三欄摘要 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card>
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs text-muted-foreground">本週目標</div>
              <div className="text-2xl font-semibold tracking-tight tabular-nums">
                {weekly.thisWeekDays}
                <span className="text-sm font-normal text-muted-foreground ml-1.5">
                  / {weekly.weeklyGoalDays} 天
                </span>
              </div>
              <div className="inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                連續達標 {weekly.streakWeeks} 週
              </div>
            </div>
            <div className="relative w-14 h-14 shrink-0">
              <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
                <circle
                  cx="28"
                  cy="28"
                  r="22"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4.5"
                  className="text-muted"
                />
                <circle
                  cx="28"
                  cy="28"
                  r="22"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className={goalPct >= 100 ? 'text-emerald-500' : 'text-foreground'}
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold tabular-nums">
                {goalPct}%
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex flex-col justify-between h-full space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">本週總容量</span>
              <TrendingUp className="w-4 h-4 text-muted-foreground" />
            </div>
            <div className="text-2xl font-semibold tracking-tight tabular-nums">
              {formatWeight(weekly.thisWeekVolumeKg, settings.weightUnit)}
            </div>
            <div className="text-xs text-muted-foreground tabular-nums">
              {weekly.volumeDeltaPct !== null ? (
                <span
                  className={
                    weekly.volumeDeltaPct >= 0
                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                      : 'text-destructive font-medium'
                  }
                >
                  {weekly.volumeDeltaPct >= 0 ? '+' : ''}
                  {weekly.volumeDeltaPct}% 較上週
                </span>
              ) : (
                `累計 ${workouts.length} 場訓練`
              )}
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => onNavigate('analytics')}
          className="cursor-pointer transition-colors hover:border-foreground/30"
        >
          <CardContent className="p-4 flex flex-col justify-between h-full space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">身體數據</span>
              <Scale className="w-4 h-4 text-muted-foreground" />
            </div>
            {latestMetric ? (
              <>
                <div className="text-2xl font-semibold tracking-tight tabular-nums">
                  {latestMetric.weightKg != null
                    ? `${kgToDisplay(latestMetric.weightKg, settings.weightUnit)} ${settings.weightUnit}`
                    : '-'}
                  {latestMetric.bodyFatPct != null && (
                    <span className="ml-2 text-sm font-medium text-muted-foreground">
                      {latestMetric.bodyFatPct}%
                    </span>
                  )}
                </div>
                <div className="text-xs text-muted-foreground tabular-nums">
                  更新於 {latestMetric.date}
                </div>
              </>
            ) : (
              <>
                <div className="text-sm font-medium text-muted-foreground">尚未記錄</div>
                <div className="text-xs font-medium text-foreground inline-flex items-center gap-1">
                  新增體重與體脂 <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 課表模板 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">課表模板</h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onNavigate('workout')}
            className="text-xs text-muted-foreground h-7 px-2"
          >
            管理課表 <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {routines.map((routine) => (
            <Card key={routine.id} className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: routine.color }}
                    />
                    <CardTitle className="truncate">{routine.name}</CardTitle>
                  </div>
                  <Badge variant="outline" className="shrink-0 tabular-nums">
                    {routine.exercises.length} 動作
                  </Badge>
                </div>
                {routine.description && (
                  <p className="text-xs text-muted-foreground truncate pt-1">
                    {routine.description}
                  </p>
                )}
              </CardHeader>
              <CardContent className="pt-0">
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  onClick={() => void startFromRoutine(routine)}
                >
                  <Play className="w-3.5 h-3.5 fill-current" /> 開始訓練
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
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
              className="text-xs text-muted-foreground h-7 px-2"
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
              return (
                <Card key={wk.id}>
                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-foreground truncate">
                          {wk.name}
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5 tabular-nums">
                          <Calendar className="w-3 h-3" />
                          <span>{wk.date}</span>
                          {wk.durationSec ? <span>· {formatDuration(wk.durationSec)}</span> : null}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-muted-foreground shrink-0"
                        onClick={() => void startRepeatWorkout(wk)}
                      >
                        <RotateCcw className="w-3 h-3" /> 再練一次
                      </Button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 tabular-nums">
                      {sum.totalVolumeKg > 0 && (
                        <Badge variant="secondary">
                          {formatWeight(sum.totalVolumeKg, settings.weightUnit)}
                        </Badge>
                      )}
                      <Badge variant="outline">{sum.effectiveSets} 組</Badge>
                      {sum.totalCardioMin > 0 && (
                        <Badge variant="outline">有氧 {sum.totalCardioMin} 分</Badge>
                      )}
                    </div>

                    <p className="text-xs text-muted-foreground truncate">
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
