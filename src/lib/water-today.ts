import { WaterLog } from "@/models/waterLog";
import { getDayBoundsInTimezone } from "@/lib/timezone";
import { resolveUserTargets } from "@/lib/leaderboard/targets";

export async function getWaterLogsForDay(userId: string, timeZone: string, date?: string) {
  const { startOfDay, endOfDay, todayStr } = getDayBoundsInTimezone(timeZone, date);
  const window = { $gte: startOfDay, $lte: endOfDay };
  const logs = await WaterLog.find({
    user: userId,
    $or: [{ date: window }, { date: null, createdAt: window }],
  }).sort({ date: -1, createdAt: -1 }).lean();
  return { logs, todayStr };
}

export async function getWaterToday(userId: string, timeZone: string) {
  const [{ logs, todayStr }, targets] = await Promise.all([
    getWaterLogsForDay(userId, timeZone),
    resolveUserTargets(userId),
  ]);
  const totalMl = logs.reduce((sum, log) => sum + Number(log.amountMl ?? (log as { amount?: number }).amount ?? 0), 0);
  return { totalMl, todayStr, targetAmount: targets.dailyHydrationTarget, logs };
}
