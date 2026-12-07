import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Uses the existing node:test runner. Start DamTap before running test:responsive.
const origin = process.env.DAMTAP_TEST_URL ?? 'http://127.0.0.1:3000';
const output = new URL('../output/playwright/', import.meta.url);
const viewports = [[320, 568], [360, 800], [375, 812], [390, 844], [430, 932], [768, 1024], [1024, 768], [1440, 900]];

async function ready(page) {
  await page.locator('main').waitFor();
  await page.evaluate(() => document.fonts.ready);
  if (await page.locator('[role="timer"]').count()) {
    await page.waitForFunction(() => !document.querySelector('[role="timer"]').textContent.includes('--'));
  }
}
async function overflow(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `Page overflow: ${page.url()}`);
}
async function screenshot(page, name) {
  // Scroll through lazy illustrations before the full-page capture.
  for (const image of await page.locator('main img').all()) {
    await image.evaluate(img => window.scrollTo(0, img.getBoundingClientRect().top + window.scrollY));
    await image.evaluate(img => img.decode());
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: new URL(name, output).pathname, fullPage: true });
  await page.screenshot({ path: new URL(name.replace('.png', '-viewport.png'), output).pathname });
}
async function currentNav(page, href) {
  const selected = page.locator('.mobile-nav [aria-current]');
  await selected.waitFor({ state: 'attached' });
  assert.equal(await selected.count(), 1);
  if (href) assert.equal(await selected.getAttribute('href'), href);
  else assert.equal(await selected.getAttribute('aria-pressed'), 'true');
}

const metrics = [];
test('responsive marketplace in the rendered browser', { timeout: 240_000 }, async t => {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ channel: process.env.DAMTAP_BROWSER_CHANNEL, headless: true });
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    for (const [width, height] of viewports) {
      await t.test(`${width} × ${height}: home, catalogue, details, footer`, async () => {
        await page.setViewportSize({ width, height });
        await page.goto(origin);
        await ready(page);
        await overflow(page);
        assert.equal(await page.locator('.mobile-nav').isVisible(), width < 768);
        await currentNav(page, '/');
        const cards = page.locator('.offer-section .offer-card');
        assert.equal(await cards.count(), 6);
        const favoriteTarget = await cards.first().locator('.offer-favorite').boundingBox();
        assert.ok(favoriteTarget.width >= 44 && favoriteTarget.height >= 44);
        assert.ok(await cards.evaluateAll(elements => elements.every(card =>
          [...card.querySelectorAll('h3, .prices, .venue, .card-pickup, .countdown')].every(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1))));
        const columns = await page.locator('.offer-carousel-track').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
        if (width < 768) assert.equal(columns, 1);
        const first = await cards.first().boundingBox();
        const second = await cards.nth(1).boundingBox();
        if (width < 768) {
          assert.ok(Math.abs(first.x - second.x) < 1);
          assert.ok(second.y >= first.y + first.height);
          const photo = await cards.first().locator('.offer-image').boundingBox();
          assert.ok(photo.width >= width - 33, 'Mobile food photos fill the available card width');
          assert.ok(photo.height >= (width - 32) / 1.61, 'Food photos remain large enough to inspect');
        }
        metrics.push({ width, height, hero: await page.locator('.hero').evaluate(el => el.getBoundingClientRect().height), firstOfferY: Math.round(first.y) });
        await screenshot(page, `after-home-${width}.png`);
        for (const id of ['#how-it-works', '#business', '#about']) {
          await page.locator(id).scrollIntoViewIfNeeded();
          await currentNav(page, '/');
        }
        const lastFooterLink = page.locator('.site-footer a').last();
        await lastFooterLink.focus();
        if (width < 768) {
          const bottom = await lastFooterLink.boundingBox();
          const nav = await page.locator('.mobile-nav').boundingBox();
          assert.ok(bottom.y >= 64 && bottom.y + bottom.height <= nav.y + 1, 'Focused footer link is above fixed navigation');
        }
        // Every category remains reachable through the horizontal scroller.
        const lastCategory = page.getByRole('button', { name: 'Салаты 1 предложение', exact: true });
        await lastCategory.scrollIntoViewIfNeeded();
        await lastCategory.focus();
        await overflow(page);
        await page.goto(`${origin}/offers`);
        await ready(page);
        await overflow(page);
        await currentNav(page, '/offers');
        await screenshot(page, `after-offers-${width}.png`);
        const detail = page.locator('.catalogue-grid h3 a').first();
        await detail.click();
        await page.locator('.detail-summary').waitFor();
        await overflow(page);
        await currentNav(page, '/offers');
        assert.match(await page.locator('.detail-order-status').innerText(), /бронирование пока недоступны/);
        await screenshot(page, `after-detail-${width}.png`);
      });
    }
    await t.test('mobile search, category, filters, sorting, favorites, details and keyboard', async () => {
      await page.setViewportSize({ width: 430, height: 932 });
      await page.goto(origin);
      await ready(page);
      await page.getByRole('searchbox').fill('круассан');
      await page.getByRole('button', { name: 'Найти еду', exact: true }).click();
      await page.waitForURL(url => url.pathname === '/offers' && url.searchParams.get('q') === 'круассан');
      await page.waitForFunction(() => document.querySelectorAll('.catalogue-grid .offer-card').length === 1);
      await overflow(page);
      await page.goto(origin);
      await ready(page);
      const favorite = page.locator('.offer-section .offer-favorite').first();
      await favorite.click();
      assert.equal(await favorite.getAttribute('aria-pressed'), 'true');
      await page.locator('.mobile-nav button').click();
      await page.waitForURL(url => url.searchParams.get('favorites') === 'true');
      await page.waitForFunction(() => document.querySelector('.mobile-nav button')?.getAttribute('aria-pressed') === 'true');
      await currentNav(page, null);
      await page.waitForFunction(() => document.querySelectorAll('.catalogue-grid .offer-card').length === 1);
      await page.locator('.catalogue-grid h3 a').click();
      await page.getByRole('button', { name: 'Убрать из избранного', exact: true }).click();
      assert.equal(await page.getByRole('button', { name: 'Сохранить в избранное', exact: true }).getAttribute('aria-pressed'), 'false');
      await page.goto(origin);
      await ready(page);
      await page.getByRole('button', { name: 'Выпечка 3 предложения', exact: true }).click();
      await page.waitForURL(url => url.searchParams.get('category') === 'bakery');
      await page.waitForFunction(() => document.querySelectorAll('.catalogue-grid .offer-card').length === 3);
      await overflow(page);
      await page.goto(`${origin}/offers`);
      await ready(page);
      await page.getByRole('button', { name: 'Фильтры', exact: true }).click();
      const drawer = page.getByRole('dialog', { name: 'Фильтры', exact: true });
      await drawer.getByRole('combobox', { name: 'Район', exact: true }).click();
      await page.getByRole('option', { name: 'Есильский район', exact: true }).click();
      await page.getByRole('button', { name: /^Показать предложения/ }).click();
      await page.waitForURL(url => url.searchParams.get('district') === 'Есильский район');
      await page.waitForFunction(() => [...document.querySelectorAll('.catalogue-grid .card-location')].every(el => el.textContent === 'Есильский район'));
      assert.ok(await page.locator('.catalogue-grid .offer-card').count() > 0);
      await overflow(page);
      await page.getByRole('button', { name: 'Сбросить все', exact: true }).click();
      await page.waitForURL(url => !url.searchParams.has('district'));
      await page.getByRole('button', { name: 'Показать карту', exact: true }).click();
      await page.locator('.map-offer-list').waitFor();
      await overflow(page);
      await page.getByRole('button', { name: 'Показать карточки', exact: true }).click();
      await page.locator('.catalogue-grid').waitFor();
      await page.goto(origin);
      await ready(page);
      await page.getByRole('combobox', { name: 'Сортировка', exact: true }).click();
      await page.getByRole('option', { name: /Сначала дешевле/ }).click();
      const prices = await page.locator('.offer-section .prices strong').allTextContents();
      const numbers = prices.map(price => Number(price.replace(/[^0-9]/g, '')));
      assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b));
      const timer = page.locator('.countdown > span').first();
      const before = await page.locator('.offer-card').first().boundingBox();
      const oldTime = await timer.innerText();
      await page.waitForFunction(value => document.querySelector('.countdown > span').textContent !== value, oldTime);
      const after = await page.locator('.offer-card').first().boundingBox();
      assert.equal(before.height, after.height, 'Timer updates keep card height stable');
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.keyboard.press('Tab');
      assert.ok(await page.evaluate(() => document.activeElement.matches(':focus-visible')));
      const focusStyle = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
      assert.notEqual(focusStyle, 'none');
      await overflow(page);
    });
    await t.test('carousel keyboard navigation and resize preserve the mobile grid', async () => {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.goto(origin);
      await ready(page);
      const carousel = page.locator('.offer-carousel-viewport');
      await carousel.focus();
      await carousel.press('End');
      await page.waitForFunction(() => document.querySelector('.carousel-position')?.textContent.trim() === '5 / 5');
      await page.setViewportSize({ width: 430, height: 932 });
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.offer-carousel-track')).transform === 'none');
      assert.equal(await page.locator('.offer-carousel-track').evaluate(el => getComputedStyle(el).display), 'grid');
      const first = await page.locator('.offer-card').first().boundingBox();
      assert.equal(Math.round(first.x), 16);
      await overflow(page);
      await currentNav(page, '/');
    });
    await t.test('long Russian and Kazakh content reflows without clipping', async () => {
      await page.goto(origin);
      await ready(page);
      await page.locator('.offer-card h3 a').first().evaluate(el => { el.textContent = 'Большой вечерний набор свежей выпечки — Құнарлы тағам және көкөністер'; });
      for (const width of [320, 360, 430]) {
        await page.setViewportSize({ width, height: 800 });
        await overflow(page);
        assert.ok(await page.locator('.offer-card h3').first().evaluate(el => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1));
      }
    });
    await t.test('empty favorites and missing routes remain usable on mobile', async () => {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.goto(`${origin}/offers?favorites=true`);
      await ready(page);
      await currentNav(page, null);
      assert.equal(await page.locator('.catalogue-grid .offer-card').count(), 0);
      await overflow(page);
      await screenshot(page, 'after-empty-favorites-320.png');
      for (const path of ['/missing-page', '/offers/missing-offer']) {
        await page.goto(origin + path);
        await page.getByRole('heading', { level: 1 }).waitFor();
        await overflow(page);
        assert.ok(await page.getByRole('link', { name: 'Смотреть предложения', exact: true }).isVisible());
      }
    });
    assert.deepEqual(errors, [], 'No browser runtime errors');
  } finally {
    await writeFile(new URL('responsive-metrics.json', output), JSON.stringify(metrics, null, 2));
    await context.close();
    await browser.close();
  }
});
