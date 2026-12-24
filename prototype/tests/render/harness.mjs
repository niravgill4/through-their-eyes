import { createRequire } from 'node:module'; import { existsSync, mkdirSync, writeFileSync } from 'node:fs'; import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
/** Opens the built game with a hand-cranked clock. Input goes through the same Input object a player uses. */
export async function open({ w = 960, h = 540, quality = 'low', out = ROOT + 'release/captures' } = {}) {
  if (!existsSync(ROOT + 'dist/index.html')) throw new Error('Run "npm run build" first'); mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] }); const p = await b.newPage({ viewport: { width: w, height: h } }); const errors = []; p.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack ?? '').slice(0, 300))); p.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 800)));
  await p.addInitScript((q) => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('tte.settings', JSON.stringify({ quality: q, autoScale: false })); } }, quality); const url = pathToFileURL(ROOT + 'dist/index.html').href + '?test=1'; await p.goto(url); await p.waitForFunction(() => globalThis.game?.mode === 'title', null, { timeout: 90000 });
  await p.evaluate(() => {
    const g = game; g.input.forced = new Set(); let id = 0;
    g.press = (a) => g.input.hit.add(a); g.run = (s, dt = 1 / 30) => { for (let i = 0; i < Math.round(s / dt); i++) g.tick(dt); };
    // Autopilot: aims with look input and holds movement keys, exactly as a player would.
    g.aim = (yaw, pitch) => { const c = g.animal === 'dog' ? g.dog : g.bee; let d = yaw - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); g.input.look[0] = Math.max(-0.12, Math.min(0.12, -d)); g.input.look[1] = Math.max(-0.12, Math.min(0.12, c.pitch - pitch)); return Math.abs(d); };
    g.walkTo = (x, z, r = 0.35, max = 25) => { for (let t = 0; t < max; t += 1 / 30) { const dx = x - g.dog.x, dz = z - g.dog.z; if (Math.hypot(dx, dz) < r) break; const e = g.aim(Math.atan2(-dx, -dz), -0.1); e < 0.5 ? g.input.forced.add('forward') : g.input.forced.delete('forward'); g.tick(1 / 30); } g.input.forced.delete('forward'); g.run(0.4); return Math.hypot(x - g.dog.x, z - g.dog.z); };
    g.flyTo = (fn, stop, max = 20) => { let t = 0; for (; t < max; t += 1 / 60) { const q = fn(), d = q.clone().sub(g.bee.p); if (g.bee.on || d.length() < stop) break; const e = g.aim(Math.atan2(-d.x, -d.z), Math.asin(Math.max(-1, Math.min(1, d.y / d.length())))); e < 0.6 ? g.input.forced.add('forward') : g.input.forced.delete('forward'); g.tick(1 / 60); } g.input.forced.delete('forward'); return { t, d: fn().distanceTo(g.bee.p), on: g.bee.on?.host.name ?? null }; };
    g.landOn = (name) => { const f = g.W[name]; const a = g.flyTo(() => f.centre.clone().addScaledVector(f.normal, 0.28), 0.05); const b = g.flyTo(() => f.centre.clone(), 0.001, 12); return { ...b, approach: a.t }; };
  });
  const shot = async (name) => { const u = await p.evaluate(() => { game.draw(true); return document.getElementById('view').toDataURL('image/png'); }); writeFileSync(`${out}/${name}.png`, Buffer.from(u.split(',')[1], 'base64')); };
  return { b, p, errors, shot, ev: (f, a) => p.evaluate(f, a), close: () => b.close() };
}
