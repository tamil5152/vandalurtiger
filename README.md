# 🐯 Vandalur Tiger Run

A Tamil Nadu–style endless runner for the browser. A man in veshti and angavastram sprints
down a village road past gopurams, coconut palms and paddy fields, while the Vandalur tiger
chases him. Jump over rocks, clay pots, bullock carts and cows; slide under festival garlands;
grab coconuts 🥥, bananas 🍌 and malli 🌼 to push the tiger back. If the tiger catches you, it's over.

Everything is drawn procedurally on a canvas and sounds are synthesised with WebAudio, so the game loads **no image
or audio files** (only the site icons and the social preview image are static).

## Choose your character
| Character | Chased by |
|---|---|
| **Man** (veshti, shirt, angavastram) | the Vandalur tiger |
| **Lady** (saree, braid with jasmine, bangles) | the Vandalur tiger |
| **Tiger** | a decorated temple elephant |
| **Cheetah chase** (you are the man) | a cheetah |

Pick one on the start screen (click, or `←` `→`); your choice is remembered. Each character has its own hitbox,
so the tiger is wider and lower than the humans. The runs are built from real gait patterns: the humans sprint with a
planted foot, a flight phase and counter-swinging arms; the tiger and cheetah gallop (hind feet, stretched flight,
front feet, gathered with an arched back); the elephant ambles one foot at a time.

## Collecting
Coconuts, bananas and malli flowers are laid along the real path of a jump over each ground obstacle, at any game
speed. A well-timed jump catches all five for a **PERFECT** bonus. A jump pressed just before landing is remembered.
Quick pickups in a row build a combo (the chime rises).

## Controls
| Action | Keyboard | Touch |
|---|---|---|
| Jump  | `Space` / `↑` / `W` | tap screen or JUMP button |
| Slide  | `↓` / `S` (hold) | hold SLIDE button |
| Pause / resume · Mute | `P` or `Esc` · `M` | ⏸ button / RESUME · 🔊 button |

## Pause, resume & day/night
- **Page Visibility API:** switching tabs (or alt-tabbing away) pauses the run automatically. When you come back you get a 3-2-1 countdown and continue exactly where you left off. The tiger can't catch you while you're away.
- **Reload-safe:** the run is saved to `localStorage`, so reloading or a discarded mobile tab shows "Welcome back!" with a RESUME button instead of restarting. Finished games are not saved.
- **Day/night cycle:** the sky drifts day → dusk → night → dawn while you play, and every replay moves on to the next stage.

## Global leaderboard & analytics
See [`docs/HOW_IT_WORKS.md`](docs/HOW_IT_WORKS.md) for how they work and the Vercel setup. In short:
- Scores are verified by **replaying the run on the server**, stored in Upstash Redis. Needs `RUN_SIGNING_SECRET` plus the Upstash integration.
- Google Analytics 4 loads only after consent and only if `VITE_GA_MEASUREMENT_ID` is set.

## Develop
```bash
npm install
npm run dev        # local dev server
npm test           # unit tests (Vitest, game logic)
npm run test:e2e   # browser tests (Playwright, builds + serves the app)
npm run test:all   # everything
```

## Deploy on Vercel
Import the repo in Vercel; it is auto-detected as a Vite project (`vercel.json` is included):
build command `npm run build`, output directory `dist`.

## SEO
Page titles and descriptions, structured data, social preview, icons, web manifest, `how-to-play.html`, and (on Vercel)
canonical links, `sitemap.xml` and `robots.txt`. Set `VITE_SITE_URL` if you use a custom domain. To get listed, add
the site in Google Search Console and submit `sitemap.xml`.

## Layout
- `src/logic.js` – pure, deterministic game rules (physics, spawning, collisions, tiger distance)
- `src/daynight.js` – day/night cycle maths (phase, sky colours, darkness)
- `src/characters.js` – which character and chaser to draw; `src/art/` – their artwork and gaits
- `src/fx.js` – collect sparkles and score popups
- `src/scenery.js` – sky and landscape, painted into cached strips; `src/art/cache.js` – cached character poses
- `src/render.js` – canvas scene drawing
- `src/net.js`, `src/analytics.js` – leaderboard client, Google Analytics wrapper
- `api/` – Vercel serverless functions for the leaderboard (`api/_lib/` holds the logic and Redis store)
- `src/audio.js` – synthesised sound effects
- `src/main.js` – input, game loop, HUD
- `tests/` – unit tests · `e2e/` – Playwright tests
