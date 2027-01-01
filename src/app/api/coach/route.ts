import { getUserTimezone } from "@/lib/timezone";
import { sendCoachMessageSchema } from "@/validators/coach.validator";
import { validateBody } from "@/lib/api/with-validation";
import { NextRequest } from "next/server";
import { HEALTH_DISCLAIMER } from "@/lib/ai/gemini";
import { streamCoachChat } from "@/lib/ai/coach";
import { getCoachContext, prepareCoachTurn, runCoachTurn, saveCoachReply } from "@/lib/ai/coach-session";
import { ApiError } from "@/lib/api/api-error";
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
    const cancellation = new AbortController();
    const signal = AbortSignal.any([req.signal, cancellation.signal]);
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (event: object | "[DONE]") => {
          if (!signal.aborted) {
            const payload = event === "[DONE]" ? event : JSON.stringify(event);
            controller.enqueue(encoder.encode("data: " + payload + "\n\n"));
          }
        };
        try {
          if (turn.previousReply) {
            send({ chunk: turn.previousReply });
          } else {
            await runCoachTurn(userId, turn, async () => {
              let answer = "";
              const context = await getCoachContext(userId, input.message, getUserTimezone(req));
              for await (const chunk of streamCoachChat(input.message, context, turn.history, signal)) {
                answer += chunk;
                send({ chunk });
              }
              signal.throwIfAborted();
              await saveCoachReply(userId, turn, answer.trim(), input.clientMessageId);
            });
          }
          send({ done: true, conversationId: turn.id, title: turn.title });
          send("[DONE]");
        } catch (error) {
          send({ error: error instanceof ApiError ? error.message : "The AI service is temporarily unavailable. Please try again." });
        } finally {
          if (!cancellation.signal.aborted) controller.close();
        }
      },
      cancel() {
        cancellation.abort();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
        "X-Health-Disclaimer": encodeURIComponent(HEALTH_DISCLAIMER),
        "X-Conversation-Id": turn.id,
      },
    });
  })
);
