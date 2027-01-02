import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import mongoose from "mongoose";
import { E2ETestContext } from "../e2e/fixtures/test-context";
import { setAuthCookies } from "../e2e/fixtures/auth-helpers";

const baseURL = "http://127.0.0.1:33109";
const routes = {
  login: "#login-email", register: "#register-name", "forgot-password": "#email",
  "verify-email": "#resend-email", "reset-password/example": "#password", onboarding: "#dob",
};

async function run() {
  if (process.env.MONGODB_URI_TEST !== "mongodb://127.0.0.1:37110/fitpro-bench-test")
    throw Error("Requires the disposable benchmark database");
  const fixture = new E2ETestContext();
  const browser = await chromium.launch();
  const output = "coverage/access";
  const rows = [];
  try {
    await mkdir(output, { recursive: true });
    const { accessToken, refreshToken } = await fixture.createTestUser({ hasProfile: false });
    for (let trial = 0; trial <= 5; trial++) {
      for (const width of [390, 1280]) {
        for (const [path, selector] of Object.entries(routes)) {
          const context = await browser.newContext({ baseURL, viewport: { width, height: 844 } });
          if (path === "onboarding") await setAuthCookies(context, baseURL, accessToken, refreshToken);
          const page = await context.newPage();
          const start = performance.now();
          const response = await page.goto("/" + path);
          if (!response?.ok() || page.url() !== baseURL + "/" + path) throw Error(page.url());
          await page.locator(selector).waitFor({ state: "visible" });
          const readyMs = performance.now() - start;
          await page.waitForTimeout(900);
          const metrics = await page.evaluate(() => {
            const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
            const [js, encodedCss, art] = [".js", ".css", "/walk.webp"].map(suffix =>
              resources.filter(r => suffix === "/walk.webp" ? r.name.includes("walk.webp") :
                new URL(r.name).pathname.endsWith(suffix))
                .reduce((n, r) => n + (suffix === ".css" ? r.encodedBodySize : r.decodedBodySize), 0));
            return {
              js, encodedCss, art,
              overflow: document.documentElement.scrollWidth > innerWidth,
            };
          });
          if (trial) rows.push({ trial, width, path, readyMs, ...metrics });
          if (trial === 1) {
            for (const theme of ["light", "dark"]) {
              await page.evaluate(t => document.documentElement.classList.toggle("dark", t === "dark"), theme);
              await page.screenshot({ fullPage: true, animations: "disabled",
                path: `${output}/${path.split("/")[0]}-${theme}-${width}.png` });
            }
          }
          await context.close();
        }
      }
    }
    await writeFile(output + "/routes.json", JSON.stringify(rows));
  } finally {
    await browser.close();
    await fixture.cleanup();
    await mongoose.disconnect();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
