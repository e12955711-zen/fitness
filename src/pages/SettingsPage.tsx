import React, { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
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
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">設定</h1>

      {/* 偏好設定 */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>一般偏好</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* 主題 */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <div className="text-sm font-medium text-foreground">外觀主題</div>
              <div className="text-xs text-muted-foreground">跟隨系統或固定深淺色</div>
            </div>
            <div className="inline-flex rounded-lg bg-muted p-1 w-fit">
              {(
                [
                  { k: 'system', l: '系統', icon: Smartphone },
                  { k: 'light', l: '淺色', icon: Sun },
                  { k: 'dark', l: '深色', icon: Moon },
                ] as { k: ThemeMode; l: string; icon: React.FC<{ className?: string }> }[]
              ).map((opt) => {
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.k}
                    type="button"
                    onClick={() => void updateAppSettings({ theme: opt.k })}
                    className={cn(
                      'px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer',
                      settings.theme === opt.k
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {opt.l}
                  </button>
                );
              })}
            </div>
          </div>

          <Separator />

          {/* 重量單位 */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-foreground">重量單位</div>
              <div className="text-xs text-muted-foreground">底層統一以公斤儲存</div>
            </div>
            <div className="inline-flex rounded-lg bg-muted p-1">
              {(['kg', 'lb'] as WeightUnit[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => void updateAppSettings({ weightUnit: u })}
                  className={cn(
                    'px-3.5 py-1 rounded-md text-xs font-medium uppercase transition-colors cursor-pointer',
                    settings.weightUnit === u
                      ? 'bg-card text-foreground shadow-xs'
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
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-foreground">每週訓練目標</div>
              <div className="text-xs text-muted-foreground">天數達標即累計連續週數</div>
            </div>
            <div className="flex items-center gap-1">
              {[2, 3, 4, 5, 6].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => void updateAppSettings({ weeklyGoalDays: d })}
                  className={cn(
                    'w-8 h-8 rounded-md text-xs font-medium tabular-nums border transition-colors cursor-pointer',
                    settings.weeklyGoalDays === d
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background text-muted-foreground border-border hover:text-foreground',
                  )}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <Separator />

          {/* 預設休息時間 */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <div className="text-sm font-medium text-foreground">預設組間休息</div>
              <div className="text-xs text-muted-foreground">動作未單獨設定時的倒數秒數</div>
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {[60, 90, 120, 150, 180].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void updateAppSettings({ defaultRestSeconds: s })}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-medium tabular-nums border transition-colors cursor-pointer',
                    settings.defaultRestSeconds === s
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background text-muted-foreground border-border hover:text-foreground',
                  )}
                >
                  {s}s
                </button>
              ))}
            </div>
          </div>

          <Separator />

          {/* 音效與震動 Switch */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-foreground">休息結束提示音</div>
              <div className="text-xs text-muted-foreground">倒數歸零時播放短音提醒</div>
            </div>
            <Switch
              checked={settings.restSoundEnabled}
              onCheckedChange={(checked) => void updateAppSettings({ restSoundEnabled: checked })}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-foreground">休息結束震動</div>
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
        <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>本機資料與備份</CardTitle>
            <CardDescription className="mt-1 tabular-nums">
              {workouts.length} 場訓練 · {exercisesCount} 動作 · {bodyMetricsCount} 筆身體紀錄
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {v16Detected.count > 0 && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-lg border border-border bg-muted/30">
                <div>
                  <div className="text-xs font-medium text-foreground">
                    本機 V16 舊版資料 ({v16Detected.count} 筆)
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    自動去重並轉換為 V2 格式，不刪除原始資料
                  </div>
                </div>
                <Button size="sm" onClick={() => void handleMigrateV16Local()}>
                  執行遷移
                </Button>
              </div>
              <Separator />
            </>
          )}

          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-foreground">匯出 JSON 備份</div>
              <div className="text-xs text-muted-foreground">
                包含訓練紀錄、課表模板、自訂動作與身體數據
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => void handleExportJson()}>
              <Download className="w-3.5 h-3.5" /> 匯出 JSON
            </Button>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-foreground">匯出 CSV 明細</div>
              <div className="text-xs text-muted-foreground">
                可直接以 Excel 或 Google 試算表開啟
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <FileSpreadsheet className="w-3.5 h-3.5" /> 匯出 CSV
            </Button>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-foreground">匯入備份檔</div>
              <div className="text-xs text-muted-foreground">
                同時支援 V2 與舊版 V16 的 .json 備份
              </div>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
              />
              <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
                <Upload className="w-3.5 h-3.5" /> 選擇檔案
              </Button>
            </div>
          </div>

          {importStatus && (
            <div className="p-3 rounded-lg border border-border bg-muted/40 text-xs text-foreground">
              {importStatus}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 危險操作 */}
      <Card className="border-destructive/30">
        <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-destructive">清空本機資料</div>
            <div className="text-xs text-muted-foreground mt-0.5">
              刪除所有訓練、身體數據與自訂項目，並還原預設動作庫。
            </div>
          </div>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setClearConfirmOpen(true)}
            className="shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" /> 清空資料
          </Button>
        </CardContent>
      </Card>

      <div className="text-center text-[11px] text-muted-foreground py-1">
        IronLog 2.0 · IndexedDB 離線 PWA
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
