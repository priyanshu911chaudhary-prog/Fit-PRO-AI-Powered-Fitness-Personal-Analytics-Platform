import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError } from "@/lib/api/api-error";
import { ApiResponse } from "@/lib/api/api-response";
import { withAuth } from "@/lib/api/with-auth";
import { withHandler } from "@/lib/api/with-handler";
import { validateBody } from "@/lib/api/with-validation";
import { User } from "@/models/user";

export const GET = withHandler(
  withAuth(async (_req, _context, actor) => {
    const user = await User.findById(actor.userId).select("+sessions").lean();
    const sessions = (user?.sessions ?? [])
      .filter((s) => s.exp * 1000 > Date.now())
      .map((s) => ({
        id: s.sid,
        current: s.sid === actor.sid,
        issuedAt: s.iat * 1000,
        expiresAt: s.exp * 1000,
      }));
    return NextResponse.json(
      new ApiResponse(200, "Active sessions", { sessions }),
    );
  }),
);

const target = z.strictObject({ id: z.uuid() });

export const DELETE = withHandler(
  withAuth(async (req, _context, actor) => {
    const { id } = await validateBody(req, target);
    if (id === actor.sid)
      throw new ApiError(400, "Use sign out for this browser");
    const result = await User.updateOne(
      { _id: actor.userId, "sessions.sid": id },
      { $pull: { sessions: { sid: id } } },
    );
    if (!result.modifiedCount) throw new ApiError(404, "Session not found");
    return NextResponse.json(new ApiResponse(200, "Session signed out", {}));
  }),
);
