import { test, expect } from "@playwright/test";
import { E2ETestContext } from "../fixtures/test-context";
import { setAuthCookies } from "../fixtures/auth-helpers";
import { CoachConversation } from "@/models/coachConversation";

test("login controls are present before hydration", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  try {
    await page.goto("/login");
    await expect(page.getByLabel("Email Address")).toBeVisible({ timeout: 3000 });
  } finally {
    await page.close();
  }
});

for (const mode of ["login", "register"])
  test(mode + " password reveal supports keyboard toggling and a touch target", async ({ page }) => {
    await page.goto("/" + mode);
    const button = page.getByRole("button", { name: "Show password" });
    await expect(button).toBeEnabled();
    await button.focus();
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(36);
    await page.keyboard.press("Space");
    await expect(page.locator("#" + mode + "-password")).toHaveAttribute("type", "text");
    await expect(button.or(page.getByRole("button", { name: "Hide password" }))).toBeFocused();
  });

for (const width of [390, 1280]) {
  test(
    "coach pages older messages and conversations at " + width,
    async ({ page, context, baseURL }) => {
      const ctx = new E2ETestContext();
      const { user, accessToken, refreshToken } = await ctx.createTestUser({ hasProfile: true });
      try {
        await page.setViewportSize({ width, height: 844 });
        const docs = await CoachConversation.insertMany(
          Array.from({ length: 26 }, (_, i) => ({
            user: user._id,
            title: "Thread " + i,
            updatedAt: new Date(Date.now() - i * 60000),
            messages: Array.from({ length: 47 }, (_, n) => ({
              role: "user",
              content: "Message " + i + "-" + n,
            })),
          })),
        );
        await setAuthCookies(context, baseURL!, accessToken, refreshToken);
        await page.goto("/coach");
        const log = page.getByRole("log", { name: "Conversation messages" });
        await expect(log.getByText("Message 0-46", { exact: true })).toBeAttached();
        await expect(log.getByText("Message 0-0", { exact: true })).toHaveCount(0);
        await log.getByRole("button", { name: "Load earlier messages" }).click();
        await expect(log.getByText("Message 0-0", { exact: true })).toBeAttached();
        await expect(log.getByText("Message 0-20", { exact: true })).toHaveCount(1);
        await page.getByRole("button", { name: "Chat history" }).click();
        const drawer = page.getByRole("dialog", { name: "Chat history" });
        await expect(drawer.getByText("Thread 25", { exact: true })).toHaveCount(0);
        await drawer.getByRole("button", { name: "Load more conversations" }).click();
        await drawer.getByText("Thread 25", { exact: true }).click();
        await expect(log.getByText("Message 25-46", { exact: true })).toBeAttached();
        await page.reload();
        await expect(log.getByText("Message 25-46", { exact: true })).toBeAttached();
        expect(await CoachConversation.countDocuments({ user: user._id })).toBe(docs.length);
      } finally {
        await ctx.cleanup();
      }
    },
  );
}
