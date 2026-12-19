"use client";

import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { JournalDatePicker } from "@/components/journal-date-picker";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useFoodCatalog } from "../hooks/use-food-catalog";
import { useMealHistory } from "../hooks/use-meal-history";
import { useMealBuilder } from "../hooks/use-meal-builder";
import { MealHeader } from "./meal-header";
import { MealSummary } from "./meal-summary";
import { MealMacroBar } from "./meal-macro-bar";
import { MealParametersCard } from "./meal-parameters-card";
import { FoodCatalogPicker } from "./food-catalog-picker";
import { MealPlateBuilder } from "./meal-plate-builder";
import { MealHistoryList } from "./meal-history-list";
import { normalizeDateOnly } from "@/lib/nutrition-engine";

export function MealPageContent() {
  const date = z.iso.date().safeParse(useSearchParams().get("date")).data;
  return <MealJournal key={date} initialDate={date} />;
}

function MealJournal({ initialDate }: { initialDate?: string }) {
  const [activeTab, setActiveTab] = useState(initialDate ? "history" : "log");
  const todayStr = normalizeDateOnly();

  const {
    selectedDate,
    setSelectedDate,
    history,
    isLoadingHistory,
    dailyTotals,
    dailyTargets,
    fetchHistory,
    handlePrevDay,
    handleNextDay,
    handleSetToday,
    handleDeleteLog,
  } = useMealHistory(initialDate);

  const {
    searchQuery,
    setSearchQuery,
    categoryFilter,
    setCategoryFilter,
    filteredCatalog,
    isLoadingCatalog,
  } = useFoodCatalog();

  const {
    mealType,
    setMealType,
    addedItems,
    isSubmitting,
    handleAddFood,
    handleUpdateQuantity,
    handleUpdateUnit,
    handleAdjustQuantity,
    handleRemoveItem,
    handleClearPlate,
    macros,
    handleSubmitMeal,
  } = useMealBuilder(async () => {
    await fetchHistory(selectedDate);
  });

  const isToday = selectedDate === todayStr;

  return (
    <Tabs
      value={activeTab}
      onValueChange={(val) => val && setActiveTab(val)}
      className="container mx-auto max-w-7xl px-4 py-8 space-y-6"
    >
      <MealHeader
        historyCount={history.length}
      />

      <JournalDatePicker
        id="meal-consumption-date-picker"
        label="Meal date"
        date={selectedDate}
        isToday={isToday}
        onChange={setSelectedDate}
        onPrevious={handlePrevDay}
        onNext={handleNextDay}
        onToday={handleSetToday}
      />

      {/* Top Section: Daily nutrition Summary */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold tracking-tight">

            Daily nutrition • {isToday ? "Today" : selectedDate}
          </h3>
          <span className="text-xs font-mono text-muted-foreground">
            {history.length} {history.length === 1 ? "logged meal" : "logged meals"}
          </span>
        </div>

        <MealSummary macros={dailyTotals} targets={dailyTargets} />
        <details className="journal-chart-details">
          <summary>Macro breakdown</summary>
          <MealMacroBar macros={dailyTotals} />
        </details>
      </div>

      {/* Tabs Content */}
      <TabsContent value="log" className="space-y-6 mt-0">
        <div className="space-y-6">
          <section aria-label="Meal details and food catalog">
            <FoodCatalogPicker
              setup={<MealParametersCard date={selectedDate} onDateChange={setSelectedDate}
                mealType={mealType} onMealTypeChange={setMealType} />}
              filteredCatalog={filteredCatalog}
              isLoadingCatalog={isLoadingCatalog}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              categoryFilter={categoryFilter}
              onCategoryFilterChange={setCategoryFilter}
              onAddFood={handleAddFood}
            />
          </section>

            <MealPlateBuilder
              addedItems={addedItems}
              macros={macros}
              mealType={mealType}
              isSubmitting={isSubmitting}
              onAdjustQuantity={handleAdjustQuantity}
              onUpdateQuantity={handleUpdateQuantity}
              onUpdateUnit={handleUpdateUnit}
              onRemoveItem={handleRemoveItem}
              onClearPlate={handleClearPlate}
              onSubmitMeal={(e) => {
                e.preventDefault();
                handleSubmitMeal(selectedDate);
              }}
            />
        </div>
      </TabsContent>

      <TabsContent value="history" className="space-y-4 mt-0">
        <MealHistoryList
          history={history}
          isLoadingHistory={isLoadingHistory}
          selectedDate={selectedDate}
          onNavigateToLog={() => setActiveTab("log")}
          onDeleteLog={handleDeleteLog}
        />
      </TabsContent>
    </Tabs>
  );
}
