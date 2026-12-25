//! Builds the solid geometry: one vertex format, one buffer, drawn in ranges.
use crate::math::*;
use std::{f32::consts::TAU, ops::Range};

/// Surface texture layers, in the order shaders/bake.glsl paints them.
#[derive(Clone, Copy, PartialEq)]
#[repr(u8)]
pub enum Layer { Sand, Earth, Rock, Bark, Leaf, Petal, Canvas, Plain }

/// What a vertex is made of. Colour is linear reflectance. `uv` is ultraviolet reflectance and is always set by hand,
/// never worked out from the colour.
#[derive(Clone, Copy)]
pub struct Look { pub rgb: [f32; 3], pub uv: f32, pub ao: f32, pub through: f32, pub flex: f32, pub group: u8, pub layer: Layer }
pub const fn look(rgb: [f32; 3], uv: f32, layer: Layer) -> Look { Look { rgb, uv, ao: 1.0, through: 0.0, flex: 0.0, group: 0, layer } }

#[repr(C)]
#[derive(Clone, Copy)]
pub struct Vertex { pub p: V3, n: [i8; 4], pub t: [f32; 2], c: [u8; 4], m: [u8; 4] }
#[derive(Default)]
pub struct Mesh { pub v: Vec<Vertex>, pub i: Vec<u32> }

fn byte(x: f32) -> u8 { (clamp(x, 0.0, 1.0) * 255.0 + 0.5) as u8 }
impl Mesh {
    pub fn vert(&mut self, p: V3, n: V3, t: [f32; 2], l: &Look) -> u32 {
        let s = |x: f32| (clamp(x, -1.0, 1.0) * 127.0) as i8;
        let c = l.rgb.map(|x| byte((x / 2.0).sqrt()));
        self.v.push(Vertex { p, n: [s(n.x), s(n.y), s(n.z), l.layer as i8], t, c: [c[0], c[1], c[2], byte(l.ao)], m: [byte(l.uv), byte(l.through), byte(l.flex), l.group] });
        self.v.len() as u32 - 1
    }
    pub fn tri(&mut self, a: u32, b: u32, c: u32) { self.i.extend([a, b, c]); }
    /// Surface over the unit square with smooth normals. `wrap` joins u = 0 to u = 1. Sides do not matter: shading faces the viewer.
    pub fn grid(&mut self, nu: usize, nv: usize, wrap: bool, mut f: impl FnMut(f32, f32) -> (V3, [f32; 2], Look)) {
        let w = nu + 1;
        let pts: Vec<_> = (0..=nv).flat_map(|j| (0..w).map(move |i| (i, j))).map(|(i, j)| f(i as f32 / nu as f32, j as f32 / nv as f32)).collect();
        let mut n = vec![V3::default(); pts.len()];
        let mut idx = Vec::with_capacity(nu * nv * 6);
        for j in 0..nv { for i in 0..nu { let a = j * w + i; idx.extend([a, a + 1, a + w, a + 1, a + w + 1, a + w]); } }
        for t in idx.chunks(3) {
            let c = (pts[t[1]].0 - pts[t[0]].0).cross(pts[t[2]].0 - pts[t[0]].0);
            for &k in t { n[k] += c; }
        }
        if wrap { for j in 0..=nv { let s = n[j * w] + n[j * w + nu]; n[j * w] = s; n[j * w + nu] = s; } }
        let base = self.v.len() as u32;
        for ((p, t, l), n) in pts.iter().zip(&n) { self.vert(*p, n.norm(), *t, l); }
        self.i.extend(idx.iter().map(|&k| k as u32 + base));
    }
    pub fn tube(&mut self, path: &[V3], sides: usize, tile: f32, mut r: impl FnMut(f32) -> f32, mut l: impl FnMut(f32) -> Look) {
        let last = path.len() - 1;
        let tan: Vec<_> = (0..=last).map(|k| (path[(k + 1).min(last)] - path[k.saturating_sub(1)]).norm()).collect();
        let mut up = if tan[0].y.abs() > 0.8 { v3(1.0, 0.0, 0.0) } else { UP };
        let frame: Vec<_> = tan.iter().map(|t| { let b = t.cross(up).norm(); up = b.cross(*t).norm(); (up, b) }).collect();
        self.grid(sides, last, true, |u, v| {
            let k = (v * last as f32).round() as usize;
            let (s, c) = (u * TAU).sin_cos();
            (path[k] + (frame[k].0 * c + frame[k].1 * s) * r(v), [u, v * tile], l(v))
        });
    }
    pub fn ellipsoid(&mut self, at: &Pose, r: V3, n: usize, mut l: impl FnMut(V3) -> Look) {
        self.grid(n, n * 2 / 3, true, |u, v| {
            let ((sa, ca), (sb, cb)) = ((u * TAU).sin_cos(), ((v - 0.5) * 3.1415).sin_cos());
            let d = v3(ca * cb, sb, sa * cb);
            (at.point(v3(d.x * r.x, d.y * r.y, d.z * r.z)), [u, v], l(d))
        });
    }
    /// A flat leaf or petal: four corners around a middle line.
    pub fn card(&mut self, o: V3, along: V3, side: V3, n: V3, l: &Look) {
        let q = [self.vert(o, n, [0.5, 0.0], l), self.vert(o + along * 0.5 + side, n, [1.0, 0.5], l), self.vert(o + along, n, [0.5, 1.0], l), self.vert(o + along * 0.5 - side, n, [0.0, 0.5], l)];
        self.tri(q[0], q[1], q[2]);
        self.tri(q[0], q[2], q[3]);
    }
    /// Records which indices a closure adds.
    pub fn range(&mut self, f: impl FnOnce(&mut Mesh)) -> Range<u32> {
        let a = self.i.len() as u32;
        f(self);
        a..self.i.len() as u32
    }
}
