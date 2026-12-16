import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const origin = process.env.DAMTAP_TEST_URL ?? "http://127.0.0.1:3123";
const browser = await chromium.launch();
const results = {};

// Advisory thresholds from the production runs in the engineering report.
// Use the measured route class, never a hard-coded demo offer ID.
const budgets = {
  home: { js: 230000, images: 200000, requests: 45 },
  catalogue: { js: 280000, images: 260000, requests: 51 },
  detail: { js: 260000, images: 35000, requests: 40 },
  login: { js: 210000, images: 9000, requests: 26 },
};

function reportBudget(route, metrics) {
  const limits = { ...budgets[route], css: 25000, external: 0 };
  for (const [name, limit] of Object.entries(limits)) {
    if (metrics[name] > limit) {
      console.warn(
        `[performance] ${route} ${name} ${metrics[name]} > ${limit}`,
      );
    }
  }
}

async function measure(route, path) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  try {
    await page.addInitScript(() => {
      window.longTasks = [];
      new PerformanceObserver((list) => {
        for (const task of list.getEntries())
          window.longTasks.push(task.duration);
      }).observe({ type: "longtask", buffered: true });
    });
    await page.goto(origin + path);
    await page.waitForLoadState("networkidle");
    const metrics = await page.evaluate(() => {
      const resources = performance.getEntriesByType("resource");
      const bytes = (pattern) =>
        resources
          .filter((entry) => pattern.test(new URL(entry.name).pathname))
          .reduce((total, entry) => total + entry.transferSize, 0);
      const urls = resources.map((entry) => entry.name);
      return {
        js: bytes(/\.js$/),
        css: bytes(/\.css$/),
        images: bytes(/\/(image|[^/]+\.(webp|png|jpg|svg))$/),
        fonts: bytes(/\.woff2$/),
        requests: resources.length + 1,
        external: urls.filter(
          (url) =>
            /^https?:/.test(url) && new URL(url).origin !== location.origin,
        ).length,
        duplicates: urls.filter((url, index) => urls.indexOf(url) !== index)
          .length,
        longTasks: window.longTasks,
      };
    });
    results[route] = metrics;
    reportBudget(route, metrics);
    if (path !== "/offers") return null;
    return await page
      .locator(".offer-open")
      .first()
      .getAttribute("href", { timeout: 3000 })
      .catch(() => null);
  } finally {
    await page.close();
  }
}

try {
  await measure("home", "/");
  const detail = await measure("catalogue", "/offers");
  if (!detail) throw new Error("Expected a seeded catalogue");
  await measure("detail", detail);
  if (existsSync("app/auth/[mode]/page.tsx"))
    await measure("login", "/auth/login");
  console.table(results);
  await mkdir("output/playwright", { recursive: true });
  await writeFile(
    "output/playwright/performance.json",
    JSON.stringify(results, null, 2),
  );
} finally {
  await browser.close();
}
