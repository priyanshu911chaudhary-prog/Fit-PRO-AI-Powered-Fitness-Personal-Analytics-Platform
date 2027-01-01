import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { Types } from "mongoose";
import { NextRequest } from "next/server";
import { getRedisClient,ensureRedisConnected } from "@/lib/redis/client";
import { connectDB } from "@/lib/db";
import { User } from "@/models/user";
import { WorkoutLog } from "@/models/workoutLog";
import { WaterLog } from "@/models/waterLog";
import { MealLog } from "@/models/mealLog";
import { WorkoutPlan } from "@/models/workoutPlan";
import { WeeklyGoal } from "@/models/weeklyGoal";
import { signAccessToken } from "@/lib/auth/jwt";
import * as workflow from "@/lib/ai/weekly-workflow";
import { GET, POST, PATCH } from "@/app/api/coach/weekly/route";
import { weekDates } from "@/lib/weekly-coach";
import { shiftCalendarDay } from "@/lib/nutrition-engine";

const users = [new Types.ObjectId(),new Types.ObjectId()];
const tokens: string[] = [];
const dates = weekDates(new Date().toISOString().slice(0,10));
const exerciseId = new Types.ObjectId();
const owner = users[0];
beforeAll(async () => {
  vi.stubEnv("AI_PROVIDER_MOCK","true");
  await connectDB();
  for (const _id of users) {
    const email = _id + "@example.invalid";
    await User.create({_id,email,fullName:"Test owner",password:crypto.randomUUID(),isVerified:true});
    tokens.push(await signAccessToken({userId:String(_id),email}));
  }
  await WorkoutPlan.create({user:owner, createdAt:new Date(dates.earlier[0]),schedule:[
    {day:"Day 1",exercises:[{name:"Test",exerciseId}]},
  ]});
  await WorkoutLog.create({user:owner,title:"Session",date:dates.previous[0],totalDuration:30,exercises:[{exerciseId}]});
  await MealLog.create({user:owner,title:"Meal",consumedDate:dates.previous[1],mealType:"lunch",
    meals:[],totalCalories:100,totalProtein:5,totalCarbs:10,totalFat:3});
  await WaterLog.create({user:users[1],amountMl:200,date:new Date(dates.previous[0])});
});
afterAll(async () => {
  vi.unstubAllEnvs();
  for (const model of [WeeklyGoal, WorkoutLog, MealLog, WaterLog, WorkoutPlan]) {
    await model.collection.deleteMany({user:{$in:users}});
  }
  await User.deleteMany({_id:{$in:users}});
});

async function call(method:"GET"|"POST"|"PATCH", index=0, body?:object) {
  const req = new NextRequest("http://localhost:3000/api/coach/weekly",{
    method, headers:{authorization:"Bearer "+tokens[index],"content-type":"application/json","x-timezone":"UTC"},
    body:method==="GET"?undefined:JSON.stringify(body ?? {start:dates.next}),
  });
  const res = await ({GET,POST,PATCH})[method](req,{});
  return {status:res.status, data:(await res.json()).data};
}

it("requires auth, rejects injected fields, isolates proposals and records one immutable approval",async () => {
  expect((await call("GET",5)).status).toBe(401);
  expect((await call("POST",0,{start:dates.current})).status).toBe(409);
  expect((await call("POST",0,{start:dates.next,userId:String(users[1])})).status).toBe(400);
  const redis = getRedisClient();
  await ensureRedisConnected(redis);
  const key = "weekly-proposal:"+owner+":"+dates.next;
  await redis.set(key,"another-worker","EX",25);
  expect((await call("POST")).status).toBe(409);
  expect(await redis.get(key)).toBe("another-worker");
  await redis.del(key);
  const generation = vi.spyOn(workflow,"proposeWeek");
  const proposals = await Promise.all([call("POST"),call("POST")]);
  expect(generation).toHaveBeenCalledTimes(1);
  generation.mockRestore();
  const proposal = proposals[0].data;
  expect(proposal).toMatchObject({status:"pending",start:dates.next,focus:"water",target:1,
    evidence:{adherence:{planned:1,matched:1},previous:{water:0,meal:1,workout:1}}});
  expect(proposals[1].data.id).toBe(proposal.id);
  expect(await WeeklyGoal.countDocuments({user:owner,status:"approved"})).toBe(0);
  const body = {id:proposal.id,decision:"approve"};
  expect((await call("PATCH",1,body)).status).toBe(404);
  expect((await call("PATCH",0,{...body,target:7})).status).toBe(400);
  const results = await Promise.all([call("PATCH",0,body),call("PATCH",0,body)]);
  expect(results.map(r=>r.status)).toEqual([200,200]);
  expect(results[0].data.decidedAt).toBe(results[1].data.decidedAt);
  expect((await call("PATCH",0,{...body,decision:"dismiss"})).status).toBe(409);
  expect(await WeeklyGoal.countDocuments({user:owner})).toBe(1);
  expect((await WeeklyGoal.findOne({user:owner}))?.decidedBy?.toString()).toBe(String(owner));
  expect(await WorkoutPlan.countDocuments({user:owner,isActive:true})).toBe(1);
  expect(await WaterLog.countDocuments({user:owner})).toBe(0);
  expect((await call("GET",1)).data.next).toBeNull();
});

it("tracks only the approved window and returns an end-of-week review",async () => {
  const pending = (await call("POST")).data;
  expect((await call("PATCH",0,{id:pending.id,decision:"approve"})).status).toBe(200);
  const start = new Date(dates.next);
  const after = new Date(shiftCalendarDay(dates.next,7));
  await WaterLog.insertMany([new Date(start.getTime()-1),start,start,after].map(date=>({user:owner,date,amountMl:100})));
  const original = tokens[0];
  vi.useFakeTimers({toFake:["Date"]});
  try {
    vi.setSystemTime(start);
    tokens[0] = await signAccessToken({userId:String(owner),email:owner+"@example.invalid"});
    expect((await call("POST")).data.id).toBe(pending.id);
    expect((await call("GET")).data.current).toMatchObject({logged:1,met:true});
    vi.setSystemTime(after);
    tokens[0] = await signAccessToken({userId:String(owner),email:owner+"@example.invalid"});
    expect((await call("GET")).data.completed).toMatchObject({logged:1,met:true,focus:"water"});
  } finally {tokens[0]=original; vi.useRealTimers();}
});

it("makes dismissal replayable and rejects a later approval",async () => {
  const {id}=(await call("POST",1)).data;
  for (const decision of ["dismiss","dismiss","approve"]) {
    expect((await call("PATCH",1,{id,decision})).status).toBe(decision==="approve"?409:200);
  }
  expect(await WeeklyGoal.countDocuments({user:users[1],status:"approved"})).toBe(0);
});

it("rejects approval after the effective week starts", async () => {
  const stale = await WeeklyGoal.create({user:owner,zone:"UTC",start:dates.current,status:"pending",focus:"meal",
    target:2,source:"fixture",provider:"local",version:1,tactic:"routine"});
  expect((await call("PATCH",0,{id:String(stale._id),decision:"approve"})).status).toBe(409);
});
