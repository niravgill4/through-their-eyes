/** The C++ header and the shader file must agree with the JS module. Missing tools are reported as skipped. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as P from '../js/perception.mjs';
import { PROFILES } from '../js/profiles.generated.mjs';
const here = new URL('.', import.meta.url).pathname, tmp = mkdtempSync(join(tmpdir(), 'tte-'));
const has = c => !spawnSync(c, ['--version']).error;
const c = (id, preset) => P.compileProfile(PROFILES[id], preset);
const dog = c('dog'), bee = c('honeybee'), hawk = c('harris_hawk'), snake = c('western_diamondback');
const colours = [[0.8, 0.56, 0.02, 0.04], [0.8, 0.56, 0.02, 0.27], [0.05, 0.1, 0.45, 0.06], [1, 0.8, 0, 0], [0, 0, 1, 0.5], [0.3, 0.3, 0.3, 0.3]];
const close = (a, b, e) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) <= e * Math.max(1, Math.abs(b[i])), `value ${i}: ${x} vs ${b[i]}`));

test('C++ header matches JS', { skip: !has('g++') && 'g++ not installed' }, () => {
  const samples = []; for (let az = -30; az <= 30; az += 5) for (let el = -30; el <= 30; el += 5) samples.push({ az, el, weight: 1, tempK: Math.hypot(az, el) < 10 ? 303 : 313 });
  const want = [
    ...colours.flatMap(b => [...P.perceiveColour(dog, b), ...P.perceiveColour(bee, b)]),
    dog.sigmaDeg, bee.sigmaDeg, bee.chromaticSigmaDeg, P.gaussianMtf(7, 0.03),
    P.pixelsPerDegree(1440, 60, 700).radial, P.pixelsPerDegree(1440, 60, 700).tangential,
    P.displayLimit(1, 1440, 60).nyquistCpd, P.visualAngle(0.06, 0.2), P.detectionProbability(9, { thresholdDeg: 15 }),
    P.contrastSensitivity(20, { peak: 11.7, peakCpd: 6.5, acuityCpd: 42.8 }), P.contrastGain(0.1, 0.09),
    P.liguleUv(0.8, 0.78, { base: 0.04, tip: 0.27, edge: 0.12 }), P.landingSpeed(0.2, 3.26, 0.05, 1.2), P.discFill(9, 10),
    P.thermalCue(4, 6, samples, snake), P.cueStrength(-0.4, 0.3), P.stepSurfaceTemperature(318, 301, 20, 0.5, 10800, 60)];
  const lit = b => `{${b.join(',')}}`;
  writeFileSync(join(tmp, 't.cpp'), `#include "tte_perception.h"
#include "tte_profiles.generated.h"
#include <cstdio>
#include <vector>
using namespace tte; void p(double x){std::printf("%.12g\\n",x);} void p(Vec3 v){p(v.x);p(v.y);p(v.z);}
int main(){ namespace D=profiles::DogResearch; namespace B=profiles::HoneybeeResearch; namespace S=profiles::WesternDiamondbackResearch;
 const Bands cs[]={${colours.map(lit).join(',')}};
 for(auto&b:cs){p(PerceiveDog(b,D::CatchMatrix,D::DisplayMatrix));p(PerceiveBee(b,B::CatchMatrix));}
 p(SigmaFromAcuity(D::AcuityCpd,D::ModulationAtAcuity)); p(SigmaFromFwhm(B::AcceptanceFwhmDeg)); p(B::ChromaticSigmaDeg); p(GaussianMtf(7,.03));
 auto d=PixelsPerDegree(1440,60,700); p(d.radial);p(d.tangential);p(DisplayNyquistCpd(1440,60));p(VisualAngle(.06,.2));p(DetectionProbability(9,15,B::DetectSlope));
 p(ContrastSensitivity(20,11.7,6.5,42.8));p(ContrastGain(.1,.09));p(LiguleUv(.8,.78,.04,.27,.12));p(LandingSpeed(.2,3.26,.05,1.2));p(DiscFill(9,10));
 std::vector<ThermalSample> s={${samples.map(s => lit([s.az, s.el, s.tempK, 1])).join(',')}};
 p(ThermalCue(4,6,s.data(),(int)s.size(),S::SpreadFwhmDeg,S::SurroundFwhmDeg,{S::DirectionAzimuthDeg,S::DirectionElevationDeg,S::DirectionSigmaDeg}));
 p(CueStrength(-.4,.3));p(StepSurfaceTemperature(318,301,20,.5,10800,60));}`);
  execFileSync('g++', ['-std=c++14', '-Wall', '-Wextra', '-Werror', '-I', join(here, '../cpp'), join(tmp, 't.cpp'), '-o', join(tmp, 't')]);
  const got = execFileSync(join(tmp, 't')).toString().trim().split('\n').map(Number);
  assert.equal(got.length, want.length);
  close(got, want, 2e-6);
});

const glsl = readFileSync(join(here, '../shaders/tte_perception.glslh'), 'utf8');
const row = r => `TTE4(${r.map(x => x.toFixed(7)).join(',')})`, row2 = r => `TTE2(${r.map(x => x.toFixed(7)).join(',')})`;
const calls = [
  ...colours.map(b => `tteDog(${row(b)}, ${dog.catchMatrix.map(row).join(',')}, ${dog.displayMatrix.map(row2).join(',')})`),
  ...colours.map(b => `tteBeeFalseColour(tteBeeCatch(${row(b)}, ${bee.catchMatrix.map(row).join(',')}))`),
  'tteBeeFalseColour(tteBeeCombine(TTE3(0.1,0.2,0.6), TTE3(0.2,0.1,0.5)))',
  'TTE3(tteSigmaPixels(0.8, 1247.0, 700.0) * 0.01, tteContrastSensitivity(20.0, 11.7, 6.5, 42.8) * 0.1)',
  'TTE3(tteCueStrength(-0.4, 0.3), ttePitGain(TTE2(-50.0, 0.0), TTE3(20.0, 12.0, 30.0)), abs(tteThermalCue(308.0, 312.0, TTE2(0.0, 12.0), TTE3(20.0, 12.0, 30.0))) * 0.1)',
  'tteContrastBand(TTE3(0.05,0.05,0.05), TTE3(0.5,0.5,0.5), 0.1, 1.0)'];
const expected = [
  ...colours.map(b => P.perceiveColour(dog, b)), ...colours.map(b => P.perceiveColour(bee, b)),
  P.beeFalseColour(P.combineBeeScales([0.1, 0.2, 0.6], [0.2, 0.1, 0.5])),
  (() => { const d = P.pixelsPerDegree(1, 2 * Math.atan(0.5 / 1247) * 180 / Math.PI, 700); return [d.radial * 0.008, d.tangential * 0.008, P.contrastSensitivity(20, { peak: 11.7, peakCpd: 6.5, acuityCpd: 42.8 }) * 0.1]; })(),
  [P.cueStrength(-0.4, 0.3), P.pitDirectionalGain(-50, 0, snake.direction), Math.abs(P.radiantContrast(308, 312)) * 0.1],
  Array(3).fill(0.05 * P.contrastGain(0.1, 0.1))];

test('shader compiles as HLSL', { skip: !has('glslangValidator') && 'glslangValidator not installed' }, () => {
  writeFileSync(join(tmp, 't.frag'), `#define TTE_HLSL 1\n${glsl}\nfloat4 main(float4 pos : SV_Position) : SV_Target { float3 o = float3(0,0,0);\n${calls.map(x => `o += ${x};`).join('\n')}\nreturn float4(o, 1); }`);
  execFileSync('glslangValidator', ['-D', '-V', '-e', 'main', '-S', 'frag', '-o', join(tmp, 't.spv'), join(tmp, 't.frag')]);
});

let pw; try { pw = createRequire(import.meta.url)('playwright'); } catch { /* reported as a skip */ }
test('shader matches JS when run in WebGL2', { skip: !pw && 'playwright not installed' }, async () => {
  const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await b.newPage();
    const frag = `#version 300 es\nprecision highp float; out vec4 o;\n${glsl}\nvoid main(){ int i=int(gl_FragCoord.x); vec3 c=vec3(0.0);\n${calls.map((x, i) => `if(i==${i}) c=${x};`).join('\n')}\no=vec4(c,1.0);}`;
    const got = await page.evaluate(({ frag, n }) => {
      const gl = document.createElement('canvas').getContext('webgl2'); if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no float target');
      const pr = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.0-1.0;gl_Position=vec4(p,0,1);}'], [gl.FRAGMENT_SHADER, frag]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(pr, h); }
      gl.linkProgram(pr); gl.useProgram(pr);
      const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, n, 1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer()); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0);
      gl.viewport(0, 0, n, 1); gl.drawArrays(gl.TRIANGLES, 0, 3); const out = new Float32Array(4 * n); gl.readPixels(0, 0, n, 1, gl.RGBA, gl.FLOAT, out); return [...out];
    }, { frag, n: calls.length });
    expected.forEach((e, i) => close(got.slice(4 * i, 4 * i + 3), e, 2e-4));
  } finally { await b.close(); }
});
