import { test, expect } from '@playwright/test';

const gameState = (page, fn) => page.evaluate(fn);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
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
