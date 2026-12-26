import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Activity,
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
  kgToDisplay,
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

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--popover)',
  borderColor: 'var(--border)',
  borderRadius: '0.5rem',
  color: 'var(--popover-foreground)',
  fontSize: '12px',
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

  const heatmapDays = useMemo(() => {
    const setsByDate = new Map<string, number>();
    for (const w of workouts) {
      let s = 0;
      for (const ex of w.exercises) {
        s += ex.sets.filter((x) => x.completed && x.tag !== 'warmup').length;
      }
      setsByDate.set(w.date, (setsByDate.get(w.date) ?? 0) + s);
    }
    const today = new Date();
    const cells: { date: string; sets: number }[] = [];
    for (let i = 83; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = formatDate(d);
      cells.push({ date: key, sets: setsByDate.get(key) ?? 0 });
    }
    return cells;
  }, [workouts]);

  const weeklyVolumeData = useMemo(() => {
    const weeks = range === '30d' ? 6 : range === '90d' ? 12 : 20;
    return calculateWeeklyVolumeSeries(workouts, weeks).map((p) => ({
      ...p,
      displayVolume: kgToDisplay(p.volumeKg, settings.weightUnit) ?? 0,
    }));
  }, [range, settings.weightUnit, workouts]);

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
      .slice(0, 8)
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
      return { dataKey: 'durationMin', name: '時間 (分)', color: '#d97706' };
    }
    if (exMetric === 'volume')
      return { dataKey: 'displayVolume', name: `容量 (${settings.weightUnit})`, color: '#e11d48' };
    if (exMetric === 'oneRM')
      return { dataKey: 'displayOneRM', name: `預估 1RM (${settings.weightUnit})`, color: '#0891b2' };
    if (exMetric === 'sets') return { dataKey: 'effectiveSets', name: '有效組數', color: '#ca8a04' };
    return { dataKey: 'displayMaxWeight', name: `最大重量 (${settings.weightUnit})`, color: '#10b981' };
  }, [exMetric, selectedExMeta?.type, settings.weightUnit]);

  const bodyMetricMeta: Record<BodyChartKey, { label: string; unit: string; color: string }> = {
    weightKg: { label: '體重', unit: settings.weightUnit, color: '#10b981' },
    bodyFatPct: { label: '體脂率', unit: '%', color: '#0891b2' },
    waistCm: { label: '腰圍', unit: 'cm', color: '#d97706' },
    chestCm: { label: '胸圍', unit: 'cm', color: '#6366f1' },
    armCm: { label: '臂圍', unit: 'cm', color: '#0ea5e9' },
    thighCm: { label: '腿圍', unit: 'cm', color: '#ec4899' },
  };

  return (
    <div className="space-y-5 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">分析</h1>

        <div className="inline-flex rounded-lg bg-muted p-1 w-fit">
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
              onClick={() => setRange(r.k)}
              className={cn(
                'px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer',
                range === r.k
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {r.l}
            </button>
          ))}
        </div>
      </div>

      <Tabs value={subTab} onValueChange={(v) => setSubTab(v as AnalyticsSubTab)}>
        <TabsList className="grid w-full max-w-md grid-cols-3">
          <TabsTrigger value="overview">
            <BarChart3 className="w-3.5 h-3.5" /> 總覽
          </TabsTrigger>
          <TabsTrigger value="exercise">
            <Activity className="w-3.5 h-3.5" /> 單動作
          </TabsTrigger>
          <TabsTrigger value="body">
            <Scale className="w-3.5 h-3.5" /> 身體數據
          </TabsTrigger>
        </TabsList>

        {/* === 分頁 1：總覽 === */}
        <TabsContent value="overview" className="space-y-4">
          <Card>
            <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-muted-foreground" /> 近 12 週訓練頻率
              </CardTitle>
              <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <span>少</span>
                <span className="w-2.5 h-2.5 rounded-[3px] bg-muted" />
                <span className="w-2.5 h-2.5 rounded-[3px] bg-emerald-500/30" />
                <span className="w-2.5 h-2.5 rounded-[3px] bg-emerald-500/65" />
                <span className="w-2.5 h-2.5 rounded-[3px] bg-emerald-500" />
                <span>多</span>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-12 sm:grid-cols-14 md:grid-cols-21 gap-1.5">
                {heatmapDays.map((cell) => {
                  const intensity =
                    cell.sets === 0
                      ? 'bg-muted'
                      : cell.sets <= 8
                      ? 'bg-emerald-500/30'
                      : cell.sets <= 16
                      ? 'bg-emerald-500/65'
                      : 'bg-emerald-500';
                  return (
                    <div
                      key={cell.date}
                      title={`${cell.date}：${cell.sets} 組`}
                      className={cn('aspect-square rounded-[4px]', intensity)}
                    />
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>每週總容量 ({settings.weightUnit})</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyVolumeData}>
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
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Bar
                        dataKey="displayVolume"
                        name={`週容量 (${settings.weightUnit})`}
                        fill="var(--chart-1)"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
                <CardTitle>肌群組數分佈</CardTitle>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {totalDistSets} 組
                </span>
              </CardHeader>
              <CardContent>
                {muscleDist.length === 0 ? (
                  <div className="h-52 flex items-center justify-center text-xs text-muted-foreground">
                    此期間無訓練紀錄
                  </div>
                ) : (
                  <div className="space-y-3">
                    {muscleDist.map((item) => {
                      const pct =
                        totalDistSets > 0 ? Math.round((item.sets / totalDistSets) * 100) : 0;
                      return (
                        <div key={item.bodyPart} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-foreground">
                              {BODY_PART_LABELS[item.bodyPart]}
                            </span>
                            <span className="text-muted-foreground tabular-nums">
                              {item.sets} 組 · {pct}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full"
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

          {topPRs.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-amber-500" /> 個人最佳紀錄
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {topPRs.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedExKey(item.id);
                        setSubTab('exercise');
                      }}
                      className="p-3 rounded-lg border border-border bg-muted/25 hover:bg-accent/50 text-left transition-colors cursor-pointer"
                    >
                      <div className="font-medium text-sm text-foreground truncate">
                        {item.name}
                      </div>
                      <div className="flex items-baseline justify-between mt-1.5 tabular-nums">
                        <div>
                          <span className="text-[10px] text-muted-foreground block">預估 1RM</span>
                          <span className="text-base font-semibold text-foreground">
                            {formatWeight(item.prOneRMKg, settings.weightUnit)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-muted-foreground block">最大重量</span>
                          <span className="text-xs font-medium text-muted-foreground">
                            {formatWeight(item.prWeightKg, settings.weightUnit)}
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* === 分頁 2：單動作 === */}
        <TabsContent value="exercise" className="space-y-4">
          {trainedExercises.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center text-xs text-muted-foreground">
                完成訓練後即可查看各動作進步曲線。
              </CardContent>
            </Card>
          ) : (
            <>
              <Card>
                <CardContent className="p-4 space-y-1.5">
                  <Label htmlFor="select-ex-analysis">動作</Label>
                  <select
                    id="select-ex-analysis"
                    value={selectedExMeta?.id ?? ''}
                    onChange={(e) => setSelectedExKey(e.target.value)}
                    className="flex h-9 w-full rounded-lg border border-input bg-background px-3 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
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
                      <Card>
                        <CardContent className="p-4">
                          <div className="text-xs text-muted-foreground">最大重量</div>
                          <div className="text-lg sm:text-xl font-semibold tabular-nums mt-1">
                            {formatWeight(selectedExAnalysis.prWeightKg, settings.weightUnit)}
                          </div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="p-4">
                          <div className="text-xs text-muted-foreground">單次容量</div>
                          <div className="text-lg sm:text-xl font-semibold tabular-nums mt-1">
                            {formatWeight(selectedExAnalysis.prVolumeKg, settings.weightUnit)}
                          </div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="p-4">
                          <div className="text-xs text-muted-foreground">預估 1RM</div>
                          <div className="text-lg sm:text-xl font-semibold tabular-nums mt-1">
                            {formatWeight(selectedExAnalysis.prOneRMKg, settings.weightUnit)}
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <Card>
                        <CardContent className="p-4">
                          <div className="text-xs text-muted-foreground">最長時間</div>
                          <div className="text-xl font-semibold tabular-nums mt-1">
                            {selectedExAnalysis.prDurationMin} 分鐘
                          </div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardContent className="p-4">
                          <div className="text-xs text-muted-foreground">最長距離</div>
                          <div className="text-xl font-semibold tabular-nums mt-1">
                            {selectedExAnalysis.prDistanceKm} km
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  )}

                  <Card>
                    <CardContent className="p-4 sm:p-5 space-y-4">
                      {selectedExMeta.type !== 'cardio' && (
                        <div className="inline-grid grid-cols-4 rounded-lg bg-muted p-1 w-full sm:w-auto">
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
                                'px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer',
                                exMetric === m.k
                                  ? 'bg-card text-foreground shadow-xs'
                                  : 'text-muted-foreground hover:text-foreground',
                              )}
                            >
                              {m.l}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="h-60 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={selectedExAnalysis.filteredPoints}>
                            <defs>
                              <linearGradient id="exGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={exChartConfig.color} stopOpacity={0.22} />
                                <stop offset="95%" stopColor={exChartConfig.color} stopOpacity={0.01} />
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
                              strokeWidth={2}
                              fill="url(#exGrad)"
                              dot={{ r: 3.5, fill: exChartConfig.color }}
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
        <TabsContent value="body">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <Card className="lg:col-span-5">
              <CardHeader className="pb-3">
                <CardTitle>記錄身體數據</CardTitle>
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
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="body-weight">體重 ({settings.weightUnit})</Label>
                      <Input
                        id="body-weight"
                        type="number"
                        step="0.1"
                        inputMode="decimal"
                        value={bodyWeight}
                        onChange={(e) => setBodyWeight(e.target.value)}
                        placeholder="72.5"
                        className="tabular-nums"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="body-fat">體脂率 (%)</Label>
                      <Input
                        id="body-fat"
                        type="number"
                        step="0.1"
                        inputMode="decimal"
                        value={bodyFat}
                        onChange={(e) => setBodyFat(e.target.value)}
                        placeholder="15.0"
                        className="tabular-nums"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowMeasurements((v) => !v)}
                    className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground cursor-pointer"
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
                            step="0.1"
                            inputMode="decimal"
                            value={f.val}
                            onChange={(e) => f.set(e.target.value)}
                            className="h-8 text-xs tabular-nums"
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
                    />
                  </div>

                  <Button type="submit" className="w-full">
                    儲存身體紀錄
                  </Button>
                </form>
              </CardContent>
            </Card>

            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-muted-foreground">最新體重</div>
                    <div className="text-lg sm:text-xl font-semibold tabular-nums mt-1">
                      {latestBody?.weightKg != null
                        ? `${kgToDisplay(latestBody.weightKg, settings.weightUnit)} ${settings.weightUnit}`
                        : '-'}
                    </div>
                    {weightDeltaKg !== null && (
                      <div className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                        {weightDeltaKg > 0 ? '+' : ''}
                        {kgToDisplay(weightDeltaKg, settings.weightUnit)} {settings.weightUnit}
                      </div>
                    )}
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-muted-foreground">最新體脂率</div>
                    <div className="text-lg sm:text-xl font-semibold tabular-nums mt-1">
                      {latestBody?.bodyFatPct != null ? `${latestBody.bodyFatPct}%` : '-'}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs text-muted-foreground">最新腰圍</div>
                    <div className="text-lg sm:text-xl font-semibold tabular-nums mt-1">
                      {latestBody?.waistCm != null ? `${latestBody.waistCm} cm` : '-'}
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardContent className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(bodyMetricMeta) as BodyChartKey[]).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setBodyChartKey(k)}
                        className={cn(
                          'px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer',
                          bodyChartKey === k
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-background text-muted-foreground border-border hover:text-foreground',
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
                    <div className="h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={bodyChartData}>
                          <defs>
                            <linearGradient id="bodyGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop
                                offset="5%"
                                stopColor={bodyMetricMeta[bodyChartKey].color}
                                stopOpacity={0.22}
                              />
                              <stop
                                offset="95%"
                                stopColor={bodyMetricMeta[bodyChartKey].color}
                                stopOpacity={0.01}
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
                            strokeWidth={2}
                            fill="url(#bodyGrad)"
                            dot={{ r: 3.5, fill: bodyMetricMeta[bodyChartKey].color }}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>

              {bodyMetrics.length > 0 && (
                <Card className="overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                    歷史量測
                  </div>
                  <div className="divide-y divide-border max-h-60 overflow-y-auto">
                    {[...bodyMetrics].reverse().map((m) => (
                      <div
                        key={m.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5 tabular-nums">
                          <div className="font-medium text-foreground">
                            {m.date}
                            {m.weightKg != null && (
                              <span className="ml-2">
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
                          size="icon-sm"
                          onClick={() => void handleDeleteBodyMetric(m.id)}
                          className="hover:text-destructive"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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
