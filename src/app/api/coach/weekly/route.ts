import { getRedisClient } from "@/lib/redis/client";
import { createHash, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError } from "@/lib/api/api-error";
import { ApiResponse } from "@/lib/api/api-response";
import { checkRateLimit } from "@/lib/api/rate-limit";
import { withAuth } from "@/lib/api/with-auth";
import { withHandler } from "@/lib/api/with-handler";
import { validateBody } from "@/lib/api/with-validation";
import { proposeWeek } from "@/lib/ai/weekly-workflow";
import { shiftCalendarDay } from "@/lib/nutrition-engine";
import { formatInTimezone, getUserTimezone } from "@/lib/timezone";
import { reviewGoal, weekDates, type WeeklyProposal } from "@/lib/weekly-coach";
import { readJournal } from "@/lib/weekly-journal";
import { WeeklyGoal, type GoalRecord } from "@/models/weeklyGoal";

function respond(data: unknown) {
  return NextResponse.json(new ApiResponse(200,"Weekly coach",data),{
    headers:{"Cache-Control":"private, no-store"},
  });
}

function present(row: GoalRecord & {_id:unknown}): WeeklyProposal {
  const {start,zone,status,focus,target,evidence,tactic,provider,source} = row;
  return {id:String(row._id),start,zone,status,focus,target,evidence,tactic,provider,source,
    decidedAt:row.decidedAt?.toISOString()};
}

async function progress(user: string, goal?: WeeklyProposal) {
  if (!goal || goal.status !== "approved") return null;
  const today = formatInTimezone(new Date(),goal.zone);
  const dates = Array.from({length:7},(_,index)=>shiftCalendarDay(goal.start,index)).filter(day=>day<=today);
  if (!dates.length) return null;
  const journal = await readJournal(user,goal.zone,dates);
  return {...goal,...reviewGoal(journal,goal.focus,goal.target)};
}

export const GET = withHandler(withAuth(async (req:NextRequest,_ctx,{userId}) => {
  const weeks = weekDates(formatInTimezone(new Date(),getUserTimezone(req)));
  const rows = await WeeklyGoal.find({user:userId,start:{$in:[weeks.previous[0],weeks.current,weeks.next]}}).lean();
  const goals = rows.map(present);
  const [current,completed] = await Promise.all([
    progress(userId,goals.find(item=>item.start===weeks.current)),
    progress(userId,goals.find(item=>item.start===weeks.previous[0])),
  ]);
  return respond({forWeek:weeks.next,next:goals.find(item=>item.start===weeks.next) ?? null,current,completed});
}));

const requests = new Map<string, Promise<WeeklyProposal>>();

export const POST = withHandler(withAuth(async (req:NextRequest,_ctx,{userId}) => {
  const {start} = await validateBody(req,z.strictObject({start:z.iso.date()}));
  const key = "weekly-proposal:"+userId+":"+start;
  let pending = requests.get(key);
  if (!pending) {
    pending = getOrCreate(req,userId,start,key).finally(() => requests.delete(key));
    requests.set(key,pending);
  }
  return respond(await pending);
}));

async function getOrCreate(req:NextRequest,userId:string,start:string,key:string) {
  const zone = getUserTimezone(req);
  const today = formatInTimezone(new Date(),zone);
  const identity = {user:userId,start};
  const existing = await WeeklyGoal.findOne(identity).lean();
  if (existing) return present(existing);
  if (start !== weekDates(today).next) throw new ApiError(409,"Refresh your review for the new week.");
  await checkRateLimit(req,{keyPrefix:"ai:weekly",identifier:userId,limit:5,windowSeconds:600,failClosed:true});
  const redis = getRedisClient();
  const token = randomUUID();
  if (!await redis.set(key,token,"EX",25,"NX")) {
    throw new ApiError(409,"Another request is preparing this proposal. Please retry shortly.");
  }
  try {
    const saved = await WeeklyGoal.findOne(identity).lean();
    if (saved) return present(saved);
    const signal = AbortSignal.any([req.signal,AbortSignal.timeout(15000)]);
    const proposal = await proposeWeek(userId,zone,today,signal);
    signal.throwIfAborted();
    // Identical owner/week pairs contend on _id even before secondary indexes are ready.
    const _id = createHash("sha256").update(userId+"/"+start).digest("hex").slice(0,24);
    try {
      const goal = await WeeklyGoal.create({_id,...identity,zone,...proposal,status:"pending",version:1});
      return present(goal);
    } catch (error) {
      if ((error as {code?:number}).code !== 11000) throw error;
      const winner = await WeeklyGoal.findOne(identity).lean();
      if (!winner) throw error;
      return present(winner);
    }
  } finally {
    await redis.eval(
      'if redis.call("get",KEYS[1]) == ARGV[1] then return redis.call("del",KEYS[1]) end return 0',
      1,key,token,
    ).catch(() => undefined);
  }
}

const decisionSchema = z.strictObject({
  id:z.string().regex(/^[a-f0-9]{24}$/),
  decision:z.enum(["approve","dismiss"]),
});

export const PATCH = withHandler(withAuth(async (req:NextRequest,_ctx,{userId}) => {
  const {id,decision} = await validateBody(req,decisionSchema);
  const identity = {_id:id,user:userId};
  const goal = await WeeklyGoal.findOne(identity).lean();
  if (!goal) throw new ApiError(404,"Proposal not found.");
  const status = decision === "approve" ? "approved" : "dismissed";
  if (goal.status === status) return respond(present(goal));
  const decidedAt = new Date();
  if (goal.start !== weekDates(formatInTimezone(decidedAt,goal.zone)).next) {
    throw new ApiError(409,"This proposal has expired.");
  }
  const updated = await WeeklyGoal.findOneAndUpdate({...identity,status:"pending"},
    {$set:{status,decidedAt,decidedBy:userId}},{returnDocument:"after",runValidators:true}).lean();
  const result = updated ?? await WeeklyGoal.findOne(identity).lean();
  if (!result || result.status !== status) throw new ApiError(409,"This proposal was already decided.");
  return respond(present(result));
}));
