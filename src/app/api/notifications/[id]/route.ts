import { NextRequest, NextResponse } from "next/server";
import { ApiError } from "@/lib/api/api-error";
import { ApiResponse } from "@/lib/api/api-response";
import { withAuth } from "@/lib/api/with-auth";
import { withHandler } from "@/lib/api/with-handler";
import { TokenPayload } from "@/lib/auth/jwt";
import { inboxFilter } from "@/lib/notifications/inbox";
import { z } from "zod";
import { Notification } from "@/models/notification";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export const PATCH = withHandler<RouteParams>(
  withAuth(async (req: NextRequest, context: RouteParams, sessionUser: TokenPayload) => {
    const { id } = await context.params;

    if (!/^[a-f\d]{24}$/i.test(id)) throw new ApiError(404, "Notification not found");
    const raw = await req.text();
    let payload: unknown;
    try {
      payload = raw ? JSON.parse(raw) : {};
    } catch {
      throw new ApiError(400, "Invalid notification action");
    }
    const parsed = z.object({
      clicked: z.boolean().optional(),
      action: z.enum(["snooze", "dismiss"]).optional(),
    }).safeParse(payload);
    if (!parsed.success) throw new ApiError(400, "Invalid notification action");
    const { clicked, action } = parsed.data;
    const now = new Date();
    const fields = action === "snooze"
      ? { snoozedUntil: new Date(now.getTime() + 30 * 60_000), readAt: null }
      : { readAt: { $ifNull: ["$readAt", now] },
          ...(action === "dismiss" ? { dismissedAt: now } : {}),
          ...(clicked ? { clickedAt: { $ifNull: ["$clickedAt", now] } } : {}) };
    const notification = await Notification.findOneAndUpdate(
      { _id: id, ...await inboxFilter(sessionUser.userId) },
      [{ $set: fields }], { returnDocument: "after", updatePipeline: true }
    );

    if (!notification) {
      throw new ApiError(404, "Notification not found or access denied");
    }


    return NextResponse.json(
      new ApiResponse(200, "Notification updated successfully", notification),
      { status: 200 }
    );
  })
);
