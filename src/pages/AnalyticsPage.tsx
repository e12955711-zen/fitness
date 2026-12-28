import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Flame,
  Scale,
  Trash2,
  Trophy,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useWorkout } from '@/context/WorkoutContext';
import { BODY_PART_COLORS, BODY_PART_LABELS } from '@/data/defaultExercises';
import { createId, db } from '@/db/database';
import { cn } from '@/lib/utils';
import type { BodyMetric } from '@/types/fitness';
import {
  calculateMuscleDistribution,
  calculateWeeklyVolumeSeries,
  displayToKg,
  formatDate,
  formatWeight,
  getExerciseHistoryStats,
  getExerciseUsageCounts,
  getWeekStart,
  kgToDisplay,
  parseLocalDate,
  round1,
} from '@/utils/calculations';

type AnalyticsSubTab = 'overview' | 'exercise' | 'body';
type RangeKey = '30d' | '90d' | '180d' | 'all';
type ExerciseMetricKey = 'maxWeight' | 'volume' | 'oneRM' | 'sets';
type BodyChartKey = 'weightKg' | 'bodyFatPct' | 'waistCm' | 'chestCm' | 'armCm' | 'thighCm';

function getCutoffDate(range: RangeKey): string | undefined {
  if (range === 'all') return undefined;
  const days = range === '30d' ? 30 : range === '90d' ? 90 : 180;
  const d = new Date();
  d.setDate(d.getDate() - days);
  return formatDate(d);
}

function formatCompactVolume(val: number): string {
  if (val <= 0) return '';
  if (val >= 1000) return `${(val / 1000).toFixed(1)}k`;
  return String(Math.round(val));
}

function buildSparklinePoints(values: number[]): string | null {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  return values
    .map((v, idx) => {
      const x = 2 + (idx / (values.length - 1)) * 76;
      const y = 18 - ((v - min) / span) * 14;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--popover)',
  borderColor: 'var(--border)',
  borderRadius: '0.625rem',
  color: 'var(--popover-foreground)',
  fontSize: '12px',
  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.14)',
};

export const AnalyticsPage: React.FC = () => {
  const { settings, showToast } = useWorkout();
  const workouts = useLiveQuery(() => db.workouts.toArray(), []) ?? [];
  const bodyMetrics = useLiveQuery(() => db.bodyMetrics.orderBy('date').toArray(), []) ?? [];

  const [subTab, setSubTab] = useState<AnalyticsSubTab>('overview');
  const [range, setRange] = useState<RangeKey>('90d');

  const [selectedExKey, setSelectedExKey] = useState('');
  const [exMetric, setExMetric] = useState<ExerciseMetricKey>('maxWeight');

  const [bodyDate, setBodyDate] = useState(formatDate(new Date()));
  const [bodyWeight, setBodyWeight] = useState('');
  const [bodyFat, setBodyFat] = useState('');
  const [showMeasurements, setShowMeasurements] = useState(false);
  const [chestCm, setChestCm] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [hipsCm, setHipsCm] = useState('');
  const [armCm, setArmCm] = useState('');
  const [thighCm, setThighCm] = useState('');
  const [bodyNotes, setBodyNotes] = useState('');
  const [bodyChartKey, setBodyChartKey] = useState<BodyChartKey>('weightKg');

  const cutoff = useMemo(() => getCutoffDate(range), [range]);
  const todayStr = formatDate(new Date());

  /** 12 columns (Mon–Sun weeks) x 7 rows heatmap with current-week column at index 11 */
  const { heatmapWeeks, activeHeatmapDays } = useMemo(() => {
    const setsByDate = new Map<string, number>();
    for (const w of workouts) {
      let s = 0;
      for (const ex of w.exercises) {
        s += ex.sets.filter((x) => x.completed && x.tag !== 'warmup').length;
      }
      setsByDate.set(w.date, (setsByDate.get(w.date) ?? 0) + s);
    }

    const currentWeekStart = parseLocalDate(getWeekStart(todayStr));
    const weeks: {
      weekStart: string;
      isCurrentWeek: boolean;
      days: { date: string; sets: number; isFuture: boolean; isToday: boolean }[];
    }[] = [];
    let activeDays = 0;

    for (let wIdx = 11; wIdx >= 0; wIdx--) {
      const monday = new Date(currentWeekStart);
      monday.setDate(currentWeekStart.getDate() - wIdx * 7);
      const weekStart = formatDate(monday);
      const days: { date: string; sets: number; isFuture: boolean; isToday: boolean }[] = [];

      for (let dIdx = 0; dIdx < 7; dIdx++) {
        const cellDate = new Date(monday);
        cellDate.setDate(monday.getDate() + dIdx);
        const key = formatDate(cellDate);
        const sets = setsByDate.get(key) ?? 0;
        const isFuture = key > todayStr;
        if (!isFuture && sets > 0) activeDays += 1;
        days.push({
          date: key,
          sets,
          isFuture,
          isToday: key === todayStr,
        });
      }

      weeks.push({
        weekStart,
        isCurrentWeek: wIdx === 0,
        days,
      });
    }

    return { heatmapWeeks: weeks, activeHeatmapDays: activeDays };
  }, [todayStr, workouts]);

  const weeklyVolumeData = useMemo(() => {
    const weeks = range === '30d' ? 6 : range === '90d' ? 12 : 16;
    const raw = calculateWeeklyVolumeSeries(workouts, weeks).map((p) => ({
      ...p,
      displayVolume: kgToDisplay(p.volumeKg, settings.weightUnit) ?? 0,
    }));

    const maxVol = raw.reduce((m, item) => Math.max(m, item.displayVolume), 0);
    const maxIdx = maxVol > 0 ? raw.findIndex((item) => item.displayVolume === maxVol) : -1;
    const lastIdx = raw.length - 1;

    return raw.map((item, idx) => ({
      ...item,
      isCurrentWeek: idx === lastIdx,
      peakLabel:
        item.displayVolume > 0 && (raw.length <= 7 || idx === lastIdx || idx === maxIdx)
          ? formatCompactVolume(item.displayVolume)
          : '',
    }));
  }, [range, settings.weightUnit, workouts]);

  const currentWeekVolumeSummary = useMemo(() => {
    if (weeklyVolumeData.length === 0) return null;
    const latest = weeklyVolumeData[weeklyVolumeData.length - 1];
    const prev = weeklyVolumeData.length >= 2 ? weeklyVolumeData[weeklyVolumeData.length - 2] : null;
    const deltaPct =
      prev && prev.volumeKg > 0
        ? Math.round(((latest.volumeKg - prev.volumeKg) / prev.volumeKg) * 100)
        : null;
    return {
      volumeKg: latest.volumeKg,
      deltaPct,
    };
  }, [weeklyVolumeData]);

  const muscleDist = useMemo(
    () => calculateMuscleDistribution(workouts, cutoff),
    [cutoff, workouts],
  );
  const totalDistSets = useMemo(
    () => muscleDist.reduce((acc, m) => acc + m.sets, 0),
    [muscleDist],
  );

  const trainedExercises = useMemo(() => {
    const usage = getExerciseUsageCounts(workouts);
    const map = new Map<
      string,
      { id: string; name: string; type: 'strength' | 'cardio' | 'interval'; count: number }
    >();
    for (const w of workouts) {
      for (const ex of w.exercises) {
        if (!ex.sets.some((s) => s.completed)) continue;
        if (!map.has(ex.exerciseId)) {
          map.set(ex.exerciseId, {
            id: ex.exerciseId,
            name: ex.exerciseName,
            type: ex.type,
            count: usage.get(ex.exerciseId)?.count ?? 1,
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [workouts]);

  useEffect(() => {
    if (trainedExercises.length > 0 && !selectedExKey) {
      setSelectedExKey(trainedExercises[0].id);
    }
  }, [selectedExKey, trainedExercises]);

  const selectedExMeta = useMemo(
    () => trainedExercises.find((e) => e.id === selectedExKey) ?? trainedExercises[0] ?? null,
    [selectedExKey, trainedExercises],
  );

  const selectedExAnalysis = useMemo(() => {
    if (!selectedExMeta) return null;
    const raw = getExerciseHistoryStats(selectedExMeta.id, selectedExMeta.name, workouts);
    const filteredPoints = cutoff ? raw.points.filter((p) => p.date >= cutoff) : raw.points;
    return {
      ...raw,
      filteredPoints: filteredPoints.map((p) => ({
        ...p,
        shortDate: p.date.slice(5).replace('-', '/'),
        displayMaxWeight: kgToDisplay(p.maxWeightKg, settings.weightUnit) ?? 0,
        displayVolume: kgToDisplay(p.volumeKg, settings.weightUnit) ?? 0,
        displayOneRM: kgToDisplay(p.maxOneRMKg, settings.weightUnit) ?? 0,
      })),
    };
  }, [cutoff, selectedExMeta, settings.weightUnit, workouts]);

  const topPRs = useMemo(() => {
    return trainedExercises
      .filter((e) => e.type === 'strength')
      .slice(0, 12)
      .map((e) => {
        const st = getExerciseHistoryStats(e.id, e.name, workouts);
        return { ...e, prWeightKg: st.prWeightKg, prOneRMKg: st.prOneRMKg };
      })
      .filter((x) => x.prWeightKg > 0)
      .sort((a, b) => b.prOneRMKg - a.prOneRMKg)
      .slice(0, 6);
  }, [trainedExercises, workouts]);

  const bodyChartData = useMemo(() => {
    return bodyMetrics
      .filter((m) => !cutoff || m.date >= cutoff)
      .map((m) => ({
        date: m.date,
        shortDate: m.date.slice(5).replace('-', '/'),
        weightKg: kgToDisplay(m.weightKg, settings.weightUnit),
        bodyFatPct: m.bodyFatPct ?? null,
        waistCm: m.waistCm ?? null,
        chestCm: m.chestCm ?? null,
        armCm: m.armCm ?? null,
        thighCm: m.thighCm ?? null,
      }))
      .filter((d) => d[bodyChartKey] !== null && d[bodyChartKey] !== undefined);
  }, [bodyChartKey, bodyMetrics, cutoff, settings.weightUnit]);

  const bodyTrendSummary = useMemo(() => {
    const extractSeries = (getter: (m: BodyMetric) => number | null | undefined) => {
      const pts: number[] = [];
      for (const m of bodyMetrics) {
        const v = getter(m);
        if (v != null && !Number.isNaN(v)) pts.push(v);
      }
      const latest = pts.length > 0 ? pts[pts.length - 1] : null;
      const prev = pts.length >= 2 ? pts[pts.length - 2] : null;
      const delta = latest != null && prev != null ? round1(latest - prev) : null;
      const sparkline = buildSparklinePoints(pts.slice(-8));
      return { latest, delta, sparkline };
    };

    return {
      weight: extractSeries((m) => kgToDisplay(m.weightKg, settings.weightUnit)),
      bodyFat: extractSeries((m) => m.bodyFatPct),
      waist: extractSeries((m) => m.waistCm),
    };
  }, [bodyMetrics, settings.weightUnit]);

  const latestBody = bodyMetrics[bodyMetrics.length - 1] ?? null;
  const prevBody = bodyMetrics.length >= 2 ? bodyMetrics[bodyMetrics.length - 2] : null;
  const weightDeltaKg =
    latestBody?.weightKg != null && prevBody?.weightKg != null
      ? round1(latestBody.weightKg - prevBody.weightKg)
      : null;

  const handleAddBodyMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    const wVal = bodyWeight.trim() ? displayToKg(parseFloat(bodyWeight), settings.weightUnit) : null;
    const bfVal = bodyFat.trim() ? parseFloat(bodyFat) : null;
    const cVal = chestCm.trim() ? parseFloat(chestCm) : null;
    const waVal = waistCm.trim() ? parseFloat(waistCm) : null;
    const hVal = hipsCm.trim() ? parseFloat(hipsCm) : null;
    const aVal = armCm.trim() ? parseFloat(armCm) : null;
    const tVal = thighCm.trim() ? parseFloat(thighCm) : null;

    if (
      wVal === null &&
      bfVal === null &&
      cVal === null &&
      waVal === null &&
      hVal === null &&
      aVal === null &&
      tVal === null
    ) {
      showToast('請至少填寫一項數值');
      return;
    }

    const existing = bodyMetrics.find((m) => m.date === bodyDate);
    const record: BodyMetric = {
      id: existing?.id ?? createId('bm'),
      date: bodyDate,
      weightKg: wVal ?? existing?.weightKg ?? null,
      bodyFatPct: bfVal ?? existing?.bodyFatPct ?? null,
      chestCm: cVal ?? existing?.chestCm ?? null,
      waistCm: waVal ?? existing?.waistCm ?? null,
      hipsCm: hVal ?? existing?.hipsCm ?? null,
      armCm: aVal ?? existing?.armCm ?? null,
      thighCm: tVal ?? existing?.thighCm ?? null,
      notes: bodyNotes.trim() || existing?.notes,
    };

    await db.bodyMetrics.put(record);
    setBodyWeight('');
    setBodyFat('');
    setChestCm('');
    setWaistCm('');
    setHipsCm('');
    setArmCm('');
    setThighCm('');
    setBodyNotes('');
    showToast(`已儲存 ${bodyDate} 數據`);
  };

  const handleDeleteBodyMetric = async (id: string) => {
    await db.bodyMetrics.delete(id);
    showToast('已刪除身體紀錄');
  };

  const exChartConfig = useMemo(() => {
    if (selectedExMeta?.type === 'cardio') {
      return { dataKey: 'durationMin', name: '時間 (分)', color: 'var(--highlight)' };
    }
    if (exMetric === 'volume')
      return { dataKey: 'displayVolume', name: `容量 (${settings.weightUnit})`, color: 'var(--chart-3)' };
    if (exMetric === 'oneRM')
      return { dataKey: 'displayOneRM', name: `預估 1RM (${settings.weightUnit})`, color: 'var(--highlight)' };
    if (exMetric === 'sets') return { dataKey: 'effectiveSets', name: '有效組數', color: 'var(--chart-4)' };
    return { dataKey: 'displayMaxWeight', name: `最大重量 (${settings.weightUnit})`, color: 'var(--success)' };
  }, [exMetric, selectedExMeta?.type, settings.weightUnit]);

  const bodyMetricMeta: Record<BodyChartKey, { label: string; unit: string; color: string }> = {
    weightKg: { label: '體重', unit: settings.weightUnit, color: 'var(--success)' },
    bodyFatPct: { label: '體脂率', unit: '%', color: 'var(--highlight)' },
    waistCm: { label: '腰圍', unit: 'cm', color: 'var(--chart-3)' },
    chestCm: { label: '胸圍', unit: 'cm', color: 'var(--chart-4)' },
    armCm: { label: '臂圍', unit: 'cm', color: 'var(--chart-2)' },
    thighCm: { label: '腿圍', unit: 'cm', color: 'var(--chart-5)' },
  };

  return (
    <div className="space-y-5 animate-enter">
      <Tabs value={subTab} onValueChange={(v) => setSubTab(v as AnalyticsSubTab)} className="space-y-5">
        {/* Sticky Header: Title + Range Filter + 3 Sub-Tabs */}
        <header className="sticky top-14 lg:top-0 z-10 -mx-4 sm:-mx-6 px-4 sm:px-6 pt-1 pb-3 bg-background border-b border-border/60 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">分析</h1>

            <div
              role="group"
              aria-label="時間範圍"
              className="inline-flex rounded-xl bg-surface-well border border-border/60 p-1 w-fit"
            >
              {(
                [
                  { k: '30d', l: '1 個月' },
                  { k: '90d', l: '3 個月' },
                  { k: '180d', l: '半年' },
                  { k: 'all', l: '全部' },
                ] as { k: RangeKey; l: string }[]
              ).map((r) => (
                <button
                  key={r.k}
                  type="button"
                  aria-pressed={range === r.k}
                  onClick={() => setRange(r.k)}
                  className={cn(
                    'px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer',
                    range === r.k
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {r.l}
                </button>
              ))}
            </div>
          </div>

          <TabsList className="grid w-full max-w-md grid-cols-3 bg-surface-well border border-border/60 p-1">
            <TabsTrigger value="overview" className="text-xs gap-1.5">
              <BarChart3 className="w-3.5 h-3.5" /> 總覽
            </TabsTrigger>
            <TabsTrigger value="exercise" className="text-xs gap-1.5">
              <Activity className="w-3.5 h-3.5" /> 單一動作
            </TabsTrigger>
            <TabsTrigger value="body" className="text-xs gap-1.5">
              <Scale className="w-3.5 h-3.5" /> 身體數據
            </TabsTrigger>
          </TabsList>
        </header>

        {/* === 分頁 1：總覽 === */}
        <TabsContent value="overview" className="space-y-4 mt-0">
          {/* Module 1: Spacious 12-Week Training Heatmap w/ Kinetic Current-Week Highlight */}
          <Card className="bg-card border-border/80 shadow-xs">
            <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-1.5 text-base">
                <Flame className="w-4 h-4 text-highlight" /> 近 12 週訓練頻率
              </CardTitle>
              <span className="text-xs font-mono font-semibold text-highlight-text bg-highlight-soft px-2.5 py-0.5 rounded-full tabular-nums">
                {activeHeatmapDays} 天活躍
              </span>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2 items-stretch">
                {/* Weekday reference labels */}
                <div className="hidden sm:grid grid-rows-7 gap-1.5 text-[10px] text-muted-foreground pr-0.5 py-0.5 select-none">
                  <span className="flex items-center">一</span>
                  <span />
                  <span className="flex items-center">三</span>
                  <span />
                  <span className="flex items-center">五</span>
                  <span />
                  <span className="flex items-center">日</span>
                </div>

                {/* 12 Week Columns x 7 Day Rows */}
                <div className="flex-1 grid grid-cols-12 gap-1.5 sm:gap-2">
                  {heatmapWeeks.map((week) => (
                    <div
                      key={week.weekStart}
                      className={cn(
                        'grid grid-rows-7 gap-1.5 p-0.5 transition-colors',
                        week.isCurrentWeek &&
                          'ring-1 ring-highlight/60 bg-highlight-soft/40 rounded-md',
                      )}
                    >
                      {week.days.map((cell) => {
                        let cellColor = 'bg-surface-well';
                        if (cell.isFuture) {
                          cellColor = 'bg-surface-well/40 border border-dashed border-border/50';
                        } else if (cell.sets > 0) {
                          if (week.isCurrentWeek) {
                            cellColor =
                              cell.sets <= 8
                                ? 'bg-highlight/45'
                                : cell.sets <= 16
                                ? 'bg-highlight/75'
                                : 'bg-highlight';
                          } else {
                            cellColor =
                              cell.sets <= 8
                                ? 'bg-primary/25 dark:bg-highlight/30'
                                : cell.sets <= 16
                                ? 'bg-primary/60 dark:bg-highlight/65'
                                : 'bg-primary dark:bg-highlight';
                          }
                        }

                        return (
                          <div
                            key={cell.date}
                            title={
                              cell.isFuture
                                ? `${cell.date}（尚未到來）`
                                : `${cell.date}：${cell.sets} 組`
                            }
                            className={cn(
                              'h-3.5 sm:h-4 w-full rounded-[4px] transition-colors',
                              cellColor,
                              cell.isToday && 'ring-1 ring-foreground/60',
                            )}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-3 h-3 rounded-[3px] ring-1 ring-highlight/60 bg-highlight-soft/60" />
                  <span>本週焦點</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <span>少</span>
                  <span className="w-3 h-3 rounded-[3px] bg-surface-well border border-border/50" />
                  <span className="w-3 h-3 rounded-[3px] bg-primary/25 dark:bg-highlight/30" />
                  <span className="w-3 h-3 rounded-[3px] bg-primary/60 dark:bg-highlight/65" />
                  <span className="w-3 h-3 rounded-[3px] bg-primary dark:bg-highlight" />
                  <span>多</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Module 2: Calibrated Weekly Volume Bar Chart (Recharts) */}
            <Card className="bg-card border-border/80 shadow-xs">
              <CardHeader className="pb-2 flex-row items-center justify-between gap-2 space-y-0">
                <CardTitle className="text-base">每週總容量 ({settings.weightUnit})</CardTitle>
                {currentWeekVolumeSummary && (
                  <span className="text-xs font-mono tabular-nums text-highlight-text font-semibold">
                    本週 {formatWeight(currentWeekVolumeSummary.volumeKg, settings.weightUnit)}
                    {currentWeekVolumeSummary.deltaPct !== null && (
                      <span
                        className={cn(
                          'ml-1',
                          currentWeekVolumeSummary.deltaPct >= 0
                            ? 'text-success'
                            : 'text-muted-foreground',
                        )}
                      >
                        ({currentWeekVolumeSummary.deltaPct >= 0 ? '+' : ''}
                        {currentWeekVolumeSummary.deltaPct}%)
                      </span>
                    )}
                  </span>
                )}
              </CardHeader>
              <CardContent>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={weeklyVolumeData}
                      margin={{ top: 24, right: 8, left: 0, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                        axisLine={false}
                        tickLine={false}
                        width={44}
                      />
                      <Tooltip
                        contentStyle={TOOLTIP_STYLE}
                        cursor={{ fill: 'var(--muted)', opacity: 0.35 }}
                      />
                      <Bar
                        dataKey="displayVolume"
                        name={`週容量 (${settings.weightUnit})`}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={36}
                      >
                        {weeklyVolumeData.map((entry, idx) => {
                          const total = Math.max(1, weeklyVolumeData.length - 1);
                          const stepOpacity = 0.25 + (idx / total) * 0.42;
                          return (
                            <Cell
                              key={entry.weekStart}
                              fill={entry.isCurrentWeek ? 'var(--highlight)' : 'var(--primary)'}
                              fillOpacity={entry.isCurrentWeek ? 1 : stepOpacity}
                            />
                          );
                        })}
                        <LabelList
                          dataKey="peakLabel"
                          position="top"
                          offset={6}
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            fill: 'var(--highlight-text, var(--highlight))',
                          }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Module 3: Muscle Group Balance */}
            <Card className="bg-card border-border/80 shadow-xs">
              <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base">肌群組數分佈</CardTitle>
                <span className="text-xs font-mono text-muted-foreground bg-surface-well px-2.5 py-0.5 rounded-full tabular-nums">
                  {totalDistSets} 組
                </span>
              </CardHeader>
              <CardContent>
                {muscleDist.length === 0 ? (
                  <div className="h-52 flex items-center justify-center text-xs text-muted-foreground">
                    此期間無訓練紀錄
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {muscleDist.map((item) => {
                      const pct =
                        totalDistSets > 0 ? Math.round((item.sets / totalDistSets) * 100) : 0;
                      return (
                        <div key={item.bodyPart} className="space-y-1.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-medium text-foreground">
                              {BODY_PART_LABELS[item.bodyPart]}
                            </span>
                            <span className="text-xs font-mono text-muted-foreground tabular-nums">
                              {item.sets} 組 · {pct}%
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-surface-well overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: BODY_PART_COLORS[item.bodyPart],
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Module 4: Carbon-Inspired PR Trophy Wall */}
          {topPRs.length > 0 && (
            <section aria-label="個人最佳紀錄" className="space-y-3">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-base font-semibold text-foreground flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-highlight" /> 個人最佳紀錄
                </h2>
                <span className="text-[11px] text-muted-foreground">點擊查看進步曲線</span>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 items-stretch">
                {topPRs.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedExKey(item.id);
                      setSubTab('exercise');
                    }}
                    className="h-full p-3.5 sm:p-4 rounded-xl border border-highlight/35 bg-card hover:border-highlight/70 hover:bg-highlight-soft/20 text-left transition-all cursor-pointer flex flex-col justify-between gap-3 shadow-xs"
                  >
                    <div className="font-semibold text-sm text-foreground truncate">
                      {item.name}
                    </div>

                    <div className="space-y-0.5">
                      <span className="text-[11px] text-muted-foreground block">預估 1RM</span>
                      <span className="text-xl sm:text-2xl font-bold tabular-nums text-highlight-text tracking-tight block">
                        {formatWeight(item.prOneRMKg, settings.weightUnit)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-md bg-surface-well px-2.5 py-1 text-[11px] tabular-nums">
                      <span className="text-muted-foreground">最大重量</span>
                      <span className="font-mono font-semibold text-foreground">
                        {formatWeight(item.prWeightKg, settings.weightUnit)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Module 5: Compact Body Metrics Trend Cue (links to 身體數據 sub-tab) */}
          <Card className="bg-card border-border/80 shadow-xs">
            <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base flex items-center gap-1.5">
                <Scale className="w-4 h-4 text-primary" /> 身體數據趨勢
              </CardTitle>
              <button
                type="button"
                onClick={() => setSubTab('body')}
                className="inline-flex items-center gap-1 text-xs font-medium text-highlight-text hover:underline cursor-pointer"
              >
                記錄與圖表 <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  {
                    label: '體重',
                    value:
                      bodyTrendSummary.weight.latest != null
                        ? `${bodyTrendSummary.weight.latest} ${settings.weightUnit}`
                        : '-',
                    delta:
                      bodyTrendSummary.weight.delta != null
                        ? `${bodyTrendSummary.weight.delta > 0 ? '+' : ''}${bodyTrendSummary.weight.delta} ${settings.weightUnit}`
                        : null,
                    sparkline: bodyTrendSummary.weight.sparkline,
                    stroke: 'var(--success)',
                  },
                  {
                    label: '體脂',
                    value:
                      bodyTrendSummary.bodyFat.latest != null
                        ? `${bodyTrendSummary.bodyFat.latest}%`
                        : '-',
                    delta:
                      bodyTrendSummary.bodyFat.delta != null
                        ? `${bodyTrendSummary.bodyFat.delta > 0 ? '+' : ''}${bodyTrendSummary.bodyFat.delta}%`
                        : null,
                    sparkline: bodyTrendSummary.bodyFat.sparkline,
                    stroke: 'var(--highlight)',
                  },
                  {
                    label: '腰圍',
                    value:
                      bodyTrendSummary.waist.latest != null
                        ? `${bodyTrendSummary.waist.latest} cm`
                        : '-',
                    delta:
                      bodyTrendSummary.waist.delta != null
                        ? `${bodyTrendSummary.waist.delta > 0 ? '+' : ''}${bodyTrendSummary.waist.delta} cm`
                        : null,
                    sparkline: bodyTrendSummary.waist.sparkline,
                    stroke: 'var(--chart-3)',
                  },
                ].map((metric) => (
                  <button
                    key={metric.label}
                    type="button"
                    onClick={() => setSubTab('body')}
                    className="rounded-lg bg-surface-well border border-border/50 p-2.5 sm:p-3 text-left flex flex-col justify-between gap-1.5 hover:border-highlight/40 transition-colors cursor-pointer"
                  >
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {metric.label}
                    </span>
                    <span className="font-mono text-sm sm:text-base font-bold text-foreground tabular-nums truncate">
                      {metric.value}
                    </span>
                    {metric.sparkline ? (
                      <svg viewBox="0 0 80 20" className="w-full h-4" aria-hidden="true">
                        <polyline
                          fill="none"
                          stroke={metric.stroke}
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={metric.sparkline}
                        />
                      </svg>
                    ) : (
                      <div className="h-4 flex items-center">
                        <span className="h-px w-full bg-border/60" />
                      </div>
                    )}
                    <span className="font-mono text-[11px] text-success tabular-nums min-h-[1rem]">
                      {metric.delta ?? '尚無對比'}
                    </span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* === 分頁 2：單一動作 === */}
        <TabsContent value="exercise" className="space-y-4 mt-0">
          {trainedExercises.length === 0 ? (
            <Card className="bg-card border-border/80">
              <CardContent className="p-10 text-center text-xs text-muted-foreground">
                完成訓練後即可查看各動作進步曲線。
              </CardContent>
            </Card>
          ) : (
            <>
              <Card className="bg-card border-border/80 shadow-xs">
                <CardContent className="p-4 space-y-1.5">
                  <Label htmlFor="select-ex-analysis">選擇動作</Label>
                  <select
                    id="select-ex-analysis"
                    value={selectedExMeta?.id ?? ''}
                    onChange={(e) => setSelectedExKey(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-border bg-surface-well px-3 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
                  >
                    {trainedExercises.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}（{ex.count} 次）
                      </option>
                    ))}
                  </select>
                </CardContent>
              </Card>

              {selectedExAnalysis && selectedExMeta && (
                <>
                  {selectedExMeta.type !== 'cardio' ? (
                    <div className="grid grid-cols-3 gap-3">
                      <Card className="bg-card border-border/80 shadow-xs">
                        <CardContent className="p-3.5 sm:p-4">
                          <div className="text-xs text-muted-foreground">最大重量</div>
                          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums mt-1 text-foreground">
                            {formatWeight(selectedExAnalysis.prWeightKg, settings.weightUnit)}
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="bg-card border-border/80 shadow-xs">
                        <CardContent className="p-3.5 sm:p-4">
                          <div className="text-xs text-muted-foreground">單次容量</div>
                          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums mt-1 text-foreground">
                            {formatWeight(selectedExAnalysis.prVolumeKg, settings.weightUnit)}
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="bg-card border-highlight/35 shadow-xs">
                        <CardContent className="p-3.5 sm:p-4">
                          <div className="text-xs text-muted-foreground">預估 1RM</div>
                          <div className="text-lg sm:text-xl font-bold font-mono tabular-nums mt-1 text-highlight-text">
                            {formatWeight(selectedExAnalysis.prOneRMKg, settings.weightUnit)}
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <Card className="bg-card border-border/80 shadow-xs">
                        <CardContent className="p-4">
                          <div className="text-xs text-muted-foreground">最長時間</div>
                          <div className="text-xl font-bold font-mono tabular-nums mt-1">
                            {selectedExAnalysis.prDurationMin} 分鐘
                          </div>
                        </CardContent>
                      </Card>
                      <Card className="bg-card border-border/80 shadow-xs">
                        <CardContent className="p-4">
                          <div className="text-xs text-muted-foreground">最長距離</div>
                          <div className="text-xl font-bold font-mono tabular-nums mt-1">
                            {selectedExAnalysis.prDistanceKm} km
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  )}

                  <Card className="bg-card border-border/80 shadow-xs">
                    <CardContent className="p-4 sm:p-5 space-y-4">
                      {selectedExMeta.type !== 'cardio' && (
                        <div className="inline-grid grid-cols-4 rounded-xl bg-surface-well border border-border/60 p-1 w-full sm:w-auto">
                          {(
                            [
                              { k: 'maxWeight', l: '最大重量' },
                              { k: 'volume', l: '容量' },
                              { k: 'oneRM', l: '1RM' },
                              { k: 'sets', l: '組數' },
                            ] as { k: ExerciseMetricKey; l: string }[]
                          ).map((m) => (
                            <button
                              key={m.k}
                              type="button"
                              onClick={() => setExMetric(m.k)}
                              className={cn(
                                'px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer',
                                exMetric === m.k
                                  ? 'bg-primary text-primary-foreground shadow-xs'
                                  : 'text-muted-foreground hover:text-foreground',
                              )}
                            >
                              {m.l}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart
                            data={selectedExAnalysis.filteredPoints}
                            margin={{ top: 16, right: 10, left: 0, bottom: 4 }}
                          >
                            <defs>
                              <linearGradient id="exGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={exChartConfig.color} stopOpacity={0.28} />
                                <stop offset="95%" stopColor={exChartConfig.color} stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                            <XAxis
                              dataKey="shortDate"
                              tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <YAxis
                              tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                              axisLine={false}
                              tickLine={false}
                              width={44}
                            />
                            <Tooltip contentStyle={TOOLTIP_STYLE} />
                            <Area
                              type="monotone"
                              dataKey={exChartConfig.dataKey}
                              name={exChartConfig.name}
                              stroke={exChartConfig.color}
                              strokeWidth={2.5}
                              fill="url(#exGrad)"
                              dot={{ r: 3.5, fill: exChartConfig.color, strokeWidth: 0 }}
                              activeDot={{ r: 5, fill: exChartConfig.color }}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}
            </>
          )}
        </TabsContent>

        {/* === 分頁 3：身體數據 === */}
        <TabsContent value="body" className="mt-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <Card className="lg:col-span-5 bg-card border-border/80 shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">記錄身體數據</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddBodyMetric} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="body-date">日期</Label>
                    <Input
                      id="body-date"
                      type="date"
                      value={bodyDate}
                      onChange={(e) => setBodyDate(e.target.value)}
                      className="bg-surface-well border-border"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="body-weight">體重 ({settings.weightUnit})</Label>
                      <Input
                        id="body-weight"
                        type="number"
                        step="0.001"
                        inputMode="decimal"
                        value={bodyWeight}
                        onChange={(e) => setBodyWeight(e.target.value)}
                        placeholder="72.5"
                        className="tabular-nums bg-surface-well border-border"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="body-fat">體脂率 (%)</Label>
                      <Input
                        id="body-fat"
                        type="number"
                        step="0.001"
                        inputMode="decimal"
                        value={bodyFat}
                        onChange={(e) => setBodyFat(e.target.value)}
                        placeholder="15.0"
                        className="tabular-nums bg-surface-well border-border"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowMeasurements((v) => !v)}
                    className="text-xs text-highlight-text underline underline-offset-4 hover:opacity-80 cursor-pointer"
                  >
                    {showMeasurements ? '隱藏圍度欄位' : '+ 記錄圍度（胸／腰／臀／臂／腿）'}
                  </button>

                  {showMeasurements && (
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      {[
                        { label: '胸圍 (cm)', val: chestCm, set: setChestCm },
                        { label: '腰圍 (cm)', val: waistCm, set: setWaistCm },
                        { label: '臀圍 (cm)', val: hipsCm, set: setHipsCm },
                        { label: '臂圍 (cm)', val: armCm, set: setArmCm },
                        { label: '腿圍 (cm)', val: thighCm, set: setThighCm },
                      ].map((f) => (
                        <div key={f.label} className="space-y-1">
                          <Label>{f.label}</Label>
                          <Input
                            type="number"
                            step="0.001"
                            inputMode="decimal"
                            value={f.val}
                            onChange={(e) => f.set(e.target.value)}
                            className="h-9 text-xs tabular-nums bg-surface-well border-border"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor="body-notes">備註</Label>
                    <Input
                      id="body-notes"
                      value={bodyNotes}
                      onChange={(e) => setBodyNotes(e.target.value)}
                      placeholder="晨起空腹"
                      className="bg-surface-well border-border"
                    />
                  </div>

                  <Button type="submit" className="w-full h-10">
                    儲存身體紀錄
                  </Button>
                </form>
              </CardContent>
            </Card>

            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <Card className="bg-card border-border/80 shadow-xs">
                  <CardContent className="p-3.5 sm:p-4">
                    <div className="text-xs text-muted-foreground">最新體重</div>
                    <div className="text-lg sm:text-xl font-bold font-mono tabular-nums mt-1 text-foreground">
                      {latestBody?.weightKg != null
                        ? `${kgToDisplay(latestBody.weightKg, settings.weightUnit)} ${settings.weightUnit}`
                        : '-'}
                    </div>
                    {weightDeltaKg !== null && (
                      <div className="text-[11px] font-mono text-success mt-0.5 tabular-nums">
                        {weightDeltaKg > 0 ? '+' : ''}
                        {kgToDisplay(weightDeltaKg, settings.weightUnit)} {settings.weightUnit}
                      </div>
                    )}
                  </CardContent>
                </Card>
                <Card className="bg-card border-border/80 shadow-xs">
                  <CardContent className="p-3.5 sm:p-4">
                    <div className="text-xs text-muted-foreground">最新體脂率</div>
                    <div className="text-lg sm:text-xl font-bold font-mono tabular-nums mt-1 text-foreground">
                      {latestBody?.bodyFatPct != null ? `${latestBody.bodyFatPct}%` : '-'}
                    </div>
                  </CardContent>
                </Card>
                <Card className="bg-card border-border/80 shadow-xs">
                  <CardContent className="p-3.5 sm:p-4">
                    <div className="text-xs text-muted-foreground">最新腰圍</div>
                    <div className="text-lg sm:text-xl font-bold font-mono tabular-nums mt-1 text-foreground">
                      {latestBody?.waistCm != null ? `${latestBody.waistCm} cm` : '-'}
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card className="bg-card border-border/80 shadow-xs">
                <CardContent className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(bodyMetricMeta) as BodyChartKey[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setBodyChartKey(k)}
                        className={cn(
                          'px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer',
                          bodyChartKey === k
                            ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                            : 'bg-surface-well text-muted-foreground border-border/60 hover:text-foreground',
                        )}
                      >
                        {bodyMetricMeta[k].label}
                      </button>
                    ))}
                  </div>

                  {bodyChartData.length === 0 ? (
                    <div className="h-48 flex items-center justify-center text-xs text-muted-foreground">
                      尚無{bodyMetricMeta[bodyChartKey].label}紀錄
                    </div>
                  ) : (
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={bodyChartData}
                          margin={{ top: 16, right: 10, left: 0, bottom: 4 }}
                        >
                          <defs>
                            <linearGradient id="bodyGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop
                                offset="5%"
                                stopColor={bodyMetricMeta[bodyChartKey].color}
                                stopOpacity={0.28}
                              />
                              <stop
                                offset="95%"
                                stopColor={bodyMetricMeta[bodyChartKey].color}
                                stopOpacity={0.02}
                              />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                          <XAxis
                            dataKey="shortDate"
                            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            domain={['auto', 'auto']}
                            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                            axisLine={false}
                            tickLine={false}
                            width={44}
                          />
                          <Tooltip contentStyle={TOOLTIP_STYLE} />
                          <Area
                            type="monotone"
                            dataKey={bodyChartKey}
                            name={`${bodyMetricMeta[bodyChartKey].label} (${bodyMetricMeta[bodyChartKey].unit})`}
                            stroke={bodyMetricMeta[bodyChartKey].color}
                            strokeWidth={2.5}
                            fill="url(#bodyGrad)"
                            dot={{ r: 3.5, fill: bodyMetricMeta[bodyChartKey].color, strokeWidth: 0 }}
                            activeDot={{ r: 5, fill: bodyMetricMeta[bodyChartKey].color }}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>

              {bodyMetrics.length > 0 && (
                <Card className="overflow-hidden bg-card border-border/80 shadow-xs">
                  <div className="px-4 py-2.5 border-b border-border bg-surface-well text-xs font-medium text-muted-foreground">
                    歷史量測
                  </div>
                  <div className="divide-y divide-border/70 max-h-64 overflow-y-auto">
                    {[...bodyMetrics].reverse().map((m) => (
                      <div
                        key={m.id}
                        className="px-4 py-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5 tabular-nums min-w-0">
                          <div className="font-medium text-foreground">
                            {m.date}
                            {m.weightKg != null && (
                              <span className="ml-2 font-mono font-semibold">
                                {kgToDisplay(m.weightKg, settings.weightUnit)} {settings.weightUnit}
                              </span>
                            )}
                            {m.bodyFatPct != null && (
                              <span className="ml-2 text-muted-foreground">
                                體脂 {m.bodyFatPct}%
                              </span>
                            )}
                          </div>
                          <div className="text-muted-foreground flex flex-wrap gap-2">
                            {m.chestCm != null && <span>胸 {m.chestCm}cm</span>}
                            {m.waistCm != null && <span>腰 {m.waistCm}cm</span>}
                            {m.hipsCm != null && <span>臀 {m.hipsCm}cm</span>}
                            {m.armCm != null && <span>臂 {m.armCm}cm</span>}
                            {m.thighCm != null && <span>腿 {m.thighCm}cm</span>}
                            {m.notes && <span>· {m.notes}</span>}
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => void handleDeleteBodyMetric(m.id)}
                          className="h-9 w-9 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                          aria-label="刪除量測紀錄"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};
