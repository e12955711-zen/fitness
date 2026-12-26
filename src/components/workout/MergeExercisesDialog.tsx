import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, Check, GitMerge } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useWorkout } from '@/context/WorkoutContext';
import { BODY_PART_LABELS } from '@/data/defaultExercises';
import { db, mergeExercisesInDb } from '@/db/database';
import { cn } from '@/lib/utils';
import { getExerciseUsageCounts } from '@/utils/calculations';
import { detectMergeableDuplicates } from '@/utils/exerciseAliases';

interface MergeExercisesDialogProps {
  isOpen: boolean;
  onClose: () => void;
  initialSourceId?: string | null;
}

export const MergeExercisesDialog: React.FC<MergeExercisesDialogProps> = ({
  isOpen,
  onClose,
  initialSourceId = null,
}) => {
  const { showToast } = useWorkout();
  const exercises = useLiveQuery(() => db.exercises.toArray(), []) ?? [];
  const workouts = useLiveQuery(() => db.workouts.toArray(), []) ?? [];

  const usageMap = useMemo(() => getExerciseUsageCounts(workouts), [workouts]);
  const suggestions = useMemo(
    () => detectMergeableDuplicates(exercises, workouts),
    [exercises, workouts],
  );

  const [tab, setTab] = useState<'auto' | 'manual'>('auto');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [merging, setMerging] = useState(false);

  // 開啟時初始化預設選取狀態
  useEffect(() => {
    if (!isOpen) return;
    if (initialSourceId) {
      setTab('manual');
      setSourceId(initialSourceId);
      setTargetId('');
    } else {
      setTab(suggestions.length > 0 ? 'auto' : 'manual');
      setCheckedIds(suggestions.map((s) => s.source.id));
      setSourceId('');
      setTargetId('');
    }
  }, [initialSourceId, isOpen, suggestions]);

  const sortedSources = useMemo(() => {
    return [...exercises].sort((a, b) => {
      const customDiff = Number(b.isCustom) - Number(a.isCustom);
      if (customDiff !== 0) return customDiff;
      const countDiff = (usageMap.get(b.id)?.count ?? 0) - (usageMap.get(a.id)?.count ?? 0);
      if (countDiff !== 0) return countDiff;
      return a.name.localeCompare(b.name, 'zh-Hant');
    });
  }, [exercises, usageMap]);

  const selectedSource = useMemo(
    () => exercises.find((e) => e.id === sourceId) ?? null,
    [exercises, sourceId],
  );

  const sortedTargets = useMemo(() => {
    return [...exercises]
      .filter((e) => e.id !== sourceId)
      .sort((a, b) => {
        if (selectedSource) {
          const samePartA = Number(a.bodyPart === selectedSource.bodyPart);
          const samePartB = Number(b.bodyPart === selectedSource.bodyPart);
          if (samePartB !== samePartA) return samePartB - samePartA;
        }
        const builtInDiff = Number(!b.isCustom) - Number(!a.isCustom);
        if (builtInDiff !== 0) return builtInDiff;
        return a.name.localeCompare(b.name, 'zh-Hant');
      });
  }, [exercises, selectedSource, sourceId]);

  const selectedTarget = useMemo(
    () => exercises.find((e) => e.id === targetId) ?? null,
    [exercises, targetId],
  );

  const toggleChecked = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleBatchMerge = async () => {
    const toMerge = suggestions.filter((s) => checkedIds.includes(s.source.id));
    if (toMerge.length === 0) return;

    setMerging(true);
    try {
      let totalWorkouts = 0;
      for (const item of toMerge) {
        const res = await mergeExercisesInDb(item.source.id, item.target.id);
        totalWorkouts += res.updatedWorkouts;
      }
      showToast(`已合併 ${toMerge.length} 組重複動作（更新 ${totalWorkouts} 場紀錄）`);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '合併失敗');
    } finally {
      setMerging(false);
    }
  };

  const handleManualMerge = async () => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setMerging(true);
    try {
      const res = await mergeExercisesInDb(sourceId, targetId);
      showToast(
        `已將「${selectedSource?.name}」合併至「${selectedTarget?.name}」（更新 ${res.updatedWorkouts} 場紀錄）`,
      );
      setSourceId('');
      setTargetId('');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '合併失敗');
    } finally {
      setMerging(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GitMerge className="w-4 h-4 text-highlight-text" /> 合併重複動作
          </DialogTitle>
          <DialogDescription>
            所有歷史訓練組數、分析圖表與課表都會無損轉移至目標動作，不會遺失紀錄。
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as 'auto' | 'manual')}
          className="flex-1 flex flex-col min-h-0"
        >
          <TabsList className="grid w-full grid-cols-2 bg-surface-well border border-border/70">
            <TabsTrigger value="auto" className="min-h-[36px]">
              自動偵測 ({suggestions.length})
            </TabsTrigger>
            <TabsTrigger value="manual" className="min-h-[36px]">
              手動合併
            </TabsTrigger>
          </TabsList>

          {/* 分頁 1：智慧偵測配對 */}
          <TabsContent value="auto" className="flex-1 flex flex-col min-h-0 space-y-3">
            {suggestions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-surface-well/50 p-8 text-center space-y-1.5">
                <div className="text-sm font-semibold text-foreground">沒有偵測到重複動作</div>
                <p className="text-xs text-muted-foreground">
                  如需把不同名稱的動作合在一起，可切換至「手動合併」。
                </p>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[45vh]">
                  {suggestions.map((item) => {
                    const checked = checkedIds.includes(item.source.id);
                    return (
                      <div
                        key={item.source.id}
                        onClick={() => toggleChecked(item.source.id)}
                        className={cn(
                          'min-h-[56px] p-3.5 rounded-xl border cursor-pointer transition-colors flex items-center gap-3',
                          checked
                            ? 'border-primary bg-highlight-soft/35'
                            : 'border-border/80 bg-card hover:bg-surface-well',
                        )}
                      >
                        <div
                          className={cn(
                            'w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors',
                            checked
                              ? 'bg-primary border-primary text-primary-foreground'
                              : 'border-border bg-surface-well',
                          )}
                        >
                          {checked && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap text-xs">
                            <span className="font-semibold text-foreground">
                              {item.source.name}
                            </span>
                            <Badge className="bg-highlight-soft text-highlight-text border-highlight/30 font-mono tabular-nums">
                              {item.sourceUsageCount} 次
                            </Badge>
                            <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                            <span className="font-semibold text-foreground">
                              {item.target.name}
                            </span>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {item.reason} · 合併後歸類至「{BODY_PART_LABELS[item.target.bodyPart]}」
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <DialogFooter className="pt-1 gap-2">
                  <Button variant="outline" className="min-h-[40px]" onClick={onClose}>
                    取消
                  </Button>
                  <Button
                    className="min-h-[40px] font-semibold"
                    disabled={checkedIds.length === 0 || merging}
                    onClick={() => void handleBatchMerge()}
                  >
                    {merging ? '合併中...' : `合併所選 (${checkedIds.length})`}
                  </Button>
                </DialogFooter>
              </>
            )}
          </TabsContent>

          {/* 分頁 2：手動任意合併 */}
          <TabsContent value="manual" className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="merge-source">要合併並移除的動作（舊名稱）</Label>
              <select
                id="merge-source"
                value={sourceId}
                onChange={(e) => {
                  setSourceId(e.target.value);
                  if (e.target.value === targetId) setTargetId('');
                }}
                className="flex h-10 w-full rounded-lg border border-border/80 bg-surface-well px-3 text-sm text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              >
                <option value="">選擇來源動作...</option>
                {sortedSources.map((ex) => {
                  const cnt = usageMap.get(ex.id)?.count ?? 0;
                  return (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}（{BODY_PART_LABELS[ex.bodyPart]}
                      {ex.isCustom ? '・自訂' : ''}
                      {cnt > 0 ? `・${cnt} 次` : ''}）
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="merge-target">合併至目標動作（保留此動作）</Label>
              <select
                id="merge-target"
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                disabled={!sourceId}
                className="flex h-10 w-full rounded-lg border border-border/80 bg-surface-well px-3 text-sm text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-50"
              >
                <option value="">選擇目標動作...</option>
                {sortedTargets.map((ex) => {
                  const cnt = usageMap.get(ex.id)?.count ?? 0;
                  return (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}（{BODY_PART_LABELS[ex.bodyPart]}
                      {ex.isCustom ? '・自訂' : '・內建'}
                      {cnt > 0 ? `・${cnt} 次` : ''}）
                    </option>
                  );
                })}
              </select>
            </div>

            {selectedSource && selectedTarget && (
              <div className="rounded-xl border border-highlight/35 bg-surface-well p-3.5 text-xs text-muted-foreground space-y-1">
                <div className="font-semibold text-foreground flex items-center gap-1.5 flex-wrap">
                  <span>{selectedSource.name}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-highlight-text" />
                  <span className="text-highlight-text">{selectedTarget.name}</span>
                </div>
                <p>
                  會將「{selectedSource.name}」的 {usageMap.get(selectedSource.id)?.count ?? 0}{' '}
                  場紀錄全數併入「{selectedTarget.name}」，並刪除「{selectedSource.name}」。
                </p>
              </div>
            )}

            <DialogFooter className="gap-2">
              <Button variant="outline" className="min-h-[40px]" onClick={onClose}>
                取消
              </Button>
              <Button
                className="min-h-[40px] font-semibold"
                disabled={!sourceId || !targetId || merging}
                onClick={() => void handleManualMerge()}
              >
                {merging ? '合併中...' : '確認合併'}
              </Button>
            </DialogFooter>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};
