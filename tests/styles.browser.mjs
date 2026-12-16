import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright";

const origin = process.env.DAMTAP_TEST_URL ?? "http://127.0.0.1:3123";
const [run, reference] = process.argv.slice(2);
assert.match(run ?? "", /^[a-z0-9-]+$/i);
if (reference) assert.match(reference, /^[a-z0-9-]+$/i);
const root = "output/playwright/styles";
await mkdir(root, { recursive: true });
await mkdir(`${root}/${run}`);
const widths = (process.env.WIDTHS ?? "1920,1440,1280,1024,768,390,360")
  .split(",")
  .map(Number);
const browser = await chromium.launch();
let changed = 0;
async function capture(width) {
  const page = await browser.newPage({
    viewport: { width, height: width < 768 ? 844 : 1000 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  async function visit(path) {
    await page.goto(origin + path);
    await page.locator("main:not([aria-busy=true])").waitFor();
    if (path === "/") {
      await page.locator(".hero article").first().waitFor();
      await page.locator(".offer-section .offer-card").first().waitFor();
      await page.locator("#business").scrollIntoViewIfNeeded();
      await page.locator("#business img").first().waitFor();
      await page.locator("#how-it-works").scrollIntoViewIfNeeded();
      await page.locator("#how-it-works img:visible").first().waitFor();
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.images].map((img) => {
          img.loading = "eager";
          return img.decode();
        }),
      );
    });
  }
  async function shot(name, fullPage = false) {
    await page.waitForTimeout(350);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      name,
    );
    const file = `${name}-${width}.png`;
    const image = await page.screenshot({
      path: `${root}/${run}/${file}`,
      fullPage,
      animations: "disabled",
      mask: [page.locator("[role=timer]")],
    });
    if (
      reference &&
      !image.equals(await readFile(`${root}/${reference}/${file}`))
    ) {
      console.log("Review", file);
      changed++;
    }
  }
  try {
    await visit("/");
    await shot("home", true);
    if (reference) {
      const failures = await page.evaluate(() => {
        const probe = document.createElement("div");
        const expected = document.createElement("div");
        document.body.append(probe, expected);
        const utilities = {
          "background-color": [
            "bg-primary",
            "bg-primary-dark",
            "bg-cream",
            "bg-home",
            "bg-green-soft",
          ],
          color: ["text-text", "text-text-muted"],
          "border-color": ["border-border"],
          "border-radius": [
            "rounded-card",
            "rounded-button",
            "rounded-section",
          ],
          "box-shadow": ["shadow-card-hover"],
        };
        const errors = [];
        for (const [property, classes] of Object.entries(utilities)) {
          for (const candidate of classes) {
            probe.className = candidate;
            const token = candidate
              .replace(/^(bg|border|text)-/, "color-")
              .replace(/^rounded-/, "radius-");
            expected.style.setProperty(property, "var(--" + token + ")");
            const value = getComputedStyle(expected).getPropertyValue(property);
            const actual = getComputedStyle(probe).getPropertyValue(property);
            // Tailwind shadows include transparent inset and ring layers.
            if (
              !getComputedStyle(probe).getPropertyValue("--" + token) ||
              (property === "box-shadow"
                ? !actual.includes(value)
                : actual !== value)
            )
              errors.push(candidate);
          }
        }
        probe.remove();
        expected.remove();
        return errors;
      });
      assert.deepEqual(failures, []);
    }
    await page.locator("#business button").click();
    await page.getByRole("dialog").waitFor();
    await shot("dialog");
    await page.keyboard.press("Tab");
    assert.ok(
      await page
        .getByRole("dialog")
        .evaluate((el) => el.contains(document.activeElement)),
    );
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await visit("/offers");
    await page.locator(".catalogue-grid .offer-card").first().waitFor();
    await shot("catalogue", true);
    const href = await page.locator(".offer-open").first().getAttribute("href");
    await page
      .getByRole("combobox", { name: /^Сортировка/ })
      .filter({ visible: true })
      .click();
    await page.getByRole("option").first().waitFor();
    await shot("sort");
    await page.keyboard.press("Escape");
    if (width < 1024) {
      await page.getByRole("button", { name: /^Фильтры/ }).click();
      await page.getByRole("dialog").waitFor();
      await shot("drawer");
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
    }
    await page.getByRole("listbox").waitFor({ state: "hidden" });
    const input = page.getByPlaceholder("Найти блюдо, заведение или адрес...");
    await input.click();
    await input.fill("хлеб");
    await page
      .getByLabel("Подсказки поиска", { exact: true })
      .first()
      .waitFor();
    await shot("search");
    assert.ok(href);
    await visit(href);
    await shot("detail", true);
    await visit("/offers?favorites=true");
    await shot("favorites", true);
    await visit("/missing-page");
    await shot("missing", true);
    await page.mouse.move(0, 0);
    await page.keyboard.press("Tab");
    await page.locator('a[href="#main"]').first().waitFor();
    assert.ok(
      await page.evaluate(() =>
        document.activeElement.matches(":focus-visible"),
      ),
    );
    await shot("focus");
    await page.locator('main a[href="/offers"]').hover();
    await shot("hover");
    assert.deepEqual(errors, []);
    console.log("Captured", width);
  } finally {
    await page.close();
  }
}
try {
  for (let i = 0; i < widths.length; i += 2)
    await Promise.all(widths.slice(i, i + 2).map(capture));
  if (changed) process.exitCode = 1;
} finally {
  await browser.close();
}
