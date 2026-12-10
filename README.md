# 🐯 புலி துரத்துது! — Vandalur Tiger Run

A Tamil Nadu–style endless runner for the browser. A man in veshti and angavastram sprints
down a village road past gopurams, coconut palms and paddy fields, while the Vandalur tiger
chases him. Jump over rocks, clay pots, bullock carts and cows; slide under festival garlands;
grab coconuts 🥥, bananas 🍌 and malli 🌼 to push the tiger back. If the tiger catches you, it's over.

Everything is drawn procedurally on a canvas and sounds are synthesised with WebAudio, so there are **no assets** to load.

## Controls
| Action | Keyboard | Touch |
|---|---|---|
| Jump (தாண்டு) | `Space` / `↑` / `W` | tap screen or JUMP button |
| Slide (குனி) | `↓` / `S` (hold) | hold SLIDE button |
| Pause / Mute | `P` or `Esc` / `M` | 🔊 button |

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
- `src/render.js` – canvas drawing
- `src/audio.js` – synthesised sound effects
- `src/main.js` – input, game loop, HUD
- `tests/` – unit tests · `e2e/` – Playwright tests
