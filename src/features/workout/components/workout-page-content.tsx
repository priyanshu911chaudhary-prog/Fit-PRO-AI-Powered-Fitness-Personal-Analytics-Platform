"use client";

import React, { useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { JournalDatePicker } from "@/components/journal-date-picker";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { apiClient } from "@/lib/api-client";
import { toast } from "sonner";
import { normalizeDateOnly } from "@/lib/nutrition-engine";
import { aggregateDailyWorkoutMetrics } from "../lib/calculations";
import { useExerciseCatalog } from "../hooks/use-exercise-catalog";
import { useWorkoutBuilder } from "../hooks/use-workout-builder";
import { useWorkoutHistory } from "../hooks/use-workout-history";
import { WorkoutHeader } from "./workout-header";
import { WorkoutSummary } from "./workout-summary";
import { WorkoutSessionOverview } from "./workout-session-overview";
import { ExerciseMovementCatalog } from "./exercise-movement-catalog";
import { WorkoutSetsBuilder } from "./workout-sets-builder";
import { WorkoutHistoryList } from "./workout-history-list";

export function WorkoutPageContent() {
  const date = z.iso.date().safeParse(useSearchParams().get("date")).data;
  return <WorkoutJournal key={date} initialDate={date} />;
}

function WorkoutJournal({ initialDate }: { initialDate?: string }) {
  const [activeTab, setActiveTab] = useState(initialDate ? "history" : "log");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const todayStr = normalizeDateOnly();

  const {
    filteredCatalog,
    searchQuery,
    setSearchQuery,
    selectedMuscle,
    setSelectedMuscle,
  } = useExerciseCatalog();

  const {
    workoutType,
    setWorkoutType,
    duration,
    setDuration,
    date,
    setDate,
    workoutExercises,
    totalVolumeTonnage: stagedVolumeTonnage,
    totalSetsCount: stagedSetsCount,
    handleAddExerciseToWorkout,
    handleRemoveExercise,
    handleAddSet,
    handleRemoveSet,
    handleUpdateSet,
    handleAdjustSet,
    resetWorkout,
  } = useWorkoutBuilder(initialDate);

  const {
    selectedDate,
    setSelectedDate,
    history,
    allHistory,
    dailyTotals,
    isLoadingHistory,
    fetchHistory,
    handlePrevDay,
    handleNextDay,
    handleSetToday,
    handleDeleteLog,
  } = useWorkoutHistory(initialDate);

  const isToday = selectedDate === todayStr;

  const handleDateChange = (newDate: string) => {
    setSelectedDate(newDate);
    if (workoutExercises.length === 0) {
      setDate(newDate);
    }
  };

  const combinedDailyTotals = useMemo(() => {
    return aggregateDailyWorkoutMetrics(
      history,
      dailyTotals,
      workoutExercises,
      duration,
      date,
      selectedDate
    );
  }, [history, dailyTotals, workoutExercises, duration, date, selectedDate]);

  const handleSubmitWorkout = async (e: React.FormEvent) => {
    e.preventDefault();

    if (workoutExercises.length === 0) {
      toast.error("Please add at least one exercise to your session.");
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await apiClient("/api/workout", {
        method: "POST",
        body: JSON.stringify({
          title: workoutType || "Workout Session",
          totalDuration: Number(duration) || 45,
          date: date || selectedDate,
          exercises: workoutExercises.map((ex) => ({ exerciseId: ex.exerciseId, sets: ex.sets })),
        }),
      });

      if (res.success) {
        toast.success("Workout committed successfully!", {
          description: `Logged ${workoutExercises.length} movements • ${stagedVolumeTonnage} kg volume`,
        });
        resetWorkout();
        await fetchHistory(selectedDate);
        setActiveTab("history");
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { message?: string } })?.response?.message ||
        (err as Error).message ||
        "Failed to log workout";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Tabs
      value={activeTab}
      onValueChange={(val) => val && setActiveTab(val)}
      className="container mx-auto max-w-7xl px-4 py-8 space-y-6"
    >
      {/* 1. Header Banner */}
      <WorkoutHeader
        historyCount={allHistory.length > 0 ? allHistory.length : history.length}
      />

      <JournalDatePicker
        id="workout-date-picker"
        label="Workout date"
        date={selectedDate}
        isToday={isToday}
        onChange={handleDateChange}
        onPrevious={handlePrevDay}
        onNext={handleNextDay}
        onToday={handleSetToday}
      />

      {/* 3. Daily training Summary & Telemetry HUD Strip */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold tracking-tight">

            Daily training • {isToday ? "Today" : selectedDate}
          </h3>
          <span className="text-xs font-mono text-muted-foreground">
            {history.length} {history.length === 1 ? "logged workout" : "logged workouts"}
            {workoutExercises.length > 0 && ` • ${workoutExercises.length} in your draft`}
          </span>
        </div>

        <WorkoutSummary
          totalVolumeTonnage={combinedDailyTotals.totalVolumeTonnage}
          exercisesCount={combinedDailyTotals.exercisesCount}
          totalSetsCount={combinedDailyTotals.totalSetsCount}
          estimatedCaloriesBurn={combinedDailyTotals.estimatedCaloriesBurn}
        />
      </div>

      <div className="space-y-6">
        {/* TAB 1: LOG WORKOUT */}
        <TabsContent value="log" className="space-y-6 mt-0">
          <form onSubmit={handleSubmitWorkout} className="space-y-6">
              <section aria-label="Session and movement catalog">
                <ExerciseMovementCatalog
                  setup={
                    <WorkoutSessionOverview
                      date={date}
                      onDateChange={(newDate) => {
                        setDate(newDate);
                        setSelectedDate(newDate);
                      }}
                      workoutType={workoutType}
                      onWorkoutTypeChange={setWorkoutType}
                      duration={duration}
                      onDurationChange={setDuration}
                    />
                  }
                  filteredCatalog={filteredCatalog}
                  searchQuery={searchQuery}
                  onSearchQueryChange={setSearchQuery}
                  selectedMuscle={selectedMuscle}
                  onSelectedMuscleChange={setSelectedMuscle}
                  onAddExercise={handleAddExerciseToWorkout}
                />
              </section>

                <WorkoutSetsBuilder
                  workoutExercises={workoutExercises}
                  totalVolumeTonnage={stagedVolumeTonnage}
                  totalSetsCount={stagedSetsCount}
                  isSubmitting={isSubmitting}
                  onAddSet={handleAddSet}
                  onRemoveSet={handleRemoveSet}
                  onUpdateSet={handleUpdateSet}
                  onAdjustSet={handleAdjustSet}
                  onRemoveExercise={handleRemoveExercise}
                  onSubmit={handleSubmitWorkout}
                />
          </form>
        </TabsContent>

        {/* TAB 2: HISTORY */}
        <TabsContent value="history" className="space-y-4 mt-0">
          <WorkoutHistoryList
            history={history}
            isLoadingHistory={isLoadingHistory}
            selectedDate={selectedDate}
            onSelectLogTab={() => setActiveTab("log")}
            onDeleteLog={handleDeleteLog}
          />
        </TabsContent>
      </div>
    </Tabs>
  );
}
