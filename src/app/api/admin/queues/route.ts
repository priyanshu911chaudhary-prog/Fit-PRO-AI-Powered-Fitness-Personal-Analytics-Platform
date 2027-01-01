import { readHeartbeat } from "@/lib/queues/heartbeat";
import { z } from "zod";
import { Types } from "mongoose";
import { activityCollections } from "@/lib/queues/activity";
import { logger } from "@/lib/logger";
import { NextRequest, NextResponse } from "next/server";
import { ApiResponse } from "@/lib/api/api-response";
import { ApiError } from "@/lib/api/api-error";
import { withAuth } from "@/lib/api/with-auth";
import { withHandler } from "@/lib/api/with-handler";
import { TokenPayload } from "@/lib/auth/jwt";
import { User } from "@/models/user";
import { getEmailQueue, getLeaderboardQueue, getNotificationQueue } from "@/lib/queues/jobs";
import { EmailOutbox } from "@/models/emailOutbox";
import { LeaderboardOutbox } from "@/models/leaderboardOutbox";
import { NotificationOutbox } from "@/models/notificationOutbox";
import { isRedisReady } from "@/lib/redis/client";
import { SCHEDULER_IDS, SCHEDULER_CRONS, SCHEDULER_TIMEZONE } from "@/lib/queues/definitions";

// BullMQ 6 removed "paused" from JobType. Preserve the v5 API's separate backlog count.
async function queueCounts(queue: ReturnType<typeof getEmailQueue>) {
  const [counts, paused] = await Promise.all([
    queue.getJobCounts("waiting", "active", "completed", "failed", "delayed"),
    queue.backend.client.then(client => client.llen(queue.toKey("paused"))),
  ]);
  return { ...counts, paused };
}

/**
 * Operational endpoint for inspecting queue health and outbox counts.
 * Requires administrator privileges (user.role === "admin" or valid x-admin-key).
 * Ordinary users are rejected with HTTP 403 Forbidden.
 * Never exposes raw tokens, email bodies, passwords, or personal data.
 */
async function handleAdminQueues(
  _req: NextRequest,
  sessionUser: TokenPayload
): Promise<NextResponse> {
  const emailQueue = getEmailQueue();
  const leaderboardQueue = getLeaderboardQueue();
  const notificationQueue = getNotificationQueue();

    // Fetch BullMQ counts
    const [emailCounts, leaderboardCounts, notificationCounts] = await Promise.all([
      queueCounts(emailQueue),
      queueCounts(leaderboardQueue),
      queueCounts(notificationQueue),
    ]);

    // Fetch MongoDB Outbox counts
    const [
      emailPending,
      emailProcessing,
      emailSent,
      emailFailed,
      leaderboardPending,
      leaderboardProcessing,
      leaderboardFailed,
      notificationPending,
      notificationProcessing,
      notificationSent,
      notificationFailed,
      notificationSuppressed,
    ] = await Promise.all([
      EmailOutbox.countDocuments({ status: "pending" }),
      EmailOutbox.countDocuments({ status: "processing" }),
      EmailOutbox.countDocuments({ status: "sent" }),
      EmailOutbox.countDocuments({ status: "failed" }),
      LeaderboardOutbox.countDocuments({ status: "pending" }),
      LeaderboardOutbox.countDocuments({ status: "processing" }),
      LeaderboardOutbox.countDocuments({ status: "failed" }),
      NotificationOutbox.countDocuments({ status: "pending" }),
      NotificationOutbox.countDocuments({ status: "processing" }),
      NotificationOutbox.countDocuments({ status: "sent" }),
      NotificationOutbox.countDocuments({ status: "failed" }),
      NotificationOutbox.countDocuments({ status: "suppressed" }),
    ]);

    const activity = await Promise.all(Object.entries(activityCollections).map(async ([kind, collection]) => {
      const [open, failed] = await Promise.all([
        collection.countDocuments({ "activityEvent.due": { $exists: true }, "activityEvent.failed": { $ne: true } }),
        collection.countDocuments({ "activityEvent.due": { $exists: true }, "activityEvent.failed": true }),
      ]);
      const oldest = await collection.findOne(
        { "activityEvent.due": { $lte: new Date() }, "activityEvent.failed": { $ne: true } },
        { sort: { "activityEvent.due": 1 }, projection: { "activityEvent.due": 1 } },
      );
      return { kind, open, failed, overdueMs: oldest ? Date.now() - Number(oldest.activityEvent.due) : 0 };
    }));

    const status = {
      workerHeartbeat: await readHeartbeat(),
      redis: {
        isReady: isRedisReady(),
      },
      queues: {
        email: emailCounts,
        leaderboard: leaderboardCounts,
        notifications: notificationCounts,
      },
      outboxes: {
        activity,
        email: {
          pending: emailPending,
          processing: emailProcessing,
          sent: emailSent,
          failed: emailFailed,
        },
        leaderboard: {
          pending: leaderboardPending,
          processing: leaderboardProcessing,
          failed: leaderboardFailed,
        },
        notifications: {
          pending: notificationPending,
          processing: notificationProcessing,
          sent: notificationSent,
          failed: notificationFailed,
          suppressed: notificationSuppressed,
        },
      },
      schedulers: {
        timezone: SCHEDULER_TIMEZONE,
        registered: [
          {
            id: SCHEDULER_IDS.LEADERBOARD_WEEKLY_FINALIZATION,
            cron: SCHEDULER_CRONS.LEADERBOARD_WEEKLY_FINALIZATION,
          },
          {
            id: SCHEDULER_IDS.LEADERBOARD_OUTBOX_RECOVERY,
            cron: SCHEDULER_CRONS.LEADERBOARD_OUTBOX_RECOVERY,
          },
          {
            id: SCHEDULER_IDS.LEADERBOARD_RECONCILIATION,
            cron: SCHEDULER_CRONS.LEADERBOARD_RECONCILIATION,
          },
          {
            id: SCHEDULER_IDS.EMAIL_OUTBOX_RECOVERY,
            cron: SCHEDULER_CRONS.EMAIL_OUTBOX_RECOVERY,
          },
          {
            id: SCHEDULER_IDS.WELLNESS_CHECK,
            cron: SCHEDULER_CRONS.WELLNESS_CHECK,
          },
          {
            id: SCHEDULER_IDS.NOTIFICATION_OUTBOX_RECOVERY,
            cron: SCHEDULER_CRONS.NOTIFICATION_OUTBOX_RECOVERY,
          },
        ],
      },
      inspectedBy: sessionUser.userId,
      timestamp: new Date().toISOString(),
    };

    return NextResponse.json(
      new ApiResponse(200, "Queue and background job health retrieved successfully", status),
      { status: 200, headers: { "Cache-Control": "private, no-store" } }
    );
}

export const GET = withHandler(async (req: NextRequest, ctx: unknown) => {
  // 1. Check if administrative key is provided
  const adminKeyHeader = req.headers.get("x-admin-key");
  const configuredAdminKey = process.env.ADMIN_API_KEY;
  if (configuredAdminKey && adminKeyHeader && adminKeyHeader === configuredAdminKey) {
    return handleAdminQueues(req, {
      userId: "system-admin-key",
      email: "admin@fitpro.local",
      role: "admin",
    });
  }

  // 2. Otherwise require valid authentication and admin role
  return withAuth(async (authReq: NextRequest, _ctx: unknown, sessionUser: TokenPayload) => {
    if (!await User.exists({ _id: sessionUser.userId, role: "admin" })) {
      throw new ApiError(403, "Access denied: Administrator privileges required");
    }

    return handleAdminQueues(authReq, sessionUser);
  })(req, ctx);
});

const replaySchema = z.object({
  kind: z.enum(["leaderboard", "water", "workout", "meal"]),
  id: z.string().regex(/^[0-9a-f]{24}$/i),
}).strict();

// Require the current database role for mutations, even for a signed admin token.
export const POST = withHandler(withAuth(async (req, _ctx, actor) => {
  if (!await User.exists({ _id: actor.userId, role: "admin" })) {
    throw new ApiError(403, "Administrator privileges required");
  }
  const parsed = replaySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, "Invalid replay request");
  const { kind, id } = parsed.data;
  const _id = new Types.ObjectId(id);
  const result = kind === "leaderboard"
    ? await LeaderboardOutbox.updateOne({ _id, status: "failed" }, {
        $set: { status: "pending", attempts: 0 },
        $unset: { lastError: 1, nextAttemptAt: 1 },
      })
    : await activityCollections[kind].updateOne({ _id, "activityEvent.failed": true }, {
        $set: { "activityEvent.attempts": 0, "activityEvent.due": new Date() },
        $unset: { "activityEvent.failed": 1, "activityEvent.lease": 1 },
      });
  if (!result.modifiedCount) throw new ApiError(409, "No failed record available for replay");
  logger.info("Administrator requested outbox replay", { kind, id, actor: actor.userId });
  return NextResponse.json(new ApiResponse(202, "Scheduled for recovery", { kind, id }), { status: 202 });
}));
