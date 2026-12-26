import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Dumbbell,
  Edit3,
  GitMerge,
  Play,
  Plus,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ExercisePickerModal } from '@/components/workout/ExercisePickerModal';
import { MergeExercisesDialog } from '@/components/workout/MergeExercisesDialog';
import { useWorkout } from '@/context/WorkoutContext';
import {
  BODY_PART_LABELS,
  BODY_PART_ORDER,
  EQUIPMENT_LABELS,
  EQUIPMENT_ORDER,
  ROUTINE_COLORS,
  WORKOUT_TYPE_LABELS,
} from '@/data/defaultExercises';
import {
  createCustomExercise,
  createId,
  db,
  toggleExerciseFavorite,
} from '@/db/database';
import { cn } from '@/lib/utils';
import type {
  BodyPart,
  Equipment,
  Exercise,
  Routine,
  RoutineExercise,
  WorkoutType,
} from '@/types/fitness';
import { getExerciseUsageCounts } from '@/utils/calculations';
import { detectMergeableDuplicates } from '@/utils/exerciseAliases';

type ExerciseFilter = 'all' | 'favorites' | 'custom' | BodyPart;

export const WorkoutPage: React.FC = () => {
  const { startBlankWorkout, startWithExercise, startFromRoutine, showToast } = useWorkout();

  const routines = useLiveQuery(() => db.routines.orderBy('sortOrder').toArray(), []) ?? [];
  const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? [];
  const workouts = useLiveQuery(() => db.workouts.toArray(), []) ?? [];

  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null);
  const [routinePickerOpen, setRoutinePickerOpen] = useState(false);

  const [exQuery, setExQuery] = useState('');
  const [exFilter, setExFilter] = useState<ExerciseFilter>('all');
  const [mergeDialogOpen, setMergeDialogOpen] = useState(false);
  const [mergeInitialSourceId, setMergeInitialSourceId] = useState<string | null>(null);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null);
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState<WorkoutType>('strength');
  const [formBodyPart, setFormBodyPart] = useState<BodyPart>('chest');
  const [formEquipment, setFormEquipment] = useState<Equipment>('dumbbell');
  const [formRest, setFormRest] = useState('90');
  const [formFavorite, setFormFavorite] = useState(true);
  const [formError, setFormError] = useState('');

  const exMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const usageMap = useMemo(() => getExerciseUsageCounts(workouts), [workouts]);
  const mergeSuggestions = useMemo(
    () => detectMergeableDuplicates(exercises, workouts),
    [exercises, workouts],
  );

  const filteredExercises = useMemo(() => {
    const q = exQuery.trim().toLowerCase();
    return exercises
      .filter((ex) => {
        if (exFilter === 'favorites' && !ex.isFavorite) return false;
        if (exFilter === 'custom' && !ex.isCustom) return false;
        if (
          exFilter !== 'all' &&
          exFilter !== 'favorites' &&
          exFilter !== 'custom' &&
          ex.bodyPart !== exFilter
        ) {
          return false;
        }
        if (!q) return true;
        return (
          ex.name.toLowerCase().includes(q) ||
          BODY_PART_LABELS[ex.bodyPart].includes(q) ||
          EQUIPMENT_LABELS[ex.equipment].includes(q)
        );
      })
      .sort((a, b) => {
        const favDiff = Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite));
        if (favDiff !== 0) return favDiff;
        const countDiff = (usageMap.get(b.id)?.count ?? 0) - (usageMap.get(a.id)?.count ?? 0);
        if (countDiff !== 0) return countDiff;
        return a.name.localeCompare(b.name, 'zh-Hant');
      });
  }, [exercises, exFilter, exQuery, usageMap]);

  const openNewRoutineModal = () => {
    setEditingRoutine({
      id: createId('routine'),
      name: '',
      description: '',
      color: ROUTINE_COLORS[routines.length % ROUTINE_COLORS.length],
      exercises: [],
      sortOrder: routines.length,
      updatedAt: Date.now(),
    });
  };

  const handleSaveRoutine = async () => {
    if (!editingRoutine) return;
    if (!editingRoutine.name.trim()) {
      showToast('請輸入課表名稱');
      return;
    }
    await db.routines.put({
      ...editingRoutine,
      name: editingRoutine.name.trim(),
      description: editingRoutine.description?.trim() || undefined,
      updatedAt: Date.now(),
    });
    setEditingRoutine(null);
    showToast('課表已儲存');
  };

  const handleDuplicateRoutine = async (routine: Routine) => {
    const copy: Routine = {
      ...routine,
      id: createId('routine'),
      name: `${routine.name} (複製)`,
      sortOrder: routines.length,
      updatedAt: Date.now(),
      exercises: routine.exercises.map((e) => ({ ...e, id: createId('re') })),
    };
    await db.routines.put(copy);
    showToast('已複製課表');
  };

  const handleDeleteRoutine = async (id: string) => {
    await db.routines.delete(id);
    showToast('已刪除課表');
  };

  const openCreateBlankExercise = () => {
    setEditingExercise(null);
    setFormName('');
    setFormType('strength');
    setFormBodyPart('chest');
    setFormEquipment('dumbbell');
    setFormRest('90');
    setFormFavorite(true);
    setFormError('');
    setCustomModalOpen(true);
  };

  const openEditExercise = (ex: Exercise) => {
    setEditingExercise(ex);
    setFormName(ex.name);
    setFormType(ex.type);
    setFormBodyPart(ex.bodyPart);
    setFormEquipment(ex.equipment);
    setFormRest(String(ex.defaultRestSeconds ?? 90));
    setFormFavorite(Boolean(ex.isFavorite));
    setFormError('');
    setCustomModalOpen(true);
  };

  const handleSaveExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = formName.trim();
    if (!trimmed) {
      setFormError('請輸入動作名稱');
      return;
    }

    if (editingExercise) {
      await db.exercises.put({
        ...editingExercise,
        name: trimmed,
        type: formType,
        bodyPart: formType === 'cardio' ? 'cardio' : formBodyPart,
        equipment: formEquipment,
        defaultRestSeconds: formType === 'cardio' ? undefined : Number(formRest) || 90,
        isFavorite: formFavorite,
      });
      showToast('已更新動作');
    } else {
      const dup = exercises.find((ex) => ex.name.trim().toLowerCase() === trimmed.toLowerCase());
      if (dup) {
        setFormError('已有相同名稱的動作');
        return;
      }
      await createCustomExercise({
        name: trimmed,
        type: formType,
        bodyPart: formType === 'cardio' ? 'cardio' : formBodyPart,
        equipment: formEquipment,
        defaultRestSeconds: formType === 'cardio' ? undefined : Number(formRest) || 90,
        isFavorite: formFavorite,
      });
      showToast(`已新增「${trimmed}」`);
    }
    setCustomModalOpen(false);
  };

  const handleDeleteExercise = async (ex: Exercise) => {
    await db.exercises.delete(ex.id);
    showToast(`已刪除「${ex.name}」`);
  };

  return (
    <div className="space-y-5 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">訓練</h1>
        <Button onClick={() => void startBlankWorkout()} className="sm:w-auto w-full">
          <Play className="w-3.5 h-3.5 fill-current" /> 開始空白訓練
        </Button>
      </div>

      <Tabs defaultValue="routines">
        <TabsList className="grid w-full max-w-sm grid-cols-2">
          <TabsTrigger value="routines">課表模板 ({routines.length})</TabsTrigger>
          <TabsTrigger value="exercises">動作庫 ({exercises.length})</TabsTrigger>
        </TabsList>

        {/* 分頁一：課表模板 */}
        <TabsContent value="routines" className="space-y-4">
          <Button
            variant="outline"
            onClick={openNewRoutineModal}
            className="w-full border-dashed h-10"
          >
            <Plus className="w-4 h-4" /> 新增課表模板
          </Button>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {routines.map((routine) => (
              <Card key={routine.id} className="flex flex-col justify-between">
                <CardHeader className="pb-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: routine.color }}
                        />
                        <CardTitle className="text-base truncate">{routine.name}</CardTitle>
                      </div>
                      {routine.description && (
                        <p className="text-xs text-muted-foreground mt-1">{routine.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setEditingRoutine(JSON.parse(JSON.stringify(routine)))}
                        title="編輯課表"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => void handleDuplicateRoutine(routine)}
                        title="複製課表"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => void handleDeleteRoutine(routine.id)}
                        className="hover:text-destructive"
                        title="刪除課表"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="divide-y divide-border border-t border-border">
                    {routine.exercises.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-3">尚未設定動作</p>
                    ) : (
                      routine.exercises.map((re, idx) => {
                        const ex = exMap.get(re.exerciseId);
                        return (
                          <div
                            key={re.id}
                            className="flex items-center justify-between text-xs py-2"
                          >
                            <span className="text-foreground truncate">
                              <span className="text-muted-foreground font-mono mr-1.5">
                                {idx + 1}.
                              </span>
                              {ex?.name ?? '未知動作'}
                            </span>
                            <span className="text-muted-foreground tabular-nums shrink-0 ml-2">
                              {re.targetSets} 組
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <Button
                    className="w-full"
                    size="sm"
                    onClick={() => void startFromRoutine(routine)}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" /> 開始此課表
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* 分頁二：動作庫與常用動作 */}
        <TabsContent value="exercises" className="space-y-4">
          {mergeSuggestions.length > 0 && (
            <div className="rounded-xl border border-foreground/20 bg-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="text-xs">
                <span className="font-semibold text-foreground">
                  偵測到 {mergeSuggestions.length} 組重複動作
                </span>
                <span className="text-muted-foreground ml-1.5">
                  例如「{mergeSuggestions[0].source.name}」→「{mergeSuggestions[0].target.name}」
                </span>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  setMergeInitialSourceId(null);
                  setMergeDialogOpen(true);
                }}
                className="shrink-0"
              >
                <GitMerge className="w-3.5 h-3.5" /> 一鍵合併
              </Button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={exQuery}
                onChange={(e) => setExQuery(e.target.value)}
                placeholder="搜尋動作、部位或器材"
                className="pl-9"
              />
            </div>
            <div className="flex gap-2 shrink-0">
              <Button
                variant="outline"
                onClick={() => {
                  setMergeInitialSourceId(null);
                  setMergeDialogOpen(true);
                }}
                className="flex-1 sm:flex-none"
              >
                <GitMerge className="w-4 h-4" />
                合併動作{mergeSuggestions.length > 0 ? ` (${mergeSuggestions.length})` : ''}
              </Button>
              <Button
                variant="outline"
                onClick={openCreateBlankExercise}
                className="flex-1 sm:flex-none"
              >
                <Plus className="w-4 h-4" /> 新增空白動作
              </Button>
            </div>
          </div>

          {/* 換行式篩選晶片：避免寬度變化時裁切 */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'all' as ExerciseFilter, label: '全部' },
              { key: 'favorites' as ExerciseFilter, label: '★ 常用動作' },
              { key: 'custom' as ExerciseFilter, label: '自訂' },
              ...BODY_PART_ORDER.map((bp) => ({
                key: bp as ExerciseFilter,
                label: BODY_PART_LABELS[bp],
              })),
            ].map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => setExFilter(chip.key)}
                className={cn(
                  'px-2.5 py-1 rounded-md text-xs font-medium transition-colors border cursor-pointer',
                  exFilter === chip.key
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-card text-muted-foreground border-border hover:text-foreground',
                )}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {filteredExercises.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center space-y-3">
                <Dumbbell className="w-6 h-6 text-muted-foreground/50 mx-auto" />
                <p className="text-xs text-muted-foreground">
                  {exFilter === 'favorites'
                    ? '尚未釘選常用動作，點選右側星號即可加入。'
                    : '無符合條件的動作'}
                </p>
                <Button size="sm" onClick={openCreateBlankExercise}>
                  <Plus className="w-3.5 h-3.5" /> 新增空白自訂動作
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {filteredExercises.map((ex) => {
                const usage = usageMap.get(ex.id);
                return (
                  <div
                    key={ex.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => void startWithExercise(ex)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        void startWithExercise(ex);
                      }
                    }}
                    title={`點擊直接以「${ex.name}」開始訓練`}
                    className="group rounded-xl border border-border bg-card px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors hover:border-foreground/30 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-secondary text-muted-foreground group-hover:bg-primary group-hover:text-primary-foreground flex items-center justify-center shrink-0 transition-colors">
                        <Play className="w-3 h-3 fill-current ml-0.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-sm text-foreground truncate">
                            {ex.name}
                          </span>
                          {ex.isCustom && <Badge variant="outline">自訂</Badge>}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1.5 tabular-nums">
                          <span>{BODY_PART_LABELS[ex.bodyPart]}</span>
                          <span>·</span>
                          <span>{EQUIPMENT_LABELS[ex.equipment]}</span>
                          {ex.defaultRestSeconds && (
                            <>
                              <span>·</span>
                              <span>{ex.defaultRestSeconds}s</span>
                            </>
                          )}
                          {usage && (
                            <>
                              <span>·</span>
                              <span>{usage.count} 次</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-0.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => void toggleExerciseFavorite(ex.id)}
                        title={ex.isFavorite ? '移出常用' : '加入常用'}
                        className={cn(
                          'p-1.5 rounded-md transition-colors cursor-pointer',
                          ex.isFavorite
                            ? 'text-amber-500'
                            : 'text-muted-foreground/40 hover:text-amber-500',
                        )}
                      >
                        <Star className={cn('w-4 h-4', ex.isFavorite && 'fill-current')} />
                      </button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => openEditExercise(ex)}
                        title="編輯動作"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </Button>
                      {ex.isCustom && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => void handleDeleteExercise(ex)}
                          className="hover:text-destructive"
                          title="刪除自訂動作"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* 課表編輯 Dialog */}
      <Dialog open={Boolean(editingRoutine)} onOpenChange={(open) => !open && setEditingRoutine(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>編輯課表</DialogTitle>
          </DialogHeader>

          {editingRoutine && (
            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              <div className="space-y-1.5">
                <Label htmlFor="routine-name">課表名稱</Label>
                <Input
                  id="routine-name"
                  value={editingRoutine.name}
                  onChange={(e) =>
                    setEditingRoutine({ ...editingRoutine, name: e.target.value })
                  }
                  placeholder="例如：推日 Push"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="routine-desc">說明</Label>
                <Input
                  id="routine-desc"
                  value={editingRoutine.description ?? ''}
                  onChange={(e) =>
                    setEditingRoutine({ ...editingRoutine, description: e.target.value })
                  }
                  placeholder="例如：胸・肩・三頭"
                />
              </div>

              <div className="space-y-1.5">
                <Label>標記色</Label>
                <div className="flex gap-2">
                  {ROUTINE_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setEditingRoutine({ ...editingRoutine, color: c })}
                      className={cn(
                        'w-6 h-6 rounded-full cursor-pointer transition-transform',
                        editingRoutine.color === c &&
                          'ring-2 ring-offset-2 ring-ring ring-offset-card scale-110',
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>動作清單 ({editingRoutine.exercises.length})</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setRoutinePickerOpen(true)}
                  >
                    <Plus className="w-3.5 h-3.5" /> 加入動作
                  </Button>
                </div>

                {editingRoutine.exercises.length === 0 ? (
                  <div className="p-6 rounded-lg border border-dashed border-border text-center text-xs text-muted-foreground">
                    尚未加入動作
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {editingRoutine.exercises.map((re, idx) => {
                      const ex = exMap.get(re.exerciseId);
                      return (
                        <div
                          key={re.id}
                          className="p-2.5 rounded-lg border border-border bg-muted/30 flex items-center justify-between gap-2"
                        >
                          <span className="text-xs font-medium text-foreground truncate">
                            {idx + 1}. {ex?.name ?? '未知動作'}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[11px] text-muted-foreground">組數</span>
                            <Input
                              type="number"
                              min={1}
                              max={20}
                              value={re.targetSets}
                              onChange={(e) => {
                                const val = Math.max(1, parseInt(e.target.value, 10) || 1);
                                setEditingRoutine({
                                  ...editingRoutine,
                                  exercises: editingRoutine.exercises.map((item, i) =>
                                    i === idx ? { ...item, targetSets: val } : item,
                                  ),
                                });
                              }}
                              className="w-12 h-7 px-1 text-center text-xs tabular-nums"
                            />
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              disabled={idx === 0}
                              onClick={() => {
                                const arr = [...editingRoutine.exercises];
                                [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                                setEditingRoutine({ ...editingRoutine, exercises: arr });
                              }}
                              className="h-7 w-7"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              disabled={idx === editingRoutine.exercises.length - 1}
                              onClick={() => {
                                const arr = [...editingRoutine.exercises];
                                [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
                                setEditingRoutine({ ...editingRoutine, exercises: arr });
                              }}
                              className="h-7 w-7"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() =>
                                setEditingRoutine({
                                  ...editingRoutine,
                                  exercises: editingRoutine.exercises.filter((_, i) => i !== idx),
                                })
                              }
                              className="h-7 w-7 hover:text-destructive"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingRoutine(null)}>
              取消
            </Button>
            <Button onClick={() => void handleSaveRoutine()}>儲存課表</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ExercisePickerModal
        isOpen={routinePickerOpen}
        onClose={() => setRoutinePickerOpen(false)}
        onConfirm={(picked) => {
          if (!editingRoutine) return;
          const added: RoutineExercise[] = picked.map((ex) => ({
            id: createId('re'),
            exerciseId: ex.id,
            targetSets: ex.type === 'cardio' ? 1 : 3,
            defaultRestSeconds: ex.defaultRestSeconds,
          }));
          setEditingRoutine({
            ...editingRoutine,
            exercises: [...editingRoutine.exercises, ...added],
          });
        }}
        title="加入課表動作"
      />

      {/* 新增／編輯空白自訂動作 Dialog */}
      <Dialog open={customModalOpen} onOpenChange={setCustomModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingExercise ? '編輯動作' : '新增空白自訂動作'}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveExercise} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="custom-ex-name">動作名稱</Label>
              <Input
                id="custom-ex-name"
                autoFocus
                value={formName}
                onChange={(e) => {
                  setFormName(e.target.value);
                  setFormError('');
                }}
                placeholder="輸入動作名稱"
              />
              {formError && <p className="text-xs text-destructive">{formError}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>訓練類型</Label>
              <div className="grid grid-cols-3 gap-2">
                {(['strength', 'cardio', 'interval'] as WorkoutType[]).map((t) => (
                  <Button
                    key={t}
                    type="button"
                    size="sm"
                    variant={formType === t ? 'default' : 'outline'}
                    onClick={() => setFormType(t)}
                  >
                    {WORKOUT_TYPE_LABELS[t]}
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {formType !== 'cardio' && (
                <div className="space-y-1.5">
                  <Label htmlFor="custom-bp">部位</Label>
                  <select
                    id="custom-bp"
                    value={formBodyPart}
                    onChange={(e) => setFormBodyPart(e.target.value as BodyPart)}
                    className="flex h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
                  >
                    {BODY_PART_ORDER.filter((b) => b !== 'cardio').map((b) => (
                      <option key={b} value={b}>
                        {BODY_PART_LABELS[b]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="custom-eq">器材</Label>
                <select
                  id="custom-eq"
                  value={formEquipment}
                  onChange={(e) => setFormEquipment(e.target.value as Equipment)}
                  className="flex h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40"
                >
                  {EQUIPMENT_ORDER.map((eq) => (
                    <option key={eq} value={eq}>
                      {EQUIPMENT_LABELS[eq]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {formType !== 'cardio' && (
              <div className="space-y-1.5">
                <Label htmlFor="custom-rest">預設休息秒數</Label>
                <Input
                  id="custom-rest"
                  type="number"
                  min={15}
                  max={600}
                  step={15}
                  value={formRest}
                  onChange={(e) => setFormRest(e.target.value)}
                  className="tabular-nums"
                />
              </div>
            )}

            <div className="flex items-center justify-between rounded-lg border border-border px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-500 fill-current" />
                <span className="text-sm font-medium">釘選為常用動作</span>
              </div>
              <Switch checked={formFavorite} onCheckedChange={setFormFavorite} />
            </div>

            <DialogFooter className="flex-row items-center justify-between gap-2">
              {editingExercise ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground px-2"
                  onClick={() => {
                    const id = editingExercise.id;
                    setCustomModalOpen(false);
                    setMergeInitialSourceId(id);
                    setMergeDialogOpen(true);
                  }}
                >
                  <GitMerge className="w-3.5 h-3.5" /> 合併至其他動作
                </Button>
              ) : (
                <div />
              )}
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setCustomModalOpen(false)}>
                  取消
                </Button>
                <Button type="submit">儲存</Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 合併重複／任意動作 Dialog */}
      <MergeExercisesDialog
        isOpen={mergeDialogOpen}
        onClose={() => {
          setMergeDialogOpen(false);
          setMergeInitialSourceId(null);
        }}
        initialSourceId={mergeInitialSourceId}
      />
    </div>
  );
};
