"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { ChartMetric, DashboardStats, TimeRange } from "../types";
import {
  filterChartData,
  calculateMetricDelta,
  getGreeting,
} from "../lib/dashboard-helpers";

export function useDashboard() {
  const { user, isLoading: isLoadingUser } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [addingWater, setAddingWater] = useState(false);
  const waterRequest = useRef(false);
  const [chartMetric, setChartMetric] = useState<ChartMetric>("weight");
  const [timeRange, setTimeRange] = useState<TimeRange>("all");

  const greeting = useMemo(() => getGreeting(), []);

  const dashboard = useQuery({
    queryKey: ["dashboard-stats", user?._id],
    enabled: Boolean(user),
    staleTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const res = await apiClient<DashboardStats & { stats?: DashboardStats }>("/api/dashboard/stats", { signal });
      const stats = res.data?.stats || res.data;
      if (!res.success || !stats) throw new Error("Missing dashboard data");
      return stats;
    },
  });
  const stats = dashboard.data;

  useEffect(() => {
    if ((dashboard.error as (Error & { response?: { statusCode?: number } }) | null)?.response?.statusCode === 404) {
      router.replace("/onboarding");
    }
  }, [dashboard.error, router]);

  const handleQuickAddWater = async (ml: number) => {
    if (waterRequest.current) return;
    waterRequest.current = true;
    try {
      setAddingWater(true);
      const res = await apiClient("/api/water", {
        method: "POST",
        body: JSON.stringify({ amountMl: ml }),
      });
      if (res.success) {
        toast.success(`${ml} ml of water logged`);
        await Promise.all([dashboard.refetch(), ...["weekly-review","water-history","water-today"].map(name =>
          queryClient.invalidateQueries({queryKey:[name,user?._id]}))]);
      }
    } catch {
      toast.error("Failed to log water intake");
    } finally {
      waterRequest.current = false;
      setAddingWater(false);
    }
  };

  const metrics = stats?.metrics;
  const water = stats?.waterToday;
  const streak = stats?.streak || 0;
  const filteredChartData = useMemo(() => {
    return filterChartData(stats?.weightHistory, timeRange);
  }, [stats?.weightHistory, timeRange]);

  const metricDelta = useMemo(() => {
    return calculateMetricDelta(filteredChartData, chartMetric);
  }, [filteredChartData, chartMetric]);

  return {
    user,
    stats,
    metrics,
    water,
    streak,
    greeting,
    isLoading: isLoadingUser || dashboard.isLoading,
    retry: dashboard.refetch,
    addingWater,
    chartMetric,
    setChartMetric,
    timeRange,
    setTimeRange,
    filteredChartData,
    metricDelta,
    handleQuickAddWater,
    router,
  };
}
