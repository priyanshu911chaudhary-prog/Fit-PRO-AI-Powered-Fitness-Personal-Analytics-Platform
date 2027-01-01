import { randomUUID } from "node:crypto";
import { Types } from "mongoose";
import { activityCollections, type ActivityKind } from "@/lib/queues/activity";
import { invalidateDashboardCache } from "@/lib/cache/redis-cache";
import { recalculateUserWeeklyScore } from "@/lib/leaderboard/recomputation";
import { NotificationService } from "@/lib/notifications/service";
import { logger } from "@/lib/logger";
import type { EvaluateActivityEventJobPayload } from "@/lib/queues/definitions";

const maxAttempts = 5;
const leaseMs = 120000;

export async function processActivity(data: EvaluateActivityEventJobPayload, sweep = false) {
  const { eventType, userId, logId } = data;
  if (!logId) throw new Error("Missing activity ID");
  const collection = activityCollections[eventType];
  const identity = { _id: new Types.ObjectId(logId), user: new Types.ObjectId(userId) };
  const lease = randomUUID();
  const now = new Date();
  const row = await collection.findOneAndUpdate({
    ...identity,
    "activityEvent.failed": { $ne: true },
    "activityEvent.attempts": { $lt: maxAttempts },
    $or: [
      { "activityEvent.due": { $lte: now } },
      ...(!sweep ? [{ "activityEvent.attempts": 0 }] : []),
    ],
  }, {
    $set: { "activityEvent.lease": lease, "activityEvent.due": new Date(+now + leaseMs) },
    $inc: { "activityEvent.attempts": 1 },
  }, { projection: { activityEvent: 1 }, returnDocument: "after" });
  const event = row?.activityEvent;
  if (!event) return undefined; // Deleted, acknowledged, in backoff or already claimed.
  const owned = { ...identity, "activityEvent.lease": lease };
  try {
    if (event.scorePending) {
      if (!await invalidateDashboardCache(userId)) throw new Error("Cache invalidation deferred");
      await recalculateUserWeeklyScore(userId, event.weekStart);
      await collection.updateOne(owned, { $set: { "activityEvent.scorePending": false } });
    }
    const notification = await NotificationService.handleActivityEvent({
      userId, logId, eventType, date: event.date,
    });
    await collection.updateOne(owned, { $unset: { activityEvent: 1 } });
    return notification;
  } catch (error) {
    await collection.updateOne(owned, {
      $set: {
        "activityEvent.failed": event.attempts >= maxAttempts,
        "activityEvent.due": new Date(Date.now() + 1000 * 2 ** (event.attempts - 1)),
      },
      $unset: { "activityEvent.lease": 1 },
    });
    throw error;
  }
}

// Sweep each collection independently so a noisy type cannot starve the others.
export async function recoverActivities(limit = 25) {
  let recovered = 0;
  for (const type of Object.keys(activityCollections) as ActivityKind[]) {
    const collection = activityCollections[type];
    const due = { "activityEvent.due": { $lte: new Date() }, "activityEvent.failed": { $ne: true } };
    // A crash on the last lease must still be visible to an administrator.
    await collection.updateMany({ ...due, "activityEvent.attempts": { $gte: maxAttempts } },
      { $set: { "activityEvent.failed": true }, $unset: { "activityEvent.lease": 1 } });
    const rows = await collection.find(due, { projection: { user: 1 } })
      .sort({ "activityEvent.due": 1 }).limit(Math.max(1, Math.min(limit, 100))).toArray();
    for (const row of rows) {
      try {
        const result = await processActivity({ eventType: type, userId: String(row.user), logId: String(row._id) }, true);
        if (result !== undefined) recovered++;
      } catch {
        logger.warn("Activity recovery deferred", { eventType: type });
      }
    }
  }
  return recovered;
}
