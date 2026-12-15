import { chromium } from "playwright";

// Diagnostic only. Count host article prop replacements on React commits
// without shipping DevTools instrumentation to visitors.

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 100,
    downloadThroughput: 200000,
    uploadThroughput: 100000,
  });
  await page.addInitScript(() => {
    window.stats = { commits: 0, articles: 0, events: [] };
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      inject: () => 1,
      onCommitFiberUnmount() {},
      onCommitFiberRoot(_, root) {
        window.stats.commits++;
        function visit(node) {
          if (
            node.type === "article" &&
            node.alternate &&
            node.memoizedProps !== node.alternate.memoizedProps
          )
            window.stats.articles++;
          for (let child = node.child; child; child = child.sibling)
            visit(child);
        }
        visit(root.current);
      },
    };
    new PerformanceObserver((list) =>
      window.stats.events.push(...list.getEntries().map((e) => e.duration)),
    ).observe({ type: "event", durationThreshold: 16 });
  });
  await page.goto(process.env.DAMTAP_TEST_URL ?? "http://127.0.0.1:3123/", {
    waitUntil: "networkidle",
  });
  const input = page.locator("#food-search");
  await input.focus();
  const metrics = async () =>
    Object.fromEntries(
      (await cdp.send("Performance.getMetrics")).metrics
        .filter((x) =>
          [
            "LayoutCount",
            "RecalcStyleCount",
            "TaskDuration",
            "LayoutDuration",
          ].includes(x.name),
        )
        .map((x) => [x.name, x.value]),
    );
  const before = await metrics();
  await page.evaluate(
    () => (window.stats = { commits: 0, articles: 0, events: [] }),
  );
  await input.pressSequentially("пицца", { delay: 100 });
  await page.waitForTimeout(250);
  const after = await metrics();
  console.log(
    await page.evaluate(() => window.stats),
    Object.fromEntries(
      Object.keys(before).map((k) => [k, after[k] - before[k]]),
    ),
  );
} finally {
  await browser.close();
}
