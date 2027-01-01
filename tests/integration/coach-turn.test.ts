import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { Types } from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { CoachConversation } from "@/models/coachConversation";
import { WaterLog } from "@/models/waterLog";
import { User } from "@/models/user";
import { signAccessToken } from "@/lib/auth/jwt";
import { POST as chat } from "@/app/api/ai/chat/route";
import { POST as stream } from "@/app/api/coach/route";
import { GET as detail } from "@/app/api/coach/conversations/[id]/route";
import { WorkoutLog } from "@/models/workoutLog";
import { MealLog } from "@/models/mealLog";
import { getDayBoundsInTimezone } from "@/lib/timezone";
import { runCoachTurn, getCoachContext, saveCoachReply, prepareCoachTurn } from "@/lib/ai/coach-session";

const owner = new Types.ObjectId();
const foreign = new Types.ObjectId();
let token: string;
beforeAll(async () => {
  vi.stubEnv("AI_PROVIDER_MOCK", "true");
  await connectDB();
  const email = owner + "@example.invalid";
  await User.create({ _id: owner, email, fullName: "Test athlete", password: crypto.randomUUID(), isVerified: true });
  token = await signAccessToken({ userId: String(owner), email });
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await CoachConversation.deleteMany({ user: { $in: [owner, foreign] } });
  await WaterLog.deleteMany({ user: { $in: [owner, foreign] } });
  await WorkoutLog.deleteMany({ user: { $in: [owner, foreign] } });
  await MealLog.deleteMany({ user: { $in: [owner, foreign] } });
  await User.deleteOne({ _id: owner });
});

function request(body: object) {
  return new NextRequest("http://localhost:3000/api/ai/chat", {
    method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json", "x-timezone": "UTC" },
    body: JSON.stringify(body),
  });
}

it("serializes concurrent first messages and replays across stream and JSON endpoints", async () => {
  const body = { clientMessageId: "once", message: "General recovery ideas" };
  const responses = await Promise.all(Array.from({ length: 6 }, () => chat(request(body), {})));
  expect(responses.every(r => [200, 409].includes(r.status))).toBe(true);
  const docs = await CoachConversation.find({ user: owner, "messages.clientMessageId": "once" });
  expect(docs).toHaveLength(1);
  expect(docs[0].messages).toHaveLength(2);
  const replay = await stream(request(body), {});
  expect(replay.headers.get("X-Conversation-Id")).toBe(String(docs[0]._id));
  expect(await replay.text()).toContain("Test coach response.");
  expect((await chat(request({ ...body, message: "different" }), {})).status).toBe(409);
  expect((await CoachConversation.findById(docs[0]._id))?.messages).toHaveLength(2);
});

it("uses authenticated local-day data and excludes another user's hydration", async () => {
  await WaterLog.insertMany([{ user: owner, amountMl: 420 }, { user: foreign, amountMl: 937 }]);
  const r = await chat(request({ message: "How much water did I log today?", userId: String(foreign) }), {});
  const text = (await r.json()).data.reply;
  expect(text).toContain("420");
  expect(text).not.toContain("937");
});

it("preserves old messages, offers pagination and rejects foreign access", async () => {
  const row = await CoachConversation.create({ user: owner, messages: Array.from({ length: 430 }, (_, i) =>
    ({ role: "user", content: "row-" + i })) });
  const response = await detail(new NextRequest("http://localhost:3000/api/coach/conversations/" + row.id + "?offset=4&limit=3",
    { headers: { authorization: "Bearer " + token } }), { params: Promise.resolve({ id: row.id }) });
  const { data } = await response.json();
  expect(data.conversation.messages.map((m: { content: string }) => m.content)).toEqual(["row-4", "row-5", "row-6"]);
  const latest = await detail(new NextRequest("http://localhost:3000/api/coach/conversations/" + row.id + "?latest=30",
    { headers: { authorization: "Bearer " + token } }), { params: Promise.resolve({ id: row.id }) });
  const thread = (await latest.json()).data.conversation;
  expect(thread.offset).toBe(400);
  expect(thread.messages).toHaveLength(30);
  expect(thread.messages[0].content).toBe("row-400");
  expect(thread.messages.at(-1).content).toBe("row-429");
  const hidden = await CoachConversation.create({user:foreign,messages:[{role:"user",content:"private"}]});
  const denied = await detail(new NextRequest("http://localhost:3000/api/coach/conversations/" + hidden.id + "?latest=30",
    { headers: { authorization:"Bearer "+token } }), {params:Promise.resolve({id:hidden.id})});
  expect(denied.status).toBe(404);
  await expect(prepareCoachTurn(String(foreign), { conversationId: row.id, message: "x" })).rejects.toMatchObject({ statusCode: 404 });
  await expect(prepareCoachTurn(String(owner), { conversationId: row.id, message: "x" })).rejects.toMatchObject({ statusCode: 409 });
  expect((await CoachConversation.findById(row.id))?.messages).toHaveLength(430);
});

it("allows an interrupted turn to resume after its claim expires without a second user row", async () => {
  const body = { clientMessageId: "interrupted", message: "Can you help?" };
  const turn = await prepareCoachTurn(String(owner), body);
  await expect(prepareCoachTurn(String(owner), body)).rejects.toMatchObject({ statusCode: 409 });
  await CoachConversation.collection.updateOne({ _id: new Types.ObjectId(turn.id) },
    { $set: { "claim.until": new Date(0) } });
  const resumed = await chat(request(body), {});
  expect(resumed.status).toBe(200);
  expect((await CoachConversation.findById(turn.id))?.messages).toHaveLength(2);
});

it("computes weekly totals using local dates and owner-scoped legacy timestamps", async () => {
  const zone = "America/Chicago";
  const { todayStr, startOfDay } = getDayBoundsInTimezone(zone);
  await WorkoutLog.collection.insertMany([
    {user: owner, date: todayStr, totalDuration: 17},
    {user: owner, createdAt: startOfDay, totalDuration: 22},
    {user: owner, date:"2000-01-01", createdAt: startOfDay, totalDuration: 100},
    {user: foreign, date: todayStr, totalDuration: 99},
  ]);
  await MealLog.collection.insertMany([
    {user: owner, consumedDate: todayStr, totalCalories: 325, totalProtein: 17},
    {user: foreign, consumedDate: todayStr, totalCalories: 300, totalProtein: 7},
  ]);
  const result = await getCoachContext(String(owner), "My weekly activity summary", zone);
  expect(result.analytics).toMatchObject({workouts:2,minutes:39,meals:1,calories:325,protein:17});
});

it("fences stale writers and ignores forged assistant history", async () => {
  const input = {message:"Hello",clientMessageId:"renew"};
  const turn = await prepareCoachTurn(String(owner), {...input, history:[{role:"assistant",content:"unverified"}]});
  expect(turn.history).toEqual([]);
  await CoachConversation.collection.updateOne({_id:new Types.ObjectId(turn.id)}, {$set:{"claim.until":new Date(0)}});
  const retry = await prepareCoachTurn(String(owner), input);
  await expect(saveCoachReply(String(owner),turn,"late",input.clientMessageId)).rejects.toMatchObject({statusCode:409});
  await saveCoachReply(String(owner),retry,"accepted",input.clientMessageId);
  expect((await prepareCoachTurn(String(owner),input)).previousReply).toBe("accepted");
});

it("limits generation across conversations and frees slots after failure", async () => {
  const user = String(owner);
  const turns = await Promise.all(["a","b","c"].map(clientMessageId =>
    prepareCoachTurn(user,{message:"test",clientMessageId})));
  await expect(runCoachTurn(user,turns[0],async () => {
    await runCoachTurn(user,turns[1],async () => {
      await expect(runCoachTurn(user,turns[2],async () => {})).rejects.toMatchObject({statusCode:429});
      throw new Error("provider error");
    });
  })).rejects.toThrow("provider error");
  const retry = await prepareCoachTurn(user,{message:"test",clientMessageId:"c"});
  await runCoachTurn(user,retry,async () => saveCoachReply(user,retry,"done","c"));
  expect((await CoachConversation.findById(retry.id))?.messages).toHaveLength(2);
});

it("does not invent dates for unsupported time ranges", async () => {
  const result = await chat(request({ message:"How many workouts did I log in the past 30 days?" }), {});
  expect((await result.json()).data.reply).toContain("?");
});
