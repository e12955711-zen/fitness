import React, { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Check,
  Download,
  FileSpreadsheet,
  Moon,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { useWorkout } from '@/context/WorkoutContext';
import { clearAllData, db, updateAppSettings } from '@/db/database';
import { cn } from '@/lib/utils';
import type { ThemeMode, WeightUnit } from '@/types/fitness';
import {
  detectV16LocalStorage,
  exportV2BackupPayload,
  generateWorkoutsCsv,
  getBackupFilename,
  importAnyBackupJson,
  importV16LogsIntoDb,
  triggerFileDownload,
} from '@/utils/migration';

const THEME_OPTIONS: {
  key: ThemeMode;
  label: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { key: 'system', label: '跟隨系統', subtitle: '自動切換日夜', icon: Smartphone },
  { key: 'light', label: '北歐淺色', subtitle: '暖石紙 × 深松綠', icon: Sun },
  { key: 'dark', label: '黑金深色', subtitle: '霧碳黑 × 琥珀金', icon: Moon },
];

export const SettingsPage: React.FC = () => {
  const { settings, showToast } = useWorkout();
  const workouts = useLiveQuery(() => db.workouts.toArray(), []) ?? [];
  const exercisesCount = useLiveQuery(() => db.exercises.count(), []) ?? 0;
  const bodyMetricsCount = useLiveQuery(() => db.bodyMetrics.count(), []) ?? 0;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importStatus, setImportStatus] = useState<string>('');
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const v16Detected = useMemo(() => detectV16LocalStorage(), []);

  const handleExportJson = async () => {
    const payload = await exportV2BackupPayload();
    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      getBackupFilename('json'),
      'application/json',
    );
    showToast('已下載 JSON 備份');
  };

  const handleExportCsv = () => {
    if (workouts.length === 0) {
      showToast('尚無訓練紀錄可匯出');
      return;
    }
    const csv = generateWorkoutsCsv(workouts, settings.weightUnit);
    triggerFileDownload(csv, getBackupFilename('csv'), 'text/csv;charset=utf-8');
    showToast('已下載 CSV 明細');
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const summary = await importAnyBackupJson(text);
      const msg =
        summary.format === 'v16'
          ? `V16 備份匯入完成：新增 ${summary.addedWorkouts} 場訓練、${summary.addedExercises} 個自訂動作（略過重複 ${summary.skippedWorkouts} 場）`
          : `V2 備份匯入完成：新增 ${summary.addedWorkouts} 場訓練、${summary.addedRoutines} 套課表、${summary.addedBodyMetrics} 筆身體數據`;
      setImportStatus(msg);
      showToast('匯入完成');
    } catch (err) {
      setImportStatus(err instanceof Error ? err.message : '檔案讀取失敗');
    } finally {
      event.target.value = '';
    }
  };

  const handleMigrateV16Local = async () => {
    if (v16Detected.count === 0) {
      showToast('未偵測到 V16 舊版紀錄');
      return;
    }
    const res = await importV16LogsIntoDb(v16Detected.logs);
    await updateAppSettings({ v16Migrated: true });
    setImportStatus(
      `本機 V16 遷移完成：新增 ${res.addedWorkouts} 場訓練（略過重複 ${res.skippedWorkouts} 場）。`,
    );
    showToast('遷移完成');
  };

  const handleClearAll = async () => {
    await clearAllData();
    setClearConfirmOpen(false);
    showToast('已清空本機資料');
  };

  return (
    <div className="space-y-5 max-w-2xl animate-enter">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">設定</h1>
        <p className="text-xs text-muted-foreground mt-1">
          外觀雙主題、訓練預設參數與本機離線備份管理
        </p>
      </div>

      {/* 外觀雙主題選擇器 */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>外觀主題</CardTitle>
          <CardDescription>日間採用溫潤北歐淺色，夜間與健身房推薦硬派黑金深色</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-2.5">
            {THEME_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const selected = settings.theme === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => void updateAppSettings({ theme: opt.key })}
                  className={cn(
                    'relative flex flex-col items-start gap-2.5 rounded-xl border p-3 text-left transition-all duration-150 cursor-pointer',
                    selected
                      ? 'border-primary bg-primary/[0.05] dark:bg-highlight-soft/45 ring-2 ring-primary/20'
                      : 'border-border bg-surface-well/60 hover:bg-accent/60',
                  )}
                >
                  {/* 迷你雙主題色票預覽條 */}
                  <div className="w-full h-7 rounded-lg overflow-hidden border border-border/70 flex">
                    {opt.key === 'light' && (
                      <div className="w-full h-full bg-[#FFF9EF] flex items-center justify-between px-2">
                        <span className="w-6 h-2 rounded-full bg-[#0F3023]" />
                        <span className="w-2.5 h-2.5 rounded-full bg-[#A04020]" />
                      </div>
                    )}
                    {opt.key === 'dark' && (
                      <div className="w-full h-full bg-[#111317] flex items-center justify-between px-2">
                        <span className="w-6 h-2 rounded-full bg-[#E8A838]" />
                        <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                      </div>
                    )}
                    {opt.key === 'system' && (
                      <>
                        <div className="w-1/2 h-full bg-[#FFF9EF] flex items-center justify-center">
                          <span className="w-3.5 h-1.5 rounded-full bg-[#0F3023]" />
                        </div>
                        <div className="w-1/2 h-full bg-[#111317] flex items-center justify-center">
                          <span className="w-3.5 h-1.5 rounded-full bg-[#E8A838]" />
                        </div>
                      </>
                    )}
                  </div>

                  <div className="w-full flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Icon
                        className={cn(
                          'w-3.5 h-3.5 shrink-0',
                          selected ? 'text-primary dark:text-highlight-text' : 'text-muted-foreground',
                        )}
                      />
                      <span
                        className={cn(
                          'text-xs font-semibold truncate',
                          selected ? 'text-foreground' : 'text-foreground/85',
                        )}
                      >
                        {opt.label}
                      </span>
                    </div>
                    {selected && (
                      <span className="w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-muted-foreground leading-tight -mt-1.5">
                    {opt.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 訓練偏好設定 */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>訓練偏好</CardTitle>
          <CardDescription>計量單位、每週目標與組間計時器預設值</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* 重量單位 */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-foreground">重量單位</div>
              <div className="text-xs text-muted-foreground">底層統一以公斤儲存並即時換算</div>
            </div>
            <div className="inline-flex rounded-xl bg-surface-well border border-border/60 p-1">
              {(['kg', 'lb'] as WeightUnit[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => void updateAppSettings({ weightUnit: u })}
                  className={cn(
                    'min-w-[44px] h-8 px-3 rounded-lg text-xs font-bold uppercase transition-all cursor-pointer',
                    settings.weightUnit === u
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>

          <Separator />

          {/* 每週目標 */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-foreground">每週訓練目標</div>
              <div className="text-xs text-muted-foreground">每週天數達標即累計連續週數</div>
            </div>
            <div className="flex items-center gap-1.5">
              {[2, 3, 4, 5, 6].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => void updateAppSettings({ weeklyGoalDays: d })}
                  className={cn(
                    'w-10 h-10 rounded-xl text-xs font-bold tabular-nums border transition-all cursor-pointer',
                    settings.weeklyGoalDays === d
                      ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                      : 'bg-surface-well text-muted-foreground border-border hover:text-foreground hover:bg-accent',
                  )}
                >
                  {d}天
                </button>
              ))}
            </div>
          </div>

          <Separator />

          {/* 預設休息時間 */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-foreground">預設組間休息</div>
              <div className="text-xs text-muted-foreground">動作未單獨設定時的倒數秒數</div>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {[60, 90, 120, 150, 180].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void updateAppSettings({ defaultRestSeconds: s })}
                  className={cn(
                    'h-9 px-3 rounded-lg text-xs font-semibold tabular-nums border transition-all cursor-pointer',
                    settings.defaultRestSeconds === s
                      ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                      : 'bg-surface-well text-muted-foreground border-border hover:text-foreground hover:bg-accent',
                  )}
                >
                  {s}s
                </button>
              ))}
            </div>
          </div>

          <Separator />

          {/* 音效與震動 Switch */}
          <div className="flex items-center justify-between gap-3 py-0.5">
            <div>
              <div className="text-sm font-semibold text-foreground">休息結束提示音</div>
              <div className="text-xs text-muted-foreground">倒數歸零時播放短音提醒</div>
            </div>
            <Switch
              checked={settings.restSoundEnabled}
              onCheckedChange={(checked) => void updateAppSettings({ restSoundEnabled: checked })}
            />
          </div>

          <div className="flex items-center justify-between gap-3 py-0.5">
            <div>
              <div className="text-sm font-semibold text-foreground">休息結束震動</div>
              <div className="text-xs text-muted-foreground">支援行動裝置震動回饋</div>
            </div>
            <Switch
              checked={settings.restVibrateEnabled}
              onCheckedChange={(checked) => void updateAppSettings({ restVibrateEnabled: checked })}
            />
          </div>
        </CardContent>
      </Card>

      {/* 資料備份與遷移 */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>本機資料與備份</CardTitle>
          <CardDescription>所有資料離線儲存於瀏覽器 IndexedDB，建議定期匯出備份</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* 本機資料統計摘要 */}
          <div className="grid grid-cols-3 divide-x divide-border rounded-xl border border-border/70 bg-surface-well p-3 text-center">
            <div>
              <div className="text-lg font-bold tabular-nums text-foreground">{workouts.length}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">訓練場次</div>
            </div>
            <div>
              <div className="text-lg font-bold tabular-nums text-foreground">{exercisesCount}</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">動作總數</div>
            </div>
            <div>
              <div className="text-lg font-bold tabular-nums text-foreground">
                {bodyMetricsCount}
              </div>
              <div className="text-[11px] text-muted-foreground mt-0.5">身體紀錄</div>
            </div>
          </div>

          {v16Detected.count > 0 && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-highlight/30 bg-highlight-soft/65">
                <div>
                  <div className="text-xs font-semibold text-highlight-text">
                    偵測到本機 V16 舊版資料（{v16Detected.count} 筆）
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    自動去重並轉換為 V2 格式，不刪除原始資料
                  </div>
                </div>
                <Button size="sm" variant="highlight" onClick={() => void handleMigrateV16Local()}>
                  執行遷移
                </Button>
              </div>
              <Separator />
            </>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-foreground">匯出 JSON 備份</div>
                <div className="text-xs text-muted-foreground">
                  包含訓練紀錄、課表模板、自訂動作與身體數據
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => void handleExportJson()} className="h-9 shrink-0">
                <Download className="w-3.5 h-3.5" /> 匯出 JSON
              </Button>
            </div>

            <Separator />

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-foreground">匯出 CSV 明細</div>
                <div className="text-xs text-muted-foreground">
                  可直接以 Excel 或 Google 試算表開啟分析
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={handleExportCsv} className="h-9 shrink-0">
                <FileSpreadsheet className="w-3.5 h-3.5" /> 匯出 CSV
              </Button>
            </div>

            <Separator />

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-foreground">匯入備份檔</div>
                <div className="text-xs text-muted-foreground">
                  同時支援 V2 與舊版 V16 的 .json 備份
                </div>
              </div>
              <div className="shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  onChange={(e) => void handleImportFile(e)}
                  className="hidden"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-9"
                >
                  <Upload className="w-3.5 h-3.5" /> 選擇檔案
                </Button>
              </div>
            </div>
          </div>

          {importStatus && (
            <div className="p-3 rounded-xl border border-border bg-surface-well text-xs text-foreground leading-relaxed">
              {importStatus}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 危險操作 */}
      <Card className="border-destructive/35 bg-destructive/[0.02]">
        <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-destructive">清空本機資料</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              刪除所有訓練、身體數據與自訂項目，並還原預設動作庫。
            </div>
          </div>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setClearConfirmOpen(true)}
            className="h-9 shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" /> 清空資料
          </Button>
        </CardContent>
      </Card>

      <div className="text-center text-[11px] text-muted-foreground py-1">
        IronLog Pro 2.0 · Warm Nordic Light &amp; Tactile Carbon
      </div>

      <Dialog open={clearConfirmOpen} onOpenChange={setClearConfirmOpen}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>清空所有資料？</DialogTitle>
            <DialogDescription>
              所有訓練與身體紀錄將會永久移除，建議先匯出 JSON 備份。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearConfirmOpen(false)}>
              取消
            </Button>
            <Button variant="destructive" onClick={() => void handleClearAll()}>
              確認清空
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
