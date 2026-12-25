//! How the dog and the bee move, and what they bump into, land on and hold.
use crate::{land::*, math::*, perception::profiles::{self, honeybee as hb}};

#[derive(Clone, Copy, Default, Debug)]
pub struct Cmd { pub mx: f32, pub my: f32, pub look: (f32, f32), pub fast: bool, pub up: bool, pub down: bool, pub sniff: bool }
#[derive(Clone, Copy, Debug)]
pub struct Options { pub reduced_motion: bool, pub landing_assist: bool, pub muzzle: bool }
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Event { Step(f32), Landed, Missed, Launched, Edge, Tap, /// The mouth is at the ground.
    Mouth, /// Shut the eyes for a moment.
    Blink }

/// An upright cylinder nothing walks or flies through.
#[derive(Clone, Copy)]
pub struct Post { pub x: f32, pub z: f32, pub r: f32, pub y0: f32, pub y1: f32, pub dog_only: bool }

// ---------- flowers ----------
pub struct FlowerSpec { pub base: (f32, f32), pub head: V3, pub face: (f32, f32), pub seed: u32, pub leaves: u32, pub hero: bool, pub rays: u32, pub ray_len: f32, pub droop: f32, pub age: f32 }
pub struct Flower {
    pub spec: FlowerSpec, pub base: V3, pub normal: V3, pub stem: Vec<V3>, pub rd: f32, pub radius: f32,
    pub rest: Pose, pub head: Pose, pub bend: V3, kick: V3, kick_v: V3,
}
fn catmull(p: &[V3], t: f32) -> V3 {
    let s = t * (p.len() - 1) as f32;
    let i = (s as usize).min(p.len() - 2);
    let (f, at) = (s - i as f32, |k: isize| p[(i as isize + k).clamp(0, p.len() as isize - 1) as usize]);
    let (a, b, c, d) = (at(-1), at(0), at(1), at(2));
    (b * 2.0 + (c - a) * f + (a * 2.0 - b * 5.0 + c * 4.0 - d) * (f * f) + (b * 3.0 - a - c * 3.0 + d) * (f * f * f)) * 0.5
}
impl Flower {
    pub fn new(spec: FlowerSpec) -> Flower {
        let (bx, bz) = spec.base;
        let base = v3(bx, height(bx, bz) - 0.01, bz);
        let (yaw, pit) = (spec.face.0.to_radians(), spec.face.1.to_radians());
        let n = v3(yaw.sin() * pit.cos(), pit.sin(), yaw.cos() * pit.cos());
        let h = spec.head;
        let neck = h - n * 0.058 - UP * 0.028;
        let pts = [V3::default(), v3(h.x * 0.10 - n.x * 0.02, h.y * 0.33, h.z * 0.1), v3(neck.x * 0.55 - n.x * 0.02, h.y * 0.68, neck.z * 0.6 - n.z * 0.02), neck, h - n * 0.020];
        let stem = (0..=40).map(|i| base + catmull(&pts, i as f32 / 40.0)).collect();
        let rest = Pose::facing(n).at(base + h);
        let rd = 0.0185;
        Flower { base, normal: n, stem, rd, radius: rd + spec.ray_len, rest, head: rest, bend: V3::default(), kick: V3::default(), kick_v: V3::default(), spec }
    }
    /// How far up the plant a point is, 0 at the ground and 1 at the head. Bending goes with its square.
    pub fn frac(&self, y: f32) -> f32 { clamp((y - self.base.y) / self.spec.head.y, 0.0, 1.0) }
    pub fn update(&mut self, t: f32, dt: f32) {
        self.kick_v = (self.kick_v - self.kick * (90.0 * dt)) * (-2.6 * dt).exp();
        self.kick += self.kick_v * dt;
        let (h, w) = (self.spec.head.y, wind(self.base.x, self.base.z, t));
        let mut b = v3(w.0 * 0.040 * h, 0.0, w.1 * 0.040 * h) + self.kick;
        b.y = -b.dot(b) / (2.0 * h);
        self.bend = b;
        let axis = v3(b.z, 0.0, -b.x);
        let l = axis.len();
        self.head = if l > 1e-7 { self.rest.turned(axis * (1.0 / l), (1.7 * l / h).min(0.4)) } else { self.rest }.at(self.rest.o + b);
        self.normal = self.head.z;
    }
    pub fn push(&mut self, v: V3) { self.kick_v += v; }
    /// Height of the landing surface above the head's centre plane, by distance from the middle.
    fn face_z(&self, rho: f32) -> f32 {
        if rho < self.rd { return 0.0034 * (1.0 - (rho / self.rd).powi(2)) + 0.0052; }
        let s = (rho - self.rd) / 0.97;
        0.0032 + 0.27 * s - 0.36 * s * s / self.spec.ray_len
    }
    fn stem_hit(&self, p: V3, r: f32) -> Option<(V3, f32)> {
        if p.y < self.base.y - 0.02 || p.y > self.base.y + self.spec.head.y + 0.02 || (p.x - self.base.x).hypot(p.z - self.base.z) > 0.6 { return None; }
        let (d, away) = self.stem.iter().map(|&q| { let a = p - q - self.bend * self.frac(q.y).powi(2); (a.dot(a), a) }).min_by(|a, b| a.0.total_cmp(&b.0))?;
        let (d, reach) = (d.sqrt(), r + 0.006);
        (d < reach).then(|| (away.norm(), reach - d))
    }
}

// ---------- the toy ----------
pub const TOY_LEN: f32 = 0.24;
pub const TOY_R: f32 = 0.034;
pub fn toy_radius(t: f32) -> f32 {
    TOY_R * (t.min(1.0 - t) / 0.085).clamp(0.0, 1.0).powf(0.42) * (1.0 + 0.035 * (t * 9.0 + 1.0).sin() - 0.05 * (std::f32::consts::PI * t).sin())
}
pub fn lie(x: f32, z: f32, yaw: f32) -> Pose {
    let p = Pose::look(yaw, 0.0, 0.0);
    Pose { x: p.x, y: UP, z: p.z, o: v3(x, height(x, z) + 0.0285, z) }
}

// ---------- the dog ----------
// One build throughout: a medium field dog, about 50 cm at the shoulder. Its head is carried level with its back, so the eye
// sits near shoulder height. Eye height comes from the dog profile; speeds, turning and the muzzle are chosen to suit that build.
pub const DOG_EYE: f32 = profiles::dog::EYE_HEIGHT_M;
pub const DOG_HIP: f32 = 0.45;
pub const DOG_WALK: f32 = 1.2;
pub const DOG_TROT: f32 = 2.8;
pub const DOG_SPRINT: f32 = 6.2;
/// Most sideways grip while turning, m/s2. At speed v the tightest circle has radius v2 / DOG_GRIP.
pub const DOG_GRIP: f32 = 9.0;
const DOG_PIVOT: f32 = 4.5; // rad/s when nearly still
const DIP_TIME: f32 = 0.56;
/// Length of one stride at a speed. Rule of thumb for running mammals: strides scale with hip height and Froude number
/// (after Alexander and Jayes 1983). An estimate for this build, not a measurement of a dog.
pub fn stride(v: f32) -> f32 {
    let fr = v * v / (9.81 * DOG_HIP);
    DOG_HIP * lerp(2.4 * fr.powf(0.34), 1.9 * fr.powf(0.40), smooth(0.5, 1.5, fr)).max(0.6)
}
/// How fast the body can turn at a speed.
pub fn turn_rate(v: f32) -> f32 { DOG_PIVOT.min(DOG_GRIP / v.max(0.01)) }
#[derive(Clone)]
pub struct Dog {
    pub x: f32, pub y: f32, pub z: f32, /// Where the head looks.
    pub yaw: f32, pub pitch: f32, /// Which way the body points. It follows the head no faster than the dog can turn.
    pub body: f32, pub speed: f32, vx: f32, vz: f32, phase: f32, pub sniff: f32, stamina: f32, bob: f32, roll: f32, dip: Option<f32>,
}
impl Dog {
    pub fn new() -> Dog { Dog { x: 0.35, y: height(0.35, 7.6), z: 7.6, yaw: 0.03, pitch: -0.05, body: 0.03, speed: 0.0, vx: 0.0, vz: 0.0, phase: 0.0, sniff: 0.0, stamina: 1.0, bob: 0.0, roll: 0.0, dip: None } }
    /// Lowers the head to pick something up or put it down. False if it is already doing so.
    pub fn reach(&mut self) -> bool { let free = self.dip.is_none(); if free { self.dip = Some(0.0); } free }
    pub fn update(&mut self, dt: f32, c: &Cmd, o: &Options, posts: &[Post], ev: &mut Vec<Event>) {
        self.yaw -= c.look.0;
        self.pitch = clamp(self.pitch - c.look.1, -1.25, 0.95);
        self.sniff += ((c.sniff as u8 as f32) - self.sniff) * ease(7.0, dt);
        if let Some(t) = self.dip {
            let n = t + dt;
            if t < DIP_TIME / 2.0 && n >= DIP_TIME / 2.0 { ev.push(Event::Mouth); }
            self.dip = (n < DIP_TIME).then_some(n);
        }
        let amt = c.mx.hypot(c.my).min(1.0);
        let back = c.my < -0.1;
        let fast = c.fast && c.my > 0.2 && self.stamina > 0.05 && self.sniff < 0.3;
        self.stamina = clamp(self.stamina + if fast { -dt / 7.0 } else { dt / 5.0 }, 0.0, 1.0);
        let mut top = if fast { DOG_SPRINT } else if amt < 0.6 || c.down { DOG_WALK } else { DOG_TROT } * (1.0 - 0.68 * self.sniff);
        if back { top = top.min(0.7); }
        if self.dip.is_some() { top = top.min(0.5); }
        top *= 1.0 - 0.18 * grass_density(self.x, self.z);
        // Heading: a dog does not slide sideways. The body swings round to where the player steers, and speed waits for it.
        let steer = if amt < 0.05 || back { 0.0 } else { (-c.mx).atan2(c.my.max(0.0)) };
        let off = wrap(self.yaw + steer - self.body);
        if amt > 0.05 || off.abs() > 1.0 { let most = turn_rate(self.speed.abs()) * dt; self.body += clamp(off * ease(12.0, dt), -most, most); }
        let want = if amt < 0.05 { 0.0 } else if back { -top } else { top * smooth(-0.3, 0.8, off.cos()).max(0.12) };
        self.speed += (want - self.speed) * ease(if want.abs() > self.speed.abs() { 3.2 } else { 6.0 }, dt);
        let (s, k) = self.body.sin_cos();
        (self.vx, self.vz) = (-s * self.speed, -k * self.speed);
        let (mut x, mut z) = (self.x + self.vx * dt, self.z + self.vz * dt);
        for p in posts {
            let (dx, dz, r) = (x - p.x, z - p.z, p.r + 0.22);
            let d = dx.hypot(dz).max(1e-4);
            if d < r && p.y1 - self.y > 0.2 {
                (x, z) = (p.x + dx / d * r, p.z + dz / d * r);
                let vn = (self.vx * dx + self.vz * dz) / d;
                if vn < 0.0 { self.vx -= vn * dx / d; self.vz -= vn * dz / d; }
            }
        }
        let far = x.hypot(z);
        if far > 24.0 { x *= 24.0 / far; z *= 24.0 / far; ev.push(Event::Edge); }
        (self.x, self.z) = (x, z);
        self.y += (height(x, z) - self.y) * ease(14.0, dt);
        let sp = self.vx.hypot(self.vz);
        self.speed = self.speed.signum() * self.speed.abs().min(sp + 0.3);
        let old = self.phase;
        self.phase = (self.phase + sp * dt / stride(sp)) % 1024.0;
        // Four separate footfalls in a walk, two diagonal pairs in a trot.
        let beats = if sp < 1.6 { 4.0 } else { 2.0 };
        if sp > 0.25 && (self.phase * beats).floor() != (old * beats).floor() { ev.push(Event::Step(sp)); }
        let m = if o.reduced_motion { 0.0 } else { 0.5 * clamp(sp / 1.2, 0.0, 1.0) };
        self.bob = m * lerp(0.010, 0.030, smooth(3.2, 4.6, sp)) * (self.phase * 12.566).sin();
        self.roll = m * 0.012 * (self.phase * 6.283).sin();
    }
    /// 0 with the head carried, 1 with the nose at the ground.
    fn low(&self) -> f32 { self.sniff.max(self.dip.map_or(0.0, |t| (t / DIP_TIME * std::f32::consts::PI).sin())) }
    pub fn camera(&self) -> Pose {
        let (s, c) = self.yaw.sin_cos();
        let low = self.low();
        let fw = 0.30 * low;
        let (x, z) = (self.x - s * fw, self.z - c * fw);
        let y = (self.y + lerp(DOG_EYE, 0.115, low) + self.bob).max(height(x, z) + 0.085);
        Pose::look(self.yaw, self.pitch, self.roll).at(v3(x, y, z))
    }
    /// Something held crosswise in the mouth. It moves with the head.
    pub fn held(&self) -> Pose {
        let c = self.camera();
        let mut p = c.at(c.point(v3(0.0, -0.096, -0.106)));
        p.o.y = p.o.y.max(height(p.o.x, p.o.z) + 0.03);
        p
    }
    /// Where things in reach are measured from: the ground just ahead.
    pub fn front(&self) -> (f32, f32) { let (s, c) = self.yaw.sin_cos(); (self.x - s * 0.36, self.z - c * 0.36) }
}

// ---------- the bee ----------
const BEE_R: f32 = 0.0065;
const BEE_EYE: f32 = 0.0056;
/// Assisted approach: speed stays proportional to distance (Goyal et al. 2023), with a floor so it arrives.
pub fn landing_speed(d: f32) -> f32 { clamp(hb::LANDING_EXPANSION_RATE * d, hb::LANDING_TOUCHDOWN_SPEED, hb::LANDING_MAX_SPEED) }
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Host { Flower(usize), Toy }
pub struct Bee { pub p: V3, pub v: V3, pub yaw: f32, pub pitch: f32, pub roll: f32, pub on: Option<(Host, f32, f32)>, n: V3, cool: f32, gaze: f32, pub walking: f32 }
struct Gap { rho: f32, d: f32, s: (f32, f32), inside: bool, n: V3 }

impl Bee {
    pub fn new(toy: &Pose) -> Bee {
        Bee { p: toy.o + v3(-0.02, 0.24, 0.16), v: V3::default(), yaw: 0.3, pitch: 0.0, roll: 0.0, on: None, n: UP, cool: 0.0, gaze: 0.0, walking: 0.0 }
    }
    fn gap(&self, h: Host, fl: &[Flower], toy: &Pose) -> Gap {
        match h {
            Host::Flower(i) => {
                let (f, q) = (&fl[i], fl[i].head.inv_point(self.p));
                let rho = q.x.hypot(q.y);
                Gap { rho, d: q.z - f.face_z(rho.min(f.radius)), s: (q.x, q.y), inside: rho < f.radius * 0.93, n: f.normal }
            }
            Host::Toy => {
                let q = toy.inv_point(self.p);
                let (t, a) = (q.x / TOY_LEN + 0.5, q.z.atan2(q.y));
                let n = toy.dir(v3(0.0, a.cos(), a.sin()));
                Gap { rho: 0.0, d: q.y.hypot(q.z) - TOY_R, s: (clamp(t, 0.05, 0.95), a), inside: t > 0.03 && t < 0.97 && a.abs() < 1.1, n }
            }
        }
    }
    fn place(&mut self, fl: &[Flower], toy: &Pose) {
        let Some((h, a, b)) = self.on else { return };
        let (p, n) = match h {
            Host::Flower(i) => (fl[i].head.point(v3(a, b, fl[i].face_z(a.hypot(b)))), fl[i].normal),
            Host::Toy => {
                let n = v3(0.0, b.cos(), b.sin());
                (toy.point(n * toy_radius(a) + v3((a - 0.5) * TOY_LEN, 0.0, 0.0)), toy.dir(n))
            }
        };
        self.n = n;
        self.p = p + n * BEE_EYE;
    }
    pub fn on_disc(&self, fl: &[Flower]) -> Option<(usize, bool)> {
        match self.on { Some((Host::Flower(i), a, b)) => Some((i, a.hypot(b) < fl[i].rd * 1.12)), _ => None }
    }
    pub fn update(&mut self, dt: f32, t: f32, c: &Cmd, o: &Options, fl: &mut [Flower], toy: Option<&Pose>, posts: &[Post], ev: &mut Vec<Event>) {
        let off = Pose::ID.at(v3(0.0, -50.0, 0.0));
        let toy = toy.unwrap_or(&off);
        self.cool = (self.cool - dt).max(0.0);
        self.yaw -= c.look.0;
        self.pitch = clamp(self.pitch - c.look.1, -1.45, 1.35);
        let cam = Pose::look(self.yaw, self.pitch, 0.0);
        let (f, r) = (-cam.z, cam.x);
        if let Some((host, a, b)) = self.on {
            self.look_across(dt, c.look.0.abs() + c.look.1.abs() > 0.004);
            let n = self.n;
            let mut face = f - n * f.dot(n);
            if face.dot(face) < 0.05 { face = UP - n * n.y; }
            let face = face.norm();
            let mut side = face.cross(n).norm();
            if side.dot(r) < 0.0 { side = -side; }
            let d = face * c.my + side * c.mx;
            self.walking = d.len().min(1.0);
            if self.walking > 0.05 {
                let d = d.norm() * (0.021 * if c.fast { 1.9 } else { 1.0 } * self.walking * dt);
                self.on = Some(match host {
                    Host::Flower(i) => {
                        let l = fl[i].head.inv_dir(d);
                        let (a, b, lim) = (a + l.x, b + l.y, fl[i].radius * 0.80);
                        let k = (lim / a.hypot(b).max(1e-6)).min(1.0);
                        (host, a * k, b * k)
                    }
                    Host::Toy => {
                        let l = toy.inv_dir(d);
                        (host, clamp(a + l.x / TOY_LEN, 0.08, 0.92), clamp(b + (l.z * b.cos() - l.y * b.sin()) / TOY_R, -1.1, 1.1))
                    }
                });
            }
            self.place(fl, toy);
            self.roll *= (-6.0 * dt).exp();
            if c.up {
                self.v = self.n * 0.38 + UP * 0.16;
                self.p += self.n * 0.006;
                if let Host::Flower(i) = host { fl[i].push(self.n * -0.05); }
                self.on = None;
                self.cool = 0.55;
                ev.push(Event::Launched);
            }
            return;
        }
        // Flight: thrust toward a wanted velocity, with drag and a light push from the wind.
        let mut want = (f * c.my + r * (c.mx * 0.8)) * if c.fast { 2.3 } else { 0.62 };
        want.y += (c.up as i32 - c.down as i32) as f32 * 0.55;
        let hosts = || (0..7).map(Host::Flower).chain([Host::Toy]);
        let mut assist = false;
        if o.landing_assist && self.cool == 0.0 {
            let near = hosts().map(|h| (h, self.gap(h, fl, toy))).filter(|(_, g)| g.inside && g.d > -0.003 && g.d < 0.16).min_by(|a, b| a.1.d.total_cmp(&b.1.d));
            if let Some((h, g)) = near {
                let (vn, lim) = (-want.dot(g.n), landing_speed(g.d.max(0.0)));
                if vn > 0.02 {
                    if vn > lim { want += g.n * (vn - lim); assist = true; }
                    if let (Host::Flower(i), true) = (h, g.d < 0.09) {
                        want += fl[i].head.dir(v3(-g.s.0, -g.s.1, 0.0)).norm() * (g.rho * 1.6).min(0.10);
                    }
                }
            }
        }
        self.v = self.v.lerp(want, ease(if want.dot(want) > 0.001 { 5.2 } else { 3.6 }, dt));
        if assist { self.v = self.v.lerp(want, ease(14.0, dt)); }
        let (w, gust) = (wind(self.p.x, self.p.z, t), if o.reduced_motion { 0.04 } else { 0.10 });
        self.v += v3(w.0, 0.0, w.1) * (gust * dt);
        let steps = ((self.v.len() * dt / 0.004).ceil() as i32).max(1);
        for _ in 0..steps {
            self.p += self.v * (dt / steps as f32);
            self.collide(o, fl, toy, posts, ev);
            if self.on.is_some() { return; }
        }
        let bank = if o.reduced_motion { 0.0 } else { clamp(-self.v.dot(r) * 0.16 - c.look.0 * 1.2, -0.21, 0.21) * 0.7 };
        self.roll += (bank - self.roll) * ease(5.0, dt);
        self.walking = 0.0;
    }
    /// After touchdown the head lifts to look across the flower. Any look input takes over at once.
    fn look_across(&mut self, dt: f32, moved: bool) {
        if moved { self.gaze = 0.0; }
        if self.gaze <= 0.0 { return; }
        self.gaze -= dt / 1.5;
        let n = self.n;
        let up = ((UP - n * n.y).norm() * 0.86 - n * 0.40).norm();
        let d = n.x.atan2(n.z) - self.yaw;
        let k = ease(3.2, dt);
        self.yaw += d.sin().atan2(d.cos()) * k;
        self.pitch += (up.y.asin().min(1.02) - self.pitch) * k;
    }
    fn bounce(&mut self, n: V3, depth: f32, soft: f32, ev: &mut Vec<Event>) {
        self.p += n * depth;
        let vn = self.v.dot(n);
        if vn < 0.0 {
            self.v += n * (-vn * (1.0 + soft));
            if vn < -0.25 && self.cool == 0.0 { ev.push(Event::Tap); self.cool = 0.12; }
        }
    }
    fn collide(&mut self, o: &Options, fl: &mut [Flower], toy: &Pose, posts: &[Post], ev: &mut Vec<Event>) {
        let g = height(self.p.x, self.p.z) + BEE_R + 0.003;
        if self.p.y < g { self.bounce(UP, g - self.p.y, 0.0, ev); }
        if self.p.y > 3.2 { self.p.y = 3.2; self.v.y = self.v.y.min(0.0); }
        let b = self.p.x.hypot(self.p.z);
        if b > 9.0 { self.bounce(v3(-self.p.x / b, 0.0, -self.p.z / b), b - 9.0, 0.0, ev); ev.push(Event::Edge); }
        for c in posts {
            if c.dog_only || self.p.y > c.y1 || self.p.y < c.y0 { continue; }
            let d = v3(self.p.x - c.x, 0.0, self.p.z - c.z);
            let l = d.len();
            if l < c.r + BEE_R { self.bounce(d.norm(), c.r + BEE_R - l, 0.25, ev); }
        }
        for f in fl.iter_mut() {
            if let Some((n, depth)) = f.stem_hit(self.p, BEE_R) {
                f.push(n * (-0.02 * (-self.v.dot(n)).max(0.0)));
                self.bounce(n, depth, 0.25, ev);
            }
        }
        for h in (0..fl.len()).map(Host::Flower).chain([Host::Toy]) {
            let q = self.gap(h, fl, toy);
            if !q.inside || q.d > BEE_R || q.d < -0.022 { continue; }
            if matches!(h, Host::Flower(_)) && q.d < -0.010 { self.bounce(-q.n, 0.022 + q.d, 0.25, ev); continue; }
            let (vn, lim) = (-self.v.dot(q.n), if o.landing_assist { 0.75 } else { 0.22 });
            if vn >= -0.03 && vn < lim && self.cool == 0.0 {
                if let Host::Flower(i) = h { fl[i].push(q.n * (-0.10 - vn * 0.25)); self.gaze = 1.0; }
                self.on = Some((h, q.s.0, q.s.1));
                self.v = V3::default();
                self.place(fl, toy);
                ev.push(Event::Landed);
                return;
            }
            if vn >= lim { ev.push(Event::Missed); self.cool = 0.5; }
            self.bounce(q.n, BEE_R - q.d, 0.55, ev);
        }
    }
    pub fn camera(&self) -> Pose { Pose::look(self.yaw, self.pitch, self.roll).at(self.p) }
}
