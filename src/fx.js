// Short-lived visual effects for collecting and landing. Purely cosmetic: never part of the game rules.
import { GROUND_Y, PLAYER_X } from './logic.js';

const TAU = Math.PI * 2;
const COLOURS = { coconut: '#9ccc3c', banana: '#ffd21f', jasmine: '#ffffff' };

export function createFx() {
  let items = [];
  const add = (item) => { items.push({ age: 0, ...item }); if (items.length > 80) items.shift(); };
  const burst = (x, y, colour, count, speed) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + x;
      add({ kind: 'spark', x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 0.45, colour });
    }
  };
  return {
    clear() { items = []; },
    get count() { return items.length; },
    pickup({ type, points, y }, combo = 1) {
      const py = GROUND_Y - y;
      burst(PLAYER_X + 20, py, COLOURS[type] ?? '#fff', 8, 150);
      add({ kind: 'text', x: PLAYER_X + 34, y: py, text: combo > 1 ? `+${points} x${combo}` : `+${points}`, size: 22, life: 0.7, colour: '#fff3a0' });
    },
    perfect(points) {
      burst(PLAYER_X, GROUND_Y - 190, '#ffd21f', 16, 260);
      add({ kind: 'text', x: PLAYER_X + 40, y: GROUND_Y - 250, text: `PERFECT! +${points}`, size: 38, life: 1.3, colour: '#ffd21f' });
    },
    land() {
      for (let i = -3; i <= 3; i++) if (i) add({ kind: 'dust', x: PLAYER_X + i * 6, y: GROUND_Y - 3, vx: i * 45 - 60, vy: -18, life: 0.4 });
    },
    draw(c, dt) {
      items = items.filter((p) => (p.age += dt) < p.life);
      for (const p of items) {
        const k = p.age / p.life;
        if (p.kind === 'text') {
          const pop = p.age < 0.12 ? 0.7 + p.age * 3 : 1.06 - Math.min(0.06, (p.age - 0.12) * 0.4);
          c.save();
          c.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
          c.translate(p.x, p.y - k * 46);
          c.scale(pop, pop);
          c.font = `800 ${p.size}px Poppins, system-ui, sans-serif`;
          c.textAlign = 'center';
          c.lineJoin = 'round';
          c.strokeStyle = '#4a1a5c';
          c.lineWidth = 6;
          c.strokeText(p.text, 0, 0);
          c.fillStyle = p.colour;
          c.fillText(p.text, 0, 0);
          c.restore();
          continue;
        }
        const x = p.x + p.vx * p.age, y = p.y + p.vy * p.age;
        c.fillStyle = p.kind === 'dust' ? `rgba(196,156,104,${0.55 * (1 - k)})` : p.colour;
        c.globalAlpha = p.kind === 'dust' ? 1 : 1 - k;
        c.beginPath();
        c.arc(x, y, p.kind === 'dust' ? 4 + k * 9 : 5 * (1 - k) + 1, 0, TAU);
        c.fill();
        c.globalAlpha = 1;
      }
    },
  };
}
