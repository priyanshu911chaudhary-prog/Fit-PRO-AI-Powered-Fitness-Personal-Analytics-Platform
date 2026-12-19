import { test, expect } from "@playwright/test";
import { E2ETestContext } from "../fixtures/test-context";
import { setAuthCookies } from "../fixtures/auth-helpers";
import { Bmi } from "@/models/bmi";
import { WorkoutLog } from "@/models/workoutLog";
import { Profile } from "@/models/profile";
import { UserGenderEnum } from "@/constants";

test.describe("Journey 02: Dashboard and BMI Metrics", () => {
  let ctx: E2ETestContext;

  test.beforeAll(async () => {
    ctx = new E2ETestContext();
    await ctx.connect();
  });

  test.afterAll(async () => {
    await ctx.cleanup();
  });

  test("uses the saved profile for dashboard artwork and aligns the activity actions", async ({ page, context, baseURL }) => {
    await page.setViewportSize({ width: 958, height: 719 });
    const variants = [
      [UserGenderEnum.FEMALE, "stride.webp"],
      [UserGenderEnum.MALE, "strength.webp"],
      [UserGenderEnum.OTHER, "walk.webp"],
    ] as const;
    for (const [gender, artwork] of variants) {
      const { user, accessToken, refreshToken } = await ctx.createTestUser({ hasProfile: true });
      await Profile.updateOne({ user: user._id }, { $set: { gender } });
      const workout = await WorkoutLog.create({ user: user._id, title: "Morning training", totalDuration: 30, exercises: [] });
      ctx.createdWorkoutLogIds.push(workout._id);
      await setAuthCookies(context, baseURL!, accessToken, refreshToken);
      await page.goto("/dashboard");
      await expect(page.locator(".journal-hero-art img")).toHaveAttribute("src", new RegExp(artwork.replace(".", "\\.")));
      const cards = page.locator(".journal-recent-card");
      await expect(cards.first().getByText("Morning training")).toBeVisible();
      await expect(cards.last().getByText("Nothing logged yet.")).toBeVisible();
      const workoutAction = cards.first().getByRole("link", { name: "Log a workout" });
      const mealAction = cards.last().getByRole("link", { name: "Log a meal" });
      await expect(workoutAction).toHaveAttribute("href", "/workout");
      await expect(mealAction).toHaveAttribute("href", "/meal");
      await expect.poll(async () => Math.abs(
        ((await workoutAction.boundingBox())?.y ?? -1) - ((await mealAction.boundingBox())?.y ?? -2)
      )).toBeLessThan(1);
    }
  });

  test("dashboard displays metrics consistent with persisted profile and baseline BMI", async ({ page, context, baseURL }) => {
    const { accessToken, refreshToken } = await ctx.createTestUser({ hasProfile: true });
    await setAuthCookies(context, baseURL || "http://localhost:3000", accessToken, refreshToken);

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    // Check greeting and header load cleanly without client errors
    await expect(page.locator("h1")).toContainText("Ordinary User");

    // Verify Telemetry HUD shows BMI metric matching fixture (24.1)
    await expect(page.getByText("Body Mass Index")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("24.1")).toBeVisible({ timeout: 10_000 });
  });

  test("can log new BMI measurement, verify persistence in DB and updated dashboard display", async ({ page, context, baseURL }) => {
    const { user, accessToken, refreshToken } = await ctx.createTestUser({ hasProfile: true });
    await setAuthCookies(context, baseURL || "http://localhost:3000", accessToken, refreshToken);

    // Visit /bmi measurement page
    await page.goto("/bmi");
    await page.waitForLoadState("networkidle");

    // Fill in new anthropometric measurement: 85kg at 180cm -> BMI = 85 / (1.80^2) = 26.2 (Overweight)
    const weightInput = page.locator('input#weight');
    await expect(weightInput).toBeVisible({ timeout: 10_000 });
    await expect(page.locator("input#height")).toHaveValue("180");
    await weightInput.fill("85");

    const submitBtn = page.getByRole("button", { name: /Save measurement/i });
    await expect(submitBtn).toBeVisible();

    const [postRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes("/api/bmi") && res.request().method() === "POST"),
      submitBtn.click(),
    ]);
    expect(postRes.status()).toBe(201);

    // Verify persisted record in MongoDB
    await expect.poll(async () => {
      const log = await Bmi.findOne({ user: user._id, weight: 85 });
      return log?.weight;
    }, { timeout: 10_000 }).toBe(85);

    const latestBmi = await Bmi.findOne({ user: user._id, weight: 85 });
    expect(latestBmi).not.toBeNull();
    if (latestBmi) ctx.createdBmiIds.push(latestBmi._id);
    expect(latestBmi?.bmi).toBe(26.2);

    // Navigate to /dashboard and assert updated BMI reflects on HUD
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("26.2")).toBeVisible({ timeout: 10_000 });
  });

  test("uses the workout day for a backdated entry when calculating the current streak", async ({ baseURL }) => {
    const { user, accessToken, refreshToken } = await ctx.createTestUser({ hasProfile: true });

    const earlier = new Date();
    earlier.setUTCDate(earlier.getUTCDate() - 2);
    const earlierDate = earlier.toISOString().slice(0, 10);

    const workout = await WorkoutLog.create({
      user: user._id,
      title: "Backdated Leg Session",
      totalDuration: 45,
      date: earlierDate,
      exercises: [],
      completionPercentage: 100,
    });
    ctx.createdWorkoutLogIds.push(workout._id);

    // Request dashboard stats directly with auth header
    const response = await fetch(`${baseURL || "http://localhost:3000"}/api/dashboard/stats`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Cookie: `accessToken=${accessToken}; refreshToken=${refreshToken}`,
      },
    });

    expect(response.status).toBe(200);
    const data = await response.json();

    expect(data.data.streak).toBe(0);
  });
});
