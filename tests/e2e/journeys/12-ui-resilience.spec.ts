import { expect, test } from "@playwright/test";
import { setAuthCookies } from "../fixtures/auth-helpers";
import { E2ETestContext } from "../fixtures/test-context";

test("keeps public and signed-in routes within a narrow viewport", async ({ page, context, baseURL }) => {
  const fixture = new E2ETestContext();
  const viewportFits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  await page.setViewportSize({ width: 320, height: 640 });
  try {
    for (const path of ["/", "/login", "/register", "/forgot-password", "/verify-email", "/verify-email/invalid", "/reset-password/invalid", "/missing-ui-page"]) {
      await test.step(path, async () => {
        await page.goto(path);
        await expect(page.locator("main").getByRole("heading").first()).toBeVisible();
        await expect.poll(viewportFits, { message: `${path} should fit a 320px viewport`, timeout: 3000 }).toBe(true);
      });
    }

    const newcomer = await fixture.createTestUser();
    await setAuthCookies(context, baseURL!, newcomer.accessToken, newcomer.refreshToken);
    await page.goto("/onboarding");
    await expect(page.getByRole("heading", { name: "Set up your journal" })).toBeVisible();
    await expect.poll(viewportFits).toBe(true);

    const member = await fixture.createTestUser({ hasProfile: true, fullName: "Alexandra Longname-Wellington" });
    await setAuthCookies(context, baseURL!, member.accessToken, member.refreshToken);
    const pages = [
      ["/dashboard", /Alexandra/], ["/workout", "Workouts"], ["/meal", "Meals"], ["/water", "Water intake"],
      ["/bmi", "Measurements"], ["/coach", "AI Coach"], ["/plans", "Your plans"],
      ["/leaderboard", "Weekly leaderboard"], ["/profile", "Your profile"],
    ] as const;
    for (const [path, heading] of pages) {
      await test.step(path, async () => {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
        if (path === "/workout") {
          await page.getByRole("button", { name: /^Add .+ to workout$/ }).first().click();
          const reps = page.getByRole("spinbutton", { name: "Reps for set 1" });
          const load = page.getByRole("spinbutton", { name: "Load in kg for set 1" });
          await reps.scrollIntoViewIfNeeded();
          await expect(reps).toBeInViewport();
          await expect(load).toBeInViewport();
        }
        await expect.poll(viewportFits, { message: `${path} should fit a 320px viewport`, timeout: 3000 }).toBe(true);
      });
    }
  } finally {
    await fixture.cleanup();
  }
});

test("recovers from dashboard and Coach failures and keeps the draft available", async ({ page, context, baseURL }) => {
  const fixture = new E2ETestContext();
  try {
    const member = await fixture.createTestUser({ hasProfile: true });
    await setAuthCookies(context, baseURL!, member.accessToken, member.refreshToken);
    await page.setViewportSize({ width: 390, height: 720 });
    let requests = 0;
    await page.route("**/api/dashboard/stats", (route) => {
      if (++requests === 1) return route.fulfill({ status: 503, json: { message: "Unavailable" } });
      return route.continue();
    });
    await page.goto("/dashboard");
    await expect(page.getByRole("alert").getByText("Your dashboard could not be loaded.")).toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { name: /Ordinary User/ })).toBeVisible();

    let historyUnavailable = true;
    await page.route(/\/api\/coach\/conversations(?:\?.*)?$/, (route) => {
      if (historyUnavailable) return route.fulfill({ status: 503, json: { message: "Unavailable" } });
      return route.continue();
    });
    await page.goto("/coach");
    const history = page.getByRole("button", { name: "Chat history" });
    await history.click();
    const drawer = page.getByRole("dialog", { name: "Chat history" });
    await expect(drawer.getByRole("alert")).toHaveText("Chat history could not be loaded.");
    historyUnavailable = false;
    await drawer.getByRole("button", { name: "Try again" }).click();
    await expect(drawer.getByText("No conversations yet")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(history).toBeFocused();

    const composer = page.getByRole("textbox", { name: "Message your coach" });
    const send = page.getByRole("button", { name: "Send message" });
    await expect(send).toBeDisabled();
    await page.getByRole("button", { name: "Build strength" }).click();
    await expect(composer).not.toHaveValue("");
    await expect(composer).toBeFocused();
    await composer.fill("A".repeat(2000));
    await expect(page.getByText("2000/2000")).toBeVisible();
    await composer.fill("Help me plan a warmup");
    await page.route("**/api/coach", (route) => route.fulfill({ status: 429, json: { message: "Rate limited" } }));
    await composer.dispatchEvent("keydown", { key: "Enter", isComposing: true });
    await expect(composer).toHaveValue("Help me plan a warmup");
    await send.click();
    await expect(page.getByText(/reached the message limit/)).toBeVisible();
    await expect(composer).toHaveValue("Help me plan a warmup");

    await page.unroute("**/api/coach");
    await page.route("**/api/coach", (route) => route.fulfill({
      contentType: "text/event-stream",
      body: `data: ${JSON.stringify({ chunk: "Start with a short walk.\n".repeat(100) })}\n\n`,
    }));
    await send.click();
    const transcript = page.getByRole("log", { name: "Conversation messages" });
    await expect(transcript.getByText(/Response interrupted/)).toBeVisible();
    await transcript.evaluate((element) => { element.scrollTop = 0; });
    const latest = page.getByRole("button", { name: "Latest message" });
    await expect(latest).toBeVisible();
    await latest.click();
    await expect(latest).toBeHidden();

    await page.setViewportSize({ width: 568, height: 320 });
    await composer.focus();
    await expect(composer).toBeInViewport();
    await expect(send).toBeInViewport();
  } finally {
    await fixture.cleanup();
  }
});
