//! Small vector and matrix types. Metres, +y up, right handed. Matrices are column major, as WebGL reads them.
use std::ops::{Add, AddAssign, Mul, Neg, Sub};

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct V3 { pub x: f32, pub y: f32, pub z: f32 }
pub const fn v3(x: f32, y: f32, z: f32) -> V3 { V3 { x, y, z } }
pub const UP: V3 = v3(0.0, 1.0, 0.0);
impl Add for V3 { type Output = V3; fn add(self, o: V3) -> V3 { v3(self.x + o.x, self.y + o.y, self.z + o.z) } }
impl Sub for V3 { type Output = V3; fn sub(self, o: V3) -> V3 { v3(self.x - o.x, self.y - o.y, self.z - o.z) } }
impl Mul<f32> for V3 { type Output = V3; fn mul(self, k: f32) -> V3 { v3(self.x * k, self.y * k, self.z * k) } }
impl Neg for V3 { type Output = V3; fn neg(self) -> V3 { self * -1.0 } }
impl AddAssign for V3 { fn add_assign(&mut self, o: V3) { *self = *self + o; } }
impl V3 {
    pub fn dot(self, o: V3) -> f32 { self.x * o.x + self.y * o.y + self.z * o.z }
    pub fn cross(self, o: V3) -> V3 { v3(self.y * o.z - self.z * o.y, self.z * o.x - self.x * o.z, self.x * o.y - self.y * o.x) }
    pub fn len(self) -> f32 { self.dot(self).sqrt() }
    pub fn norm(self) -> V3 { self * (1.0 / self.len().max(1e-12)) }
    pub fn lerp(self, o: V3, t: f32) -> V3 { self + (o - self) * t }
}

pub fn clamp(x: f32, a: f32, b: f32) -> f32 { x.max(a).min(b) }
pub fn lerp(a: f32, b: f32, t: f32) -> f32 { a + (b - a) * t }
pub fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0.0, 1.0); t * t * (3.0 - 2.0 * t) }
pub fn wrap(a: f32) -> f32 { a.sin().atan2(a.cos()) }
/// Share of the way to a target covered in dt, the same at any frame rate.
pub fn ease(rate: f32, dt: f32) -> f32 { 1.0 - (-rate * dt).exp() }

/// A rotation plus a position: x, y and z axes, then the origin.
#[derive(Clone, Copy, Debug)]
pub struct Pose { pub x: V3, pub y: V3, pub z: V3, pub o: V3 }
impl Pose {
    pub const ID: Pose = Pose { x: v3(1.0, 0.0, 0.0), y: UP, z: v3(0.0, 0.0, 1.0), o: v3(0.0, 0.0, 0.0) };
    pub fn dir(&self, v: V3) -> V3 { self.x * v.x + self.y * v.y + self.z * v.z }
    pub fn point(&self, v: V3) -> V3 { self.dir(v) + self.o }
    pub fn inv_dir(&self, v: V3) -> V3 { v3(self.x.dot(v), self.y.dot(v), self.z.dot(v)) }
    pub fn inv_point(&self, v: V3) -> V3 { self.inv_dir(v - self.o) }
    pub fn at(self, o: V3) -> Pose { Pose { o, ..self } }
    /// Part way to another pose.
    pub fn toward(&self, o: &Pose, t: f32) -> Pose {
        let z = self.z.lerp(o.z, t).norm();
        let x = self.x.lerp(o.x, t);
        let x = (x - z * x.dot(z)).norm();
        Pose { x, y: z.cross(x), z, o: self.o.lerp(o.o, t) }
    }
    /// Shortest rotation that takes +z to n.
    pub fn facing(n: V3) -> Pose {
        let axis = v3(-n.y, n.x, 0.0);
        let s = axis.len();
        Pose::ID.turned(axis * (1.0 / s.max(1e-9)), s.atan2(n.z))
    }
    /// Rotate about a world axis. The origin stays put.
    pub fn turned(self, axis: V3, angle: f32) -> Pose {
        let (s, c) = angle.sin_cos();
        let r = |v: V3| v * c + axis.cross(v) * s + axis * (axis.dot(v) * (1.0 - c));
        Pose { x: r(self.x), y: r(self.y), z: r(self.z), o: self.o }
    }
    /// Camera style orientation: looks along -z, yaw about +y, then pitch, then roll.
    pub fn look(yaw: f32, pitch: f32, roll: f32) -> Pose {
        let ((sy, cy), (sp, cp), (sr, cr)) = (yaw.sin_cos(), pitch.sin_cos(), roll.sin_cos());
        let f = v3(-sy * cp, sp, -cy * cp);
        let r = v3(cy, 0.0, -sy);
        let u = r.cross(f);
        Pose { x: r * cr + u * sr, y: u * cr - r * sr, z: -f, o: V3::default() }
    }
    pub fn mat(&self) -> [f32; 16] {
        let (x, y, z, o) = (self.x, self.y, self.z, self.o);
        [x.x, x.y, x.z, 0.0, y.x, y.y, y.z, 0.0, z.x, z.y, z.z, 0.0, o.x, o.y, o.z, 1.0]
    }
    pub fn view(&self) -> [f32; 16] {
        let (x, y, z, o) = (self.x, self.y, self.z, self.o);
        [x.x, y.x, z.x, 0.0, x.y, y.y, z.y, 0.0, x.z, y.z, z.z, 0.0, -x.dot(o), -y.dot(o), -z.dot(o), 1.0]
    }
}
pub fn mul(a: &[f32; 16], b: &[f32; 16]) -> [f32; 16] {
    std::array::from_fn(|i| (0..4).map(|k| a[k * 4 + i % 4] * b[i / 4 * 4 + k]).sum())
}
pub fn perspective(vfov_deg: f32, aspect: f32, near: f32, far: f32) -> [f32; 16] {
    let f = 1.0 / (vfov_deg.to_radians() / 2.0).tan();
    let mut m = [0.0; 16];
    (m[0], m[5], m[10], m[11], m[14]) = (f / aspect, f, (far + near) / (near - far), -1.0, 2.0 * far * near / (near - far));
    m
}

pub struct Rng(u32);
impl Rng {
    pub fn new(seed: u32) -> Rng { Rng(seed) }
    pub fn f(&mut self) -> f32 {
        self.0 = self.0.wrapping_add(0x6d2b79f5);
        let a = self.0;
        let mut t = (a ^ (a >> 15)).wrapping_mul(1 | a);
        t = t.wrapping_add((t ^ (t >> 7)).wrapping_mul(61 | t)) ^ t;
        ((t ^ (t >> 14)) >> 8) as f32 / 16777216.0
    }
    pub fn range(&mut self, a: f32, b: f32) -> f32 { a + (b - a) * self.f() }
    pub fn dir2(&mut self) -> (f32, f32) { (self.f() * std::f32::consts::TAU).sin_cos() }
}
