import { expect, test } from "@playwright/test";
import { setAuthCookies } from "../fixtures/auth-helpers";
import { E2ETestContext } from "../fixtures/test-context";
import { shiftCalendarDay } from "@/lib/nutrition-engine";
import mongoose from "mongoose";

test("reviews, approves and reloads next week's goal without changing the journal", async ({page,context,baseURL}) => {
  const ctx = new E2ETestContext();
  const {user,accessToken,refreshToken}=await ctx.createTestUser({hasProfile:true});
  try {
    await setAuthCookies(context,baseURL!,accessToken,refreshToken);
    await page.goto("/dashboard");
    const coach = page.getByRole("region",{name:"Weekly coach"});
    await coach.getByRole("button",{name:"Suggest a goal"}).click();
    await expect(coach.getByText("Proposal · not active")).toBeVisible();
    await expect(coach.getByText(/No activity logged/)).toBeVisible();
    await page.reload();
    await coach.getByRole("button",{name:"Approve goal"}).click();
    await expect(coach.getByText("Approved for next week")).toBeVisible();
    await page.reload();
    await expect(coach.getByText("Approved for next week")).toBeVisible();
    await expect(coach.getByRole("button",{name:"Approve goal"})).toHaveCount(0);
    const db = mongoose.connection.db!;
    expect(await db.collection("weeklygoals").countDocuments({user:user._id,status:"approved"})).toBe(1);
    expect(await db.collection("workoutlogs").countDocuments({user:user._id})).toBe(0);
    // Advance the fixture by one and two calendar weeks without changing the browser's clock.
    const goals = db.collection("weeklygoals");
    const approved = await goals.findOne({user:user._id});
    const current = shiftCalendarDay(approved!.start,-7);
    const previous = shiftCalendarDay(current,-7);
    await goals.updateOne({_id:approved!._id},{$set:{start:current}});
    await db.collection("meallogs").insertOne({user:user._id,consumedDate:current,totalProtein:5,createdAt:new Date()});
    await page.reload();
    await expect(coach.getByText("1 of 1 logging days · Goal reached")).toBeVisible();
    await goals.updateOne({_id:approved!._id},{$set:{start:previous}});
    await db.collection("meallogs").updateOne({user:user._id},{$set:{consumedDate:previous}});
    await page.reload();
    await expect(coach.getByText(/Last week’s goal/)).toBeVisible();
    await expect(coach.getByText("1 of 1 logging days · Goal reached")).toBeVisible();
  } finally {
    await mongoose.connection.db!.collection("weeklygoals").deleteMany({user:user._id});
    await mongoose.connection.db!.collection("meallogs").deleteMany({user:user._id});
    await ctx.cleanup();
  }
});

test("dismissal survives reload and leaves no approved goal",async ({page,context,baseURL}) => {
  const ctx = new E2ETestContext();
  const {user,accessToken,refreshToken}=await ctx.createTestUser({hasProfile:true});
  try {
    await setAuthCookies(context,baseURL!,accessToken,refreshToken);
    await page.goto("/dashboard");
    const coach = page.getByRole("region",{name:"Weekly coach"});
    await coach.getByRole("button",{name:"Suggest a goal"}).click();
    await coach.getByRole("button",{name:"Dismiss"}).click();
    await expect(coach.getByText(/Proposal dismissed/)).toBeVisible();
    await page.reload();
    await expect(coach.getByText(/Proposal dismissed/)).toBeVisible();
    expect(await mongoose.connection.db!.collection("weeklygoals").countDocuments({user:user._id,status:"approved"})).toBe(0);
  } finally {
    await mongoose.connection.db!.collection("weeklygoals").deleteMany({user:user._id});
    await ctx.cleanup();
  }
});
