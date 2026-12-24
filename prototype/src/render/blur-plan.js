// How to reach a blur of sigmaPx: halve the image `level` times, then apply `sigma` at that size.
export function blurPlan(sigmaPx, maxTapSigma = 2.4) {
  if (!(sigmaPx > 0.3)) return { level: 0, sigma: 0 };
  let level = 0, s = sigmaPx;
  while (s > maxTapSigma && level < 5) { s /= 2; level++; }
  // Each 2x2 box halving adds variance: a quarter pixel squared at the finer scale, per axis.
  let v = sigmaPx * sigmaPx; for (let i = 0; i < level; i++) v -= 0.25 * 4 ** i;
  return { level, sigma: Math.sqrt(Math.max(v, 0.04)) / 2 ** level };
}
