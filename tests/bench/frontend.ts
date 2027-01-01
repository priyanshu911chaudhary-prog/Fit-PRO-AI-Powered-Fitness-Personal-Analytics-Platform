import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
import mongoose from "mongoose";
import { E2ETestContext } from "../e2e/fixtures/test-context";
import { setAuthCookies } from "../e2e/fixtures/auth-helpers";
import { CoachConversation } from "../../src/models/coachConversation";

const baseURL = "http://127.0.0.1:33109";

async function main() {
  if (process.env.MONGODB_URI_TEST !== "mongodb://127.0.0.1:37110/fitpro-bench-test")
    throw Error("Local disposable stack required");
  const fixture = new E2ETestContext();
  const browser = await chromium.launch();
  const rows = [];
  try {
    const { user, accessToken, refreshToken } = await fixture.createTestUser({ hasProfile: true });
    await CoachConversation.insertMany(
      Array.from({ length: 60 }, (_, index) => ({
        user: user._id,
        title: "Training journal " + index,
        updatedAt: new Date(Date.now() - 60000 * index),
        messages: Array.from({ length: 120 }, (_, n) => ({
          role: "user",
          content: "Entry " + n + " " + "record ".repeat(45),
        })),
      })),
    );
    for (let trial = 1; trial <= 3; trial++) {
      for (const width of [390, 1280]) {
        for (const [path, selector] of [
          ["/login", "#login-email"],
          ["/dashboard", ".journal-dashboard"],
          ["/coach", "[role=log] .rounded-2xl"],
          ["/water", "#water-add-btn"],
        ]) {
          const context = await browser.newContext({ baseURL, viewport: { width, height: 844 } });
          if (path !== "/login") await setAuthCookies(context, baseURL, accessToken, refreshToken);
          const page = await context.newPage();
          const start = performance.now();
          await page.goto(path);
          await page.locator(selector).first().waitFor({ timeout: 12000 });
          const readyMs = performance.now() - start;
          await page.waitForLoadState("networkidle");
          const metrics = await page.evaluate(() => {
            const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
            const [js, history, image] = [".js", "/api/coach/conversations", "walk.webp"].map((match) =>
              resources
                .filter((r) => r.name.includes(match))
                .reduce((sum, r) => sum + r.decodedBodySize, 0),
            );
            return {
              js,
              history,
              image,
              rendered: document.querySelectorAll("[role=log] .rounded-2xl").length,
              overflow: document.documentElement.scrollWidth > innerWidth,
            };
          });
          if (path === "/coach" && (!metrics.history || !metrics.rendered))
            throw Error("Empty chat benchmark");
          if (trial === 1)
            await page.screenshot({
              path: "coverage/" + path.slice(1) + "-" + width + ".png",
              animations: "disabled",
            });
          let feedbackMs;
          if (path === "/water") {
            await page.route("**/api/water", async (route) => {
              await new Promise((resolve) => setTimeout(resolve, 400));
              await route.fulfill({
                status: 201,
                json: { success: true, data: { _id: "entry", amountMl: 321 } },
              });
            });
            await page.route("**/api/water/today", (route) =>
              route.fulfill({
                json: {
                  success: true,
                  data: { totalMl: 321, targetAmount: 2500, logs: [{ _id: "entry", amountMl: 321 }] },
                },
              }),
            );
            await page.fill("#custom-water", "321");
            const begin = performance.now();
            await page.click("#water-add-btn");
            await page.waitForFunction(
              () => document.querySelector('[data-testid="water-total"]')?.textContent === "321",
            );
            feedbackMs = performance.now() - begin;
            await page.waitForLoadState("networkidle");
          }
          rows.push({ trial, width, path, readyMs, feedbackMs, ...metrics });
          await context.close();
        }
      }
    }
    writeFileSync("coverage/routes.json", JSON.stringify(rows));
  } finally {
    await browser.close();
    await fixture.cleanup();
    await mongoose.disconnect();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
