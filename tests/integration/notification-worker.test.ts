import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Queue, Worker } from "bullmq";
import { notificationProcessor } from "@/workers/processors/notification.processor";
import { NOTIFICATION_JOBS } from "@/lib/queues/definitions";
import mongoose from "mongoose";
import { User } from "@/models/user";
import { WaterLog } from "@/models/waterLog";
import { MealLog } from "@/models/mealLog";
import { WorkoutLog } from "@/models/workoutLog";
import { Notification } from "@/models/notification";
import { NotificationOutbox } from "@/models/notificationOutbox";
import { NotificationPreferences } from "@/models/notificationPreferences";
import { PushSubscription } from "@/models/pushSubscription";
import { NotificationClaim } from "@/models/notificationClaim";
import { NotificationService } from "@/lib/notifications/service";
import { connectDB } from "@/lib/db";
import { closeQueueConnections } from "@/lib/queues/jobs";

describe("Smart Fitness Nudge Engine — Integration Tests", () => {
  let testUserId: mongoose.Types.ObjectId;
  const testLocalDate = "2026-10-27";

  beforeAll(async () => {
    await connectDB();

    const u = await User.create({
      fullName: "Nudge Athlete",
      email: `nudge_tester_${Date.now()}@fitpro.test`,
      password: "Password123!",
      isVerified: true,
    });
    testUserId = u._id;

    // Default test preferences
    await NotificationPreferences.create({
      user: testUserId,
      timezone: "Asia/Kolkata",
      proactiveNudgesEnabled: true,
      achievementsEnabled: true,
      channels: { inApp: true, email: false, push: false },
      quietHours: { enabled: false, start: "21:00", end: "08:00" },
    });
  });

  afterAll(async () => {
    if (testUserId) {
      await User.deleteOne({ _id: testUserId });
      await NotificationPreferences.deleteOne({ user: testUserId });
      await Notification.deleteMany({ user: testUserId });
      await NotificationOutbox.deleteMany({ user: testUserId });
      await NotificationClaim.deleteMany({ user: testUserId });
      await WaterLog.deleteMany({ user: testUserId });
      await MealLog.deleteMany({ user: testUserId });
      await WorkoutLog.deleteMany({ user: testUserId });
      await PushSubscription.deleteMany({ user: testUserId });
    }
    await closeQueueConnections();
  });

  beforeEach(async () => {
    await Notification.deleteMany({ user: testUserId });
    await NotificationOutbox.deleteMany({ user: testUserId });
    await NotificationClaim.deleteMany({ user: testUserId });
    await WaterLog.deleteMany({ user: testUserId });
    await MealLog.deleteMany({ user: testUserId });
    await WorkoutLog.deleteMany({ user: testUserId });
  });

  it("recovers a stalled job after a child process exits between the effect and acknowledgement", async () => {
    const name = "crash-" + crypto.randomUUID();
    const url = new URL(process.env.REDIS_URL!);
    const connection = { host: url.hostname, port: Number(url.port || 6379),
      db: Number(url.pathname.slice(1)), password: url.password || undefined };
    const queue = new Queue(name, { connection });
    const log = await WaterLog.collection.insertOne({
      user: testUserId, amountMl: 2600, date: new Date("2026-10-27T10:00:00Z"),
      activityEvent: { scorePending: false, date: testLocalDate, attempts: 0, due: new Date(0) },
    });
    const data = { userId: String(testUserId), eventType: "water", logId: String(log.insertedId),
      date: testLocalDate, durable: true };
    let worker: Worker | undefined;
    try {
      await queue.add(NOTIFICATION_JOBS.EVALUATE_ACTIVITY_EVENT, data);
      // Exit without returning from the processor. BullMQ must reclaim the expired lock.
      const child = `
        const { Worker } = require("bullmq");
        const mongoose = require("mongoose");
        const { NotificationService } = require("./src/lib/notifications/service.ts");
        mongoose.connect(process.env.MONGODB_URI_TEST).then(() => {
          new Worker(process.argv[1], async job => {
            await NotificationService.handleActivityEvent(job.data);
            process.exit(42);
          }, { connection: JSON.parse(process.env.TEST_QUEUE_CONNECTION), lockDuration: 1000, stalledInterval: 500 });
        });
      `;
      await expect(promisify(execFile)(process.execPath, ["--import", "tsx", "-e", child, name], {
        timeout: 20000, env: { ...process.env, TEST_QUEUE_CONNECTION: JSON.stringify(connection) },
      })).rejects.toMatchObject({ code: 42 });
      expect(await queue.getActiveCount()).toBe(1);
      expect(await Notification.countDocuments({ user: testUserId })).toBe(1);
      worker = new Worker(name, notificationProcessor, { connection, stalledInterval: 500 });
      await vi.waitFor(async () => expect(await queue.getCompletedCount()).toBe(1), { timeout: 10000 });
      await queue.add(NOTIFICATION_JOBS.EVALUATE_ACTIVITY_EVENT, data);
      await vi.waitFor(async () => expect(await queue.getCompletedCount()).toBe(2), { timeout: 5000 });
      expect(await Notification.countDocuments({ user: testUserId })).toBe(1);
      expect(await WaterLog.collection.findOne({ _id: log.insertedId })).not.toHaveProperty("activityEvent");
    } finally {
      await worker?.close();
      await queue.obliterate({ force: true });
      await queue.close();
    }
  }, 45000);

  it("reuses the same quota reservation after a transient database write failure", async () => {
    const log = await WaterLog.create({ user: testUserId, amountMl: 2600, date: new Date("2026-10-27T10:00Z") });
    const evaluate = () => NotificationService.handleActivityEvent({
      userId: String(testUserId), eventType: "water", logId: String(log._id), date: testLocalDate,
    });
    const create = vi.spyOn(Notification, "create").mockRejectedValueOnce(new Error("database timeout"));
    try {
      await expect(evaluate()).rejects.toThrow("database timeout");
    } finally {
      create.mockRestore();
    }
    expect(await evaluate()).not.toBeNull();
    expect(await Notification.countDocuments({ user: testUserId })).toBe(1);
  });

  it("evaluates water activity event and writes milestone achievement to MongoDB", async () => {
    // Default hydration target is 2500 ml. Log 2600 ml.
    const waterLog = await WaterLog.create({
      user: testUserId,
      amountMl: 2600,
      date: new Date("2026-10-27T10:00:00Z"),
    });

    const notification = await NotificationService.handleActivityEvent({
      userId: testUserId.toString(),
      eventType: "water",
      logId: waterLog._id.toString(),
      date: testLocalDate,
    });

    expect(notification).not.toBeNull();
    expect(notification?.type).toBe("hydration_goal");
    expect(notification?.title).toBe("Hydration Goal Reached!");
    expect(notification?.readAt).toBeNull();

    // Verify stored in MongoDB
    const persisted = await Notification.findOne({
      user: testUserId,
      type: "hydration_goal",
    });
    expect(persisted).not.toBeNull();
    expect(persisted?.dedupeKey).toBe(`${testUserId.toString()}:hydration_goal:${testLocalDate}`);
  });

  it("safely deduplicates repeated activity writes without error", async () => {
    const waterLog = await WaterLog.create({
      user: testUserId,
      amountMl: 3000,
      date: new Date("2026-10-27T10:00:00Z"),
    });

    const first = await NotificationService.handleActivityEvent({
      userId: testUserId.toString(),
      eventType: "water",
      logId: waterLog._id.toString(),
      date: testLocalDate,
    });
    expect(first).not.toBeNull();

    // Second write for same day should return null due to dedupeKey
    const second = await NotificationService.handleActivityEvent({
      userId: testUserId.toString(),
      eventType: "water",
      logId: waterLog._id.toString(),
      date: testLocalDate,
    });
    expect(second).toBeNull();
    expect(await NotificationClaim.countDocuments({ user: testUserId, claimType: "achievement" })).toBe(1);

    const count = await Notification.countDocuments({
      user: testUserId,
      dedupeKey: `${testUserId.toString()}:hydration_goal:${testLocalDate}`,
    });
    expect(count).toBe(1);
  });

  it("creates NotificationOutbox records and delivers them when external channels are enabled", async () => {
    // Enable push channel
    await NotificationPreferences.updateOne(
      { user: testUserId },
      { $set: { "channels.push": true } }
    );

    await PushSubscription.create({
      user: testUserId,
      endpoint: `https://fcm.googleapis.com/fcm/send/test-${Date.now()}`,
      keys: { p256dh: "test-p256dh", auth: "test-auth" },
    });

    const waterLog = await WaterLog.create({
      user: testUserId,
      amountMl: 2600,
      date: new Date("2026-10-27T10:00:00Z"),
    });

    const notification = await NotificationService.handleActivityEvent({
      userId: testUserId.toString(),
      eventType: "water",
      logId: waterLog._id.toString(),
      date: testLocalDate,
    });

    expect(notification).not.toBeNull();

    // An outbox record should have been created
    const outbox = await NotificationOutbox.findOne({
      notification: notification!._id,
      channel: "push",
    });
    expect(outbox).not.toBeNull();
    expect(outbox?.status).toBe("pending");

    // Execute delivery
    const deliverySuccess = await NotificationService.deliverOutboxRecord(outbox!._id.toString());
    expect(deliverySuccess).toBe(true);

    const updatedOutbox = await NotificationOutbox.findById(outbox!._id);
    expect(updatedOutbox?.status).toBe("sent");
  });

  it("suppresses delivery if user revoked channel permission prior to delivery", async () => {
    const notification = await Notification.create({
      user: testUserId,
      type: "custom",
      category: "general",
      title: "Test Revocation",
      body: "Testing permission revocation",
      destinationUrl: "/dashboard",
      dedupeKey: `test:revocation:${Date.now()}`,
    });

    const outbox = await NotificationOutbox.create({
      notification: notification._id,
      user: testUserId,
      channel: "email",
      status: "pending",
    });

    // Ensure email is false in preferences
    await NotificationPreferences.updateOne(
      { user: testUserId },
      { $set: { "channels.email": false } }
    );

    const delivered = await NotificationService.deliverOutboxRecord(outbox._id.toString());
    expect(delivered).toBe(true);

    const updatedOutbox = await NotificationOutbox.findById(outbox._id);
    expect(updatedOutbox?.status).toBe("suppressed");
    expect(updatedOutbox?.lastError).toContain("disabled by user");
  });

  it("recovers and re-enqueues pending outbox items via recoverPendingOutbox", async () => {
    const notification = await Notification.create({
      user: testUserId,
      type: "custom",
      category: "general",
      title: "Recovery Test",
      body: "Testing background recovery sweep",
      destinationUrl: "/dashboard",
      dedupeKey: `test:recovery:${Date.now()}`,
    });

    const outbox = await NotificationOutbox.create({
      notification: notification._id,
      user: testUserId,
      channel: "push",
      status: "pending",
      nextAttemptAt: new Date(Date.now() - 5000), // In the past
    });

    const reEnqueued = await NotificationService.recoverPendingOutbox(10);
    expect(reEnqueued).toBeGreaterThanOrEqual(1);

    await NotificationOutbox.deleteOne({ _id: outbox._id });
  });
});
