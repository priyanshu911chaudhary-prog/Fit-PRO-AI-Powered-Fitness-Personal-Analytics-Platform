import { expect, test } from "@playwright/test";
import { E2ETestContext } from "../fixtures/test-context";

test.describe("Fit-PRO app launch", () => {
  let fixtures: E2ETestContext;

  test.beforeEach(() => { fixtures = new E2ETestContext(); });
  test.afterEach(async () => { await fixtures.cleanup(); });

  for (const [hasProfile, destination] of [[true, "/dashboard"], [false, "/onboarding"]] as const) {
    test(`reopens at ${destination} with only the scoped refresh cookie`, async ({ context, page, baseURL }) => {
      const { refreshToken } = await fixtures.createTestUser({ hasProfile });
      await context.addCookies([{
        name: "refreshToken",
        value: refreshToken,
        domain: new URL(baseURL!).hostname,
        path: "/api/auth",
        httpOnly: true,
      }]);
      expect((await context.cookies(baseURL)).some((cookie) => cookie.name === "refreshToken")).toBe(false);

      await page.goto("/");
      await expect(page).toHaveURL(new URL(destination, baseURL!).href);
      expect((await context.cookies(baseURL)).some((cookie) => cookie.name === "accessToken")).toBe(true);
    });
  }

  test("keeps signed-out visitors on the landing page and offers install help", async ({ page, baseURL }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "install", { value: undefined });
      window.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
      });
    });
    await page.goto("/");
    await expect(page).toHaveURL(new URL("/?welcome=1", baseURL!).href);
    await expect(page.getByRole("link", { name: "Start your journal" })).toBeVisible();
    await page.getByRole("button", { name: "Install app" }).click();
    await expect(page.getByRole("dialog", { name: "Install Fit-PRO" })).toBeVisible();
  });

  test("passes installation to the browser and hides the action after installation", async ({ page }) => {
    await page.goto("/");
    await expect.poll(() => page.evaluate(() => {
      const event = new Event("beforeinstallprompt", { cancelable: true });
      Object.defineProperty(event, "prompt", {
        value: async () => window.dispatchEvent(new Event("appinstalled")),
      });
      return !window.dispatchEvent(event);
    })).toBe(true);
    await page.getByRole("button", { name: "Install app" }).click();
    await expect(page.getByRole("button", { name: "Install app" })).toHaveCount(0);
  });
});
