import { expect, test } from "@playwright/test";
import { WaterLog } from "@/models/waterLog";
import { setAuthCookies } from "../fixtures/auth-helpers";
import { E2ETestContext } from "../fixtures/test-context";

test("keeps the journal legible and usable in the desktop rail and mobile tabs", async ({ page, context, baseURL }, testInfo) => {
  const fixture = new E2ETestContext();
  const capture = async (name: string) => {
    await page.locator("img:visible").evaluateAll(async (images) => {
      await Promise.all(images.map((image) => (image as HTMLImageElement).decode().catch(() => {})));
    });
    await page.screenshot({
      path: testInfo.outputPath(`${name}.png`),
      fullPage: name.startsWith("home"),
      animations: "disabled",
      style: "nextjs-portal { display: none !important; }",
    });
  };
  const fitsViewport = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

  try {
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Your training.");
    await expect(page.getByRole("link", { name: "Start your journal" })).toHaveAttribute("href", "/register");
    await expect.poll(fitsViewport).toBe(true);
    await capture("home-desktop");

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("progressbar", { name: "Workouts" })).toBeVisible();
    await expect(page.getByRole("link", { name: "See how it works" })).toHaveAttribute("href", "#inside-fitpro");
    await expect.poll(fitsViewport).toBe(true);
    await capture("home-mobile");
    await page.goto("/missing-journal-page");
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to home" })).toHaveAttribute("href", "/");
    await page.setViewportSize({ width: 1440, height: 960 });

    const { user, accessToken, refreshToken } = await fixture.createTestUser({ fullName: "Jordan Lee", hasProfile: true });
    const water = await WaterLog.create({ user: user._id, amountMl: 1100 });
    fixture.createdWaterLogIds.push(water._id);
    await setAuthCookies(context, baseURL!, accessToken, refreshToken);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Jordan Lee");
    const navigation = page.getByRole("navigation", { name: "Main navigation" });
    const menu = page.getByRole("button", { name: "Open navigation menu" });
    await expect(navigation.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
    await expect(menu).toBeHidden();
    await expect(page.getByText("One thing to try", { exact: true })).toBeVisible();
    await expect(page.getByText("1100 / 2500 ml", { exact: true })).toBeVisible();
    await expect.poll(fitsViewport).toBe(true);
    await capture("dashboard-desktop");

    await page.setViewportSize({ width: 800, height: 950 });
    await expect(navigation.getByRole("link", { name: "Today" })).toHaveAttribute("aria-current", "page");
    await expect.poll(fitsViewport).toBe(true);
    await capture("dashboard-tablet");

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(menu).toBeVisible();
    await menu.click();
    await expect(page.getByRole("navigation", { name: "Account navigation" }).getByRole("link", { name: "Biometrics" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect.poll(fitsViewport).toBe(true);
    await capture("dashboard-mobile");
    await navigation.getByRole("link", { name: "Workouts" }).click();
    await expect(page.getByRole("heading", { name: "Workouts", exact: true })).toBeVisible();
    await expect(page.locator("#workout-date-picker")).toBeVisible();
    const movements = page.getByRole("region", { name: "Movement results" });
    await expect(movements).toHaveCSS("scrollbar-width", "none");
    await expect.poll(() => movements.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
    await expect.poll(() => movements.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await movements.press("ArrowDown");
    await expect.poll(() => movements.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    await expect.poll(fitsViewport).toBe(true);
    await capture("workouts-mobile");

    await navigation.getByRole("link", { name: "Water" }).click();
    await expect(page.getByRole("progressbar", { name: "Daily hydration goal" })).toBeVisible();
    await expect.poll(fitsViewport).toBe(true);
    await navigation.getByRole("link", { name: "Coach" }).click();
    await expect(page.locator("#coach-chat-input")).toBeInViewport();
    await expect.poll(fitsViewport).toBe(true);
  } finally {
    await fixture.cleanup();
  }
});
