import { Types } from "mongoose";
import { invalidateDashboardCache } from "@/lib/cache/redis-cache";
import { getCompetitionWeek } from "@/lib/leaderboard/calendar";
import { recalculateUserWeeklyScore } from "@/lib/leaderboard/recomputation";
import { logger } from "@/lib/logger";
import type { ActivityEvent } from "@/models/activityEvent";
import { MealLog } from "@/models/mealLog";
import { WorkoutLog } from "@/models/workoutLog";
import { WaterLog } from "@/models/waterLog";
import { enqueueActivityEvaluation } from "./jobs";

export const activityCollections = {
  workout: WorkoutLog.collection,
  meal: MealLog.collection,
  water: WaterLog.collection,
};
export type ActivityKind = keyof typeof activityCollections;

export function pendingActivity(date: string): ActivityEvent {
  return {
    date, weekStart: getCompetitionWeek().weekStart, scorePending: true,
    attempts: 0, due: new Date(Date.now() + 60000),
  };
}

// Keep immediate score visibility. If interrupted at any point, the worker
// can recover the event without relying on Redis having accepted the job.
export async function publishActivity(
  eventType: ActivityKind, userId: string, id: Types.ObjectId, event: ActivityEvent,
) {
  try {
    const invalidated = await invalidateDashboardCache(userId);
    await recalculateUserWeeklyScore(userId, event.weekStart);
    if (!invalidated) return;
    await activityCollections[eventType].updateOne(
      { _id: id, user: new Types.ObjectId(userId), "activityEvent.attempts": 0 },
      { $set: { "activityEvent.scorePending": false } },
    );
  } catch {
    logger.warn("Activity remains pending for worker recovery", { eventType });
    return;
  }
  try {
    await enqueueActivityEvaluation({
      eventType, userId, logId: String(id), date: event.date, durable: true,
    });
  } catch {
    logger.warn("Activity dispatch deferred", { eventType });
  }
}
