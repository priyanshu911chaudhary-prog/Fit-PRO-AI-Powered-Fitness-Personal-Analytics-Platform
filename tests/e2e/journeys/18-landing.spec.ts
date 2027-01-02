import { expect, test } from "@playwright/test";

test("the server delivers the journal preview, feature grid and real links without JS", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    await page.goto("/?welcome=1");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Your training.");
    await expect(page.getByText("Sample data")).toBeVisible();
    await expect(page.getByRole("progressbar")).toHaveCount(3);
    await expect(page.getByRole("link", { name: "Start your journal" })).toHaveAttribute("href", "/register");
    await page.getByRole("link", { name: "See how it works" }).click();
    await expect(page).toHaveURL(/#inside-fitpro$/);
    const features = page.getByRole("region", { name: "See what you can track" });
    await expect(features.getByRole("article")).toHaveCount(3);
    await expect(features.getByRole("heading", { level: 3 })).toHaveText([
      "Build the next set.", "See what’s on your plate.", "Make a plan that fits the day.",
    ]);
    await expect(page.getByRole("link", { name: "Sign in to your journal" })).toHaveAttribute("href", "/login");
    await features.getByRole("link", { name: "Get started" }).click();
    await expect(page).toHaveURL(/\/register$/);
  } finally {
    await page.close();
  }
});

test("the bento cards reflow, adapt to dark mode and keep the coach action keyboard accessible", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?welcome=1#inside-fitpro");
  const grid = page.getByTestId("feature-grid");
  const cards = grid.getByRole("article");
  await expect(cards).toHaveCount(3);
  await expect(page.getByRole("banner").getByRole("link", { name: "Get started" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 350, 351, 390, 740, 741, 768, 989, 990, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const [first, second, coach] = await cards.evaluateAll(nodes => nodes.map(node => {
      const { top, width } = node.getBoundingClientRect();
      return { top, width, fits: node.scrollWidth <= node.clientWidth };
    }));
    expect([first, second, coach].every(card => card.fits)).toBe(true);
    expect(first.top === second.top).toBe(width > 740);
    expect(coach.width).toBeCloseTo(await grid.evaluate(el => el.getBoundingClientRect().width), 0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), { message: `Overflow at ${width}px` }).toBe(true);
  }
  const tone = () => cards.first().evaluate(el => getComputedStyle(el).backgroundColor);
  const light = await tone();
  await page.locator("html").evaluate(root => root.classList.add("dark"));
  await expect.poll(tone).not.toBe(light);
  const spot = page.getByTestId("coach-spotlight");
  await spot.hover();
  await expect.poll(() => spot.evaluate(el => getComputedStyle(el, "::before").opacity)).toBe("0");
  const link = grid.getByRole("link", { name: "Get started" });
  await link.focus();
  await expect(link).toBeFocused();
  await link.press("Enter");
  await expect(page).toHaveURL(/\/register$/);
});

test("the coach light responds only to hover with motion enabled", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/?welcome=1#inside-fitpro");
  const art = page.getByTestId("coach-spotlight");
  const opacity = () => art.evaluate(el => getComputedStyle(el, "::before").opacity);
  await art.hover();
  await expect.poll(opacity).toBe("1");
  await page.mouse.move(1, 1);
  await expect.poll(opacity).toBe("0");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await art.hover();
  expect(await opacity()).toBe("0");
});
