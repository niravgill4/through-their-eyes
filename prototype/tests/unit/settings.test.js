import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
const mem = new Map(); globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const S = await import('../../src/game/settings.js');
test('settings survive a reload and new keys get defaults', () => { mem.set('tte.settings', JSON.stringify({ sensitivity: 2, binds: { use: 'KeyR' } })); const s = S.loadSettings(); assert.equal(s.sensitivity, 2); assert.equal(s.binds.use, 'KeyR'); assert.equal(s.binds.forward, 'KeyW'); assert.equal(s.landingAssist, true); });
test('damaged or foreign saves are ignored', () => { mem.set('tte.save', '{bad'); assert.equal(S.loadGame(), null); mem.set('tte.save', '{"version":99}'); assert.equal(S.loadGame(), null); S.saveGame({ animal: 'dog' }); assert.equal(S.loadGame().animal, 'dog'); S.clearGame(); assert.equal(S.loadGame(), null); });
test('storage that throws does not stop the game', () => { const g = globalThis.localStorage; globalThis.localStorage = { getItem() { throw 1; }, setItem() { throw 1; } }; assert.ok(S.loadSettings().binds); assert.equal(S.saveGame({}), false); globalThis.localStorage = g; });
test('every setting is shown in the menu and read by the game', () => {
  const read = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? read(`${d}/${e.name}`) : e.name.endsWith('.js') ? [[`${d}/${e.name}`, readFileSync(`${d}/${e.name}`, 'utf8')]] : [])); const all = read(new URL('../../src', import.meta.url).pathname), ui = all.find(([n]) => n.endsWith('ui/ui.js'))[1], rest = all.filter(([n]) => !/ui\/ui\.js|settings\.js/.test(n)).map(([, t]) => t).join('\n');
  for (const k of Object.keys(S.DEFAULTS)) { if (k !== 'binds') assert.ok(ui.includes(`'${k}'`), k + ' has no control'); assert.match(rest, new RegExp(`\\.${k}\\b`), k + ' is never used'); }
});
test('no two default keys clash and every action has a label', () => { const v = Object.values(S.DEFAULT_BINDS); assert.equal(new Set(v).size, v.length); for (const a in S.DEFAULT_BINDS) assert.ok(S.BIND_LABELS[a]); });
