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
  await expect(page.locator('#menu .title')).toContainText('Tiger Run');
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

test('after game over you can switch character and run again as them', async ({ page }) => {
  await page.click('#play');
  await page.waitForTimeout(300);
  await gameState(page, () => { window.__tigerGame.state.gap = 51; });
  await expect(page.locator('#over')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('#over .char')).toHaveCount(4);
  await page.click('#over .char[data-char="tiger"]');
  await expect(page.locator('#over h2')).toHaveText('The tiger caught you!'); // result of the finished run is unchanged
  await page.click('#again');
  expect(await gameState(page, () => window.__tigerGame.state.character)).toBe('tiger');
  await expect(page.locator('#chaser-label')).toHaveText('Elephant distance');
  await expect(page.locator('#meter-m')).toContainText('m');
});

test('game over screen has a support link that opens in a new tab', async ({ page }) => {
  await page.click('#play');
  await page.waitForTimeout(300);
  await gameState(page, () => { window.__tigerGame.state.gap = 51; });
  await expect(page.locator('#over')).toBeVisible({ timeout: 5000 });
  const link = page.locator('#support');
  await expect(link).toBeVisible();
  await expect(link).toContainText('Buy me a coffee');
  await expect(link).toHaveAttribute('href', 'https://buymeacoffee.com/tamil_selvan');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/);
});

test('Buy me a coffee appears on the menu, in the top bar while playing, and on game over', async ({ page }) => {
  const href = 'https://buymeacoffee.com/tamil_selvan';
  await expect(page.locator('#support-menu')).toBeVisible();
  await expect(page.locator('#support-menu')).toHaveAttribute('href', href);
  await page.click('#play');
  await expect(page.locator('#support-hud')).toBeVisible();
  await expect(page.locator('#support-hud')).toHaveAttribute('href', href);
  await expect(page.locator('#support-hud')).toHaveAttribute('target', '_blank');
});

test('SEO basics: title, description, one h1, valid structured data, preview image', async ({ page, request }) => {
  await expect(page).toHaveTitle(/Vandalur Tiger Run/);
  const desc = await page.locator('meta[name="description"]').getAttribute('content');
  expect(desc.length).toBeGreaterThan(80);
  expect(desc.length).toBeLessThan(320);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('meta[property="og:title"]')).toHaveCount(1);
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
  const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  expect(ld['@type']).toBe('VideoGame');
  const img = await request.get('/og.png');
  expect(img.ok()).toBe(true);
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
  await expect(page.locator('#mute')).toHaveClass(/off/);
  await page.click('#mute');
  await expect(page.locator('#mute')).not.toHaveClass(/off/);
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
test('menu offers four characters and Man is selected by default', async ({ page }) => {
  await expect(page.locator('.char')).toHaveCount(4);
  await expect(page.locator('[data-char="cheetah"]')).toContainText('Man runs from the cheetah');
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

for (const [id, chaser] of [['man', 'tiger'], ['lady', 'tiger'], ['tiger', 'elephant'], ['cheetah', 'cheetah']]) {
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
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-char="cheetah"]')).toHaveAttribute('aria-checked', 'true');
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

// ---- global leaderboard (runs against the local API with an in-memory store) ----
async function playUntilCaught(page) {
  await page.click('#play');
  // no input: the tiger catches you naturally after a few seconds. (A real, un-hacked run so the server can replay it.)
  await expect(page.locator('#over')).toBeVisible({ timeout: 45_000 });
}

test('leaderboard: play, submit a score, see it ranked', async ({ page }) => {
  test.setTimeout(90_000);
  await expect(page.locator('#open-board')).toBeVisible(); // API is available
  await playUntilCaught(page);
  await expect(page.locator('#submit-form')).toBeVisible();
  const score = Number(await page.textContent('#final-score'));
  await page.fill('#name-input', 'E2E Runner');
  await page.click('#submit-score');
  await expect(page.locator('#submit-status')).toContainText('Ranked!', { timeout: 15_000 });
  await page.click('#open-board-over');
  const mine = page.locator('#board-list li.you');
  await expect(mine).toContainText('E2E Runner');
  await expect(mine).toContainText(String(score));
  await expect(page.locator('#board-me')).toContainText('Your best here');
  // tabs: this run was a Man run, so it is on the Man and "any" boards but not the Tiger board
  await page.click('[data-bc="tiger"]');
  await expect(page.locator('#board-list')).not.toContainText('E2E Runner');
  await page.click('[data-bc="man"]');
  await expect(page.locator('#board-list')).toContainText('E2E Runner');
  await page.keyboard.press('Escape');
  await expect(page.locator('#board')).toBeHidden();
  // the name is remembered next time
  await page.click('#again');
  expect(await page.evaluate(() => localStorage.getItem('puli.name'))).toBe('E2E Runner');
});

test('leaderboard: space bar types in the name box instead of restarting the game', async ({ page }) => {
  test.setTimeout(90_000);
  await playUntilCaught(page);
  await page.fill('#name-input', '');
  await page.focus('#name-input');
  await page.keyboard.type('Two Words');
  await expect(page.locator('#name-input')).toHaveValue('Two Words');
  await expect(page.locator('#over')).toBeVisible();
});

test('leaderboard: the server rejects a doctored run and a reused run', async ({ page }) => {
  test.setTimeout(90_000);
  await playUntilCaught(page);
  const run = await page.evaluate(() => ({ ...window.__tigerGame.lastRun }));
  const post = (body) => page.evaluate(async (b) => {
    const r = await fetch('/api/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
    return { status: r.status, body: await r.json() };
  }, body);
  const base = { seed: run.seed, character: run.character, issuedAt: run.token.issuedAt, sig: run.token.sig, name: 'Cheater', playerId: 'e2e-player-0001', claimed: run.score };
  // doctored: claim a huge score with the real recording
  expect((await post({ ...base, inputs: run.inputs, claimed: run.score + 99999 })).status).toBe(422);
  // doctored: a different recording (one extra jump at tick 0)
  const bad = await post({ ...base, sig: run.token.sig, inputs: [[0, 1], ...run.inputs], claimed: run.score });
  expect([409, 422]).toContain(bad.status); // already consumed or mismatching, never accepted
  // the genuine submission still works exactly once
  const first = await post({ ...base, inputs: run.inputs });
  expect([200, 409]).toContain(first.status);
  expect((await post({ ...base, inputs: run.inputs })).status).toBe(409);
});

test('leaderboard button is hidden when there is no API (plain static host)', async ({ page }) => {
  await page.route('**/api/**', (r) => r.fulfill({ status: 404, body: 'not found' }));
  await page.reload();
  await expect(page.locator('#open-board')).toBeHidden();
  await page.click('#play');
  expect(await page.evaluate(() => window.__tigerGame.runToken)).toBeNull();
  await page.evaluate(() => { window.__tigerGame.state.gap = 51; });
  await expect(page.locator('#over')).toBeVisible({ timeout: 5000 });
  await expect(page.locator('#submit-form')).toBeHidden();
});

// ---- fixed time step ----
test('the game records inputs and ticks (needed for server-side verification)', async ({ page }) => {
  await page.click('#play');
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => window.__tigerGame.state.inputs.length)).toBeGreaterThan(0);
  const s = await page.evaluate(() => ({ tick: window.__tigerGame.state.tick, first: window.__tigerGame.state.inputs[0] }));
  expect(s.first[1]).toBe(1);
  expect(s.first[0]).toBeLessThanOrEqual(s.tick);
});

// ---- Google Analytics ----
test.describe('Google Analytics', () => {
  test('no Measurement ID: no banner, nothing sent to Google', async ({ page }) => {
    const requests = [];
    page.on('request', (r) => { if (r.url().includes('googletagmanager')) requests.push(r.url()); });
    await expect(page.locator('#consent')).toBeHidden();
    await expect(page.locator('#cookie-settings')).toBeHidden();
    await page.click('#play');
    await page.waitForTimeout(300);
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => window.dataLayer)).toBeUndefined();
  });

  test.describe('with an ID configured', () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => { window.__GA_ID__ = 'G-TEST12345'; });
      await page.route('https://www.googletagmanager.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
      await page.reload();
    });

    test('asks for consent and sends nothing until accepted', async ({ page }) => {
      const requests = [];
      page.on('request', (r) => { if (r.url().includes('googletagmanager')) requests.push(r.url()); });
      await expect(page.locator('#consent')).toBeVisible();
      await page.click('#play');
      await page.waitForTimeout(300);
      expect(requests).toEqual([]);
      expect(await page.evaluate(() => window.dataLayer)).toBeUndefined();
    });

    test('after Accept: loads gtag and reports game events', async ({ page }) => {
      const req = page.waitForRequest((r) => r.url().includes('googletagmanager.com/gtag/js?id=G-TEST12345'));
      await page.click('#consent-yes');
      await req;
      await expect(page.locator('#consent')).toBeHidden();
      await page.click('[data-char="lady"]');
      await page.click('#play');
      await page.evaluate(() => { window.__tigerGame.state.gap = 51; });
      await expect(page.locator('#over')).toBeVisible({ timeout: 5000 });
      const events = await page.evaluate(() => window.dataLayer.map((a) => Array.from(a)).filter((a) => a[0] === 'event'));
      const names = events.map((e) => e[1]);
      expect(names).toEqual(expect.arrayContaining(['consent_granted', 'character_select', 'game_start', 'game_over']));
      const over = events.find((e) => e[1] === 'game_over')[2];
      expect(over).toMatchObject({ character: 'lady', cause: 'caught' });
      expect(over.score).toBeGreaterThanOrEqual(0);
    });

    test('after "No thanks": nothing is sent, and it is remembered', async ({ page }) => {
      const requests = [];
      page.on('request', (r) => { if (r.url().includes('googletagmanager')) requests.push(r.url()); });
      await page.click('#consent-no');
      await page.click('#play');
      await page.waitForTimeout(300);
      expect(requests).toEqual([]);
      await page.evaluate(() => { window.__tigerGame.state.gap = 51; }); // finish the run so a reload shows the menu
      await expect(page.locator('#over')).toBeVisible({ timeout: 5000 });
      await page.reload();
      await expect(page.locator('#consent')).toBeHidden();
      await expect(page.locator('#cookie-settings')).toBeVisible();
    });
  });
});

// ---- pause button, collecting and sounds ----
test('the on-screen pause button pauses and RESUME continues the same run', async ({ page }) => {
  await page.click('#play');
  await page.click('#pause-btn');
  await expect(page.locator('#pause')).toBeVisible();
  const tick = await page.evaluate(() => window.__tigerGame.state.tick);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__tigerGame.state.tick)).toBe(tick);
  await page.click('#resume');
  await expect(page.locator('#countdown')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__tigerGame.state.tick), { timeout: 8000 }).toBeGreaterThan(tick);
});

test('collecting a flower adds to the score without page errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.click('#play');
  await page.evaluate(() => {
    window.__tigerGame.state.entities.push({ kind: 'pickup', type: 'jasmine', x: 330, y: 20, w: 30, h: 30, points: 60, group: 0 });
  });
  await expect.poll(() => page.evaluate(() => window.__tigerGame.state.pickups)).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  expect(errors).toEqual([]);
});

test('search engines get icons, a manifest and an indexable how-to-play page', async ({ page, request }) => {
  for (const path of ['/favicon.svg', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png', '/site.webmanifest']) {
    expect((await request.get(path)).ok(), path).toBe(true);
  }
  await page.click('a.howto');
  await expect(page.locator('h1')).toHaveText('How to play Vandalur Tiger Run');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /coconut/);
});
