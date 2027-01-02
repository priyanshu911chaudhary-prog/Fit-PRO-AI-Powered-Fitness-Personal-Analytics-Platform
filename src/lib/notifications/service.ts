import { Notification, INotification } from "@/models/notification";
import {
  getOrCreateNotificationPreferences,
  INotificationPreferences,
} from "@/models/notificationPreferences";
import { NotificationOutbox } from "@/models/notificationOutbox";
import { PushSubscription } from "@/models/pushSubscription";
import { User } from "@/models/user";
import { WaterLog } from "@/models/waterLog";
import { MealLog } from "@/models/mealLog";
import { WorkoutLog } from "@/models/workoutLog";
import { categoryMask, dailyPrompt, deliveryChannels, weeklyPrompt } from "./engagement";
import { resolveUserTargets } from "@/lib/leaderboard/targets";
import { isQualifyingWorkout } from "@/lib/leaderboard/scoring";
import { formatInTimezone, getDayBoundsInTimezone } from "@/lib/timezone";
import {
  evaluateActivityAchievement,
  formatLocalTime,
  getLocalWeekday,
  isQuietHours,
  MAX_EXTERNAL_NOTIFICATIONS_PER_LOCAL_DAY,
  MAX_ACHIEVEMENTS_PER_LOCAL_DAY,
  MAX_PROACTIVE_CHECKINS_PER_LOCAL_DAY,
  ProposedNotification,
} from "./rules";
import { claimNotificationSlot } from "@/models/notificationClaim";
import { sendPushNotification } from "@/lib/push";
import { sendEmail, wellnessEmailTemplate } from "@/lib/email";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { enqueueNotificationDelivery } from "@/lib/queues/jobs";
import { generateUnsubscribeToken } from "./unsubscribe-token";

export class NotificationService {
  /**
   * Processes an activity event (water, meal, workout) to evaluate unlocked milestones.
   */
  static async handleActivityEvent(params: {
    userId: string;
    eventType: "water" | "meal" | "workout";
    logId?: string;
    date?: string;
  }): Promise<INotification | null> {
    const { userId, eventType } = params;
    const preferences = await getOrCreateNotificationPreferences(userId);
    const timezone = preferences.timezone || "Asia/Kolkata";

    // Resolve event date deterministically from params.date, log entity, or current time
    let targetDate: Date | string = new Date();
    if (params.date) {
      targetDate = params.date;
    } else if (params.logId) {
      if (eventType === "water") {
        const log = await WaterLog.findById(params.logId).select("date");
        if (log?.date) targetDate = log.date;
      } else if (eventType === "meal") {
        const log = await MealLog.findById(params.logId).select("consumedDate");
        if (log?.consumedDate) targetDate = log.consumedDate;
      } else if (eventType === "workout") {
        const log = await WorkoutLog.findById(params.logId).select("date");
        if (log?.date) targetDate = log.date;
      }
    }

    const localDate = typeof targetDate === "string" ? targetDate : formatInTimezone(targetDate, timezone);
    const targets = await resolveUserTargets(userId);

    // Compute verified current activity totals from MongoDB for the evaluated local day
    const { startOfDay, endOfDay } = getDayBoundsInTimezone(timezone, targetDate);

    // 1. Cumulative water
    const waterLogs = await WaterLog.find({
      user: userId,
      date: { $gte: startOfDay, $lte: endOfDay },
    }).select("amountMl date");

    const cumulativeWaterMl = waterLogs
      .filter((w) => formatInTimezone(w.date, timezone) === localDate)
      .reduce((sum, w) => sum + (Number(w.amountMl) || 0), 0);

    // 2. Cumulative protein and meal count
    const mealLogs = await MealLog.find({
      user: userId,
      consumedDate: localDate,
    }).select("totalProtein");

    const cumulativeProteinGrams = mealLogs.reduce(
      (sum, m) => sum + (Number(m.totalProtein) || 0),
      0
    );
    const todayMealCount = mealLogs.length;

    // 3. Workout qualification check
    let isQualifying = false;
    if (eventType === "workout" && params.logId) {
      const workoutLog = await WorkoutLog.findById(params.logId);
      if (workoutLog) {
        isQualifying = isQualifyingWorkout(workoutLog);
      }
    }

    const proposed = evaluateActivityAchievement({
      userId,
      localDate,
      eventType,
      targets,
      activity: {
        cumulativeWaterMl,
        cumulativeProteinGrams,
        todayMealCount,
        isQualifyingWorkout: isQualifying,
      },
      preferences: {
        achievementsEnabled: preferences.achievementsEnabled,
        categories: preferences.categories,
      },
    });

    if (!proposed) {
      return null;
    }

    // Concurrency defense: Atomically claim daily achievement quota slot
    const achievementClaim = await claimNotificationSlot({
      userId,
      localDate,
      claimType: "achievement",
      maxSlots: MAX_ACHIEVEMENTS_PER_LOCAL_DAY,
      achievementKey: proposed.dedupeKey,
    });

    if (!achievementClaim.claimed) {
      logger.info("Daily achievement quota already exhausted for user; skipping", {
        userId,
        localDate,
      });
      return null;
    }

    return this.persistAndEnqueueNotification(userId, proposed, preferences, localDate);
  }

  /**
   * Evaluates the scheduled daily check-in for a single user at their scheduled time.
   */
  static async evaluateUserCheckIn(userId: string, scheduledDate?: string): Promise<INotification | null> {
    const preferences = await getOrCreateNotificationPreferences(userId);
    const timezone = preferences.timezone || "Asia/Kolkata";
    const now = new Date();
    const localDate = formatInTimezone(now, timezone);
    const currentTime = formatLocalTime(now, timezone);

    if (scheduledDate && scheduledDate !== localDate) return null;
    // Check quiet hours
    if (isQuietHours(currentTime, preferences.quietHours)) {
      logger.info("User in quiet hours; skipping daily check-in", { userId, currentTime });
      return null;
    }

    const digest = preferences.weeklyDigest && preferences.channels.email && getLocalWeekday(now, timezone) === "monday";
    const recap = digest ? await weeklyPrompt(userId, preferences, localDate) : null;
    const proposed = recap ?? (preferences.proactiveNudgesEnabled ? await dailyPrompt(userId, preferences, now) : null);
    if (!proposed) return null;

    // Check if user already received a check-in today (concurrency defense via unique claim)
    const checkInClaim = await claimNotificationSlot({
      userId,
      localDate,
      claimType: "checkin",
      achievementKey: proposed.dedupeKey,
      maxSlots: MAX_PROACTIVE_CHECKINS_PER_LOCAL_DAY,
    });

    if (!checkInClaim.claimed) {
      logger.info("Daily check-in quota already exhausted for user; skipping", {
        userId,
        localDate,
      });
      return null;
    }

    return this.persistAndEnqueueNotification(userId, proposed, preferences, localDate);
  }

  /**
   * Persists a validated proposed notification and enqueues external channel deliveries if enabled.
   */
  private static async persistAndEnqueueNotification(
    userId: string,
    proposed: ProposedNotification,
    preferences: INotificationPreferences,
    localDate: string
  ): Promise<INotification | null> {
    const digest = proposed.type === "weekly_digest";
    const inboxVisible = !digest && preferences.channels.inApp;
    const channelsToDeliver = deliveryChannels(preferences, digest);
    if (!inboxVisible && !channelsToDeliver.length) return null;
    let notification: INotification;

    try {
      notification = await Notification.create({
        user: userId,
        inboxVisible,
        type: proposed.type,
        category: proposed.category,
        title: proposed.title,
        body: proposed.body,
        destinationUrl: proposed.destinationUrl,
        metadata: proposed.metadata,
        dedupeKey: proposed.dedupeKey,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24h expiration
      });
    } catch (err: unknown) {
      const mongoError = err as { code?: number };
      if (mongoError?.code === 11000) {
        // Resume a check-in interrupted between the notification and outbox writes.
        if (!digest && !proposed.type.endsWith("_nudge")) return null;
        const prior = await Notification.findOne({ user: userId, dedupeKey: proposed.dedupeKey });
        if (!prior) throw err;
        notification = prior;
      } else {
        throw err;
      }
    }

    if (channelsToDeliver.length === 0) {
      return notification;
    }

    // Concurrency defense: Atomically claim external delivery slot
    const externalClaim = await claimNotificationSlot({
      userId,
      localDate,
      claimType: "external_delivery",
      maxSlots: MAX_EXTERNAL_NOTIFICATIONS_PER_LOCAL_DAY,
      notificationId: notification._id.toString(),
    });

    if (!externalClaim.claimed) {
      logger.info("External notification cap reached for user today; keeping in-app only", {
        userId,
        localDate,
      });
      return notification;
    }

    for (const channel of channelsToDeliver) {
      try {
        const outbox = await NotificationOutbox.findOneAndUpdate(
          { notification: notification._id, channel },
          { $setOnInsert: { user: userId, status: "pending", nextAttemptAt: new Date() } },
          { upsert: true, returnDocument: "after" }
        );
        if (outbox.status !== "pending") continue;
        await enqueueNotificationDelivery({
          outboxId: outbox._id.toString(),
          notificationId: notification._id.toString(),
          userId,
          channel,
        });
      } catch (error) {
        logger.warn("Failed to create outbox record or enqueue delivery job", {
          notificationId: notification._id,
          channel,
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    }

    return notification;
  }

  /**
   * Executes channel delivery for a NotificationOutbox record.
   */
  static async deliverOutboxRecord(outboxId: string): Promise<boolean> {
    // nextAttemptAt doubles as the lease. A stale worker cannot save over a newer claim.
    const now = new Date();
    const lease = new Date(now.getTime() + 5 * 60_000);
    const outbox = await NotificationOutbox.findOneAndUpdate(
      { _id: outboxId, status: { $in: ["pending", "failed", "processing"] },
        nextAttemptAt: { $lte: now }, attempts: { $lt: 5 } },
      { $set: { status: "processing", nextAttemptAt: lease } },
      { returnDocument: "after" }
    );
    if (!outbox) return true;
    outbox.$where = { status: "processing", nextAttemptAt: lease };
    const notification = await Notification.findOne({ _id: outbox.notification, user: outbox.user });
    if (!notification) {
      outbox.status = "suppressed";
      outbox.lastError = "Notification document not found";
      await outbox.save();
      return false;
    }

    const user = await User.findById(outbox.user);
    if (!user) {
      outbox.status = "suppressed";
      outbox.lastError = "User not found";
      await outbox.save();
      return false;
    }

    const preferences = await getOrCreateNotificationPreferences(outbox.user);
    const digest = notification.type === "weekly_digest";
    const nudge = notification.type.endsWith("_nudge");
    const today = formatInTimezone(now, preferences.timezone);
    // Verify category hasn't been disabled
    const categoryKey = notification.category as "hydration" | "workout" | "nutrition";
    if (categoryKey && preferences.categories && preferences.categories[categoryKey] === false) {
      outbox.status = "suppressed";
      outbox.lastError = `Category ${notification.category} was disabled by user`;
      await outbox.save();
      return true;
    }

    // Verify proactive nudges haven't been disabled for nudges
    if (notification.type.includes("nudge") && !preferences.proactiveNudgesEnabled) {
      outbox.status = "suppressed";
      outbox.lastError = "Proactive nudges were disabled by user";
      await outbox.save();
      return true;
    }

    const inactive = notification.dismissedAt || notification.clickedAt ||
      (notification.expiresAt && notification.expiresAt <= now) ||
      !deliveryChannels(preferences, digest).includes(outbox.channel) ||
      (digest && (!preferences.weeklyDigest || !user.isVerified ||
        notification.metadata?.categoryMask !== categoryMask(preferences))) ||
      ((digest || nudge) && notification.metadata?.localDate !== today) ||
      (!digest && !nudge && notification.type !== "custom" && !preferences.achievementsEnabled);
    if (inactive) {
      outbox.status = "suppressed";
      outbox.lastError = "Channel disabled by user or notification no longer relevant";
      await outbox.save();
      return true;
    }

    // Check quiet hours at delivery time
    const localTime = formatLocalTime(new Date(), preferences.timezone);
    if (isQuietHours(localTime, preferences.quietHours) || (notification.snoozedUntil && notification.snoozedUntil > now)) {
      outbox.status = "pending";
      outbox.nextAttemptAt = new Date(Date.now() + 15 * 60 * 1000); // Check again in 15m
      await outbox.save();
      return false;
    }

    outbox.attempts += 1;
    try {
      if (nudge) {
        const fresh = await dailyPrompt(String(outbox.user), preferences, now, notification.category);
        if (!fresh || fresh.type !== notification.type) {
          outbox.status = "suppressed";
          outbox.lastError = "Reminder no longer applies";
          await outbox.save();
          return true;
        }
        notification.body = fresh.body;
      }
      if (outbox.channel === "push") {
        const subscriptions = await PushSubscription.find({ user: outbox.user });
        if (subscriptions.length === 0) {
          outbox.status = "suppressed";
          outbox.lastError = "No active Web Push subscriptions found";
          await outbox.save();
          return true;
        }

        for (const sub of subscriptions) {
          await sendPushNotification(sub, {
            title: notification.title,
            body: notification.body,
            url: notification.destinationUrl,
            tag: `fitpro-${notification.category}`,
          });
        }
      } else if (outbox.channel === "email") {
        const env = getEnv();
        const actionUrl = `${env.APP_URL}${notification.destinationUrl}`;
        const preferencesUrl = `${env.APP_URL}/profile#notifications`;
        const unsubscribeToken = await generateUnsubscribeToken(outbox.user.toString());
        const unsubscribeUrl = `${env.APP_URL}/api/notifications/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;

        const mailContent = wellnessEmailTemplate(
          user.fullName || "Athlete",
          notification.title,
          notification.body,
          actionUrl,
          preferencesUrl,
          unsubscribeUrl
        );

        const receipt = await sendEmail({
          email: user.email,
          subject: `Fit-PRO: ${notification.title}`,
          mailgenContent: mailContent,
        });
        outbox.providerMessageId = receipt.messageId;
      }

      outbox.status = "sent";
      outbox.lastError = undefined;
      await outbox.save();
      return true;
    } catch (err) {
      const errorMsg = "Notification provider or delivery error";
      outbox.status = "failed";
      outbox.lastError = errorMsg;
      outbox.nextAttemptAt = new Date(Date.now() + Math.min(outbox.attempts * 60 * 1000, 30 * 60 * 1000));
      await outbox.save();
      throw err;
    }
  }

  /**
   * Periodic recovery task that finds pending/retryable NotificationOutbox entries.
   */
  static async recoverPendingOutbox(batchSize = 25): Promise<number> {
    const pendingRecords = await NotificationOutbox.find({
      status: { $in: ["pending", "failed", "processing"] },
      attempts: { $lt: 5 },
      nextAttemptAt: { $lte: new Date() },
    })
      .sort({ nextAttemptAt: 1 })
      .limit(batchSize);

    let reEnqueued = 0;
    for (const record of pendingRecords) {
      try {
        await enqueueNotificationDelivery({
          outboxId: record._id.toString(),
          notificationId: record.notification.toString(),
          userId: record.user.toString(),
          channel: record.channel,
        });
        reEnqueued += 1;
      } catch (err) {
        logger.error("Failed to re-enqueue outbox record during recovery sweep", {
          outboxId: record._id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return reEnqueued;
  }
}
