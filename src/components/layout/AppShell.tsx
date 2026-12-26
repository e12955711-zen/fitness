import React from 'react';
import {
  Activity,
  BarChart3,
  CalendarDays,
  Dumbbell,
  LayoutDashboard,
  Moon,
  Settings,
  Sun,
  Timer,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWorkout } from '@/context/WorkoutContext';
import { updateAppSettings } from '@/db/database';
import { cn } from '@/lib/utils';
import { formatTimer } from '@/utils/calculations';

export type NavTab = 'dashboard' | 'workout' | 'history' | 'analytics' | 'settings';

interface AppShellProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'dashboard', label: '總覽', icon: LayoutDashboard },
  { id: 'workout', label: '訓練', icon: Dumbbell },
  { id: 'history', label: '歷史', icon: CalendarDays },
  { id: 'analytics', label: '分析', icon: BarChart3 },
  { id: 'settings', label: '設定', icon: Settings },
];

export const AppShell: React.FC<AppShellProps> = ({ activeTab, onTabChange, children }) => {
  const { settings, activeWorkout, isOverlayOpen, openOverlay, restTimer, toastMessage } =
    useWorkout();

  const isDark =
    settings.theme === 'dark' ||
    (settings.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const toggleTheme = () => {
    void updateAppSettings({ theme: isDark ? 'light' : 'dark' });
  };

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* 桌機左側 Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-56 lg:fixed lg:inset-y-0 border-r border-border bg-card z-20">
        <div className="h-14 px-4 flex items-center justify-between border-b border-border">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md bg-primary text-primary-foreground flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
            <span className="font-semibold text-sm tracking-tight">IronLog</span>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={toggleTheme}
            title={isDark ? '切換淺色' : '切換深色'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </Button>
        </div>

        <nav className="flex-1 p-2.5 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={cn(
                  'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer',
                  active
                    ? 'bg-secondary text-foreground font-medium'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {activeWorkout && !isOverlayOpen && (
          <div className="p-2.5 border-t border-border">
            <button
              type="button"
              onClick={openOverlay}
              className="w-full p-3 rounded-lg bg-primary text-primary-foreground text-left transition-opacity hover:opacity-90 cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-[11px] opacity-80">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                進行中
              </div>
              <div className="font-medium text-sm truncate mt-0.5">{activeWorkout.name}</div>
              {restTimer.isRunning && (
                <div className="text-xs font-mono mt-1 flex items-center gap-1 opacity-85 tabular-nums">
                  <Timer className="w-3.5 h-3.5" />
                  {formatTimer(
                    restTimer.mode === 'countdown'
                      ? restTimer.remainingSeconds
                      : restTimer.elapsedSeconds,
                  )}
                </div>
              )}
            </button>
          </div>
        )}
      </aside>

      {/* 主視窗 */}
      <div className="flex-1 lg:pl-56 flex flex-col min-w-0">
        {/* 手機頂部列 */}
        <header className="lg:hidden sticky top-0 z-20 h-13 bg-background/85 backdrop-blur-md border-b border-border px-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-primary text-primary-foreground flex items-center justify-center">
              <Activity className="w-3.5 h-3.5" />
            </div>
            <span className="font-semibold text-sm tracking-tight">
              {NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'IronLog'}
            </span>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={toggleTheme}
            title={isDark ? '切換淺色' : '切換深色'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </Button>
        </header>

        <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* 手機進行中訓練縮小條 */}
      {activeWorkout && !isOverlayOpen && (
        <div className="lg:hidden fixed bottom-[66px] left-3 right-3 z-30">
          <button
            type="button"
            onClick={openOverlay}
            className="w-full px-3.5 py-2.5 rounded-xl bg-primary text-primary-foreground shadow-lg flex items-center justify-between cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <div className="text-left min-w-0">
                <div className="text-[11px] opacity-75">回到訓練</div>
                <div className="font-medium text-sm truncate">{activeWorkout.name}</div>
              </div>
            </div>
            {restTimer.isRunning && (
              <div className="px-2 py-0.5 rounded-md bg-background/15 text-xs font-mono font-semibold tabular-nums flex items-center gap-1 shrink-0">
                <Timer className="w-3.5 h-3.5" />
                {formatTimer(
                  restTimer.mode === 'countdown'
                    ? restTimer.remainingSeconds
                    : restTimer.elapsedSeconds,
                )}
              </div>
            )}
          </button>
        </div>
      )}

      {/* 手機底部導覽 */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-card/95 backdrop-blur-md border-t border-border pb-safe">
        <div className="max-w-md mx-auto grid grid-cols-5 px-1 pt-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={cn(
                  'flex flex-col items-center justify-center py-1.5 rounded-lg transition-colors cursor-pointer',
                  active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className={cn('w-4.5 h-4.5 mb-0.5', active && 'stroke-[2.25]')} />
                <span className={cn('text-[11px]', active ? 'font-semibold' : 'font-normal')}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 全域 Toast */}
      {toastMessage && (
        <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg border border-border bg-primary text-primary-foreground text-xs font-medium shadow-lg animate-enter whitespace-nowrap">
          {toastMessage}
        </div>
      )}
    </div>
  );
};
