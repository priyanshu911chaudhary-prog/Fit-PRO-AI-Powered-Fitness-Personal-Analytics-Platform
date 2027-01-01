"use client";

import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { apiClient } from "@/lib/api-client";
import { toast } from "sonner";
import type { WaterLog } from "../types";
import { calculateHydrationStats } from "../lib/calculations";

type WaterDay = { totalMl: number; targetAmount: number; logs: WaterLog[] };
type Change = { amount: number } | { id: string };

export function useWater() {
  const { user } = useAuth();
  const client = useQueryClient();
  const userId = user?._id;
  const key = ["water-today", userId] as const;
  const [customAmount, setCustomAmount] = useState(300);
  const [validation, setValidation] = useState("");
  const [isSubmitting, setSubmitting] = useState(false);
  const writing = useRef(false);
  const today = useQuery({
    queryKey: key,
    enabled: Boolean(userId),
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: !isSubmitting,
    queryFn: async ({ signal }) => {
      const result = await apiClient<WaterDay>("/api/water/today", { signal });
      if (!result.success || !Array.isArray(result.data?.logs))
        throw new Error("Water logs unavailable");
      return result.data;
    },
  });

  async function change(entry: Change) {
    if (writing.current || !userId || !today.data) return;
    writing.current = true;
    setSubmitting(true);
    await client.cancelQueries({ queryKey: key });
    const previous = client.getQueryData<WaterDay>(key) ?? today.data;
    const adding = "amount" in entry;
    const removed = adding ? undefined : previous.logs.find((row) => row._id === entry.id);
    const delta = adding ? entry.amount : -Number(removed?.amountMl ?? removed?.amount ?? 0);
    // Keep unconfirmed inserts out of the actionable log list.
    client.setQueryData(key, {
      ...previous,
      totalMl: Math.max(0, previous.totalMl + delta),
      logs: adding ? previous.logs : previous.logs.filter((row) => row._id !== entry.id),
    });
    try {
      const response = adding
        ? await apiClient("/api/water", {
            method: "POST",
            body: JSON.stringify({ amountMl: entry.amount }),
          })
        : await apiClient("/api/water/" + entry.id, { method: "DELETE" });
      if (!response.success) throw new Error("Water change not confirmed");
      toast.success(adding ? "+" + entry.amount + " ml Hydration Logged!" : "Hydration log removed");
    } catch {
      if (client.getQueryState(key)) client.setQueryData(key, previous);
      toast.error("Could not confirm the change. Check your water log before trying again.");
    } finally {
      // A lost response can follow a successful write. Always reconcile with the server.
      await Promise.all(
        ["water-today", "water-history", "dashboard-stats", "weekly-review"].map((name) =>
          client.invalidateQueries({ queryKey: [name, userId] }),
        ),
      );
      writing.current = false;
      setSubmitting(false);
    }
  }

  function handleAddWater(amount: number) {
    if (!Number.isInteger(amount) || amount < 1 || amount > 5000) {
      setValidation("Amount must be between 1 and 5000 ml. Enter a whole number.");
      return;
    }
    setValidation("");
    return change({ amount });
  }

  return {
    data: today.data,
    stats: calculateHydrationStats(today.data?.totalMl, today.data?.targetAmount),
    isLoading: today.isPending,
    isError: today.isError,
    retry: today.refetch,
    isSubmitting,
    customAmount,
    validation,
    handleAddWater,
    setCustomAmount: (value: number) => {
      setValidation("");
      setCustomAmount(value);
    },
    handleDelete: (id: string) => change({ id }),
    handleUndoLast: () => {
      const last = today.data?.logs[0];
      if (last) return change({ id: last._id });
    },
  };
}
