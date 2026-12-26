import React from 'react';
import {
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

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'IronLog';

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* 桌機左側 Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 border-r border-border bg-card z-20">
        <div className="h-15 px-4 flex items-center justify-between border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shadow-xs">
              <Dumbbell className="w-4 h-4 stroke-[2.25]" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-sm tracking-tight text-foreground">IronLog</span>
              <span className="px-1.5 py-0.5 rounded-md bg-highlight-soft text-highlight-text text-[10px] font-bold tracking-wide">
                PRO
              </span>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={toggleTheme}
            title={isDark ? '切換至北歐淺色' : '切換至黑金深色'}
            aria-label={isDark ? '切換至淺色主題' : '切換至深色主題'}
          >
            {isDark ? <Sun className="w-4 h-4 text-highlight-text" /> : <Moon className="w-4 h-4" />}
          </Button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={cn(
                  'relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors duration-150 cursor-pointer',
                  active
                    ? 'bg-primary/10 text-primary dark:bg-highlight-soft dark:text-highlight-text font-semibold'
                    : 'text-muted-foreground hover:bg-accent/70 hover:text-foreground font-medium',
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-primary"
                  />
                )}
                <Icon className={cn('w-4.5 h-4.5 shrink-0', active && 'stroke-[2.25]')} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {activeWorkout && !isOverlayOpen && (
          <div className="p-3 border-t border-border">
            <button
              type="button"
              onClick={openOverlay}
              className="w-full p-3.5 rounded-xl bg-timer-bg text-timer-fg border border-white/10 dark:border-primary/35 text-left shadow-sm transition-opacity hover:opacity-95 cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-timer-muted">
                <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
                訓練進行中
              </div>
              <div className="font-semibold text-sm truncate mt-1">{activeWorkout.name}</div>
              {restTimer.isRunning && (
                <div className="text-xs font-mono font-semibold mt-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/12 dark:bg-primary/20 text-timer-fg dark:text-highlight-text tabular-nums">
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
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* 手機頂部列（實底零毛玻璃，捲動高效能） */}
        <header className="lg:hidden sticky top-0 z-20 h-14 bg-background border-b border-border px-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-xs">
              <Dumbbell className="w-3.5 h-3.5 stroke-[2.25]" />
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-bold text-sm tracking-tight text-foreground">IronLog</span>
              <span className="text-muted-foreground/50 text-xs">/</span>
              <span className="font-semibold text-sm text-muted-foreground truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            title={isDark ? '切換至北歐淺色' : '切換至黑金深色'}
            aria-label={isDark ? '切換至淺色主題' : '切換至深色主題'}
            className="rounded-xl"
          >
            {isDark ? <Sun className="w-4.5 h-4.5 text-highlight-text" /> : <Moon className="w-4.5 h-4.5" />}
          </Button>
        </header>

        <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* 手機進行中訓練縮小條 */}
      {activeWorkout && !isOverlayOpen && (
        <div className="lg:hidden fixed bottom-[calc(3.5rem+max(0.375rem,env(safe-area-inset-bottom))+0.625rem)] left-3 right-3 z-30">
          <button
            type="button"
            onClick={openOverlay}
            className="w-full px-4 py-3 rounded-2xl bg-timer-bg text-timer-fg border border-white/12 dark:border-primary/40 shadow-lg flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-transform"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-success animate-pulse shrink-0" />
              <div className="text-left min-w-0">
                <div className="text-[11px] font-medium text-timer-muted leading-none">
                  點擊回到進行中訓練
                </div>
                <div className="font-semibold text-sm truncate mt-1">{activeWorkout.name}</div>
              </div>
            </div>
            {restTimer.isRunning && (
              <div className="px-2.5 py-1 rounded-lg bg-white/12 dark:bg-primary/20 text-xs font-mono font-bold tabular-nums flex items-center gap-1.5 text-timer-fg dark:text-highlight-text shrink-0">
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

      {/* 手機底部導覽（56px 寬裕高度 + 清楚主動膠囊指示，實底無 blur） */}
      <nav
        aria-label="主導覽"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-card border-t border-border pb-safe shadow-[0_-2px_10px_rgba(28,35,31,0.05)] dark:shadow-[0_-4px_18px_rgba(0,0,0,0.4)]"
      >
        <div className="max-w-md mx-auto grid grid-cols-5 h-14 px-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 cursor-pointer',
                  active
                    ? 'text-primary dark:text-highlight-text'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span
                  className={cn(
                    'flex items-center justify-center w-11 h-7 rounded-full transition-colors duration-150',
                    active && 'bg-primary/12 dark:bg-highlight-soft',
                  )}
                >
                  <Icon className={cn('w-4.5 h-4.5', active && 'stroke-[2.35]')} />
                </span>
                <span className={cn('text-[11px] leading-none', active ? 'font-bold' : 'font-medium')}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* 全域 Toast */}
      {toastMessage && (
        <div className="fixed bottom-22 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full border border-white/15 dark:border-primary/35 bg-timer-bg text-timer-fg text-xs font-semibold shadow-lg animate-enter whitespace-nowrap">
          {toastMessage}
        </div>
      )}
    </div>
  );
};
