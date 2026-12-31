import { test, expect } from "vitest";
import { writeFileSync } from "node:fs";
import { Types } from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { CoachConversation } from "@/models/coachConversation";
import { User } from "@/models/user";
import { signAccessToken } from "@/lib/auth/jwt";
import { GET } from "@/app/api/coach/conversations/route";
import { prepareCoachTurn } from "@/lib/ai/coach-session";

test("read conversation summaries and prepare a turn in long threads", async () => {
  await connectDB();
  const user = new Types.ObjectId();
  const email = user + "@example.invalid";
  const rows = [];
  try {
    await User.create({ _id: user, email, fullName: "Test athlete", password: crypto.randomUUID(), isVerified: true });
    const token = await signAccessToken({ userId: String(user), email });
    for (let trial = 1; trial <= 3; trial++) {
      const threads = await CoachConversation.insertMany(Array.from({length: 12}, () => ({
        user, messages: Array.from({length: 200}, () => ({role: "user", content: "a".repeat(512)})),
      })));
      for (const [i, thread] of threads.entries()) {
        const request = new NextRequest("http://localhost:3000/api/coach/conversations", {headers: {authorization: "Bearer " + token}});
        const start = performance.now();
        const result = await (await GET(request, {})).json();
        const listMs = performance.now() - start;
        expect(result.data.conversations).toHaveLength(12);
        expect(result.data.conversations.reduce((sum: number, c: {messageCount:number}) => sum+c.messageCount,0)).toBe(2400+i);
        const begin = performance.now();
        const turn = await prepareCoachTurn(String(user), {conversationId: thread.id, message: "hello", clientMessageId: String(i)});
        const prepareMs = performance.now() - begin;
        expect(turn.history).toHaveLength(10);
        if (i >= 2) rows.push({trial, listMs, prepareMs});
      }
      await CoachConversation.deleteMany({user});
    }
    writeFileSync("coverage/threads.json",JSON.stringify(rows));
  } finally {
    await CoachConversation.deleteMany({user});
    await User.deleteOne({_id:user});
  }
}, 60000);
