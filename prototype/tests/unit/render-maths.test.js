import test from 'node:test'; import assert from 'node:assert/strict';
import { blurPlan } from '../../src/render/blur-plan.js';
import { compileProfile, focalPixels, displayLimit } from '../../../perception/js/perception.mjs';
import { PROFILES } from '../../../perception/js/profiles.generated.mjs';
test('the halving pyramid plus Gaussian adds up to the requested blur', () => { for (const s of [0.5, 1, 2, 3, 5, 9, 17, 33]) { const p = blurPlan(s); let v = (p.sigma * 2 ** p.level) ** 2; for (let i = 0; i < p.level; i++) v += 0.25 * 4 ** i; assert.ok(Math.abs(Math.sqrt(v) - s) / s < 0.02, `${s} -> ${Math.sqrt(v)}`); assert.ok(p.sigma < 2.6); } });
test('blur below a tenth of a pixel is skipped', () => assert.deepEqual(blurPlan(0.08), { level: 0, sigma: 0 }));
test('Research is never sharper than Cinematic', () => { for (const id of ['dog', 'honeybee']) assert.ok(compileProfile(PROFILES[id], 'research').sigmaDeg >= compileProfile(PROFILES[id], 'cinematic').sigmaDeg); });
test('blur in pixels scales with resolution so its visual angle does not change', () => { const c = compileProfile(PROFILES.honeybee, 'research'), px = (h, f) => (c.sigmaDeg * Math.PI) / 180 * focalPixels(h, f); assert.ok(Math.abs(px(1440, 74) / px(720, 74) - 2) < 1e-9); });
test('display limit is reported for the dog at 720, 1080 and 1440 lines', (t) => { for (const h of [720, 1080, 1440]) t.diagnostic(`${h} lines at 62 degrees: ${JSON.stringify(displayLimit(PROFILES.dog.parameters.acuityCpd.value, h, 62))}`); });
