import { getUserTimezone } from "@/lib/timezone";
import { sendCoachMessageSchema } from "@/validators/coach.validator";
import { validateBody } from "@/lib/api/with-validation";
import { NextRequest, NextResponse } from "next/server";
import { HEALTH_DISCLAIMER } from "@/lib/ai/gemini";
import { generateCoachChatJSON } from "@/lib/ai/coach";
import { getCoachContext, prepareCoachTurn, runCoachTurn, saveCoachReply } from "@/lib/ai/coach-session";
import { ApiResponse } from "@/lib/api/api-response";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { withAuth } from "@/lib/api/with-auth";
import { withHandler } from "@/lib/api/with-handler";
import { TokenPayload } from "@/lib/auth/jwt";

export const maxDuration = 60;

export const POST = withHandler(
  withAuth(async (req: NextRequest, _ctx: unknown, { userId }: TokenPayload) => {
    await checkRateLimit(req, {
      keyPrefix: "ai:coach",
      failClosed: true,
      limit: 15,
      windowSeconds: 60,
      identifier: userId,
      message: "AI Coach rate limit reached. Please wait a moment before sending another message.",
    });

    const input = await validateBody(req, sendCoachMessageSchema);
    const turn = await prepareCoachTurn(userId, input);
    let reply = turn.previousReply;
    if (!reply) {
      await runCoachTurn(userId, turn, async () => {
        const context = await getCoachContext(userId, input.message, getUserTimezone(req));
        reply = await generateCoachChatJSON(input.message, context, turn.history, req.signal);
        req.signal.throwIfAborted();
        await saveCoachReply(userId, turn, reply, input.clientMessageId);
      });
    }

    return NextResponse.json(new ApiResponse(200, "AI Coach responded", {
      reply,
      conversationId: turn.id,
      title: turn.title,
      disclaimer: HEALTH_DISCLAIMER,
    }));
  })
);
