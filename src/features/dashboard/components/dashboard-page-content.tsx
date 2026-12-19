"use client";

import React from "react";
import { Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDashboard } from "../hooks/use-dashboard";
import { DashboardHeader } from "./dashboard-header";
import { DashboardMetrics } from "./dashboard-metrics";
import { BiometricProgressionCard } from "./biometric-progression-card";
import { QuickActions } from "./quick-actions";
import { RecentActivityLedgers } from "./recent-activity-ledgers";
import { WeeklyProgressCard } from "./weekly-progress-card";

export function DashboardPageContent() {
  const {
    user,
    stats,
    metrics,
    water,
    streak,
    greeting,
    isLoading,
    retry,
    addingWater,
    chartMetric,
    setChartMetric,
    timeRange,
    setTimeRange,
    filteredChartData,
    metricDelta,
    handleQuickAddWater,
  } = useDashboard();

  if (isLoading) {
    return (
      <div role="status" className="flex flex-1 min-h-[55vh] flex-col items-center justify-center p-8 space-y-4">
        <div className="relative">
          <div className="size-12 rounded-full border-2 border-emerald-500/20 border-t-emerald-400 animate-spin" />
          <div className="absolute inset-0 flex items-center justify-center">
            <Activity className="size-5 text-emerald-700 dark:text-emerald-400 animate-pulse" />
          </div>
        </div>
        <p className="text-xs uppercase tracking-widest text-muted-foreground font-mono">
          Loading your dashboard…
        </p>
      </div>
    );
  }

  if (!stats) {
    return <div className="mx-auto my-12 space-y-3 px-4 text-center"><p role="alert">Your dashboard could not be loaded.</p>
      <Button variant="outline" onClick={() => void retry()}>Try again</Button></div>;
  }

  return (
    <div className="journal-dashboard">
      <DashboardHeader
        greeting={greeting}
        userName={user?.fullName || user?.name}
        streak={streak}
        profileGender={stats.profileGender}
      />

      <QuickActions
        water={water}
        addingWater={addingWater}
        onQuickAddWater={handleQuickAddWater}
      />

      {user && <WeeklyProgressCard key={user._id} userId={user._id} />}

      <div className="journal-measurements">
        <BiometricProgressionCard
          filteredChartData={filteredChartData}
          chartMetric={chartMetric}
          onChartMetricChange={setChartMetric}
          timeRange={timeRange}
          onTimeRangeChange={setTimeRange}
          metricDelta={metricDelta}
        />

        <DashboardMetrics metrics={metrics} />
      </div>

      <RecentActivityLedgers
        recentWorkouts={stats?.recentWorkouts}
        recentMeals={stats?.recentMeals}
      />
    </div>
  );
}
