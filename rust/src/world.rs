//! Everything the patch is made of, as geometry. Colours and ultraviolet follow perception/data/derived_matrices.json
//! where it has the material; other ultraviolet values are estimates.
use crate::{actors::*, land::*, math::*, mesh::*, retrieve::{KINDS, TOY_BLUE, VIOLET}};
use std::{f32::consts::TAU, ops::Range};

// Groups pick a matrix in the solid shader.
pub const G_STILL: u8 = 0;
pub const G_BODY: u8 = 1; // one per flower, bends with the wind
pub const G_HEAD: u8 = 8; // one per flower
pub const G_TOY: u8 = 15;
pub const G_DECOY: u8 = 16;
pub const G_BEE: u8 = G_DECOY + KINDS.len() as u8;
pub const G_WING: u8 = G_BEE + 1;
pub const G_MUZZLE: u8 = G_BEE + 3;
pub const GROUPS: usize = G_MUZZLE as usize + 1;

pub struct FlowerDraw { pub plant: Range<u32>, pub florets: Range<u32> }
pub struct Parts { pub props: Range<u32>, pub flowers: Vec<FlowerDraw>, pub toy: Range<u32>, pub decoys: Vec<Range<u32>>, pub bee: Range<u32>, pub wings: Range<u32>, pub muzzle: Range<u32> }

fn tint(c: [f32; 3], k: f32) -> [f32; 3] { c.map(|x| x * k) }

// ---------- sunflower (Helianthus annuus, wild branching form) ----------
fn sunflower(m: &mut Mesh, f: &Flower, id: u8) -> FlowerDraw {
    let (s, mut r) = (&f.spec, Rng::new(f.spec.seed));
    // Head parts are in the head's own space: +z is the way the flower faces.
    let head = |rgb, uv, ao, through| Look { ao, through, group: G_HEAD + id, ..look(rgb, uv, Layer::Plain) };
    let plant = m.range(|m| {
        let green = Look { flex: 0.0, group: G_BODY + id, through: 0.1, ..look([0.125, 0.165, 0.045], 0.045, Layer::Plain) };
        m.tube(&f.stem, 8, 30.0, |t| lerp(0.0062, 0.0036, (t * 1.1).min(1.0)), |t| Look { flex: f.frac(f.stem[(t * 40.0).round() as usize].y).powi(2), ao: smooth(-0.1, 0.12, t), ..green });
        for k in 0..s.leaves {
            let t = 0.14 + 0.52 * k as f32 / s.leaves as f32 + 0.03 * r.f();
            let p = f.stem[(t * 40.0) as usize];
            let size = 0.125 * (0.65 + 0.5 * (3.1416 * (0.25 + 0.6 * k as f32 / s.leaves as f32)).sin()) * r.range(0.85, 1.15) * if id == 0 { 0.76 } else { 1.0 };
            let (sa, ca) = (k as f32 * 2.4 + s.seed as f32 + r.f() * 0.5).sin_cos();
            let (out, side, arch, fold, wav) = (v3(sa, 0.0, ca), v3(ca, 0.0, -sa), r.range(0.35, 0.85), r.range(0.22, 0.42), r.f() * 6.0);
            let q = p + out * (0.035 + 0.02 * r.f()) + UP * 0.03;
            let flex = f.frac(p.y).powi(2);
            m.tube(&[p, p.lerp(q, 0.5) + UP * 0.004, q], 5, 1.0, |v| 0.0017 - 0.0006 * v, |_| Look { flex, ..green });
            let leaf = Look { flex, group: G_BODY + id, through: 0.9, ..look([1.0, 1.0, 1.0], 0.04, Layer::Leaf) };
            m.grid(6, 10, false, |u, v| {
                let x = u * 2.0 - 1.0;
                let w = 0.40 * (3.1416 * (v * 0.965 + 0.035).min(1.0).powf(0.58)).sin().max(0.0).powf(0.85) * (1.0 + 0.05 * (v * 47.0).sin());
                let y = (v - x.abs() * 0.12 * (1.0 - v * 5.0).max(0.0)) * size;
                let z = x.abs() * w * size * fold - arch * size * 0.5 * v * v + 0.018 * size * (v * 14.0 + wav + x * 2.0).sin() * x.abs();
                (q + side * (x * w * size) + out * y + UP * (z + y * 0.12), [0.5 + x * 0.5 * (w / 0.40).max(0.06), v], leaf)
            });
        }
        let (nu, nv) = if s.hero { (6, 14) } else { (4, 9) };
        for k in 0..s.rays {
            let layer = (k % 2) as f32;
            let (st, ct) = ((k as f32 / s.rays as f32) * TAU + (r.f() - 0.5) * 0.10).sin_cos();
            let l = s.ray_len * r.range(0.90, 1.08) * (1.0 - 0.03 * layer);
            let w = l * r.range(0.235, 0.285);
            let (pitch, curl, twist) = (0.10 + 0.20 * r.f() - layer * 0.10 + s.droop * 0.6, (r.f() - 0.35) * 0.55 + s.droop, (r.f() - 0.5) * 0.5);
            let (side, cup, rip, shade, age) = ((r.f() - 0.5) * 0.22, r.range(0.16, 0.30), r.f() * 6.0, r.range(0.86, 1.08), s.age * r.range(0.5, 1.5));
            m.grid(nu, nv, false, |u, v| {
                let x0 = u * 2.0 - 1.0;
                let mut wide = (3.1416 * (0.10 + 0.90 * v).min(1.0).powf(0.82)).sin().max(0.0).powf(0.62);
                if v > 0.985 { wide = wide * 0.6 + 0.02; }
                wide = wide.max(0.16 * (1.0 - v));
                let (x, z) = (x0 * w * 0.5 * wide, x0.abs().powf(1.6) * w * cup * wide + (v * 9.0 + rip).sin() * 0.0014 * x0 * v);
                let (sn, cs) = (twist * v).sin_cos();
                let (xx, zz) = (x * cs - z * sn + side * l * v * v, x * sn + z * cs);
                let sv = v * l;
                let y = f.rd * 0.93 + sv * pitch.cos() - curl * 0.12 * l * v * v;
                let z = zz + 0.0025 - layer * 0.0014 + sv * (0.34 - pitch * 0.6).sin() - (0.30 + curl) * l * v * v;
                // The ultraviolet pattern is worked out in the shader from the flower's marking; 0.1 here is unused.
                let brown = clamp(age * smooth(0.55, 1.0, v + 0.15), 0.0, 1.0);
                let rgb = [lerp(shade, 0.40, brown), lerp(shade, 0.30, brown), lerp(shade, 1.0, brown)];
                (v3(-xx * st + y * ct, xx * ct + y * st, z), [u, v], Look { layer: Layer::Petal, ..head(rgb, 0.1, lerp(0.5, 1.0, smooth(0.0, 0.35, v)), 0.55) })
            });
        }
        let g = [0.105, 0.17, 0.045];
        m.grid(14, 6, true, |u, v| {
            let (sa, ca) = (u * TAU).sin_cos();
            let r = if v < 0.2 { lerp(0.0045, 0.012, v / 0.2) } else { lerp(0.012, f.rd, ((v - 0.2) / 0.8 * 1.57).sin()) };
            (v3(ca * r, sa * r, lerp(-0.021, -0.0005, v)), [u, v], head(g, 0.04, 0.8, 0.0))
        });
        m.grid(20, 4, true, |u, v| {
            let (sa, ca) = (u * TAU).sin_cos();
            let r = f.rd * v;
            let c = if v > 0.55 { [0.20, 0.105, 0.012] } else { [0.066, 0.045, 0.02] };
            (v3(ca * r, sa * r, 0.0034 * (1.0 - v * v) + 0.0012), [u, v], head(c, 0.03, 0.8, 0.0))
        });
        for k in 0..24 {
            let (s, c) = (k as f32 * 2.399963).sin_cos();
            let (l, cu, sh) = (r.range(0.021, 0.032), r.range(0.25, 0.75), r.range(0.85, 1.2));
            m.grid(2, 5, false, |u, v| {
                let x = (u * 2.0 - 1.0) * 0.0042 * (1.0 - v).powf(0.75) * (0.8 + 0.8 * v * (1.0 - v));
                let y = f.rd * 0.72 + l * v * 0.82;
                (v3(-x * s + y * c, x * c + y * s, -0.0095 + l * 0.42 * v - cu * l * v * v), [u, v], head(tint(g, sh), 0.04, 0.9, 0.5))
            });
        }
    });
    let florets = m.range(|m| {
        let n = if s.hero { 400 } else { 180 };
        let c = f.rd / (n as f32).sqrt();
        for k in 0..n {
            let (rad, a) = (c * (k as f32 + 0.5).sqrt(), k as f32 * 2.399963);
            let ((sa, ca), q) = (a.sin_cos(), rad / f.rd);
            let axis = v3(ca * q * 0.42 + (r.f() - 0.5) * 0.14, sa * q * 0.42 + (r.f() - 0.5) * 0.14, 1.0).norm();
            let at = Pose::facing(axis).at(v3(ca * rad, sa * rad, 0.0034 * (1.0 - q * q) - 0.0004));
            let (t, open) = (r.range(0.8, 1.15), q > 0.60 && q < 0.93);
            let (h, wide) = if open { (0.0056 * r.range(0.8, 1.15), 0.00062) } else { (0.0031 * (0.8 + 0.4 * q), 0.00068 * c / 0.00092) };
            m.grid(5, 4, true, |u, v| {
                let (s1, c1) = (u * TAU).sin_cos();
                let (r, rgb) = if open {
                    (wide * if v > 0.7 { 1.0 + (v - 0.7) * 5.0 } else { 0.75 + 0.2 * v }, if v > 0.6 { [0.82, 0.44, 0.02] } else { [0.62, 0.30, 0.02] })
                } else {
                    (wide * (0.65 + 0.5 * (3.1416 * (0.15 + v * 0.62)).sin()) * (1.0 - 0.85 * v * v * v), if v < 0.45 { [0.12, 0.13, 0.03] } else { [lerp(0.10, 0.42, q), lerp(0.08, 0.24, q), 0.022] })
                };
                (at.point(v3(c1 * r, s1 * r, h * v)), [u, v], head(tint(rgb, t), 0.03, 0.25 + 0.75 * v, 0.2))
            });
            if open {
                let dark = [0.055, 0.03, 0.018];
                m.tube(&[at.point(v3(0.0, 0.0, h * 0.7)), at.point(v3(0.0, 0.0, h + 0.0018))], 4, 1.0, |t| 0.00042 * (1.0 - 0.5 * t), |_| head(dark, 0.02, 1.0, 0.0));
                for side in [-1.0, 1.0] {
                    let pts = [0.0, 0.45, 1.0].map(|t: f32| at.point(v3(side * 0.0011 * t, 0.0, h + 0.0017 + 0.0010 * (t * 2.6).sin())));
                    m.tube(&pts, 3, 1.0, |_| 0.00016, |_| head([0.80, 0.42, 0.03], 0.05, 1.0, 0.2));
                }
            }
        }
    });
    FlowerDraw { plant, florets }
}

// ---------- the toy and the look-alikes ----------
fn toy_point(t: f32, a: f32, lift: f32) -> V3 {
    let r = toy_radius(t) * (1.0 + 0.022 * (a * 3.0 + t * 5.0).sin() + 0.010 * (a * 7.0 - t * 17.0).sin()) + lift;
    v3((t - 0.5) * TOY_LEN, a.cos() * r, a.sin() * r)
}
fn toy(m: &mut Mesh, group: u8, rgb: [f32; 3], uv: f32) {
    let cloth = Look { group, ..look(rgb, uv, Layer::Canvas) };
    m.grid(36, 40, true, |u, v| {
        let a = u * TAU;
        let seam = u.min(1.0 - u) * TAU * toy_radius(v);
        let lift = 0.0017 * (-(seam / 0.0045).powi(2)).exp() + 0.0011 * (v * 31.0 + 4.0 * a.sin()).sin() * (a * 2.0 + 1.0).sin();
        (toy_point(v, a, lift), [u * 18.0, v * 20.0], cloth)
    });
    let twine = Look { group, ..look([0.50, 0.42, 0.29], 0.10, Layer::Bark) };
    if group == G_TOY {
        for k in 0..22 {
            let t = 0.09 + 0.82 * k as f32 / 21.0;
            let pts: Vec<_> = (0..5).map(|i| { let q = i as f32 / 4.0; toy_point(t + 0.012 * (q - 0.5), (q - 0.5) * 0.42, 0.0010 + 0.0016 * (3.1416 * q).sin()) }).collect();
            m.tube(&pts, 5, 1.0, |_| 0.0008, |_| Look { layer: Layer::Plain, ..twine });
        }
    }
    let knots = [[0.112, 0.0, 0.0], [0.128, 0.004, 0.0], [0.150, -0.012, 0.014], [0.178, -0.024, 0.044], [0.205, -0.025, 0.060], [0.222, -0.025, 0.040], [0.205, -0.025, 0.020], [0.18, -0.020, 0.030]];
    let mut path = vec![];
    for w in knots.windows(2) { for i in 0..4 { path.push(v3(w[0][0], w[0][1], w[0][2]).lerp(v3(w[1][0], w[1][1], w[1][2]), i as f32 / 4.0)); } }
    m.tube(&path, 6, 14.0, |_| 0.0036, |_| Look { layer: Layer::Plain, ..twine });
}

/// A shorter, fatter roll with no rope and no stitching: the toy's color to a dog, the wrong shape to anyone.
fn stub(m: &mut Mesh, group: u8, rgb: [f32; 3]) {
    let l = Look { group, ..look(rgb, 0.06, Layer::Canvas) };
    m.grid(24, 18, true, |u, v| {
        let (s, c) = (u * TAU).sin_cos();
        let e = (v * 2.0 - 1.0).abs();
        let r = 0.047 * (1.0 - e.powi(5)).max(0.0).sqrt() * (1.0 + 0.03 * (s * 2.0 + v * 6.0).sin());
        (v3((v - 0.5) * 0.15, c * r + 0.012, s * r), [u * 18.0, v * 13.0], l)
    });
}
fn branch(m: &mut Mesh, group: u8) {
    let wood = |_| Look { group, ..look([1.9, 1.7, 1.45], 0.07, Layer::Bark) };
    let p = [v3(-0.17, -0.004, 0.012), v3(-0.10, 0.004, -0.004), v3(-0.02, 0.000, -0.010), v3(0.07, 0.006, 0.004), v3(0.16, -0.002, 0.026)];
    m.tube(&p, 9, 3.0, |t| 0.026 - 0.010 * t, wood);
    m.tube(&[p[2], v3(0.02, 0.02, -0.05), v3(0.035, 0.022, -0.095)], 6, 1.5, |t| 0.011 - 0.005 * t, wood);
    for (q, d) in [(p[0], v3(-0.006, 0.0, 0.0)), (p[4], v3(0.006, 0.0, 0.0))] { m.ellipsoid(&Pose::ID.at(q + d), v3(0.008, if d.x < 0.0 { 0.026 } else { 0.016 }, if d.x < 0.0 { 0.026 } else { 0.016 }), 8, |_| Look { group, ..look([0.42, 0.33, 0.22], 0.07, Layer::Plain) }); }
}

// ---------- the bee others see, 13 mm long, facing -z ----------
fn bee(m: &mut Mesh) {
    let l = |rgb, uv| Look { group: G_BEE, ..look(rgb, uv, Layer::Plain) };
    let at = |y, z| Pose::ID.at(v3(0.0, y, z));
    m.ellipsoid(&at(0.0, -0.0008), v3(0.0021, 0.0020, 0.0023), 14, |d| l(if d.y > -0.2 { [0.30, 0.19, 0.075] } else { [0.05, 0.035, 0.02] }, 0.03));
    m.ellipsoid(&at(-0.0006, 0.0046).turned(v3(1.0, 0.0, 0.0), 0.2), v3(0.0020, 0.0019, 0.0037), 16, |d| l(if (d.z * 9.0).sin() > 0.0 { [0.34, 0.17, 0.045] } else { [0.035, 0.022, 0.014] }, 0.03));
    m.ellipsoid(&at(-0.0004, -0.0038), v3(0.0017, 0.0015, 0.0011), 12, |_| l([0.05, 0.036, 0.022], 0.02));
    for s in [-1.0, 1.0] {
        m.ellipsoid(&at(-0.0002, -0.0038).at(v3(s * 0.0014, -0.0002, -0.0038)), v3(0.0006, 0.0012, 0.0008), 10, |_| l([0.012, 0.010, 0.010], 0.02));
        m.tube(&[v3(s * 0.0005, 0.0004, -0.0047), v3(s * 0.0012, 0.0010, -0.0062), v3(s * 0.0020, 0.0002, -0.0080)], 4, 1.0, |_| 0.00014, |_| l([0.03, 0.02, 0.015], 0.02));
        for k in 0..3 {
            let z = -0.0018 + 0.0014 * k as f32;
            m.tube(&[v3(s * 0.0012, -0.0010, z), v3(s * 0.0031, -0.0014, z + 0.0008 * (k as f32 - 0.6)), v3(s * 0.0036, -0.0036, z + 0.0015 * (k as f32 - 0.6))], 4, 1.0, |v| 0.00030 - 0.0001 * v, |_| l([0.05, 0.03, 0.018], 0.02));
        }
    }
}
fn wings(m: &mut Mesh) {
    for (g, s) in [(0u8, -1.0f32), (1, 1.0)] {
        for (len, wide, back) in [(0.0092, 0.0015, 0.35), (0.0062, 0.0011, 0.75)] {
            let l = Look { group: G_WING + g, through: 0.6, ..look([0.62, 0.56, 0.44], 0.30, Layer::Plain) };
            let along = v3(s * len, 0.0004, len * back);
            m.card(v3(0.0, 0.0, 0.0), along, v3(-along.z, 0.0, along.x).norm() * wide, UP, &l);
        }
    }
}

// ---------- the dog's own muzzle, in camera space ----------
// Eye to nose is 12 cm, to suit the medium build in actors.rs. Only its tip shows at the bottom of the picture.
fn muzzle(m: &mut Mesh) {
    let fur = |ao| Look { group: G_MUZZLE, ao, ..look([0.36, 0.23, 0.12], 0.05, Layer::Plain) };
    m.grid(20, 14, true, |u, v| {
        let (s, c) = (u * TAU).sin_cos();
        let w = lerp(0.036, 0.018, smooth(0.0, 0.9, v)) * if v > 0.9 { 1.0 - (v - 0.9) * 4.0 } else { 1.0 };
        (v3(c * w, -0.061 - 0.014 * v + s * w * 0.62, -0.045 - 0.080 * v), [u, v], fur(1.0))
    });
    m.ellipsoid(&Pose::ID.at(v3(0.0, -0.070, -0.124)), v3(0.0100, 0.0075, 0.0080), 14, |_| Look { rgb: [0.018, 0.016, 0.016], uv: 0.02, ..fur(1.0) });
}

// ---------- land around the patch ----------
fn rock(m: &mut Mesh, x: f32, z: f32, r: V3, n: usize, seed: f32, posts: &mut Vec<Post>) {
    let y = height(x, z);
    m.ellipsoid(&Pose::look(seed * 9.0, 0.0, 0.0).at(v3(x, y + r.y * 0.25, z)), v3(1.0, 1.0, 1.0), n, |_| look([0.9, 0.9, 0.9], 0.08, Layer::Rock));
    // Reshape the unit ball just added into a lumpy, squared-off stone.
    let count = (n + 1) * (n * 2 / 3 + 1);
    let o = v3(x, y + r.y * 0.25, z);
    let start = m.v.len() - count;
    for v in &mut m.v[start..] {
        v.t = [v.t[0] * 3.0, v.t[1] * 2.0];
        let d = v.p - o;
        let k = 0.78 + 0.45 * noise(d.x * 1.6 + seed * 31.0 + d.y, d.z * 1.6 + d.y * 1.3) + if n > 10 { 0.16 * noise(d.x * 5.0 + seed, d.z * 5.0 + d.y * 4.0) } else { 0.0 };
        v.p = o + v3(d.x * r.x, d.y * r.y, d.z * r.z) * k;
    }
    if r.y > 0.12 { posts.push(Post { x, z, r: r.x.min(r.z) * 0.95, y0: y - 0.5, y1: y + r.y * 1.1, dog_only: false }); }
}
fn bush(m: &mut Mesh, x: f32, z: f32, size: f32, r: &mut Rng, cards: u32) {
    let y = height(x, z);
    let kind = r.f();
    for _ in 0..cards {
        let (s, c) = r.dir2();
        let (h, q) = (r.f(), r.f().sqrt());
        let d = v3(c * q, h * 0.95, s * q);
        let rgb = tint(if kind < 0.6 { [0.115, 0.125, 0.062] } else { [0.20, 0.19, 0.075] }, r.range(0.7, 1.3));
        let l = Look { ao: 0.25 + 0.75 * h.max(q * 0.6), through: 0.5, ..look(rgb, 0.045, Layer::Plain) };
        let (s2, c2) = r.dir2();
        let along = v3(c2 * 0.5 + d.x, 0.8, s2 * 0.5 + d.z).norm() * (size * r.range(0.16, 0.26));
        let p = v3(x, y, z) + v3(d.x * size * (1.0 - 0.35 * h), d.y * size * 0.95, d.z * size * (1.0 - 0.35 * h));
        m.card(p, along, along.cross(v3(s2, 0.3, c2)).norm() * (size * 0.085), v3(d.x, 0.5 + h, d.z).norm(), &l);
    }
}
fn mesquite(m: &mut Mesh, x: f32, z: f32, k: f32, r: &mut Rng, posts: &mut Vec<Post>) {
    let o = v3(x, height(x, z) - 0.05, z);
    let mut tips = vec![];
    fn limb(m: &mut Mesh, a: V3, d: V3, len: f32, r0: f32, depth: u32, r: &mut Rng, tips: &mut Vec<V3>) {
        let mut pts = vec![a];
        let mut dir = d;
        for _ in 0..5 { dir = (dir + v3(r.f() - 0.5, r.f() * 0.25, r.f() - 0.5) * 0.35).norm(); pts.push(*pts.last().unwrap() + dir * (len / 5.0)); }
        m.tube(&pts, if depth == 0 { 9 } else { 5 }, len * 1.5, |t| r0 * (1.0 - 0.45 * t), |_| look([1.0, 1.0, 1.0], 0.05, Layer::Bark));
        let end = *pts.last().unwrap();
        if depth >= 3 { tips.extend(&pts[2..]); return; }
        for _ in 0..3 { let (s, c) = r.dir2(); limb(m, end, (dir + v3(c, 0.25, s) * 0.75).norm(), len * 0.68, r0 * 0.55, depth + 1, r, tips); }
    }
    for (dx, dz) in [(-0.45, 0.1), (0.5, -0.15), (0.1, 0.5)] { limb(m, o, v3(dx, 0.85, dz).norm(), 1.25 * k, 0.11 * k, 0, r, &mut tips); }
    for i in 0..(3600.0 * k.min(1.2)) as usize {
        let p = tips[i % tips.len()] + v3(r.f() - 0.5, (r.f() - 0.5) * 0.7, r.f() - 0.5) * (0.62 * k);
        let l = Look { through: 0.75, ao: r.range(0.55, 1.0), ..look(tint([0.115, 0.155, 0.050], r.range(0.75, 1.25)), 0.04, Layer::Plain) };
        let (s, c) = r.dir2();
        m.card(p, v3(c, -0.35 + r.f() * 0.5, s) * (0.13 * k), v3(-s, 0.4, c) * (0.034 * k), (p - o - UP * (1.6 * k)).norm(), &l);
    }
    posts.push(Post { x, z, r: 0.22 * k, y0: o.y - 1.0, y1: o.y + 0.9, dog_only: false });
}
fn saguaro(m: &mut Mesh, x: f32, z: f32, h: f32, r: &mut Rng, posts: &mut Vec<Post>) {
    let o = v3(x, height(x, z) - 0.05, z);
    let skin = |_| look([0.125, 0.155, 0.085], 0.05, Layer::Plain);
    let mut column = |pts: &[V3], rad: f32| {
        let a = m.v.len();
        m.tube(pts, 24, 1.0, |t| rad * (1.0 - ((t - 0.88) / 0.12).max(0.0).powi(2)).max(0.0).sqrt().max(0.02), skin);
        for (i, v) in m.v[a..].iter_mut().enumerate() { if i % 25 % 2 == 1 { let c = pts[(i / 25).min(pts.len() - 1)]; v.p = c + (v.p - c) * 0.84; } }
    };
    let line = |a: V3, b: V3, n: usize| (0..=n).map(|i| a.lerp(b, i as f32 / n as f32)).collect::<Vec<_>>();
    column(&line(o, o + UP * h, 16), 0.19);
    for k in 0..(r.f() * 3.2) as u32 {
        let (s, c) = (k as f32 * 2.6 + x).sin_cos();
        let (a, out) = (o + UP * (h * r.range(0.35, 0.55)), v3(c, 0.0, s));
        let mut p: Vec<_> = (0..=5).map(|i| { let q = i as f32 / 5.0 * 1.57; a + out * (0.55 * q.sin()) + UP * (0.28 * (1.0 - q.cos())) }).collect();
        let e = *p.last().unwrap();
        p.extend(line(e, e + UP * (h * r.range(0.2, 0.4)), 8).into_iter().skip(1));
        column(&p, 0.12);
    }
    posts.push(Post { x, z, r: 0.2, y0: o.y, y1: o.y + h, dog_only: false });
}
fn windmill(m: &mut Mesh, x: f32, z: f32) {
    let o = v3(x, height(x, z), z);
    let steel = |_| look([0.24, 0.20, 0.17], 0.14, Layer::Plain);
    let top = o + UP * 8.5;
    for (a, b) in [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)] {
        m.tube(&[o + v3(a, 0.0, b), top], 4, 1.0, |_| 0.05, steel);
        for k in 1..5 { let q = k as f32 / 5.0; m.tube(&[(o + v3(a, 0.0, b)).lerp(top, q), (o + v3(-b, 0.0, a)).lerp(top, q)], 3, 1.0, |_| 0.025, steel); }
    }
    let hub = top + v3(0.0, 0.1, 0.35);
    for k in 0..18 {
        let (s, c) = (k as f32 / 18.0 * TAU).sin_cos();
        let d = v3(c, s, 0.0);
        m.card(hub + d * 0.35, d * 1.25, v3(-s, c, 0.5) * 0.17, v3(0.0, 0.2, 1.0).norm(), &steel(0.0));
    }
    m.card(hub, v3(0.4, 0.0, -2.3), v3(0.0, 0.45, 0.0), v3(1.0, 0.0, 0.2), &steel(0.0));
}
fn fence(m: &mut Mesh, posts: &mut Vec<Post>, r: &mut Rng) {
    let wood = |_| look([1.35, 1.25, 1.15], 0.07, Layer::Bark);
    let rail = |m: &mut Mesh, a: V3, b: V3, rad: f32| m.tube(&[a, a.lerp(b, 0.5) + UP * 0.01, b], 7, 3.0, |_| rad, wood);
    let mut prev: Option<V3> = None;
    for i in -9..=9 {
        let x = i as f32 * 2.0 + if i >= 0 { 1.0 } else { 0.4 };
        let o = v3(x, height(x, 9.4), 9.4 + 0.1 * r.f());
        if x.abs() < 1.2 { prev = Some(o); }
        rail(m, o - UP * 0.1, o + v3(r.f() * 0.05, 1.12, 0.0), 0.055);
        posts.push(Post { x: o.x, z: o.z, r: 0.07, y0: o.y, y1: o.y + 1.12, dog_only: false });
        if let Some(p) = prev {
            // The gate stands open between the two middle posts.
            if !(p.x < 0.0 && o.x > 0.0) {
                for h in [0.42, 0.88] { rail(m, p + UP * h, o + UP * (h + 0.03 * r.f()), 0.030); }
                for k in 0..5 { let q = p.lerp(o, k as f32 / 4.0); posts.push(Post { x: q.x, z: q.z, r: 0.05, y0: q.y + 0.38, y1: q.y + 0.92, dog_only: true }); }
            }
        }
        prev = Some(o);
    }
}

pub fn build(flowers: &[Flower]) -> (Mesh, Parts, Vec<Post>) {
    let (mut m, mut posts, mut r) = (Mesh::default(), vec![], Rng::new(77));
    let mut spare = Mesh::default();
    let props = m.range(|m| {
        for (x, z, rx, ry, rz) in [(-1.35, -1.55, 0.26, 0.22, 0.24), (-0.55, -1.95, 0.20, 0.13, 0.17), (1.55, -2.0, 0.27, 0.11, 0.17), (2.6, -1.1, 0.34, 0.16, 0.22), (4.4, -3.6, 0.85, 0.52, 0.60), (-3.4, -1.0, 0.42, 0.20, 0.3), (3.3, 1.7, 0.30, 0.20, 0.24), (-4.6, 2.2, 0.5, 0.34, 0.4), (-2.2, -4.9, 0.4, 0.3, 0.36), (6.5, 3.0, 0.6, 0.45, 0.5)] { rock(m, x, z, v3(rx, ry, rz), 22, r.f(), &mut posts); }
        for _ in 0..420 {
            let (x, z) = (r.range(-5.0, 5.0), r.range(-4.6, 2.6));
            if wash(x, z) < 0.3 && r.f() < 0.7 { continue; }
            let s = 0.006 + 0.03 * r.f().powi(3);
            rock(m, x, z, v3(s * r.range(1.0, 1.6), s * 0.7, s), 6, r.f(), &mut posts);
        }
        for (x, z, k) in [(-2.4, -7.2, 1.0), (5.2, -9.0, 0.9), (-9.0, 1.0, 0.95), (11.0, 4.0, 1.1)] { mesquite(m, x, z, k, &mut r, &mut posts); }
        for (x, z, h) in [(-5.5, -13.0, 4.6), (-2.6, -16.0, 5.6), (1.4, -19.0, 3.6), (4.0, -17.5, 2.8), (7.0, -13.5, 4.4), (15.0, -14.0, 3.9), (-13.0, -9.0, 5.0), (-16.0, 4.0, 4.2), (17.0, 3.0, 4.8), (6.0, 18.0, 4.5)] { saguaro(m, x, z, h, &mut r, &mut posts); }
        for i in 0..120 {
            let (s, c) = r.dir2();
            let d = 6.5 + 42.0 * r.f().powf(1.3);
            let (x, z) = (c * d, s * d);
            if wash(x, z) > 0.1 || x.abs() < 1.6 && z > 4.0 { continue; }
            let size = r.range(0.28, 0.75);
            // Hiding places in the meadow stay clear. The bush is still worked out, so the others do not change.
            let clear = spot_distance(x, z) > 1.2 + size;
            bush(if clear { &mut *m } else { &mut spare }, x, z, size, &mut r, if d < 16.0 { 230 } else { 90 });
            if !clear { continue; }
            if d < 25.0 && i % 2 == 0 { posts.push(Post { x, z, r: size * 0.45, y0: -2.0, y1: height(x, z) + size * 0.8, dog_only: false }); }
        }
        windmill(m, 10.5, -26.0);
        fence(m, &mut posts, &mut r);
    });
    let flowers = flowers.iter().enumerate().map(|(i, f)| sunflower(&mut m, f, i as u8)).collect();
    let toy_range = m.range(|m| toy(m, G_TOY, TOY_BLUE, 0.081));
    let d0 = m.range(|m| toy(m, G_DECOY, [0.36, 0.25, 0.11], 0.07));
    let d1 = m.range(|m| toy(m, G_DECOY + 1, [0.30, 0.05, 0.035], 0.05));
    let d2 = m.range(|m| stub(m, G_DECOY + 2, VIOLET));
    let d3 = m.range(|m| branch(m, G_DECOY + 3));
    let (bee, wings, muzzle) = (m.range(bee), m.range(wings), m.range(muzzle));
    (m, Parts { props, flowers, toy: toy_range, decoys: vec![d0, d1, d2, d3], bee, wings, muzzle }, posts)
}

// ---------- ground ----------
#[repr(C)]
pub struct GroundVertex { pub p: V3, n: V3, a: [f32; 4] }
/// Square sheet, finest near the flowers.
pub fn ground(n: usize) -> (Vec<GroundVertex>, Vec<u32>) {
    let warp = |u: f32| { let a = u.abs(); u.signum() * (1.9 * a + 10.0 * a.powi(3) + 158.1 * a.powi(6)) };
    let line: Vec<f32> = (0..=n).map(|i| warp(i as f32 / n as f32 * 2.0 - 1.0)).collect();
    sheet(&line, &line)
}
/// The same land, finest where the retrieve happens: by the gate and in the meadow beyond the wash.
pub fn ground_retrieve() -> (Vec<GroundVertex>, Vec<u32>) {
    // Fine stretches as (from, to, step), coarser in between and growing toward the horizon.
    let axis = |fine: &[(f32, f32, f32)]| {
        let mut a = vec![];
        for &(from, to, step) in fine { let n = ((to - from) / step).round() as usize; a.extend((0..n).map(|i| from + (to - from) * i as f32 / n as f32)); }
        a.push(fine.last().unwrap().1);
        let grow = |at: f32, way: f32| { let (mut out, mut p, mut s) = (vec![], at, 0.12); while (p - at).abs() < 155.0 { s *= 1.22; p += way * s; out.push(p); } out };
        let (low, high) = (grow(a[0], -1.0), grow(*a.last().unwrap(), 1.0));
        low.into_iter().rev().chain(a).chain(high).collect::<Vec<_>>()
    };
    sheet(&axis(&[(-6.6, 6.6, 0.11)]), &axis(&[(-14.8, -5.6, 0.09), (-5.6, 5.6, 0.22), (5.6, 9.0, 0.09)]))
}
/// Extra values: bed, damp, straw, bank.
fn sheet(xs: &[f32], zs: &[f32]) -> (Vec<GroundVertex>, Vec<u32>) {
    let mut v = Vec::with_capacity(xs.len() * zs.len());
    for &z in zs { for &x in xs {
        let (y, w) = (height(x, z), wash(x, z));
        let damp = clamp(smooth(-0.50, -0.655, y) * 1.1 + w * 0.32 * fbm(x * 1.3, z * 1.3, 3), 0.0, 1.0);
        let straw = clamp(fbm(x * 0.8 + 9.0, z * 0.8, 3) * 1.4 - 0.25, 0.0, 1.0) * (1.0 - w);
        v.push(GroundVertex { p: v3(x, y, z), n: normal(x, z, (x.hypot(z) * 0.01).max(0.012)), a: [w, damp, straw, smooth(0.05, 0.5, w) * smooth(0.95, 0.5, w)] });
    } }
    let w = xs.len() as u32;
    let idx = (0..zs.len() as u32 - 1).flat_map(|j| (0..w - 1).flat_map(move |i| { let a = j * w + i; [a, a + w, a + 1, a + 1, a + w, a + w + 1] })).collect();
    (v, idx)
}

// ---------- grass and low plants ----------
/// Root and yaw; height, width, lean, dryness; seed, kind (0 blade, 1 seed stalk, 2 low plant), stiffness, unused.
#[repr(C)]
#[derive(Clone, Copy)]
pub struct Blade { pub root: [f32; 4], pub form: [f32; 4], pub kind: [f32; 4] }
pub struct Patch { pub first: u32, pub count: u32, pub centre: V3, pub radius: f32, pub near: bool, pub meadow: bool }
pub fn grass(target: usize) -> (Vec<Blade>, Vec<Patch>) {
    let mut r = Rng::new(5);
    let mut cells = Cells::default();
    let mut placed = 0;
    let mut put = |far: bool, x: f32, z: f32, yaw: f32, form: [f32; 4], kind: [f32; 4]| {
        let s = if far { 14.0 } else { 2.0 };
        cells.entry((!far, (x / s).floor() as i32, (z / s).floor() as i32)).or_default().push(Blade { root: [x, height(x, z) - 0.004, z, yaw], form, kind });
        placed += 1;
        placed
    };
    let mut total = 0;
    for _ in 0..target * 4 {
        if total >= target { break; }
        let far = r.f() < 0.30;
        let a = r.f() * TAU;
        let (x, z) = if far { let q = 6.0 + 34.0 * r.f().powf(1.25); (a.cos() * q, a.sin() * q) } else { let q = 8.5 * r.f().powf(0.85); (a.cos() * q * 0.8, 2.6 + a.sin() * q * 0.85) };
        let mut d = grass_density(x, z);
        if far { d = d.max(0.16 * (1.0 - (wash(x, z) * 3.0).min(1.0))); }
        if r.f() > d { continue; }
        let near = x.hypot(z) < 0.8;
        let n = if far { 14.0 } else if near { r.range(8.0, 20.0) } else { r.range(14.0, 36.0) } as u32;
        let tall = (0.20 + 0.36 * r.f().powf(1.4)) * (0.55 + 0.55 * d) * if near { 0.62 } else { 1.0 } * if z < 0.1 { 0.7 } else { 1.0 };
        let dry = clamp(0.25 + 0.85 * fbm(x * 0.7 + 20.0, z * 0.7, 3) + (r.f() - 0.5) * 0.7, 0.0, 1.0);
        for _ in 0..n {
            let (s, c) = r.dir2();
            let q = if far { 0.16 } else { 0.055 } * r.f().sqrt();
            let stalk = !far && r.f() < 0.10;
            let h = tall * r.range(0.55, 1.15) * if stalk { 1.45 } else { 1.0 };
            let lean = if stalk { r.range(0.12, 0.37) } else { 0.22 + 0.75 * r.f().powi(2) + q * 3.0 };
            let dr = if stalk { 0.9 } else { clamp(dry + (r.f() - 0.5) * 0.55, 0.0, 1.0) };
            total = put(far, x + c * q, z + s * q, s.atan2(c) + (r.f() - 0.5) * 1.4, [h, if far { 0.0075 } else { r.range(0.0024, 0.0052) }, lean, dr], [r.f(), stalk as u8 as f32, if stalk { 0.75 } else { 1.0 }, 0.0]);
        }
    }
    // Low green plants that came up after the rain.
    for _ in 0..target / 7 {
        let (x, z) = (r.range(-3.2, 3.2), r.range(-1.4, 4.6));
        if fbm(x * 1.1 + 40.0, z * 1.1, 3) < 0.42 || wash(x, z) > 0.35 || (x + 0.02).hypot(z - 0.34) < 0.2 { continue; }
        for _ in 0..5 {
            let a = r.f() * TAU;
            put(false, x + a.cos() * 0.012, z + a.sin() * 0.012, a, [r.range(0.03, 0.06), r.range(0.012, 0.020), r.range(0.7, 1.15), 0.0], [r.f(), 2.0, 0.6, 0.0]);
        }
    }
    let mut out = (vec![], vec![]);
    pack(cells, false, &mut r, &mut out);
    pack(meadow(24000), true, &mut Rng::new(6), &mut out);
    out
}
type Cells = std::collections::BTreeMap<(bool, i32, i32), Vec<Blade>>;
/// Dry yellow grass beyond the crossing. Only the lost retrieve draws it.
fn meadow(target: usize) -> Cells {
    let (mut r, mut cells, mut total) = (Rng::new(41), Cells::default(), 0);
    for _ in 0..target {
        if total >= target { break; }
        let (x, z) = (r.range(-8.0, 8.0), r.range(-15.6, -5.0));
        let d = meadow_density(x, z);
        if r.f() > d { continue; }
        let tall = (0.22 + 0.30 * r.f().powf(1.3)) * (0.55 + 0.5 * d);
        let dry = 0.82 + 0.3 * r.f();
        for _ in 0..r.range(14.0, 30.0) as u32 {
            let (s, c) = r.dir2();
            let q = 0.075 * r.f().sqrt();
            let stalk = r.f() < 0.12;
            let (px, pz) = (x + c * q, z + s * q);
            let h = tall * r.range(0.55, 1.15) * if stalk { 1.4 } else { 1.0 };
            let lean = if stalk { r.range(0.12, 0.37) } else { 0.22 + 0.75 * r.f().powi(2) + q * 3.0 };
            let form = [h, r.range(0.0028, 0.0058), lean, clamp(dry + (r.f() - 0.5) * 0.3, 0.0, 1.0)];
            cells.entry((true, (px / 2.8).floor() as i32, (pz / 2.8).floor() as i32)).or_default().push(Blade { root: [px, height(px, pz) - 0.004, pz, s.atan2(c) + (r.f() - 0.5) * 1.4], form, kind: [r.f(), stalk as u8 as f32, if stalk { 0.75 } else { 1.0 }, 0.0] });
            total += 1;
        }
    }
    cells
}
fn pack(cells: Cells, meadow: bool, r: &mut Rng, (all, out): &mut (Vec<Blade>, Vec<Patch>)) {
    for ((near, _, _), mut b) in cells {
        // Shuffled, so drawing only the first part of a cell thins it evenly.
        for i in (1..b.len()).rev() { b.swap(i, (r.f() * (i + 1) as f32) as usize % (i + 1)); }
        let c = b.iter().fold(V3::default(), |s, q| s + v3(q.root[0], q.root[1], q.root[2])) * (1.0 / b.len() as f32);
        let radius = b.iter().map(|q| (q.root[0] - c.x).hypot(q.root[2] - c.z)).fold(0.0, f32::max) + 0.9;
        out.push(Patch { first: all.len() as u32, count: b.len() as u32, centre: c, radius, near, meadow });
        all.extend(b);
    }
}
