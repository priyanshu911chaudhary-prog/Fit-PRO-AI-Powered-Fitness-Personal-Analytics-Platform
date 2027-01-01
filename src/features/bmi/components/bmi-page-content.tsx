"use client";

import React from "react";
import { useBmi } from "../hooks/use-bmi";
import { BmiHeader } from "./bmi-header";
import { BmiMeasurementForm } from "./bmi-measurement-form";
import dynamic from "next/dynamic";
import { BmiHistoryTable } from "./bmi-history-table";

const BmiProgressionChart = dynamic(
  () => import("./bmi-progression-chart").then(module => module.BmiProgressionChart),
  { loading: () => <p className="min-h-96" role="status">Loading measurement trends…</p> }
);

export function BmiPageContent() {
  const {
    history,
    isLoading,
    isSubmitting,
    chartMetric,
    setChartMetric,
    weight,
    setWeight,
    height,
    setHeight,
    liveBMI,
    estBmr,
    spectrumPct,
    chartData,
    historyDelta,
    categoryColor,
    handleSubmit,
  } = useBmi();

  return (
    <div className="container mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-9 space-y-6">
      {/* 1. Header Banner */}
      <BmiHeader historyDelta={historyDelta} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (5 cols): Live Anthropometric Measurement Station */}
        <div className="lg:col-span-5 space-y-6">
          <fieldset disabled={isLoading} className="min-w-0">
          <BmiMeasurementForm
            height={height}
            onHeightChange={setHeight}
            weight={weight}
            onWeightChange={setWeight}
            liveBMI={liveBMI}
            estBmr={estBmr}
            spectrumPct={spectrumPct}
            categoryColor={categoryColor}
            isSubmitting={isSubmitting}
            onSubmit={handleSubmit}
          />
          </fieldset>
        </div>

        {/* Right Column (7 cols): Progression Area Curve */}
        <div className="flex min-w-0 lg:col-span-7">
          <BmiProgressionChart
            chartData={chartData}
            chartMetric={chartMetric}
            onChartMetricChange={setChartMetric}
          />
        </div>
      </div>

      {/* 2. Chronological Anthropometric Ledger */}
      <BmiHistoryTable history={history} isLoading={isLoading} />
    </div>
  );
}
