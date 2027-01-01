import { Types } from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { ApiError } from "@/lib/api/api-error";
import { ApiResponse } from "@/lib/api/api-response";
import { withAuth } from "@/lib/api/with-auth";
import { withHandler } from "@/lib/api/with-handler";
import { validateBody } from "@/lib/api/with-validation";
import { TokenPayload } from "@/lib/auth/jwt";
import { CoachConversation } from "@/models/coachConversation";
import { conversationPage, updateConversationSchema } from "@/validators/coach.validator";

export const GET = withHandler(
  withAuth(
    async (
      req: NextRequest,
      context: { params: Promise<{ id: string }> },
      sessionUser: TokenPayload
    ) => {
      const { id } = await context.params;

      const params = req.nextUrl.searchParams;
      if (params.has("latest")) {
        const limit = Number(params.get("latest"));
        if (!Number.isInteger(limit) || limit < 1 || limit > 100 || params.has("limit") || params.has("offset")) {
          throw new ApiError(400,"Invalid latest message count.");
        }
        if (!/^[a-f0-9]{24}$/i.test(id)) throw new ApiError(400,"Invalid conversation ID.");
        // Obtain the newest slice and its starting position in one document read.
        const [conversation] = await CoachConversation.aggregate([
          { $match:{_id:new Types.ObjectId(id),user:new Types.ObjectId(sessionUser.userId)} },
          { $project:{
            title:1,createdAt:1,updatedAt:1,
            messages:{$slice:[{$ifNull:["$messages",[]]},-limit]},
            offset:{$max:[0,{$subtract:[{$size:{$ifNull:["$messages",[]]}},limit]}]},
          } },
        ]);
        if (!conversation) throw new ApiError(404,"Conversation not found or unauthorized");
        return NextResponse.json(new ApiResponse(200,"Conversation retrieved successfully",{conversation}),{
          headers:{"Cache-Control":"private, no-store"},
        });
      }
      const page = conversationPage(params);
      const query = CoachConversation.findOne({
        _id: id,
        user: sessionUser.userId,
      });
      if (page) query.slice("messages", [page.offset, page.limit]);
      const conversation = await query.lean();

      if (!conversation) {
        throw new ApiError(404, "Conversation not found or unauthorized");
      }

      return NextResponse.json(
        new ApiResponse(200, "Conversation retrieved successfully", {
          conversation: {
            _id: conversation._id.toString(),
            title: conversation.title,
            messages: conversation.messages || [],
            createdAt: conversation.createdAt,
            updatedAt: conversation.updatedAt,
          },
        }),
        { status: 200, headers: { "Cache-Control": "private, no-store" } }
      );
    }
  )
);

export const DELETE = withHandler(
  withAuth(
    async (
      _req: NextRequest,
      context: { params: Promise<{ id: string }> },
      sessionUser: TokenPayload
    ) => {
      const { id } = await context.params;

      const deleted = await CoachConversation.findOneAndDelete({
        _id: id,
        user: sessionUser.userId,
      });

      if (!deleted) {
        throw new ApiError(404, "Conversation not found or unauthorized");
      }

      return NextResponse.json(
        new ApiResponse(200, "Conversation deleted successfully", {
          deletedId: id,
        }),
        { status: 200 }
      );
    }
  )
);

export const PATCH = withHandler(
  withAuth(
    async (
      req: NextRequest,
      context: { params: Promise<{ id: string }> },
      sessionUser: TokenPayload
    ) => {
      const { id } = await context.params;
      const body = await validateBody(req, updateConversationSchema);

      const conversation = await CoachConversation.findOneAndUpdate(
        {
          _id: id,
          user: sessionUser.userId,
        },
        {
          $set: { title: body.title },
        },
        { returnDocument: "after" }
      ).lean();

      if (!conversation) {
        throw new ApiError(404, "Conversation not found or unauthorized");
      }

      return NextResponse.json(
        new ApiResponse(200, "Conversation updated successfully", {
          conversation: {
            _id: conversation._id.toString(),
            title: conversation.title,
            createdAt: conversation.createdAt,
            updatedAt: conversation.updatedAt,
          },
        }),
        { status: 200 }
      );
    }
  )
);
