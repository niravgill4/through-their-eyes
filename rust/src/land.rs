//! Shape of the land and the wind. Shared by physics, planting and the meshes.
use crate::math::*;

fn hash2(x: i32, y: i32) -> f32 {
    let mut h = x.wrapping_mul(374761393) ^ y.wrapping_mul(668265263);
    h = (h ^ ((h as u32) >> 13) as i32).wrapping_mul(1274126177);
    ((h as u32) ^ ((h as u32) >> 16)) as f32 / 4294967296.0
}
pub fn noise(x: f32, y: f32) -> f32 {
    let (i, j) = (x.floor(), y.floor());
    let (f, g) = (x - i, y - j);
    let q = |f: f32| f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    let (u, v, i, j) = (q(f), q(g), i as i32, j as i32);
    lerp(lerp(hash2(i, j), hash2(i + 1, j), u), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), u), v)
}
pub fn fbm(mut x: f32, mut y: f32, octaves: u32) -> f32 {
    let (mut s, mut a) = (0.0, 0.5);
    for _ in 0..octaves { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; }
    s
}
/// 1 in the bed of the wash, 0 on the flat.
pub fn wash(x: f32, z: f32) -> f32 {
    let centre = -3.1 + 0.55 * (x * 0.31 + 0.4).sin() + 1.5 * (x * 0.07).sin();
    let half = 2.15 + 0.35 * (x * 0.5 + 2.0).sin();
    let d = (z - centre).abs() + 0.35 * (fbm(x * 0.9, z * 0.9, 3) - 0.45);
    1.0 - smooth(half - 0.75, half + 0.3, d)
}
pub fn height(x: f32, z: f32) -> f32 {
    let (w, r) = (wash(x, z), x.hypot(z));
    let mut h = 0.16 * (fbm(x * 0.28 + 4.0, z * 0.28, 4) - 0.47) + 0.035 * (fbm(x * 1.7, z * 1.7 + 8.0, 3) - 0.45) + 0.010 * (fbm(x * 8.0, z * 8.0, 3) - 0.45);
    if w > 0.0 {
        let bed = -0.60 + 0.12 * (fbm(x * 0.55 + 30.0, z * 1.1, 3) - 0.48) + 0.035 * ((z + 0.35 * (x * 1.3).sin()) * 7.0 + 2.0 * fbm(x, z, 2)).sin();
        h = lerp(h, bed, w);
    }
    h + 0.045 * (-z - 7.0).max(0.0) + 1.8 * smooth(25.0, 120.0, r) * (fbm(x * 0.02, z * 0.02 + 5.0, 3) - 0.35)
}
pub fn normal(x: f32, z: f32, e: f32) -> V3 {
    v3(height(x - e, z) - height(x + e, z), 2.0 * e, height(x, z - e) - height(x, z + e)).norm()
}
pub fn grass_density(x: f32, z: f32) -> f32 {
    let mut d = 1.0 - smooth(0.12, 0.55, wash(x, z));
    d *= 0.45 + 1.1 * smooth(0.33, 0.58, fbm(x * 1.15 + 3.0, z * 1.15, 3));
    d *= smooth(0.10, 0.42, (x + 0.02).hypot((z - 0.34) * 1.1)); // clearing where the toy lies
    let path = 1.0 - smooth(0.12, 0.5, (x - 0.25 * (z * 0.7).sin()).abs());
    if z > 0.3 { d *= 1.0 - 0.5 * path * smooth(0.4, 2.5, z); }
    d *= 1.0 - 0.8 * smooth(7.2, 8.6, z) * (1.0 - smooth(11.0, 13.0, z));
    clamp(d, 0.0, 1.0)
}

/// Wind heading x, heading z, strength. The shaders evaluate the same field.
pub const WIND: [f32; 3] = [0.9, 0.35, 0.55];
pub fn wind(x: f32, z: f32, t: f32) -> (f32, f32) {
    let [wx, wz, k] = WIND;
    let a = x * wx + z * wz;
    let gust = 0.55 + 0.45 * (a * 0.55 - t * 0.9 + (z * 0.4 + t * 0.23).sin() * 1.3).sin();
    let flut = (a * 3.1 - t * 2.7 + x * 1.7).sin() * 0.35 + (z * 5.3 + t * 3.9 + x * 2.1).sin() * 0.15;
    ((wx * (gust + flut) - wz * flut * 0.6) * k, (wz * (gust + flut) + wx * flut * 0.6) * k)
}

// ---------- the dry meadow beyond the crossing, for the lost retrieve ----------
/// Where a thrown toy or a look-alike can lie. Each has the same small gap in the grass, so a gap gives nothing away.
pub const SPOTS: [(f32, f32); 9] = [(-5.4, -8.8), (-4.2, -11.6), (-1.0, -8.4), (-1.5, -11.9), (0.9, -13.6), (1.5, -7.3), (2.5, -10.6), (4.6, -12.8), (6.0, -7.0)];
pub fn spot_distance(x: f32, z: f32) -> f32 { SPOTS.iter().map(|s| (x - s.0).hypot(z - s.1)).fold(f32::MAX, f32::min) }
pub fn meadow_density(x: f32, z: f32) -> f32 {
    let edge = (1.0 - smooth(6.4, 8.0, x.abs())) * (1.0 - smooth(14.2, 15.6, -z)) * (1.0 - smooth(0.05, 0.4, wash(x, z))) * smooth(5.0, 5.8, -z);
    edge * (0.40 + 0.75 * smooth(0.33, 0.6, fbm(x * 0.8 + 11.0, z * 0.8, 3))) * smooth(0.14, 0.34, spot_distance(x, z))
}
