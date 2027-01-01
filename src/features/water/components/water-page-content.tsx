"use client";

import React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/context/auth-context";
import { apiClient } from "@/lib/api-client";
import { useWater } from "../hooks/use-water";
import { WaterHeader } from "./water-header";
import { WaterIntakeForm } from "./water-intake-form";
import { WaterIntakeLog } from "./water-intake-log";
import type { WaterLog } from "../types";

export function WaterPageContent() {
  const date = z.iso.date().safeParse(useSearchParams().get("date")).data;
  return date ? <WaterHistory date={date} /> : <TodayWater />;
}

function WaterHistory({ date }: { date: string }) {
  const { user } = useAuth();
  const history = useQuery({
    queryKey: ["water-history", user?._id, date],
    queryFn: async ({ signal }) => (await apiClient<WaterLog[]>(`/api/water?date=${date}`, { signal })).data,
    enabled: Boolean(user),
    staleTime: 0,
  });

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8 space-y-4">
      <Link href="/water" className="text-sm underline underline-offset-4">Today&apos;s water log</Link>
      {history.isError ? <p role="alert">Water logs could not be loaded. <button type="button" className="underline" onClick={() => void history.refetch()}>Try again</button></p> : (
        <WaterIntakeLog date={date} logs={history.data ?? []} isLoading={history.isPending} />
      )}
    </div>
  );
}

function TodayWater() {
  const {
    data,
    stats,
    isLoading,
    isSubmitting, isError, retry, validation,
    customAmount,
    setCustomAmount,
    handleAddWater,
    handleDelete,
    handleUndoLast,
  } = useWater();

  const logs = data?.logs || [];
  const hasLogs = logs.length > 0;

  return (
    <div className="container mx-auto max-w-5xl px-4 py-8 space-y-8">
      <WaterHeader />

      {isLoading ? <p role="status">Loading your water log…</p> : isError ? (
        <div role="alert">Water logs could not be loaded. <button type="button" className="underline"
          onClick={() => void retry()}>Try again</button></div>
      ) : <>
      {isSubmitting && <p role="status" className="sr-only">Updating water log…</p>}
      <WaterIntakeForm
        validation={validation}
        stats={stats}
        isSubmitting={isSubmitting}
        hasLogs={hasLogs}
        customAmount={customAmount}
        onCustomAmountChange={setCustomAmount}
        onAddWater={handleAddWater}
        onUndoLast={handleUndoLast}
      />

      <WaterIntakeLog
        logs={logs}
        isLoading={isLoading}
        onDelete={handleDelete}
        disabled={isSubmitting}
      />
      </>}
    </div>
  );
}
