import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Plus, Search, Star, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  BODY_PART_LABELS,
  BODY_PART_ORDER,
  EQUIPMENT_LABELS,
  EQUIPMENT_ORDER,
  WORKOUT_TYPE_LABELS,
} from '@/data/defaultExercises';
import { createCustomExercise, db, toggleExerciseFavorite } from '@/db/database';
import { cn } from '@/lib/utils';
import type { BodyPart, Equipment, Exercise, WorkoutType } from '@/types/fitness';
import { getExerciseUsageCounts } from '@/utils/calculations';

interface ExercisePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (selected: Exercise[]) => void;
  multiSelect?: boolean;
  title?: string;
}

type FilterTab = 'all' | 'favorites' | 'custom' | BodyPart;

export const ExercisePickerModal: React.FC<ExercisePickerModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  multiSelect = true,
  title = '選擇動作',
}) => {
  const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? [];
  const workouts = useLiveQuery(() => db.workouts.toArray(), []) ?? [];

  const [query, setQuery] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<WorkoutType>('strength');
  const [newBodyPart, setNewBodyPart] = useState<BodyPart>('chest');
  const [newEquipment, setNewEquipment] = useState<Equipment>('dumbbell');
  const [newRestSec, setNewRestSec] = useState('90');
  const [newFavorite, setNewFavorite] = useState(true);
  const [createError, setCreateError] = useState('');

  const usageMap = useMemo(() => getExerciseUsageCounts(workouts), [workouts]);

  const sortedExercises = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises
      .filter((ex) => {
        if (filterTab === 'favorites' && !ex.isFavorite && !usageMap.has(ex.id)) return false;
        if (filterTab === 'custom' && !ex.isCustom) return false;
        if (
          filterTab !== 'all' &&
          filterTab !== 'favorites' &&
          filterTab !== 'custom' &&
          ex.bodyPart !== filterTab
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
        const customDiff = Number(b.isCustom) - Number(a.isCustom);
        if (customDiff !== 0) return customDiff;
        return a.name.localeCompare(b.name, 'zh-Hant');
      });
  }, [exercises, filterTab, query, usageMap]);

  const favoriteAndRecent = useMemo(() => {
    if (query.trim() || filterTab !== 'all') return [];
    return sortedExercises
      .filter((ex) => ex.isFavorite || (usageMap.get(ex.id)?.count ?? 0) > 0)
      .slice(0, 8);
  }, [filterTab, query, sortedExercises, usageMap]);

  const exactMatchExists = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return exercises.some((ex) => ex.name.trim().toLowerCase() === q);
  }, [exercises, query]);

  const handleClose = () => {
    setSelectedIds([]);
    setQuery('');
    setShowCreateForm(false);
    setCreateError('');
    onClose();
  };

  const toggleSelect = (ex: Exercise) => {
    if (!multiSelect) {
      onConfirm([ex]);
      handleClose();
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(ex.id) ? prev.filter((id) => id !== ex.id) : [...prev, ex.id],
    );
  };

  const handleConfirm = () => {
    const map = new Map(exercises.map((e) => [e.id, e]));
    const picked = selectedIds.map((id) => map.get(id)).filter((e): e is Exercise => Boolean(e));
    if (picked.length > 0) {
      onConfirm(picked);
    }
    handleClose();
  };

  const openBlankCreate = (prefillName = '') => {
    setNewName(prefillName);
    setNewType(filterTab === 'cardio' ? 'cardio' : 'strength');
    setNewBodyPart(
      filterTab !== 'all' && filterTab !== 'favorites' && filterTab !== 'custom'
        ? filterTab
        : 'chest',
    );
    setNewEquipment('dumbbell');
    setNewRestSec('90');
    setNewFavorite(true);
    setCreateError('');
    setShowCreateForm(true);
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreateError('請輸入動作名稱');
      return;
    }
    const duplicate = exercises.find((ex) => ex.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (duplicate) {
      setCreateError('動作庫已有相同名稱');
      return;
    }

    const created = await createCustomExercise({
      name: trimmed,
      type: newType,
      bodyPart: newType === 'cardio' ? 'cardio' : newBodyPart,
      equipment: newEquipment,
      defaultRestSeconds: newType === 'cardio' ? undefined : Number(newRestSec) || 90,
      isFavorite: newFavorite,
    });

    setShowCreateForm(false);
    setNewName('');
    setQuery('');
    if (!multiSelect) {
      onConfirm([created]);
      handleClose();
    } else {
      setSelectedIds((prev) => [...prev, created.id]);
    }
  };

  const renderExerciseRow = (ex: Exercise) => {
    const isSelected = selectedIds.includes(ex.id);
    const usage = usageMap.get(ex.id);

    return (
      <div
        key={ex.id}
        onClick={() => toggleSelect(ex)}
        className={cn(
          'min-h-[56px] flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border cursor-pointer transition-colors',
          isSelected
            ? 'border-primary bg-highlight-soft/40'
            : 'border-border/80 bg-card hover:bg-surface-well',
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={cn(
              'w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors',
              isSelected
                ? 'bg-primary border-primary text-primary-foreground'
                : 'border-border bg-surface-well',
            )}
          >
            {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-sm text-foreground truncate">{ex.name}</span>
              {ex.isCustom && (
                <Badge className="bg-highlight-soft text-highlight-text border-highlight/30">
                  自訂
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
              <span>{BODY_PART_LABELS[ex.bodyPart]}</span>
              <span>·</span>
              <span>{EQUIPMENT_LABELS[ex.equipment]}</span>
              {ex.type !== 'strength' && (
                <>
                  <span>·</span>
                  <span>{WORKOUT_TYPE_LABELS[ex.type]}</span>
                </>
              )}
              {usage && (
                <>
                  <span>·</span>
                  <span className="tabular-nums font-mono">{usage.count} 次</span>
                </>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void toggleExerciseFavorite(ex.id);
          }}
          aria-label={ex.isFavorite ? `將 ${ex.name} 移出常用` : `將 ${ex.name} 加入常用`}
          title={ex.isFavorite ? '移出常用' : '加入常用'}
          className={cn(
            'h-10 w-10 rounded-lg inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer',
            ex.isFavorite
              ? 'text-highlight bg-highlight-soft/60'
              : 'text-muted-foreground/45 hover:text-highlight hover:bg-surface-well',
          )}
        >
          <Star className={cn('w-4 h-4', ex.isFavorite && 'fill-current')} />
        </button>
      </div>
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="max-w-xl h-[85vh] p-0 flex flex-col gap-0 overflow-hidden bg-background">
        <DialogHeader className="px-5 py-3.5 border-b border-border/80 bg-card flex-row items-center justify-between space-y-0 pr-12">
          <DialogTitle>{showCreateForm ? '新增自訂動作' : title}</DialogTitle>
          {!showCreateForm && (
            <Button
              variant="outline"
              size="sm"
              className="min-h-[36px] rounded-lg border-highlight/45 text-highlight-text hover:bg-highlight-soft/40"
              onClick={() => openBlankCreate(query.trim())}
            >
              <Plus className="w-3.5 h-3.5" />
              新增自訂動作
            </Button>
          )}
        </DialogHeader>

        {showCreateForm ? (
          <form onSubmit={handleCreateCustom} className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="picker-ex-name">動作名稱</Label>
              <Input
                id="picker-ex-name"
                autoFocus
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  setCreateError('');
                }}
                placeholder="例如：單臂高拉夾胸"
                className="h-10 bg-surface-well border-border/80 focus-visible:border-primary"
              />
              {createError && <p className="text-xs text-destructive">{createError}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>訓練類型</Label>
              <div className="grid grid-cols-3 gap-2">
                {(['strength', 'cardio', 'interval'] as WorkoutType[]).map((t) => (
                  <Button
                    key={t}
                    type="button"
                    variant={newType === t ? 'default' : 'outline'}
                    className="min-h-[40px]"
                    onClick={() => setNewType(t)}
                  >
                    {WORKOUT_TYPE_LABELS[t]}
                  </Button>
                ))}
              </div>
            </div>

            {newType !== 'cardio' && (
              <div className="space-y-1.5">
                <Label>部位</Label>
                <div className="flex flex-wrap gap-1.5">
                  {BODY_PART_ORDER.filter((b) => b !== 'cardio').map((part) => (
                    <Button
                      key={part}
                      type="button"
                      variant={newBodyPart === part ? 'default' : 'outline'}
                      size="sm"
                      className="min-h-[36px] px-3"
                      onClick={() => setNewBodyPart(part)}
                    >
                      {BODY_PART_LABELS[part]}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="picker-eq">器材</Label>
                <select
                  id="picker-eq"
                  value={newEquipment}
                  onChange={(e) => setNewEquipment(e.target.value as Equipment)}
                  className="flex h-10 w-full rounded-lg border border-border/80 bg-surface-well px-3 text-sm text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                >
                  {EQUIPMENT_ORDER.map((eq) => (
                    <option key={eq} value={eq}>
                      {EQUIPMENT_LABELS[eq]}
                    </option>
                  ))}
                </select>
              </div>
              {newType !== 'cardio' && (
                <div className="space-y-1.5">
                  <Label htmlFor="picker-rest">組間休息（秒）</Label>
                  <Input
                    id="picker-rest"
                    type="number"
                    min={15}
                    max={600}
                    step={15}
                    value={newRestSec}
                    onChange={(e) => setNewRestSec(e.target.value)}
                    className="h-10 bg-surface-well border-border/80 focus-visible:border-primary tabular-nums"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-border/80 bg-surface-well px-3.5 py-3">
              <div className="flex items-center gap-2">
                <Star className="w-4 h-4 text-highlight fill-current" />
                <span className="text-sm font-medium text-foreground">加入常用動作</span>
              </div>
              <Switch checked={newFavorite} onCheckedChange={setNewFavorite} />
            </div>

            <div className="flex gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1 min-h-[44px] rounded-xl"
                onClick={() => setShowCreateForm(false)}
              >
                返回列表
              </Button>
              <Button type="submit" className="flex-1 min-h-[44px] rounded-xl font-semibold">
                建立並選取
              </Button>
            </div>
          </form>
        ) : (
          <>
            <div className="p-4 border-b border-border/80 bg-card space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜尋動作、部位或器材"
                  className="h-11 pl-10 pr-10 rounded-xl bg-surface-well border-border/80 focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary"
                />
                {query && (
                  <button
                    type="button"
                    aria-label="清除搜尋"
                    onClick={() => setQuery('')}
                    className="h-9 w-9 rounded-lg absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { key: 'all' as FilterTab, label: '全部' },
                  { key: 'favorites' as FilterTab, label: '★ 常用動作' },
                  { key: 'custom' as FilterTab, label: '自訂' },
                  ...BODY_PART_ORDER.map((bp) => ({
                    key: bp as FilterTab,
                    label: BODY_PART_LABELS[bp],
                  })),
                ].map((tab) => {
                  const isActive = filterTab === tab.key;
                  const isFavTab = tab.key === 'favorites';
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilterTab(tab.key)}
                      className={cn(
                        'min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer border',
                        isActive
                          ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                          : isFavTab
                          ? 'bg-highlight-soft text-highlight-text border-highlight/35 hover:border-highlight/60'
                          : 'bg-surface-well text-muted-foreground border-border/80 hover:text-foreground',
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {query.trim() && !exactMatchExists && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => openBlankCreate(query.trim())}
                  className="w-full min-h-[44px] rounded-xl border-dashed border-highlight/55 text-highlight-text hover:bg-highlight-soft/40 justify-center"
                >
                  <Plus className="w-4 h-4" />
                  建立「{query.trim()}」
                </Button>
              )}

              {favoriteAndRecent.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-highlight-text flex items-center gap-1.5 px-0.5">
                    <Star className="w-3.5 h-3.5 text-highlight fill-current" /> 常用與最近常練
                  </div>
                  <div className="space-y-2">{favoriteAndRecent.map(renderExerciseRow)}</div>
                </div>
              )}

              <div className="space-y-2">
                {favoriteAndRecent.length > 0 && (
                  <div className="text-xs font-medium text-muted-foreground px-0.5">
                    全部動作 ({sortedExercises.length})
                  </div>
                )}
                {sortedExercises.length === 0 ? (
                  <div className="text-center py-10 space-y-3">
                    <p className="text-xs text-muted-foreground">
                      {filterTab === 'favorites'
                        ? '尚未標記常用動作，點選右側星號即可釘選。'
                        : '無符合項目'}
                    </p>
                    <Button
                      size="sm"
                      className="min-h-[40px] px-4 rounded-xl"
                      onClick={() => openBlankCreate(query.trim())}
                    >
                      <Plus className="w-3.5 h-3.5" /> 新增自訂動作
                    </Button>
                  </div>
                ) : (
                  sortedExercises.map(renderExerciseRow)
                )}
              </div>
            </div>

            {multiSelect && (
              <div className="p-3.5 border-t border-border/80 bg-card pb-safe">
                <Button
                  className="w-full min-h-[44px] rounded-xl font-semibold"
                  disabled={selectedIds.length === 0}
                  onClick={handleConfirm}
                >
                  {selectedIds.length > 0 ? `加入動作 (${selectedIds.length})` : '請選擇動作'}
                </Button>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
