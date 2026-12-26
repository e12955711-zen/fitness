import React, { useEffect, useState } from 'react';
import { AppShell, type NavTab } from '@/components/layout/AppShell';
import {
  ActiveWorkoutOverlay,
  WorkoutCompleteModal,
} from '@/components/workout/ActiveWorkoutOverlay';
import { WorkoutProvider } from '@/context/WorkoutContext';
import { ensureDatabaseInitialized } from '@/db/database';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { HistoryPage } from '@/pages/HistoryPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { WorkoutPage } from '@/pages/WorkoutPage';

export const App: React.FC = () => {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');

  const handleTabChange = (tab: NavTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  useEffect(() => {
    ensureDatabaseInitialized()
      .then(() => setReady(true))
      .catch((err) => {
        console.error('Database init failed:', err);
        setReady(true);
      });
  }, []);

  if (!ready) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-muted-foreground gap-3">
        <div className="w-6 h-6 rounded-full border-2 border-border border-t-foreground animate-spin" />
        <p className="text-xs">載入資料庫...</p>
      </div>
    );
  }

  return (
    <WorkoutProvider>
      <AppShell activeTab={activeTab} onTabChange={handleTabChange}>
        {activeTab === 'dashboard' && <DashboardPage onNavigate={handleTabChange} />}
        {activeTab === 'workout' && <WorkoutPage />}
        {activeTab === 'history' && <HistoryPage />}
        {activeTab === 'analytics' && <AnalyticsPage />}
        {activeTab === 'settings' && <SettingsPage />}
      </AppShell>
      <ActiveWorkoutOverlay />
      <WorkoutCompleteModal />
    </WorkoutProvider>
  );
};

export default App;
