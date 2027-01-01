
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiResponse } from "@/lib/api/api-response";
import { withAuth } from "@/lib/api/with-auth";
import { withHandler } from "@/lib/api/with-handler";
import { validateBody, validateQuery } from "@/lib/api/with-validation";
import { getUserTimezone } from "@/lib/timezone";
import { getWaterLogsForDay } from "@/lib/water-today";
import { TokenPayload } from "@/lib/auth/jwt";
import { WaterLog } from "@/models/waterLog";
import { logWaterSchema } from "@/validators/water.validator";
import { pendingActivity, publishActivity } from "@/lib/queues/activity";

export const POST = withHandler(
  withAuth(async (req: NextRequest, _ctx: unknown, sessionUser: TokenPayload) => {
    const body = await validateBody(req, logWaterSchema);
    const userId = sessionUser.userId;

    const date = body.date || new Date();
    const zone = req.headers.get("x-timezone")?.trim() || "Asia/Kolkata";
    const { formatInTimezone } = await import("@/lib/timezone");
    const event = pendingActivity(formatInTimezone(date, zone));
    const waterLog = await WaterLog.create({
      activityEvent: event,
      user: userId,
      amountMl: body.amountMl,
      date,
    });

    await publishActivity("water", userId, waterLog._id, event);
    waterLog.activityEvent = undefined;

    return NextResponse.json(
      new ApiResponse(201, "Water intake logged successfully", waterLog),
      { status: 201 }
    );
  })
);

export const GET = withHandler(
  withAuth(async (req: NextRequest, _ctx: unknown, sessionUser: TokenPayload) => {
    const { date } = await validateQuery(req, z.object({ date: z.iso.date().optional() }));
    const { userId } = sessionUser;
    const logs = date
      ? (await getWaterLogsForDay(userId, getUserTimezone(req), date)).logs
      : await WaterLog.find({ user: userId }).sort({ date: -1 }).limit(50);

    return NextResponse.json(
      new ApiResponse(200, "Water logs retrieved successfully", logs),
      { status: 200 }
    );
  })
);
