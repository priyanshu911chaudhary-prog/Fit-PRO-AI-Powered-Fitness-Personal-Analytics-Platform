import { readHistory } from "@/lib/weekly-journal";
import { expect, test } from "vitest";
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { Types } from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/models/user";
import { WorkoutLog } from "@/models/workoutLog";
import { WaterLog } from "@/models/waterLog";
import { MealLog } from "@/models/mealLog";
import { signAccessToken } from "@/lib/auth/jwt";
import { GET } from "@/app/api/dashboard/weekly-review/route";
import { getReviewDates } from "@/lib/weekly-progress";
import { shiftCalendarDay } from "@/lib/nutrition-engine";

test("measure weekly review with identical journal fixtures", async () => {
  await connectDB();
  const user = new Types.ObjectId();
  const email = user+"@example.invalid";
  const today = new Date().toISOString().slice(0,10);
  const previous = getReviewDates(today,"previous");
  const dates = [...previous.map(d=>shiftCalendarDay(d,-7)),...previous];
  const rows = [];
  try {
    await User.create({_id:user,email,fullName:"Test athlete",password:crypto.randomUUID(),isVerified:true});
    const token = await signAccessToken({userId:String(user),email});
    const days = dates.flatMap(date => Array.from({length:8},()=>date));
    await WorkoutLog.collection.insertMany(days.map(date=>({user,date,completionPercentage:100,exercises:[{exerciseId:user}]})));
    await MealLog.collection.insertMany(days.map(consumedDate=>({user,consumedDate,totalProtein:10})));
    await WaterLog.collection.insertMany(days.map(date=>({user,date:new Date(date),amountMl:100})));
    for (let trial=1;trial<=3;trial++) {
      for (let i=0;i<23;i++) {
        const req = new NextRequest("http://localhost:3000/api/dashboard/weekly-review?week=previous",
          {headers:{authorization:"Bearer "+token,"x-timezone":"UTC"}});
        const start = performance.now();
        const review = (await (await GET(req,{})).json()).data;
        const reviewMs = performance.now()-start;
        expect(review).toMatchObject({workouts:56,meals:56,proteinG:560,waterMl:5600});
        const begin = performance.now();
        const history = await readHistory(String(user),"UTC",dates);
        const historyMs = performance.now()-begin;
        expect(history.map(d=>[d.workouts,d.sessions.length,d.meals,d.waterMl])).toEqual(dates.map(()=>[8,8,8,800]));
        if(i>=3) rows.push({trial,reviewMs,historyMs});
      }
    }
    writeFileSync("coverage/weekly.json",JSON.stringify({head:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),rows}));
  } finally {
    for (const model of [WorkoutLog,MealLog,WaterLog]) await model.collection.deleteMany({user});
    await User.deleteOne({_id:user});
  }
},60000);
