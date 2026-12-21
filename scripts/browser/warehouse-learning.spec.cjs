const { test, expect } = require('@playwright/test');
const { train, initial } = require('../../api/warehouse-learning/learner');

test('warehouse learning is opt-in, excludes cost entries, persists and respects an outage', async ({page}) => {
  const posts = [];
  let saved = initial();
  const reports = [];
  await page.route('**/api/warehouse-learning*', async route => {
    const req = route.request();
    if (req.method() === 'POST') {
      posts.push(req.postDataJSON());
      saved = train(posts[0], posts[0].seed, saved);
    } else {
      reports.push(req.url());
    }
    const { round, samples, report } = saved;
    await route.fulfill({ json: { profile: '10.1.0.0.-1.18', version: 'fleetV1', round, samples, report } });
  });
  await page.goto('/warehouse.html');
  await page.locator('[data-tab="tests"]').click();
  await page.locator('#botPrice').fill('9500');
  await page.locator('[data-tab="sim"]').click();
  await page.locator('#offline').check();
  expect(reports.length).toBe(0);
  await page.locator('#learnLink').click();
  await expect(page.locator('#trainingStatus')).toContainText('first round');
  expect(posts).toEqual([]);
  await page.locator('#train').click();
  await expect(page.locator('#trainingStatus')).toContainText('Saved to Azure');
  expect(posts).toEqual([{n:10, offline:1, loop:0, rule:0, closed:-1, leg:18, seed:27}]);
  await expect(page.locator('#fixedPass')).toHaveText('8 / 24');
  await expect(page.locator('#planPass')).toHaveText('18 / 24');
  await expect(page.locator('#nextPlan')).toHaveText('10 → 10 → 10');
  await expect(page).toHaveURL(/warehouse[.]html#learning-outage$/);
  await expect(page.locator('#sharedCount')).toContainText('217 of 240');
  await page.reload();
  await expect(page.locator('#trainingStatus')).toContainText('Loaded from Azure');
  await expect(page.locator('#trainingCount')).toContainText('Round 1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#tryPlan').click();
  await expect(page.locator('#size')).toHaveText('11');
  await expect(page.locator('#offline')).toBeChecked();
  await expect(page.locator('#score')).toHaveText('95.0%');
  expect(posts.length).toBe(1);
});

test('automatic contributions require opt-in, stop on reset, and skip private timings', async ({page}) => {
  const posts = [];
  const reads = [];
  await page.route('**/api/warehouse-learning*', async route => {
    const req = route.request();
    if (req.method() === 'POST') {
      posts.push(req.postDataJSON());
      return route.fulfill({status:503,json:{ error: 'storage' }});
    }
    const profile = new URL(req.url()).searchParams.get('profile');
    reads.push(profile);
    await route.fulfill({ json: { profile, version:'fleetV1', round:0, samples:0, report:null } });
  });
  await page.goto('/warehouse.html#learning');
  await expect(page.locator('#trainingStatus')).toContainText('first round');
  await page.locator('#autoTrain').check();
  await page.locator('#toggleOutage').click();
  await expect(page.locator('#trainingStatus')).toContainText('Save unconfirmed', {timeout: 8000});
  await expect(page.locator('#evidence')).toBeHidden();
  await page.locator('[data-tab="model"]').click();
  await page.locator('#pick').fill('65');
  await page.locator('#apply button[type="submit"]').click();
  await page.locator('[data-tab="learning"]').click();
  await expect(page.locator('#train')).toBeDisabled();
  await expect(page.locator('#nextPlan')).toContainText('Local shift only');
  expect(reads).toEqual(['10.0.0.0.-1.18','10.1.0.0.-1.18']);
  await page.locator('#reset').click();
  await expect(page.locator('#autoTrain')).not.toBeChecked();
  await expect(page.locator('#fraction')).toHaveText('228 of 240 orders');
  expect(posts.length).toBe(1);
  expect(posts[0].offline).toBe(1);
});
