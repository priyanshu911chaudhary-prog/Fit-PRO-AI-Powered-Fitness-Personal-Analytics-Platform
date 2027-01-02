// Run against the isolated candidate after the route and Lighthouse trials.
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const url = "http://127.0.0.1:33109/?welcome=1";
const browser = await chromium.launch();
const output = "coverage/landing";
await mkdir(output, { recursive: true });

async function checkLayout(dark) {
  const page = await browser.newPage({ reducedMotion: "reduce", hasTouch: true });
  await page.goto(url);
  await page.getByRole("banner").getByRole("link", { name: "Get started" }).waitFor();
  await page.evaluate(async (darkMode) => {
    document.documentElement.classList.toggle("dark", darkMode);
    await Promise.all([...document.images].map((image) => {
      image.loading = "eager";
      return image.decode();
    }));
    await document.fonts.ready;
  }, dark);

  for (const width of [320, 350, 351, 390, 740, 741, 768, 989, 990, 1280, 1440, 640]) {
    await page.setViewportSize({ width, height: width === 768 ? 390 : 844 });
    // Let the responsive header settle after each viewport change.
    await page.waitForTimeout(400);
    const overflow = await page.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll("article, article h3, article p, main a")]
        .filter((node) => node.clientWidth && node.scrollWidth > node.clientWidth)
        .map((node) => node.tagName)
    );
    if (overflow.length) throw Error(`Overflow at ${width}px: ${overflow}`);
    if ([320, 390, 741, 1280].includes(width)) {
      await page.screenshot({
        path: `${output}/${dark ? "dark" : "light"}-${width}.png`,
        fullPage: true,
        animations: "disabled",
      });
    }
  }
  await page.close();
}

async function compareLights() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 844 }, reducedMotion: "no-preference" });
  await page.goto(url + "#inside-fitpro");
  const art = page.getByTestId("coach-spotlight");
  await art.scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  const box = await art.boundingBox();
  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  const metrics = async () => Object.fromEntries(
    (await session.send("Performance.getMetrics")).metrics.map(({ name, value }) => [name, value])
  );
  const results = [];
  const treatments = {
    static: "display:none",
    css: "",
    pointer: "background:radial-gradient(circle 180px at var(--x) var(--y),#93dcffcc,#7cb1ff66 50%,transparent)",
  };
  const order = Object.keys(treatments);
  for (let trial = 1; trial <= 3; trial++) {
    for (const mode of order) {
      const style = await page.addStyleTag({
        content: `[data-testid="coach-spotlight"]::before { ${treatments[mode]} }`,
      });
      // Inject only the pointer prototype. No experiment code ships with the app.
      const stop = await art.evaluateHandle((element, mode) => {
        let writes = 0;
        let frame;
        function move(event) {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => {
            const rect = element.getBoundingClientRect();
            element.style.setProperty("--x", event.clientX - rect.left + "px");
            element.style.setProperty("--y", event.clientY - rect.top + "px");
            writes++;
          });
        }
        if (mode === "pointer") element.addEventListener("pointermove", move);
        return () => {
          cancelAnimationFrame(frame);
          element.removeEventListener("pointermove", move);
          element.style.removeProperty("--x");
          element.style.removeProperty("--y");
          return writes;
        };
      }, mode);
      const y = box.y + box.height / 2;
      await page.mouse.move(box.x + 10, y);
      await page.waitForTimeout(250);
      const before = await metrics();
      await page.mouse.move(box.x + box.width - 10, y, { steps: 60 });
      await page.waitForTimeout(100);
      const after = await metrics();
      await page.waitForTimeout(500);
      const idle = await metrics();
      results.push({
        mode, trial,
        taskMs: 1000 * (after.TaskDuration - before.TaskDuration),
        idleMs: 1000 * (idle.TaskDuration - after.TaskDuration),
        styles: after.RecalcStyleCount - before.RecalcStyleCount,
        layouts: after.LayoutCount - before.LayoutCount,
        writes: await stop.evaluate((cleanup) => cleanup()),
      });
      await stop.dispose();
      await page.mouse.move(1, 1);
      await style.evaluate((node) => node.remove());
    }
    order.push(order.shift());
  }
  console.table(results);
  await writeFile(`${output}/spot.json`, JSON.stringify(results, null, 2));
}

try {
  await checkLayout(false);
  await checkLayout(true);
  await compareLights();
} finally {
  await browser.close();
}
