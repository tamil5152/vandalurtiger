# 🐯 Vandalur Tiger Run

A Tamil Nadu–style endless runner for the browser. A man in veshti and angavastram sprints
down a village road past gopurams, coconut palms and paddy fields, while the Vandalur tiger
chases him. Jump over rocks, clay pots, bullock carts and cows; slide under festival garlands;
grab coconuts 🥥, bananas 🍌 and malli 🌼 to push the tiger back. If the tiger catches you, it's over.

Everything is drawn procedurally on a canvas and sounds are synthesised with WebAudio, so there are **no assets** to load.

## Choose your character
| Character | Chased by |
|---|---|
| **Man** (veshti, shirt, angavastram) | the Vandalur tiger |
| **Lady** (saree, braid with jasmine, bangles) | the Vandalur tiger |
| **Tiger** | a decorated temple elephant |

Pick one on the start screen (click, or `←` `→`); your choice is remembered. Each character has its own hitbox,
so the tiger is wider and lower than the humans. All of them use natural gaits: the humans run with a flight phase,
knees bending forward and counter-swinging arms; the tiger gallops; the elephant strides with a heavy, pillar-legged
walk while its ears flap and its trunk swings (it trumpets when close).

## Controls
| Action | Keyboard | Touch |
|---|---|---|
| Jump  | `Space` / `↑` / `W` | tap screen or JUMP button |
| Slide  | `↓` / `S` (hold) | hold SLIDE button |
| Pause / resume · Mute | `P` or `Esc` · `M` | RESUME button · 🔊 button |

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

## Layout
- `src/logic.js` – pure, deterministic game rules (physics, spawning, collisions, tiger distance)
- `src/daynight.js` – day/night cycle maths (phase, sky colours, darkness)
- `src/characters.js` – man, lady, tiger and elephant artwork and gaits
- `src/render.js` – canvas scene drawing
- `src/net.js`, `src/analytics.js` – leaderboard client, Google Analytics wrapper
- `api/` – Vercel serverless functions for the leaderboard (`api/_lib/` holds the logic and Redis store)
- `src/audio.js` – synthesised sound effects
- `src/main.js` – input, game loop, HUD
- `tests/` – unit tests · `e2e/` – Playwright tests
