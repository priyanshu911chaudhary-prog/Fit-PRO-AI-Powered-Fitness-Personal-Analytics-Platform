import { getRedisClient } from "@/lib/redis/client";
import { createHash, randomUUID } from "node:crypto";
import { Types } from "mongoose";
import { getDayBoundsInTimezone } from "@/lib/timezone";
import { WaterLog } from "@/models/waterLog";
import { classifyCoach, refusal } from "./coach-policy";
import { ApiError } from "@/lib/api/api-error";
import { CoachConversation } from "@/models/coachConversation";
import { MealLog } from "@/models/mealLog";
import { Profile } from "@/models/profile";
import { WorkoutLog } from "@/models/workoutLog";
import type { SendCoachMessageInput } from "@/validators/coach.validator";
import type { AICoachContext } from "./gemini";

export async function prepareCoachTurn(user: string, input: SendCoachMessageInput) {
  const { message, clientMessageId, conversationId } = input;
  const title = message.length > 40 ? `${message.slice(0, 37)}...` : message;
  const record = { role: "user" as const, content: message, clientMessageId, createdAt: new Date() };
  const claim = { token: randomUUID(), until: new Date(Date.now() + 90000) };
  // A first send may be retried before the browser receives a conversation ID.
  const id = conversationId ?? (clientMessageId
    ? createHash("sha256").update(JSON.stringify([user, clientMessageId])).digest("hex").slice(0,24)
    : String(new Types.ObjectId()));
  const identity = { _id:id, user };
  const available = { ...identity, $or: [{ claim:null }, { "claim.until": { $lte:new Date() } }] };
  const options = { returnDocument:"after" as const, projection:{ title:1, messages:{ $slice:-11 } } };
  const token = claim.token;
  let conversation;
  if (!conversationId) {
    try {
      await CoachConversation.create({ ...identity, title, claim, messages:[record] });
      return { id, title, token, history:[], previousReply:undefined };
    } catch (error) {
      if ((error as { code?:number }).code !== 11000 || !clientMessageId) throw error;
    }
  } else {
    conversation = await CoachConversation.findOneAndUpdate({
      ...available, "messages.398":{ $exists:false },
      ...(clientMessageId ? { "messages.clientMessageId": { $ne:clientMessageId } } : {}),
    }, { $push:{ messages:record }, $set:{claim} }, options).lean();
  }
  if (!conversation) {
    const existing = await CoachConversation.findOne(identity, {
      title:1, ...(clientMessageId ? {messages:{$elemMatch:{clientMessageId}}} : {}),
    }).lean();
    if (!existing) throw new ApiError(404,"Conversation not found.");
    if (!clientMessageId || !existing.messages?.length) {
      throw new ApiError(409,"Chat busy or full. Retry shortly or start a new chat.");
    }
    if (existing.messages[0].content !== message) throw new ApiError(409,"This message ID was already used.");
    const reply = await CoachConversation.findOne({
      ...identity, "messages.replyToClientMessageId":clientMessageId,
    }, {messages:{$elemMatch:{replyToClientMessageId:clientMessageId}}}).lean();
    if (reply) return {id,title:existing.title,token,history:[],previousReply:reply.messages[0].content};
    // Only the outstanding tail can be resumed. Never append a late answer to a newer turn.
    conversation = await CoachConversation.findOneAndUpdate({
      ...available, "messages.399":{$exists:false},
      $expr:{$eq:[{$getField:{field:"clientMessageId", input:{$arrayElemAt:["$messages",-1]}}},{$literal:clientMessageId}]},
    }, {$set:{claim}}, options).lean();
    if (!conversation) throw new ApiError(409,"This turn is busy or has been superseded.");
  }
  if (!conversation.title || conversation.title === "New Chat") {
    await CoachConversation.updateOne({ ...identity, title:conversation.title }, { $set:{title} });
    conversation.title = title;
  }
  const history = conversation.messages.slice(-11,-1).map(({role,content}) => ({role,content}));
  return {id,title:conversation.title,history,token,previousReply:undefined};
}

async function totals(owner: string, kind: string, period: string, zone: string) {
  const user = new Types.ObjectId(owner);
  const today = getDayBoundsInTimezone(zone).todayStr;
  const shift = (days: number) => new Date(Date.parse(today) - days * 86400000).toISOString().slice(0,10);
  const end = period === "yesterday" ? shift(1) : today;
  const start = period === "last seven days" ? shift(6) : end;
  const dates = { $gte: start, $lte: end };
  const timestamps = {
    $gte: getDayBoundsInTimezone(zone, start).startOfDay,
    $lte: getDayBoundsInTimezone(zone, end).endOfDay,
  };
  const match = (field: string) => ({ user, $or: [
    { [field]: dates }, { [field]: null, createdAt: timestamps },
  ] });
  const include = (name: string) => kind === "weekly" || kind === name;
  const [[workout], [meal], [water]] = await Promise.all([
    include("training") ? WorkoutLog.aggregate([
      { $match: match("date") },
      { $group: { _id:null, workouts:{$sum:1}, minutes:{$sum:"$totalDuration"} } },
    ]).option({maxTimeMS:3000}) : [],
    include("nutrition") ? MealLog.aggregate([
      { $match: match("consumedDate") },
      { $group: { _id:null, meals:{$sum:1}, calories:{$sum:"$totalCalories"}, protein:{$sum:"$totalProtein"} } },
    ]).option({maxTimeMS:3000}) : [],
    include("hydration") ? WaterLog.aggregate([
      { $match: {user, date:timestamps} },
      { $group: { _id:null, drinks:{$sum:1}, ml:{$sum:"$amountMl"} } },
    ]).option({maxTimeMS:3000}) : [],
  ]);
  return {
    workouts: workout?.workouts ?? 0, minutes: workout?.minutes ?? 0,
    meals: meal?.meals ?? 0, calories: meal?.calories ?? 0, protein: meal?.protein ?? 0,
    drinks: water?.drinks ?? 0, ml: water?.ml ?? 0,
  };
}

export async function getCoachContext(user: string, message: string, zone: string): Promise<AICoachContext> {
  const route = classifyCoach(message);
  if (route.direct) return {};
  if (route.kind && route.period) return { analytics: await totals(user, route.kind, route.period, zone) };
  const safeTitle = (title: string) => refusal(title) ? "Journal entry" : title.slice(0,100);
  const [profile, workouts, meals] = await Promise.all([
    Profile.findOne({ user }).select("fitnessGoal dietaryPreference activityLevel experienceLevel equipmentAvailable").lean(),
    WorkoutLog.find({ user }).select("title totalDuration").sort({ createdAt: -1 }).limit(3).lean(),
    MealLog.find({ user }).select("title totalCalories").sort({ createdAt: -1 }).limit(3).lean(),
  ]);
  const preferences = profile ? {
    fitnessGoal: profile.fitnessGoal,
    dietaryPreference: profile.dietaryPreference,
    activityLevel: profile.activityLevel,
    experienceLevel: profile.experienceLevel,
    equipmentAvailable: profile.equipmentAvailable,
  } : undefined;
  return {
    profile: preferences,
    recentWorkouts: workouts.map(({ title, totalDuration }) => ({ title: safeTitle(title), totalDuration })),
    recentMeals: meals.map(({ title, totalCalories }) => ({ title: safeTitle(title), totalCalories })),
  };
}

type Turn = Awaited<ReturnType<typeof prepareCoachTurn>>;

export async function releaseCoachTurn(user: string, turn: Turn) {
  await CoachConversation.updateOne({ _id:turn.id, user, "claim.token":turn.token },
    { $unset:{claim:1} }, {timestamps:false});
}

export async function saveCoachReply(user: string, turn: Turn, reply: string, replyToClientMessageId?: string) {
  const result = await CoachConversation.updateOne({
    _id:turn.id, user, "claim.token":turn.token, "claim.until":{$gt:new Date()},
    ...(replyToClientMessageId ? { "messages.replyToClientMessageId":{$ne:replyToClientMessageId} } : {}),
  }, {
    $unset:{claim:1},
    $push:{messages:{role:"assistant", content:reply, createdAt:new Date(), replyToClientMessageId}},
  }, { runValidators:true });
  if (!result.matchedCount) throw new ApiError(409,"This turn has expired. Please retry.");
}

// Both endpoints run the fail-closed Redis rate check before taking a slot.
export async function runCoachTurn(user: string, turn: Turn, run: () => Promise<void>) {
  const redis = getRedisClient();
  let key: string | undefined;
  try {
    for (let slot = 0; slot < 2; slot++) {
      const candidate = "coach:active:" + user + ":" + slot;
      if (await redis.set(candidate, turn.token, "EX", 90, "NX")) {
        key = candidate;
        break;
      }
    }
    if (!key) throw new ApiError(429, "Please wait for an active answer to finish.");
    await run();
  } catch (error) {
    await releaseCoachTurn(user, turn).catch(() => undefined);
    throw error;
  } finally {
    // A delayed cleanup must never release a successor's lease.
    if (key) await redis.eval(
      'if redis.call("get",KEYS[1]) == ARGV[1] then return redis.call("del",KEYS[1]) end return 0',
      1, key, turn.token,
    ).catch(() => undefined);
  }
}
