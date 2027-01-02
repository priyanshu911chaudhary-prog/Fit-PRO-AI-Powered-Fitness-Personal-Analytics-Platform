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
    const pilot = process.env.LANDING_BENCH === "1";
    const trials = pilot ? 5 : 3;
    for (let trial = pilot ? 0 : 1; trial <= trials; trial++) {
      for (const width of [390, 1280]) {
        for (const [path, selector] of [
          ...(pilot ? [["/?welcome=1", "#showcase-heading"]] : []),
          ["/login", "#login-email"],
          ["/dashboard", 'main a[href="/workout"]'],
          ["/coach", '[role=log]'],
          ["/water", "#water-add-btn"],
        ]) {
          const home = path === "/?welcome=1";
          if (pilot && process.env.LANDING_ONLY === "1" && !home) continue;
          const context = await browser.newContext({ baseURL, viewport: { width, height: 844 } });
          if (!home && path !== "/login") await setAuthCookies(context, baseURL, accessToken, refreshToken);
          const page = await context.newPage();
          const start = performance.now();
          const response = await page.goto(path);
          if (!response?.ok() || page.url() !== baseURL + path) throw Error("Unexpected navigation: " + page.url());
          await page.locator(selector).first().waitFor({ timeout: 12000 });
          const messages = page.getByRole("log", { name: "Conversation messages" }).getByText(/^Entry \d+ record/);
          if (path === "/coach") await messages.last().waitFor({ state: "attached" });
          const readyMs = performance.now() - start;
          // Fixed observation window after usable content for matched V2 comparisons.
          if (pilot) await page.waitForTimeout(900);
          else await page.waitForLoadState("networkidle");
          const metrics = await page.evaluate(() => {
            const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
            const [js, history, image, css] = [".js", "/api/coach/conversations", "walk.webp", ".css"].map((match) =>
              resources
                .filter((r) => r.name.includes(match))
                .reduce((sum, r) => sum + r.decodedBodySize, 0),
            );
            return {
              js,
              history,
              image,
              css,
              encodedCss: resources.filter(r => r.name.includes(".css")).reduce((sum, r) => sum + r.encodedBodySize, 0),
              overflow: document.documentElement.scrollWidth > innerWidth,
            };
          });
          const rendered = await messages.count();
          if (path === "/coach" && (!metrics.history || rendered !== 30)) throw Error("Unexpected conversation fixture");
          if (metrics.overflow) throw Error("Overflow on " + path + " at " + width);
          if (home && trial === 1) {
            await page.locator("img").evaluateAll(images => Promise.all(images.map(i => {
              (i as HTMLImageElement).loading = "eager";
              return (i as HTMLImageElement).decode();
            })));
            await page.screenshot({ path: "coverage/home-" + width + ".png", fullPage: true, animations: "disabled" });
          }
          if (trial === 1 && !home)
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
            if (!pilot) await page.waitForLoadState("networkidle");
          }
          if (trial) rows.push({ trial, width, path, readyMs, feedbackMs, rendered, ...metrics });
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
