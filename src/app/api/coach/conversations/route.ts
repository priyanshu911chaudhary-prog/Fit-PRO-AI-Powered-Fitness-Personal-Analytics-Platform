import { Types } from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { ApiResponse } from "@/lib/api/api-response";
import { withAuth } from "@/lib/api/with-auth";
import { withHandler } from "@/lib/api/with-handler";
import { validateBody } from "@/lib/api/with-validation";
import { TokenPayload } from "@/lib/auth/jwt";
import { CoachConversation } from "@/models/coachConversation";
import { conversationPage, createConversationSchema } from "@/validators/coach.validator";

export const GET = withHandler(
  withAuth(async (req: NextRequest, _ctx: unknown, sessionUser: TokenPayload) => {
    const userId = sessionUser.userId;

    const page = conversationPage(req.nextUrl.searchParams);
    const conversations = await CoachConversation.aggregate([
      { $match:{user:new Types.ObjectId(userId)} },
      { $sort:{updatedAt:-1, _id:-1} },
      ...(page ? [{ $skip:page.offset },{ $limit:page.limit }] : []),
      { $project:{
        title:1, createdAt:1, updatedAt:1,
        messageCount:{$size:{$ifNull:["$messages",[]]}},
        last:{$arrayElemAt:["$messages",-1]},
      } },
    ]);
    const summaryList = conversations.map(({ last, ...summary }) => ({
      ...summary, title:summary.title || "New Chat",
      lastMessage:last ? {
        role:last.role, createdAt:last.createdAt,
        content:last.content.length > 100 ? last.content.slice(0,100) + "..." : last.content,
      } : null,
    }));

    return NextResponse.json(
      new ApiResponse(200, "Conversations retrieved successfully", {
        conversations: summaryList,
      }),
      { status: 200, headers: { "Cache-Control": "private, no-store" } }
    );
  })
);

export const POST = withHandler(
  withAuth(async (req: NextRequest, _ctx: unknown, sessionUser: TokenPayload) => {
    const userId = sessionUser.userId;
    const body = await validateBody(req, createConversationSchema).catch(() => ({}));

    const title = (body as { title?: string }).title?.trim() || "New Chat";
    const initialMessage = (body as { initialMessage?: string }).initialMessage?.trim();

    const messages = initialMessage
      ? [
          {
            role: "user" as const,
            content: initialMessage,
            createdAt: new Date(),
          },
        ]
      : [];

    const conversation = await CoachConversation.create({
      user: userId,
      title,
      messages,
    });

    return NextResponse.json(
      new ApiResponse(201, "Conversation created successfully", {
        conversation: {
          _id: conversation._id.toString(),
          title: conversation.title,
          messages: conversation.messages,
          createdAt: conversation.createdAt,
          updatedAt: conversation.updatedAt,
        },
      }),
      { status: 201 }
    );
  })
);
