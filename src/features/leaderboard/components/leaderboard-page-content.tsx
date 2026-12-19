"use client";

import { useEffect, useRef, type MouseEventHandler } from "react";
import { useLeaderboard } from "@/features/leaderboard/hooks/use-leaderboard";
import { LeaderboardHeader } from "./leaderboard-header";
import { LeaderboardUserCard } from "./leaderboard-user-card";
import { LeaderboardTable } from "./leaderboard-table";
import { LeaderboardSettings } from "./leaderboard-settings";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertCircle, RefreshCw } from "lucide-react";

export function LeaderboardPageContent() {
  const {
    period,
    setPeriod,
    setPage,
    data,
    isLoading,
    error,
    preferences,
    isLoadingPrefs,
    isSavingPrefs,
    isSettingsOpen,
    canEditPreferences,
    setIsSettingsOpen,
    fetchLeaderboard,
    fetchPreferences,
    updatePreferences,
  } = useLeaderboard();
  const settingsTitle = useRef<HTMLHeadingElement>(null);
  const settingsOpener = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isSettingsOpen) settingsTitle.current?.focus();
  }, [isSettingsOpen]);

  const closeSettings = () => {
    setIsSettingsOpen(false);
    settingsOpener.current?.focus();
  };

  const toggleSettings: MouseEventHandler<HTMLButtonElement> = (event) => {
    if (isSavingPrefs) return;
    if (isSettingsOpen) {
      closeSettings();
      return;
    }
    settingsOpener.current = event.currentTarget;
    setIsSettingsOpen(true);
    void fetchPreferences();
  };

  return (
    <div className="container mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-5">
      {/* Header with period toggle & actions */}
      <LeaderboardHeader
        period={period}
        onPeriodChange={setPeriod}
        onOpenSettings={canEditPreferences ? toggleSettings : undefined}
        settingsOpen={isSettingsOpen}
        weekStart={data?.weekStart}
        weekEnd={data?.weekEnd}
        isFinalized={data?.isFinalized}
      />

      <section id="leaderboard-settings" hidden={!isSettingsOpen || !canEditPreferences}
        aria-labelledby="leaderboard-settings-title" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        {isSettingsOpen && canEditPreferences && (
          <>
            <h2 id="leaderboard-settings-title" tabIndex={-1} ref={settingsTitle} className="mb-4 text-base font-bold">
              Settings &amp; goals
            </h2>
            {isLoadingPrefs ? <p role="status" className="text-sm text-muted-foreground">Loading settings…</p> : preferences ? (
              <LeaderboardSettings preferences={preferences} isSaving={isSavingPrefs} onClose={closeSettings} onSave={updatePreferences} />
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <p role="alert" className="text-sm">Could not load settings.</p>
                <Button size="sm" variant="outline" onClick={() => void fetchPreferences()}>Try again</Button>
                <Button size="sm" variant="ghost" onClick={closeSettings}>Cancel</Button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Loading Skeleton */}
      {isLoading && !data && (
        <div className="h-48 animate-pulse rounded-2xl border border-border bg-card" role="status" aria-label="Loading leaderboard" />
      )}

      {/* Error State */}
      {error && !data && (
        <Card className="border-destructive/40 bg-destructive/10">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-destructive" />
            <h3 className="text-lg font-semibold text-destructive">Failed to Load Leaderboard</h3>
            <p className="text-sm text-muted-foreground max-w-md">{error}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchLeaderboard}
              className="mt-2 border-destructive/30 hover:bg-destructive/20"
            >
              <RefreshCw className="w-3.5 h-3.5 mr-2" />
              Try Again
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Main Content */}
      {data && (
        <div className="space-y-5">
          {/* Authenticated User Rank & Personal Breakdown Card */}
          {data.currentUser && (
            <LeaderboardUserCard
              currentUser={data.currentUser}
              onOpenSettings={toggleSettings}
            />
          )}

          {/* Full Ranked Table */}
          <LeaderboardTable
            entries={data.entries}
            page={data.pagination.page}
            totalPages={data.pagination.totalPages}
            onPageChange={setPage}
            isLoading={isLoading}
          />

          <details className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
            <summary className="cursor-pointer font-semibold">How scoring works</summary>
            <ul className="mt-3 list-disc space-y-2 ps-5 text-muted-foreground">
              <li>Fit Score is out of 100. Workouts count for 40%, protein and hydration for 30% each. Each category is capped at its goal, and missing logs earn zero.</li>
              <li>Public ranking requires opting in and logging activity on at least 4 days. Workouts qualify at 70% completion and 15 minutes or longer.</li>
              <li>Tied scores share a rank. Goal changes take effect the following Monday at midnight IST.</li>
            </ul>
          </details>
        </div>
      )}

    </div>
  );
}
