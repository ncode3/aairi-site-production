const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const site = require('../../dist/staticwebapp.config.json');
const canonical = 'https://atlanta-robotics.org/warehouse';

test('warehouse simulates the same shift on mobile and desktop', async ({page}) => {
  const errors = [];
  const videos = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/\.mp4$/.test(request.url())) videos.push(request.url());
  });
  const labRoutes = site.routes.filter(r => r.route.replace(/\/+$/, '') === '/warehouse');
  expect(labRoutes).toEqual([{ route: '/warehouse', rewrite: '/warehouse.html' }]);
  const target = labRoutes[0].rewrite;
  // Match Azure's route and script policy on the plain static CI server.
  await page.route('**/warehouse', async route => {
    const response = await page.request.get(new URL(target, route.request().url()).href);
    await route.fulfill({ response, headers: {
      ...response.headers(),
      'Content-Security-Policy': site.globalHeaders['Content-Security-Policy']
        .replace('; upgrade-insecure-requests', '')
    } });
  });
  await page.goto('/warehouse');
  const score = page.locator('#score');
  await expect(score).toHaveText('95.0%');
  await expect(page.locator('#fraction')).toHaveText('228 of 240 orders');
  await expect(page.locator('#n0')).toHaveText('8');
  await expect(page.locator('#n1')).toHaveText('2');
  await page.evaluate(() => document.fonts.ready.then(() => true));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#upper').click();
  await expect(page.locator('#upper')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#play').click();
  await expect(page.locator('#clock')).not.toHaveText('02:02:00');
  await page.locator('#play').click();
  await page.locator('#offline').check();
  await expect(score).toHaveText('90.4%');
  await page.locator('#reset').click();
  await page.locator('#blocked').selectOption('2');
  await expect(score).toHaveText('92.5%');
  await page.locator('#reset').click();
  await page.locator('[data-rule="1"]').click();
  await expect(score).toHaveText('91.7%');
  await page.locator('#reset').click();
  await page.locator('#trace').click();
  await expect(page.locator('#orderStats')).toContainText('12m 15.5s');
  const download = page.waitForEvent('download');
  await page.locator('[data-dl="orders"]').click();
  const csv = fs.readFileSync(await (await download).path(), 'utf8');
  expect(csv.trim().split(/\r?\n/)).toHaveLength(241);
  await page.locator('[data-tab="tests"]').click();
  await expect(page.locator('#minFleet')).toHaveText('10 active robots');
  await page.locator('#allRows').click();
  await expect(page.locator('#cells button')).toHaveCount(64);
  await expect(page.locator('#stress')).toContainText('12 active', {timeout: 12000});
  await page.locator('[data-tab="model"]').click();
  await page.locator('#inc').click();
  await page.locator('#apply button[type="submit"]').click();
  await expect(page.locator('#minFleet')).toHaveText('12 active robots');
  expect(videos).toEqual([]);
  expect(errors).toEqual([]);
});

test('warehouse shares the public URL and loads video on demand', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: async data => {window.sharedLab = data.url;} });
  });
  await page.goto('/warehouse.html');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical);
  await page.locator('#share').click();
  expect(await page.evaluate(() => window.sharedLab)).toBe(canonical);
  await expect(page.locator('#movie')).not.toHaveAttribute('src', /.+/);
  await page.locator('#demo').click();
  await expect(page.locator('#clip')).toBeVisible();
  await expect(page.locator('#movie')).toHaveAttribute('src', 'assets/video/warehouse-challenge.mp4');
  const video = await page.request.get('/assets/video/warehouse-challenge.mp4');
  expect(video.ok()).toBeTruthy();
  expect((await video.body()).toString('ascii', 4, 8)).toBe('ftyp');
  await page.locator('#readFilm').click();
  await expect(page.locator('#filmtext')).toContainText('240 orders');
  await page.locator('#closevideo').click();
  await expect(page.locator('#clip')).not.toBeVisible();
});
