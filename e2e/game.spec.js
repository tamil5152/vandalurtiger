import { test, expect } from '@playwright/test';

const gameState = (page, fn) => page.evaluate(fn);

test.beforeEach(async ({ page }) => {
  // start every test clean, but only once per tab so reload tests keep their saved data
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('__e2e_init')) { localStorage.clear(); sessionStorage.setItem('__e2e_init', '1'); }
  });
  await page.goto('/');
});

test('menu shows the English title and a play button', async ({ page }) => {
  await expect(page).toHaveTitle(/Vandalur Tiger Run/);
  await expect(page.locator('#menu h1')).toContainText('Tiger Run');
  await expect(page.locator('#play')).toBeVisible();
  await expect(page.locator('#hud')).toBeHidden();
});

test('canvas actually renders the scene (not blank)', async ({ page }) => {
  await page.waitForTimeout(300);
  const colours = await page.evaluate(() => {
    const c = document.getElementById('game').getContext('2d');
    const seen = new Set();
    for (let x = 0; x < 960; x += 40) for (let y = 0; y < 540; y += 40) seen.add(c.getImageData(x, y, 1, 1).data.join(','));
    return seen.size;
  });
  expect(colours).toBeGreaterThan(6);
});

test('clicking RUN starts the game and the score climbs', async ({ page }) => {
  await page.click('#play');
  await expect(page.locator('#menu')).toBeHidden();
  await expect(page.locator('#hud')).toBeVisible();
  expect(await gameState(page, () => window.__tigerGame.state.status)).toBe('running');
  await page.waitForTimeout(700);
  expect(Number(await page.textContent('#score'))).toBeGreaterThan(5);
});

test('Space jumps and ArrowDown slides', async ({ page }) => {
  await page.keyboard.press('Space'); // starts the game
  await expect.poll(() => gameState(page, () => window.__tigerGame.state.status)).toBe('running');
  await page.keyboard.press('Space');
  await expect.poll(() => gameState(page, () => window.__tigerGame.state.player.y)).toBeGreaterThan(20);
  await expect.poll(() => gameState(page, () => window.__tigerGame.state.player.onGround), { timeout: 3000 }).toBe(true);
  await page.keyboard.down('ArrowDown');
  await expect.poll(() => gameState(page, () => window.__tigerGame.state.player.sliding)).toBe(true);
  await page.keyboard.up('ArrowDown');
  await expect.poll(() => gameState(page, () => window.__tigerGame.state.player.sliding)).toBe(false);
});

test('tiger catches you: game over screen, best score saved, can restart', async ({ page }) => {
  await page.click('#play');
  await page.waitForTimeout(400);
  await gameState(page, () => { window.__tigerGame.state.gap = 51; });
  await expect(page.locator('#over')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('#over h2')).toHaveText('The tiger caught you!');
  const finalScore = Number(await page.textContent('#final-score'));
  expect(finalScore).toBeGreaterThan(0);
  expect(await page.evaluate(() => Number(localStorage.getItem('puli.best')))).toBe(finalScore);
  await page.click('#again');
  await expect(page.locator('#over')).toBeHidden();
  expect(await gameState(page, () => window.__tigerGame.state.status)).toBe('running');
  expect(await gameState(page, () => window.__tigerGame.state.hits)).toBe(0);
});

test('collisions are wired up end-to-end (obstacle hit pushes tiger closer)', async ({ page }) => {
  await page.click('#play');
  const before = await gameState(page, () => {
    const s = window.__tigerGame.state;
    s.nextSpawn = 1e9;
    s.entities.push({ kind: 'obstacle', type: 'rock', x: 310, y: 0, w: 54, h: 44, hit: false });
    return s.gap;
  });
  await expect.poll(() => gameState(page, () => window.__tigerGame.state.hits)).toBe(1);
  expect(await gameState(page, () => window.__tigerGame.state.gap)).toBeLessThan(before - 60);
});

test('mute button toggles', async ({ page }) => {
  await page.click('#play');
  await page.click('#mute');
  await expect(page.locator('#mute')).toHaveText('🔇');
  await page.click('#mute');
  await expect(page.locator('#mute')).toHaveText('🔊');
});

test('touch controls appear on touch devices @mobile', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'mobile only');
  await page.tap('#play');
  await expect(page.locator('#btn-jump')).toBeVisible();
  await expect(page.locator('#btn-slide')).toBeVisible();
  await page.tap('#btn-jump');
  await expect.poll(() => gameState(page, () => window.__tigerGame.state.player.y)).toBeGreaterThan(10);
});

// ---- Page Visibility API ----
const setHidden = (page, hidden) => page.evaluate((h) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);
const dist = (page) => page.evaluate(() => window.__tigerGame.state.distance);

test('switching tabs pauses the run; coming back resumes it where it was (no restart)', async ({ page }) => {
  await page.click('#play');
  await page.evaluate(() => { window.__tigerGame.state.nextSpawn = 1e9; window.__tigerGame.state.gap = 380; });
  await page.waitForTimeout(600);

  await setHidden(page, true);
  await expect(page.locator('#pause')).toBeVisible();
  expect(await page.evaluate(() => window.__tigerGame.paused)).toBe(true);
  const frozenDist = await dist(page);
  const frozenScore = await page.evaluate(() => window.__tigerGame.state.score);
  await page.waitForTimeout(700);
  expect(await dist(page)).toBe(frozenDist); // nothing advanced while away

  await setHidden(page, false);
  await expect(page.locator('#countdown')).toBeVisible(); // 3-2-1 before it continues
  await expect(page.locator('#countdown')).toBeHidden({ timeout: 6000 });
  expect(await page.evaluate(() => window.__tigerGame.paused)).toBe(false);
  expect(await page.evaluate(() => window.__tigerGame.state.status)).toBe('running');
  await expect.poll(() => dist(page)).toBeGreaterThan(frozenDist + 50);
  expect(await page.evaluate(() => window.__tigerGame.state.score)).toBeGreaterThanOrEqual(frozenScore);
});

test('the tiger cannot catch you while the tab is hidden', async ({ page }) => {
  await page.click('#play');
  await page.evaluate(() => { window.__tigerGame.state.gap = 60; });
  await setHidden(page, true);
  const g = await page.evaluate(() => window.__tigerGame.state.gap);
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__tigerGame.state.gap)).toBe(g);
  expect(await page.evaluate(() => window.__tigerGame.state.status)).toBe('running');
});

test('manual pause with Esc, then RESUME button continues', async ({ page }) => {
  await page.click('#play');
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeVisible();
  await expect(page.locator('#pause-title')).toHaveText('Paused');
  await page.click('#resume');
  await expect(page.locator('#countdown')).toBeHidden({ timeout: 6000 });
  expect(await page.evaluate(() => window.__tigerGame.paused)).toBe(false);
});

test('reloading the page offers to resume the saved run instead of restarting', async ({ page }) => {
  await page.click('#play');
  await page.evaluate(() => { window.__tigerGame.state.nextSpawn = 1e9; window.__tigerGame.state.gap = 380; });
  await page.waitForTimeout(900);
  const before = await page.evaluate(() => ({ d: window.__tigerGame.state.distance, s: Math.floor(window.__tigerGame.state.score) }));
  await page.reload();
  await expect(page.locator('#pause')).toBeVisible();
  await expect(page.locator('#pause-title')).toHaveText('Welcome back!');
  await expect(page.locator('#menu')).toBeHidden();
  const after = await page.evaluate(() => ({ d: window.__tigerGame.state.distance, status: window.__tigerGame.state.status }));
  expect(after.status).toBe('running');
  expect(after.d).toBeGreaterThan(before.d * 0.8); // restored, not reset to 0
  await page.click('#resume');
  await expect(page.locator('#countdown')).toBeHidden({ timeout: 6000 });
  await expect.poll(() => dist(page)).toBeGreaterThan(after.d + 50);
});

test('a finished game is not offered for resume after reload', async ({ page }) => {
  await page.click('#play');
  await page.evaluate(() => { window.__tigerGame.state.gap = 51; });
  await expect(page.locator('#over')).toBeVisible({ timeout: 5000 });
  await page.reload();
  await expect(page.locator('#menu')).toBeVisible();
  await expect(page.locator('#pause')).toBeHidden();
});

// ---- day / night ----
test('the sky moves through the day/night cycle while playing and on each replay', async ({ page }) => {
  await page.click('#play');
  expect(await page.evaluate(() => window.__tigerGame.phaseTarget)).toBeLessThan(0.01);
  await page.evaluate(() => { window.__tigerGame.state.nextSpawn = 1e9; window.__tigerGame.state.gap = 390; });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__tigerGame.phaseTarget)).toBeGreaterThan(0.01); // drifts during play

  // replay -> next stage (dusk), eased in rather than snapped
  await page.evaluate(() => { window.__tigerGame.state.gap = 51; });
  await expect(page.locator('#over')).toBeVisible({ timeout: 5000 });
  await page.click('#again');
  const target = await page.evaluate(() => window.__tigerGame.phaseTarget);
  expect(target).toBeGreaterThanOrEqual(0.25);
  expect(target).toBeLessThan(0.3);
  await expect.poll(() => page.evaluate(() => window.__tigerGame.phase)).toBeGreaterThan(0.2);
});

test('the scene really gets darker at night', async ({ page }) => {
  const sample = () => page.evaluate(() => {
    const d = document.getElementById('game').getContext('2d').getImageData(20, 20, 1, 1).data;
    return d[0] + d[1] + d[2];
  });
  await page.click('#play');
  await page.evaluate(() => { window.__tigerGame.state.nextSpawn = 1e9; window.__tigerGame.state.gap = 390; });
  await page.waitForTimeout(300);
  const dayLight = await sample();
  await page.evaluate(() => window.__tigerGame.setPhase?.(0.5));
  await page.waitForTimeout(400);
  expect(await sample()).toBeLessThan(dayLight / 2);
});

// ---- character selection ----
test('menu offers three characters and Man is selected by default', async ({ page }) => {
  await expect(page.locator('.char')).toHaveCount(3);
  await expect(page.locator('[data-char="man"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('[data-char="lady"]')).toHaveAttribute('aria-checked', 'false');
  await expect(page.locator('[data-char="tiger"]')).toContainText('Runs from the elephant');
});

test('previews are drawn on the cards', async ({ page }) => {
  await page.waitForTimeout(300);
  const painted = await page.evaluate(() => [...document.querySelectorAll('.char canvas')].map((cv) => {
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const seen = new Set();
    for (let i = 0; i < d.length; i += 4 * 97) seen.add(`${d[i]},${d[i + 1]},${d[i + 2]}`);
    return seen.size;
  }));
  for (const n of painted) expect(n).toBeGreaterThan(5);
});

for (const [id, chaser] of [['man', 'tiger'], ['lady', 'tiger'], ['tiger', 'elephant']]) {
  test(`play as ${id}: chased by the ${chaser}`, async ({ page }) => {
    await page.click(`[data-char="${id}"]`);
    await expect(page.locator(`[data-char="${id}"]`)).toHaveAttribute('aria-checked', 'true');
    await page.click('#play');
    expect(await page.evaluate(() => window.__tigerGame.state.character)).toBe(id);
    await expect(page.locator('#chaser-label')).toHaveText(`${chaser[0].toUpperCase()}${chaser.slice(1)} distance`);
    await page.keyboard.press('Space');
    await expect.poll(() => gameState(page, () => window.__tigerGame.state.player.y)).toBeGreaterThan(20);
    await page.evaluate(() => { window.__tigerGame.state.gap = 51; });
    await expect(page.locator('#over')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('#over-title')).toHaveText(`The ${chaser} caught you!`);
  });
}

test('the chosen character is remembered after a reload and arrow keys switch it', async ({ page }) => {
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-char="lady"]')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-char="tiger"]')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowRight'); // wraps around
  await expect(page.locator('[data-char="man"]')).toHaveAttribute('aria-checked', 'true');
  await page.click('[data-char="tiger"]');
  await page.reload();
  await expect(page.locator('[data-char="tiger"]')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#menu-sub')).toContainText('elephant');
});

test('a resumed run keeps its character', async ({ page }) => {
  await page.click('[data-char="lady"]');
  await page.click('#play');
  await page.evaluate(() => { window.__tigerGame.state.nextSpawn = 1e9; window.__tigerGame.state.gap = 380; });
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.locator('#pause-title')).toHaveText('Welcome back!');
  expect(await page.evaluate(() => window.__tigerGame.state.character)).toBe('lady');
});
