# Roadmap: global ranking, Google Analytics, realistic characters

Status: sections 0, 1 and 2 are **implemented** (see `HOW_IT_WORKS.md`). Section 3 is **partly done**: motion and gait were improved in vector art; photographic assets are still needed for real realism.
Suggested order: 0 → 2 → 1 → 3 (3 is independent and can run in parallel).

## 0. Foundation: deterministic, fixed-step simulation (needed for fair rankings)
Today `step(state, dt)` runs on a variable frame time, so the same inputs give slightly different runs on
different machines. A server cannot re-check a score unless the run is reproducible.
- Run the simulation in fixed ticks (e.g. 120 Hz) with an accumulator in `main.js`; rendering interpolates.
- Record inputs as `[tick, action]` (jump / slide-down / slide-up). The run is fully described by `seed + character + inputs`.
- Tests: same seed + same inputs ⇒ identical score on every run (`tests/logic.test.js` already has the seeded RNG).
- Effort: ~0.5 day. Risk: low (logic is already pure and DOM-free).

## 1. Global ranking (leaderboard)
**Needs a backend** (Vercel hosts static files, so a database + API is required).
- **Store:** Upstash Redis (Vercel Marketplace). Sorted sets fit leaderboards exactly:
  `ZADD lb:all:<character> score name`, `ZREVRANGE … 0 9`, `ZREVRANK` for "your rank".
  Extra keys per day/week for "Today" and "This week" boards. (Alternatives: Supabase/Neon Postgres if you want SQL or accounts later.)
- **API (Vercel serverless functions in `/api`):**
  - `POST /api/run` → returns `{ seed, runId, signature }` (HMAC signed, short expiry) when a game starts.
  - `POST /api/score` → `{ runId, signature, name, character, inputs[] }`. The server **replays the run with `src/logic.js`**
    (same code as the browser), recomputes the score, rejects mismatches, then writes to Redis.
  - `GET /api/leaderboard?character=man|lady|tiger|all&period=day|week|all` → top 10 + the caller's rank.
- **Anti-cheat:** server-side replay (above), one score per signed run, per-IP rate limit, max play-time/score plausibility,
  name length/charset limit + small profanity list. Nothing stops a determined bot driving the real game, but forged scores and
  devtools edits are blocked.
- **Identity & privacy:** nickname only, no accounts, no email; random anonymous id in `localStorage`. Optional Google sign-in later.
- **UI:** "Leaderboard" button on the menu; game-over panel with name box + "Submit score"; tabs per character and Today / All time;
  your row highlighted; offline/failed submit shows a retry instead of losing the score.
- **Env vars (Vercel):** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RUN_SIGNING_SECRET`.
- **Tests:** unit (replay verifier accepts real runs / rejects edited ones, name validation, rate limit), API handler tests with an
  in-memory store, Playwright with mocked `/api/*`.
- **Effort:** ~2–3 days. **You provide:** Vercel project access (add the Redis integration) and the signing secret.

## 2. Google Analytics (GA4)
- **You provide:** a GA4 property and its Measurement ID (`G-XXXXXXXXXX`). I can't create it or see it.
- Implementation: `src/analytics.js` wrapper, loads `gtag.js` only when `VITE_GA_MEASUREMENT_ID` is set (Vercel env var) and
  **after the visitor accepts a cookie banner** (Consent Mode v2, default denied; needed for EU/UK and good practice in India).
  Without an ID or consent every call is a no-op, so local dev and tests never send data.
- Events: `game_start {character}`, `game_over {character, score, duration_s, cause}`, `character_select`, `pause`/`resume`,
  `pickup_milestone`, `leaderboard_view`, `score_submit`, `share_click`. Register `character` and `score` as custom
  dimensions/metrics in GA4 to report on them.
- Tests: unit (wrapper no-ops without ID/consent, sends correct payloads), Playwright asserts `dataLayer` contents with a fake ID.
- Notes: ad-blockers hide ~20–40% of traffic from GA; use GA4 DebugView to verify after deploy. Add a short privacy note on the site.
- **Effort:** ~0.5–1 day.

## 3. Realistic tiger, human and elephant running
Honest limit: hand-coded canvas shapes (what the game uses now) can look polished but will not look *photo-realistic*. Real
realism comes from real-looking art driven by real motion data. Options:

| Option | Look | Effort | Notes |
|---|---|---|---|
| **A. Pre-rendered sprite sheets from 3D models (recommended)** | Realistic fur/skin/lighting, true run cycles | 3–5 days + assets | Rigged tiger, elephant, man, woman models (licensed / CC) animated in Blender (human run cycles from motion capture libraries; tiger gallop and elephant fast-walk from reference footage), rendered to transparent 10–16-frame strips per action (run, jump, slide/crouch, stumble, roar). Game just draws frames: small, fast, works on phones. |
| **B. Real-time 3D (Three.js + glTF)** | Fully realistic, real lighting, camera moves | 1–2 weeks | Needs animated glTF models (several MB) and a 3D scene instead of the current 2D parallax; heavier on low-end phones. |
| **C. Keep vector art, refine** | Better, still illustrated | 2–3 days | Cheapest, but not "so realistic". |

Biomechanics to respect whichever option: tiger = transverse gallop with a clear suspension phase and spine flex; human = sprint
cycle with flight phase and arm counter-swing; elephant = fast walk (an elephant never has all feet off the ground, so "running"
means a quick lateral-sequence stride, ears and trunk moving). **Foot speed must match scroll speed** (no foot-sliding), so animation
playback rate is driven by `state.speed`.
- Pipeline: Blender headless script → PNG strips → packed WebP atlas (<2 MB total) → `src/sprites.js` loader/animator;
  hitboxes re-tuned to the new silhouettes; vector art kept as fallback while images load.
- Tests: atlas manifest (frame counts per action), loader falls back cleanly, Playwright screenshot checks, bot still survives on all characters.
- **Blocker:** I can't download or create photographic assets from this environment. You'd supply the models/sprites (or allow the
  hosts so I can fetch CC-licensed ones) and confirm licences allow commercial hosting.

## Decisions needed from you
1. Database: Upstash Redis (recommended) or Supabase/Postgres?
2. Anti-cheat level: server replay verification (recommended) or simple trust-the-client?
3. GA4 Measurement ID, and OK to add a cookie-consent banner?
4. Realism route: A (sprite sheets from 3D, recommended), B (full 3D) or C (refined vector)? Who supplies the models/assets?
