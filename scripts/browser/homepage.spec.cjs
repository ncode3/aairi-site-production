const { test, expect } = require('@playwright/test');

async function expectTeachingStack(page) {
  const stack = page.locator('#stack');
  await stack.scrollIntoViewIfNeeded();
  await expect(stack.getByRole('heading', { level: 2 })).toHaveText('We start at the bottom of the stack.');
  const layers = stack.locator('.learning-layer');
  await expect(layers.locator('h3')).toHaveText([
    'Applications and agents', 'AI models', 'Runtimes', 'Compute', 'Physical infrastructure'
  ]);
  for (const layer of await layers.all()) {
    await expect(layer).toBeVisible();
    await expect(layer.locator('p')).toBeVisible();
  }
  const foundation = layers.last();
  await expect(foundation).toHaveClass(/learning-foundation/);
  await expect(foundation.locator('.learning-start')).toContainText('Students start here');
  const bounds = await layers.evaluateAll(items => items.map(item => {
    const rect = item.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
  }));
  const width = page.viewportSize().width;
  bounds.forEach((rect, index) => {
    expect(rect.left).toBeGreaterThanOrEqual(0);
    expect(rect.right).toBeLessThanOrEqual(width);
    if (index) expect(rect.top).toBeGreaterThanOrEqual(bounds[index - 1].bottom);
  });
}

test('homepage responds under CPU pressure and keeps video downloads opt-in', async ({ page, context }) => {
  const errors = [];
  const videoRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/\.mp4(?:\?|$)/.test(request.url())) videoRequests.push(request.url());
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('#upcoming-events-grid')).not.toBeEmpty();
  await expectTeachingStack(page);
  for (let sample = 0; sample < 3; sample++) {
    const delay = await page.evaluate(() => new Promise(resolve => {
      const start = performance.now();
      setTimeout(() => resolve(performance.now() - start), 100);
    }));
    expect(delay, 'browser main thread stalled').toBeLessThan(1500);
  }
  expect(videoRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('homepage stays readable while the icon library is stalled', async ({ page }) => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/assets/vendor/lucide.min.js', async route => {
    await gate;
    await route.abort();
  });
  await page.goto('/', { waitUntil: 'commit' });
  try {
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('#programs a[href="apply.html"]').first()).toBeVisible();
  } finally {
    release();
  }
  await page.waitForLoadState('domcontentloaded');
  await expectTeachingStack(page);
});

test('Robotics discovery leads to the on-demand warehouse demo and simulator', async ({ page }) => {
  await page.goto('/#programs');
  const robotics = page.locator('#programs article').filter({ hasText: 'Robotics discovery' });
  await robotics.getByRole('link', { name: /Watch the 90-second demo/ }).click();
  await expect(page).toHaveURL(/#autonomous-navigation$/);
  const demo = page.locator('#autonomous-navigation');
  const video = demo.locator('video');
  await expect(video).toBeInViewport();
  await expect(video).toHaveAttribute('poster', 'assets/warehouse/walkthrough-poster.jpg');
  await expect(video.locator('source')).toHaveAttribute('src', 'assets/warehouse/walkthrough-90s.mp4');
  await expect(video).toHaveJSProperty('preload', 'none');
  await expect(video).toHaveJSProperty('playsInline', true);
  await expect(video).toHaveJSProperty('autoplay', false);
  await expect(demo.getByRole('link', { name: 'Try the warehouse simulator' })).toHaveAttribute('href', '/warehouse');
  await expect(demo.getByRole('link', { name: 'Watch on YouTube' })).toHaveAttribute('href', 'https://youtu.be/stNPo3DddWY');
  expect(await demo.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);

  const play = demo.getByRole('button', { name: 'Play the 90-second warehouse demo' });
  await play.click();
  await expect(play).toBeHidden();
  await expect(video).toHaveJSProperty('controls', true);
  if (await video.evaluate(el => el.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"'))) {
    await expect.poll(() => video.evaluate(el => el.currentTime)).toBeGreaterThan(0);
    expect(await video.evaluate(el => el.duration)).toBeCloseTo(90, 1);
  }
});

test('warehouse demo points to YouTube if the local MP4 is unavailable', async ({ page }) => {
  await page.route('**/assets/warehouse/walkthrough-90s.mp4', route => route.abort());
  await page.goto('/#autonomous-navigation');
  const demo = page.locator('#autonomous-navigation');
  await demo.getByRole('button', { name: 'Play the 90-second warehouse demo' }).click();
  await expect(demo.getByRole('status')).toBeVisible();
  await expect(demo.getByRole('link', { name: 'Watch on YouTube' })).toBeVisible();
});

test('employers can watch the captioned film and start a paid internship inquiry', async ({ page }) => {
  await page.goto('/?utm_source=linkedin&utm_campaign=summer_2027#internships');
  const film = page.locator('#mission #internships video');
  await expect(film).toHaveAttribute('poster', 'images/aari-action/aari-paid-internships-2027.jpg');
  await expect(film.locator('source')).toHaveAttribute('src', 'assets/video/aari-paid-internships-2027.mp4');
  await expect(film.locator('track[kind="captions"][srclang="en"]')).toHaveAttribute('src', 'assets/video/aari-paid-internships-2027.en.vtt');
  await expect(film).toHaveJSProperty('controls', true);
  await expect(film).toHaveJSProperty('playsInline', true);
  await expect(film).toHaveJSProperty('preload', 'none');
  await expect(film).toHaveJSProperty('autoplay', false);
  await page.locator('#internships summary').click();
  await expect(page.locator('#internships details div')).toContainText('Paid internships over the summer');
  await page.locator('#internships summary').click();
  const host = page.getByRole('link', { name: 'Host a paid intern this summer' });
  await host.click();
  await expect(page).toHaveURL(/#partnership-form$/);
  const form = page.locator('#partnership-form');
  await expect(form.locator('[name="inquiry_type"]')).toHaveValue('Partnership');
  await expect(form.locator('[name="utm_source"]')).toHaveValue('linkedin');
  const reason = form.locator('[name="reason_for_inquiry"]');
  await expect(reason).toHaveValue('Host a paid AARI intern in summer 2027');
  await reason.fill('Our own project');
  await host.click();
  await expect(reason).toHaveValue('Our own project');
});
