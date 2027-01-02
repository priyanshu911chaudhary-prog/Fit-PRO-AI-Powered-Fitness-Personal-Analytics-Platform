import { expect, test } from "@playwright/test";
import { E2ETestContext } from "../fixtures/test-context";
import { setAuthCookies } from "../fixtures/auth-helpers";

test("account forms have visible server-rendered fields and autofill hints", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    for (const mode of ["login", "register"]) {
      await page.goto("/" + mode);
      const email = page.locator("#" + mode + "-email");
      await expect(email).toBeVisible();
      await expect(email).toHaveAttribute("autocomplete", "email");
      await expect(page.locator("#" + mode + "-password")).toHaveAttribute("autocomplete",
        mode === "login" ? "current-password" : "new-password");
      await expect(page.locator("#" + mode + "-submit-btn")).toBeVisible();
    }
  } finally {
    await page.close();
  }
});

test("keyboard reveal, account tabs and both provider controls stay usable at narrow widths", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 690 });
  await page.goto("/login?redirect=%2Fwater");
  await page.locator("#login-password").fill("SyntheticPassword1!");
  const reveal = page.getByRole("button", { name: "Show password" });
  await reveal.press("Enter");
  await expect(page.locator("#login-password")).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).press("Space");
  await expect(page.locator("#login-password")).toHaveAttribute("type", "password");
  await expect(page.getByText("Forgot password?")).toHaveAttribute("href", "/forgot-password");
  await page.getByRole("tab", { name: "Create account" }).press("Enter");
  await expect(page.locator("#register-name")).toBeVisible();
  for (const id of ["google-signin-btn", "microsoft-signin-btn", "register-submit-btn"]) {
    const button = page.locator("#" + id);
    await expect(button).toBeVisible();
    expect(await button.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("expired verification and reset links expose an accessible recovery path", async ({ page }) => {
  await page.route("**/api/auth/verify-email", route => route.fulfill({ status: 400,
    json: { success: false, message: "Verification link expired" } }));
  await page.goto("/verify-email/expired");
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Request New Verification Link" }).click();
  await expect(page.locator("#resend-email")).toHaveAttribute("autocomplete", "email");
  await page.goto("/reset-password/expired");
  await page.route("**/api/auth/reset-password/expired", route => route.fulfill({ status: 400,
    json: { success: false, message: "Reset link expired" } }));
  for (const id of ["password", "confirmPassword"]) {
    await expect(page.locator("#" + id)).toHaveAttribute("autocomplete", "new-password");
    await page.locator("#" + id).fill("SyntheticPassword1!");
  }
  await page.locator('main form button[type="submit"]').click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(/expired|invalid/i);
  await expect(page.locator('main form button[type="submit"]')).toBeEnabled();
});

test("reduced motion setup supports keyboard choices and preserves answers across all four steps", async ({ page, baseURL }) => {
  const fixture = new E2ETestContext();
  try {
    const { accessToken, refreshToken } = await fixture.createTestUser({ hasProfile: false });
    await setAuthCookies(page.context(), baseURL!, accessToken, refreshToken);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 690 });
    await page.goto("/onboarding");
    const next = page.getByRole("button", { name: "Continue", exact: true });
    const back = page.getByRole("button", { name: "Back", exact: true });
    await page.setViewportSize({ width: 320, height: 844 });
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(nav).toBeVisible();
    await expect.poll(async () => {
      const [action, bar] = await Promise.all([next.boundingBox(), nav.boundingBox()]);
      return action && bar && action.y + action.height <= bar.y;
    }).toBe(true);
    await page.setViewportSize({ width: 320, height: 690 });
    const height = page.locator("#height");
    await height.press("ArrowRight");
    const value = await height.inputValue();
    await next.click();
    const goal = page.getByRole("button", { name: /Muscle Building/ });
    const level = page.getByRole("button", { name: /Very Active/ });
    await expect(goal).toBeVisible();
    await expect(page.locator("main h2")).toBeFocused();
    expect(await page.locator("main").evaluate(root => root.getAnimations({ subtree: true })
      .filter(a => a.playState === "running" && Number(a.effect?.getTiming().duration) > 1).length)).toBe(0);
    await goal.press("Space");
    await level.press("Enter");
    await next.click();
    const experience = page.getByRole("button", { name: /Intermediate/ });
    await experience.press("Space");
    await next.click();
    await expect(page.getByText("Step 4 of 4")).toBeVisible();
    const launch = page.getByRole("button", { name: /Launch Athlete Dashboard/ });
    await expect(launch).toBeVisible();
    expect(await launch.evaluate(el => el.getBoundingClientRect().right <= innerWidth)).toBe(true);
    await back.click();
    await expect(experience).toHaveAttribute("aria-pressed", "true");
    await back.click();
    await expect(goal).toHaveAttribute("aria-pressed", "true");
    await expect(level).toHaveAttribute("aria-pressed", "true");
    await back.click();
    await expect(height).toHaveValue(value);
  } finally {
    await fixture.cleanup();
  }
});

test("password recovery blocks repeat submits and keeps the same response on failure", async ({ page }) => {
  let calls = 0;
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/auth/forgot-password", async route => {
    calls++;
    await pending;
    await route.fulfill({ status: 503, json: { success: false } });
  });
  await page.goto("/forgot-password");
  const email = page.locator("#email");
  await email.fill("nobody@example.test");
  const submit = page.locator('main button[type="submit"]');
  await submit.click();
  try {
    await expect(submit).toBeDisabled();
    await email.press("Enter");
  } finally {
    release();
  }
  await expect(page.getByText(/If an account exists for/)).toBeVisible();
  expect(calls).toBe(1);
});
