import { expect, test, vi } from "vitest";
import { writeFileSync } from "node:fs";
import { Types } from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/models/user";
import { WeeklyGoal } from "@/models/weeklyGoal";
import { signAccessToken } from "@/lib/auth/jwt";
import { POST } from "@/app/api/coach/weekly/route";
import * as workflow from "@/lib/ai/weekly-workflow";
import { weekDates } from "@/lib/weekly-coach";

test("measure four simultaneous requests for the same proposal and one later replay",async () => {
  vi.stubEnv("AI_PROVIDER_MOCK","true");
  vi.stubEnv("AI_VECTOR_SEARCH","false");
  const observe = vi.spyOn(workflow,"proposeWeek");
  await connectDB();
  const ids: Types.ObjectId[] = [];
  const rows = [];
  try {
    const {next} = weekDates(new Date().toISOString().slice(0,10));
    for (let trial=1;trial<=3;trial++) {
      for (let sample=0;sample<=5;sample++) {
        const user = new Types.ObjectId();
        ids.push(user);
        const email = user+"@example.invalid";
        await User.create({_id:user,email,fullName:"Test athlete",password:crypto.randomUUID(),isVerified:true});
        const token = await signAccessToken({userId:String(user),email});
        const run = async () => {
          const res = await POST(new NextRequest("http://localhost:3000/api/coach/weekly",{
            method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},
            body:JSON.stringify({start:next}),
          }),{});
          expect(res.status).toBe(200);
          return (await res.json()).data.id;
        };
        observe.mockClear();
        const begin = performance.now();
        const replies = await Promise.all(Array.from({length:4},run));
        const proposalMs = performance.now()-begin;
        const start = performance.now();
        const replay = await run();
        const replayMs = performance.now()-start;
        expect(new Set([...replies,replay]).size).toBe(1);
        expect(await WeeklyGoal.countDocuments({user})).toBe(1);
        if(sample) rows.push({trial,proposalMs,replayMs,calls:observe.mock.calls.length});
      }
    }
    writeFileSync("coverage/retry.json",JSON.stringify({rows}));
  } finally {
    vi.unstubAllEnvs();
    observe.mockRestore();
    await WeeklyGoal.deleteMany({user:{$in:ids}});
    await User.deleteMany({_id:{$in:ids}});
  }
},60000);
