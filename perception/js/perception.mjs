/**
 * Through Their Eyes: canonical perception math. Dependency-free ES module (browser and Node).
 * cpp/tte_perception.h and shaders/tte_perception.glslh mirror these functions; test/ checks they agree.
 *
 * Conventions
 *  - Bands are linear light, order [R, G, B, U] (an RGBA target with UV in alpha). A white reflector in the scene light is 1 in every band.
 *  - U is authored UV data. No function here derives it from R, G or B.
 *  - Angles are degrees of visual angle, spatial frequency is cycles per degree (cpd).
 *  - Temperatures are kelvin, time is seconds.
 */
const D2R = Math.PI / 180;
const LN2 = Math.log(2);
const FWHM_TO_SIGMA = 1 / (2 * Math.sqrt(2 * LN2));
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------- spectral reference path ----------

/** Govardovskii et al. 2000 vitamin-A1 pigment template (alpha + beta), not normalised to peak. */
export function pigmentTemplate(wl, lmax) {
  const x = lmax / wl;
  const a = 0.8795 + 0.0459 * Math.exp(-((lmax - 300) ** 2) / 11940);
  const alpha = 1 / (Math.exp(69.7 * (a - x)) + Math.exp(28 * (0.922 - x)) + Math.exp(-14.9 * (1.104 - x)) + 0.674);
  if (lmax < 400) return alpha;
  const lb = 189 + 0.315 * lmax, b = -40.5 + 0.195 * lmax;
  return alpha + 0.26 * Math.exp(-(((wl - lb) / b) ** 2));
}

/** Photon catch relative to a white reflector: integral(R I S wl) / integral(I S wl). Equal wavelength steps. */
export function quantumCatch(wl, reflectance, illuminantEnergy, sensitivity) {
  let n = 0, d = 0;
  for (let i = 0; i < wl.length; i++) {
    const w = illuminantEnergy[i] * wl[i] * sensitivity[i];
    n += reflectance[i] * w; d += w;
  }
  return n / d;
}

// ---------- real-time band path ----------

/** Receptor catches from [R,G,B,U]. If uv is null or undefined, the profile's constant fallback is used. */
export function receptorCatches(matrix, [r, g, b, u], uvFallback = 0) {
  const uv = u ?? uvFallback;
  return matrix.map(m => Math.max(0, m[0] * r + m[1] * g + m[2] * b + m[3] * uv));
}

/** von Kries: divide each catch by the catch of the adapting field. */
export const vonKries = (q, adapt) => q.map((v, i) => v / Math.max(adapt[i], 1e-6));

/**
 * Dog display. Finds the colour with R = G whose S and L catches equal the input's, so the output is a
 * metamer of the scene under the dog model. Out-of-gamut colours move toward the grey of equal L catch.
 */
export function dichromatDisplay([s, l], displayMatrix) {
  let y = displayMatrix[0][0] * s + displayMatrix[0][1] * l;
  let b = displayMatrix[1][0] * s + displayMatrix[1][1] * l;
  const low = Math.min(y, b);
  if (low < 0) { const t = l / (l - low); y = l + (y - l) * t; b = l + (b - l) * t; }
  return [y, y, b];
}

/** Bee false colour: green receptor in red, blue receptor in green, UV receptor in blue. */
export const beeFalseColour = ([uv, b, g]) => [g, b, uv];

/** Fine detail from the green receptor, colour from the coarser chromatic pooling. */
export function combineBeeScales(fine, coarse) {
  const k = fine[2] / Math.max(coarse[2], 1e-5);
  return [coarse[0] * k, coarse[1] * k, fine[2]];
}

// ---------- spatial detail ----------

export const sigmaFromFwhm = fwhmDeg => fwhmDeg * FWHM_TO_SIGMA;
export const gaussianMtf = (cpd, sigmaDeg) => Math.exp(-2 * (Math.PI * sigmaDeg * cpd) ** 2);
/** Blur that leaves `modulation` of a grating's contrast at the acuity limit. */
export const sigmaFromAcuity = (acuityCpd, modulation) => Math.sqrt(-Math.log(modulation) / 2) / (Math.PI * acuityCpd);

export const focalPixels = (heightPx, vfovDeg) => heightPx / (2 * Math.tan(vfovDeg * D2R / 2));
/** Pixels per degree along and across the radius, for a point offsetPx from the optical axis (perspective). */
export function pixelsPerDegree(heightPx, vfovDeg, offsetPx = 0) {
  const f = focalPixels(heightPx, vfovDeg), k = (offsetPx / f) ** 2;
  return { radial: f * (1 + k) * D2R, tangential: f * Math.sqrt(1 + k) * D2R };
}
/** What the rendered image can carry at the screen centre, compared with the species limit. */
export function displayLimit(acuityCpd, renderHeightPx, vfovDeg) {
  const nyquistCpd = pixelsPerDegree(renderHeightPx, vfovDeg).radial / 2;
  return { nyquistCpd, limited: nyquistCpd < acuityCpd, reproducible: Math.min(1, nyquistCpd / acuityCpd) };
}
export const visualAngle = (size, distance) => 2 * Math.atan(size / (2 * distance)) / D2R;

/** Probability of choosing correctly in a two-choice task. Passes through pAtThreshold at thresholdDeg. */
export function detectionProbability(angleDeg, { thresholdDeg, pAtThreshold = 0.6, chance = 0.5, lapse = 0.05, slope = 4 }) {
  if (angleDeg <= 0) return chance;
  const span = 1 - chance - lapse;
  const h = (pAtThreshold - chance) / span;
  const mid = Math.log(thresholdDeg) - Math.log(h / (1 - h)) / slope;
  return chance + span / (1 + Math.exp(-slope * (Math.log(angleDeg) - mid)));
}

/** Contrast sensitivity: log parabola above the peak reaching 1 at the acuity limit, flat below the peak. */
export function contrastSensitivity(cpd, { peak, peakCpd, acuityCpd }) {
  if (cpd <= peakCpd) return peak;
  const t = Math.log(cpd / peakCpd) / Math.log(acuityCpd / peakCpd);
  return peak ** (1 - t * t);
}
/** Soft contrast loss: half the contrast survives at threshold, nearly all of it well above. */
export function contrastGain(contrast, threshold) {
  const c2 = contrast * contrast;
  return c2 / (c2 + threshold * threshold);
}

// ---------- honeybee flowers and landing ----------

/** UV reflectance along a ligule. t is 0 at the base and 1 at the tip; luvp is the absorbing fraction. */
export function liguleUv(t, luvp, { base, tip, edge }) {
  if (luvp >= 1) return base;
  if (luvp <= 0) return tip;
  const x = clamp((t - (luvp - edge / 2)) / edge, 0, 1);
  return base + (tip - base) * x * x * (3 - 2 * x);
}
/** Assisted approach speed: constant relative expansion rate r = v / distance, with a touchdown floor. */
export const landingSpeed = (distance, expansionRate, touchdown, max) => clamp(expansionRate * distance, touchdown, max);

// ---------- rattlesnake thermal sense ----------

/** Radiant contrast of a blackbody surface against its background, as an equivalent temperature step. */
export const radiantContrast = (tempK, backgroundK) => (tempK ** 4 - backgroundK ** 4) / (4 * backgroundK ** 3);
/** Response at the centre of a uniform disc after Gaussian spreading; small targets fade. */
export function discFill(diameterDeg, fwhmDeg) {
  const s = sigmaFromFwhm(fwhmDeg), a = diameterDeg / 2;
  return 1 - Math.exp(-(a * a) / (2 * s * s));
}
/** Sensitivity by direction from the snout: azimuth is unsigned, so left and right pits mirror. */
export function pitDirectionalGain(azDeg, elDeg, { azimuthDeg, elevationDeg, sigmaDeg }) {
  const da = Math.max(0, Math.abs(azDeg) - azimuthDeg), de = elDeg - elevationDeg;
  return Math.exp(-(da * da + de * de) / (2 * sigmaDeg * sigmaDeg));
}
/** The only surface a pit can receive heat from along a ray is the nearest opaque one. */
export const visibleSurface = hits => hits.reduce((a, h) => (h && (!a || h.distance < a.distance) ? h : a), null);
/**
 * Broad centre-minus-surround thermal cue in equivalent kelvin at direction (az, el).
 * samples: [{az, el, tempK, weight}], one per ray, already reduced with visibleSurface.
 */
export function thermalCue(az, el, samples, { spreadFwhmDeg, surroundFwhmDeg, direction }) {
  const sc = sigmaFromFwhm(spreadFwhmDeg), ss = sigmaFromFwhm(surroundFwhmDeg);
  let c = 0, cw = 0, s = 0, sw = 0;
  for (const p of samples) {
    const d2 = (p.az - az) ** 2 + (p.el - el) ** 2, w = p.weight ?? 1, e = p.tempK ** 4;
    const wc = w * Math.exp(-d2 / (2 * sc * sc)), ws = w * Math.exp(-d2 / (2 * ss * ss));
    c += wc * e; cw += wc; s += ws * e; sw += ws;
  }
  if (!cw || !sw) return 0;
  const tc = (c / cw) ** 0.25, ts = (s / sw) ** 0.25;
  return radiantContrast(tc, ts) * pitDirectionalGain(az, el, direction);
}
/** 0 to 1 strength of a cue; 0.5 at threshold, no hard edge. */
export const cueStrength = (contrastK, thresholdK) => contrastGain(Math.abs(contrastK), thresholdK);

/** Exact step of dT/dt = (Teq - T) / tau, so the result does not depend on frame rate. */
export function stepSurfaceTemperature(tempK, airK, solarRiseK, sunlit, tauSeconds, dt) {
  const eq = airK + solarRiseK * clamp(sunlit, 0, 1);
  return eq + (tempK - eq) * Math.exp(-dt / tauSeconds);
}

// ---------- profiles ----------

const v = p => (p && typeof p === 'object' && 'value' in p ? p.value : p);

/** Flatten a profile and preset into plain numbers ready to use as uniforms. */
export function compileProfile(profile, presetName = 'research') {
  const preset = profile.presets[presetName];
  if (!preset) throw new Error(`${profile.id}: unknown preset "${presetName}"`);
  const out = { id: profile.id, version: profile.profileVersion, preset: presetName, mode: profile.displayMode };
  for (const [k, p] of Object.entries(profile.parameters)) out[k] = v(p);
  for (const [k, p] of Object.entries(preset)) out[k] = v(p);
  const scale = out.blurScale ?? 1;
  if (out.acuityCpd) out.sigmaDeg = scale * sigmaFromAcuity(out.acuityCpd, out.modulationAtAcuity);
  if (out.acceptanceFwhmDeg) {
    out.sigmaDeg = scale * sigmaFromFwhm(out.acceptanceFwhmDeg);
    out.chromaticSigmaDeg = out.sigmaDeg * out.chromaticPoolingRatio;
  }
  return out;
}
/** Every field on which two presets differ, for the in-game "what changed" panel. */
export function presetDifferences(profile, a = 'research', b = 'cinematic') {
  const A = profile.presets[a], B = profile.presets[b];
  return [...new Set([...Object.keys(A), ...Object.keys(B)])]
    .filter(k => JSON.stringify(v(A[k])) !== JSON.stringify(v(B[k])))
    .map(k => ({ field: k, [a]: v(A[k]), [b]: v(B[k]), note: B[k]?.note ?? A[k]?.note ?? '' }));
}
/** Parameters grouped by evidence status, for the field guide. */
export function claimsByStatus(profile) {
  const out = { measured: [], estimated: [], playability: [], unknown: [] };
  for (const [name, p] of Object.entries(profile.parameters)) out[p.status].push({ name, ...p });
  return out;
}

/** Colour of one unblurred scene sample for a compiled profile. Reference path for shaders and tests. */
export function perceiveColour(p, bands) {
  const [r, g, b] = bands;
  if (p.mode === 'dichromat') return dichromatDisplay(receptorCatches(p.catchMatrix, bands, p.uvFallback), p.displayMatrix);
  if (p.mode === 'beeFalseColour') return beeFalseColour(receptorCatches(p.catchMatrix, bands, p.uvFallback));
  return [r, g, b];
}
