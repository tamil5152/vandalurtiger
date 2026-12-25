# How the new features work

## 1. Fixed-step simulation and replays (the foundation)
The game used to advance by "however long the last frame took", so two computers could play the same inputs
slightly differently. Now `src/logic.js` always advances in **fixed ticks of 1/120 s** (`TICK`). Every jump or
slide you press is recorded as `[tick, code]`. A whole run is therefore just:

```
seed + character + list of [tick, input]
```

and replaying that list on any machine gives exactly the same run (the random numbers come from a seeded
generator, and nothing in the game uses the clock). This one idea powers three things:

- **Ranked scores:** the server replays your run to check the score.
- **Resume after reload:** the saved game is only `seed + inputs` (a few hundred bytes); it is replayed to bring you back to the same moment.
- **Tests:** a bot's run can be reproduced exactly.

## 2. Global leaderboard
```
 browser                          Vercel functions (/api)              Upstash Redis
 -------                          -----------------------              -------------
 press RUN  ── POST /api/run ───► signs "seed|character|start time"
            ◄── {issuedAt, sig} ─ with a secret (HMAC)
 play (inputs are recorded)
 caught ─── POST /api/score ────► 1. signature valid & not expired?
            {seed, inputs, name}  2. run not submitted before? ───────► SET used:<sig> NX
                                  3. REPLAY the run with the game code
                                  4. replay finished in a believable time?
                                  5. claimed score ≈ replayed score?
                                  6. write the SERVER's score ───────► ZADD lb:<char>:<period> GT
 open board ─ GET /api/leaderboard ► top 10 + your rank ◄────────────── ZRANGE .. REV / ZREVRANK
```
- **Why replay?** The browser can't be trusted (anyone can edit a score in dev tools). The server never takes the
  score from the browser: it recomputes it from the recording. Changing the recording changes the result, so the
  claimed score no longer matches and it is rejected.
- **Why the signed start?** It proves the run was started on this site and records *when*, so a 5-minute run
  can't be submitted 10 seconds after it started. Each signature works once.
- **Boards:** one sorted set per character and period (`any`, `man`, `lady`, `tiger`, `cheetah` × `day`, `week`, `all`).
  `ZADD … GT` keeps only each player's best. Daily/weekly boards expire automatically.
- **Players:** a random id in the browser's localStorage plus a nickname (2-16 safe characters, simple profanity
  filter). No accounts, no email.
- **Limit:** this stops forged and edited scores, but not a program that plays the real game very well in real
  time. That needs accounts/CAPTCHA, which is a possible later step.
- **Local development:** `npm run dev` / `preview` serve the same API handlers with an in-memory store (data
  resets on restart). On Vercel the leaderboard turns itself off, and the button disappears, until the database
  variables below are set.

### Set it up on Vercel
1. Vercel project → **Storage / Marketplace → Upstash Redis → Create** and connect it to this project.
   It adds `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL` / `KV_REST_API_TOKEN`) automatically.
2. **Settings → Environment Variables**: add `RUN_SIGNING_SECRET` = a long random string, for example the output of
   `openssl rand -hex 32`.
3. Redeploy. The 🏆 Leaderboard button appears once the API answers.

## 3. Google Analytics (GA4)
1. In Google Analytics create a **GA4 property** and a **web data stream** for your Vercel URL; copy the
   **Measurement ID** (looks like `G-XXXXXXXXXX`).
2. In Vercel add the environment variable `VITE_GA_MEASUREMENT_ID` = that ID, then redeploy
   (Vite bakes it into the build).
3. What visitors see: a small banner "We use Google Analytics…" with **Accept / No thanks**. The choice is
   remembered, and a "Cookie settings" link on the menu lets them change it.
- **Before consent, or with no ID, nothing is sent and Google's script isn't even downloaded.**
- Events sent after consent: `game_start`, `game_over` (character, score, duration, pickups, hits), `character_select`,
  `pause`, `resume`, `leaderboard_view`, `score_submit`, `consent_granted`.
- To see them: GA4 → Admin → DebugView while testing, then Reports → Engagement → Events. To chart by character/score,
  register `character` as a custom dimension and `score` as a custom metric (Admin → Custom definitions).
- Ad-blockers hide some visitors from GA; that's normal.

## 4. Realism: what changed and what it would take to go further
Done now (still hand-drawn vector art, improved motion):
- Feet no longer slide: the stride animation is locked to the ground speed (`phase = distance / stride`).
- Humans: knees and elbows bend the right way, a real flight phase, body bob and forward lean, counter-swinging arms.
- Tiger: transverse gallop with legs gathering and stretching, body rocking nose-up/nose-down and rising and sinking
  with each stride.
- Elephant: heavy lateral-sequence gait (never all feet off the ground, like the real animal), swinging trunk, flapping ears.
- Dust kicked up behind every runner.

Not possible from here: **photo-realistic** fur and skin. That needs real artwork (for example 3D models rendered to
sprite frames, see `docs/PLAN.md` option A). When you have such assets, only `src/characters.js` and `src/art/` need to change; the
game rules, leaderboard and analytics don't depend on how the characters are drawn.
