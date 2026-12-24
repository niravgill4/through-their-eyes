import test from 'node:test'; import assert from 'node:assert/strict';
import { deal, Story } from '../../src/game/story.js';
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
test('every deal teaches the paying marking and puts exactly one match on the pair', () => {
  const seen = new Set();
  for (const a of [0.1, 0.9]) for (const b of [0.1, 0.9]) { const d = deal(seq(a, b)); assert.equal(d.uv.teach, d.reward); assert.equal(d.uv[d.side], d.reward); assert.notEqual(d.uv.left, d.uv.right); seen.add(d.reward + d.side); }
  assert.equal(seen.size, 4, 'left/right and marking both vary');
});
const sip = (s, id, t = 3) => { for (let i = 0; i < t * 30; i++) s.onFlower(id, true, true, 1 / 30); };
test('the encounter runs find, lifted, learn, choose, known', () => {
  const s = new Story({ random: seq(0.1, 0.9) }); assert.equal(s.canSwitch, false); s.dogNear(3); assert.equal(s.stage, 'find'); s.dogNear(1); assert.equal(s.stage, 'lifted'); s.becameBee(); assert.equal(s.stage, 'learn');
  sip(s, 'teach', 1); assert.equal(s.stage, 'learn', 'a short sip is not enough'); sip(s, 'teach'); assert.equal(s.stage, 'choose');
  const wrong = s.dealt.side === 'left' ? 'right' : 'left'; s.left(); sip(s, wrong); assert.equal(s.stage, 'choose'); assert.equal(s.misses, 1); s.left(); sip(s, s.dealt.side); assert.equal(s.stage, 'known'); assert.ok(s.events.some((e) => e.final));
});
test('drinking needs the disc and stillness', () => { const s = new Story(); s.stage = 'learn'; for (let i = 0; i < 200; i++) { s.onFlower('teach', false, true, 0.05); s.onFlower('teach', true, false, 0.05); } assert.equal(s.stage, 'learn'); });
test('a save restores the same deal and progress', () => { const s = new Story(); s.stage = 'choose'; s.misses = 2; const t = new Story({ save: JSON.parse(JSON.stringify(s.save())) }); assert.deepEqual(t.save(), s.save()); });
test('the first hint does not name the answer; word descriptions do', () => { const s = new Story(); s.stage = 'choose'; const k = (a) => a; assert.doesNotMatch(s.hint('bee', k, false), /sweet one/); assert.match(s.hint('bee', k, true), /sweet one/); });
