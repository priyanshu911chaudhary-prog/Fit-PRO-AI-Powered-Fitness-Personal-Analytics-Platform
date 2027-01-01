import { test, expect } from "@playwright/test";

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
