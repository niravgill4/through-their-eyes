//! Draws the scene in four light bands, then shows it through an animal's eye or a person's.
use crate::{actors::Flower, game::*, gl::{self, Program}, land::WIND, math::*, mesh::Layer, perception::{self as eye, profiles::{dog, honeybee}, Animal, Preset}, story::Marking, world::{self, *}};

const SUN: V3 = v3(-0.8747, 0.4592, 0.1531);
const SHADOW_PX: u32 = 2048;
/// Middle and reach of each shadow map, finest first. They sit where the player looks closely.
fn shadow_areas(g: &Game) -> [(V3, f32); 3] {
    use crate::retrieve::Stage::*;
    const PATCH: V3 = v3(0.0, 0.35, 0.05);
    match &g.retrieve {
        None => [(PATCH, 0.85), (PATCH, 4.2), (PATCH, 24.0)],
        Some(r) if matches!(r.stage, Learn | Held | Home) => { let gate = v3(0.1, 0.3, 7.2); [(gate, 1.4), (gate, 5.0), (v3(0.0, 0.35, -4.0), 26.0)] }
        _ => [(v3(0.0, 0.5, -10.0), 4.7), (v3(0.0, 0.4, -7.0), 11.0), (v3(0.0, 0.35, -4.0), 26.0)],
    }
}
const SHADOW_D: f32 = 40.0;
const SURFACES: u32 = 8;
pub const FOV: [f32; 2] = [62.0, 74.0];
const NEAR: [f32; 2] = [0.03, 0.0011];

fn header() -> String {
    let v = |v: V3| format!("vec3({:?},{:?},{:?})", v.x, v.y, v.z);
    let (r, u) = sun_axes();
    let mut s = String::from("#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DArray;\n");
    for (n, x) in [("SUN", SUN), ("SUN_R", r), ("SUN_U", u), ("WIND", v3(WIND[0], WIND[1], WIND[2]))] { s += &format!("const vec3 {n}={};\n", v(x)); }
    for (n, x) in [("SHADOW_PX", SHADOW_PX as f32), ("SHADOW_D", SHADOW_D), ("UV_BASE", honeybee::LIGULE_UV_BASE), ("UV_TIP", honeybee::LIGULE_UV_TIP), ("UV_FALLBACK", honeybee::UV_FALLBACK)] { s += &format!("const float {n}={x:?};\n"); }
    s + &format!("#define GROUPS {GROUPS}\n")
}
fn sun_axes() -> (V3, V3) { let r = UP.cross(SUN).norm(); (r, SUN.cross(r)) }
const NOISE: &str = include_str!("shaders/noise.glsl");
const QUAD: &str = include_str!("shaders/quad.vert");
const LIGHT: &str = include_str!("shaders/light.glsl");
const TTE: &str = include_str!("../../perception/shaders/tte_perception.glslh");
fn make(vs: &[&str], fs: &[&str]) -> Program { let h = header(); Program::new(&(h.clone() + &vs.concat()), &(h + &fs.concat())) }

struct Programs { solid: Program, ground: Program, grass: Program, sky: Program, down: Program, gauss: Program, view: [Program; 3], solid_shadow: Program, grass_shadow: Program }
/// Everything whose size follows the window.
struct Targets { w: u32, h: u32, samples: u32, scene: u32, level: Vec<u32>, tmp: Vec<u32>, fine: Vec<u32>, coarse: Vec<u32> }
pub struct Renderer {
    p: Programs, solid: u32, ground: [(u32, u32); 2], blades: Vec<Patch>, blade_vaos: Vec<u32>, parts: Parts, surfaces: u32, dome: u32, band: u32, shadows: u32, /// Shadow maps still to redraw, one bit each, and where each was last drawn.
    due: u32, cast: [f32; 12],
    t: Option<Targets>, pub canvas: (u32, u32), pub scale: f32, pub samples: u32, pub fov: [f32; 2], board: Option<Program>, order: Vec<(f32, usize)>, mats: Vec<f32>, pub triangles: u32, pub draws: u32,
}
pub struct Assets { pub mesh: crate::mesh::Mesh, pub parts: Parts, pub ground: [(Vec<GroundVertex>, Vec<u32>); 2], pub grass: (Vec<Blade>, Vec<Patch>) }

impl Renderer {
    pub fn new(a: Assets) -> Renderer {
        let solid = &[include_str!("shaders/solid.vert")];
        let (wind, grass, empty) = (include_str!("shaders/wind.glsl"), include_str!("shaders/grass.vert"), "void main(){}");
        let view = |n: u32| make(&[QUAD], &[&format!("#define VIEW {n}\n"), TTE, include_str!("shaders/view.frag")]);
        let p = Programs {
            solid: make(solid, &[LIGHT, include_str!("shaders/solid.frag")]),
            ground: make(&[include_str!("shaders/ground.vert")], &[LIGHT, include_str!("shaders/ground.frag")]),
            grass: make(&[wind, grass], &[LIGHT, include_str!("shaders/grass.frag")]),
            sky: make(&[QUAD], &[include_str!("shaders/sky.frag")]),
            down: make(&[QUAD], &[include_str!("shaders/down.frag")]),
            gauss: make(&[QUAD], &[include_str!("shaders/gauss.frag")]),
            view: [view(0), view(1), view(2)],
            solid_shadow: make(&["#define SHADOW\n", solid[0]], &[empty]),
            grass_shadow: make(&["#define SHADOW\n", wind, grass], &[empty]),
        };
        let vb = gl::upload(gl::VERTICES, &a.mesh.v);
        let solid = gl::vao(gl::upload(gl::INDICES, &a.mesh.i));
        for (slot, size, kind, off) in [(0, 3, 0, 0), (1, 4, 1, 12), (2, 2, 0, 16), (3, 4, 2, 24), (4, 4, 3, 28)] { gl::attrib(vb, slot, size, kind, 32, off, 0); }
        let ground = a.ground.map(|(v, i)| {
            let gb = gl::upload(gl::VERTICES, &v);
            let vao = gl::vao(gl::upload(gl::INDICES, &i));
            for (slot, size, off) in [(0, 3, 0), (1, 3, 12), (2, 4, 24)] { gl::attrib(gb, slot, size, 0, 40, off, 0); }
            (vao, i.len() as u32)
        });
        let bb = gl::upload(gl::VERTICES, &a.grass.0);
        let blade_vaos = a.grass.1.iter().map(|c| { let v = gl::vao(0); for s in 0..3 { gl::attrib(bb, s, 4, 0, 48, c.first * 48 + s * 16, 1); } v }).collect();
        Renderer {
            p, solid, ground, blades: a.grass.1, blade_vaos, parts: a.parts, surfaces: gl::surface_arrays(1024, SURFACES), dome: gl::colour_target(2048, 1024, 1), band: gl::colour_target(6144, 384, 1), shadows: gl::shadow_array(SHADOW_PX, 3), due: 0, cast: [0.0; 12],
            t: None, canvas: (0, 0), scale: 1.0, samples: 4, fov: FOV, board: None, order: vec![], mats: vec![], triangles: 0, draws: 0,
        }
    }
    /// Paints surfaces and sky a piece at a time, so the page can show progress. Returns false when done.
    pub fn paint(&self, step: u32) -> bool {
        const STRIPS: u32 = 12;
        gl::state(0);
        if step < SURFACES {
            gl::target(self.surfaces, step, 1024, 1024);
            make(&[QUAD], &[&format!("#define LAYER {step}\n"), NOISE, include_str!("shaders/bake.glsl")]).bind().vec::<2>("uPx", &[1.0 / 1024.0; 2]);
            gl::draw_triangles(3);
        } else if step == SURFACES {
            gl::finish_mips(self.surfaces);
            gl::target(self.dome, 0, 2048, 1024);
            make(&[QUAD], &[NOISE, include_str!("shaders/sky_bake.glsl")]).bind();
            gl::draw_triangles(3);
        } else if step <= SURFACES + STRIPS {
            gl::target(self.band, 0, 6144, 384);
            make(&[QUAD], &["#define BAND\n", NOISE, include_str!("shaders/sky_bake.glsl")]).bind();
            gl::scissor((step - SURFACES - 1) * 512, 512, 384);
            gl::draw_triangles(3);
            gl::scissor(0, 0, 0);
        } else { return false; }
        true
    }
    pub fn resize(&mut self) {
        let (cw, ch) = self.canvas;
        let k = self.scale * (1440.0 / ch as f32).min(1.0);
        let fit = |x: u32| ((x as f32 * k / 32.0).round() as u32).max(4) * 32;
        let (w, h) = (fit(cw), fit(ch));
        if let Some(t) = &self.t {
            if (t.w, t.h, t.samples) == (w, h, self.samples) { return; }
            for &id in t.level.iter().chain(&t.tmp).chain(&t.fine).chain(&t.coarse).chain([&t.scene]) { gl::release(id); }
        }
        let chain = || (0..=eye::MAX_LEVEL).map(|i| gl::colour_target(w >> i, h >> i, 0)).collect::<Vec<_>>();
        self.t = Some(Targets { w, h, samples: self.samples, scene: gl::scene_target(w, h, self.samples), level: chain(), tmp: chain(), fine: chain(), coarse: chain() });
    }
    pub fn size(&self) -> (u32, u32) { self.t.as_ref().map_or((0, 0), |t| (t.w, t.h)) }

    fn matrices(&mut self, g: &Game, cam: &Pose) {
        let m = &mut self.mats;
        m.clear();
        m.extend(Pose::ID.mat());
        for f in &g.flowers { m.extend(Pose::ID.at(f.bend).mat()); }
        for f in &g.flowers { m.extend(f.head.mat()); }
        let b = &g.wild_bee;
        let beat = if g.wings_beating() { (g.t * 190.0).sin() * 0.9 } else { 0.12 };
        let wing = |s: f32| { let p = b.turned(b.z, s * beat); p.at(b.point(v3(s * 0.0009, 0.0017, -0.0006))) };
        for p in std::iter::once(g.toy).chain(g.decoys).chain([*b, wing(-1.0), wing(1.0), *cam]) { m.extend(p.mat()); }
    }
    fn solid(&mut self, r: &std::ops::Range<u32>) { gl::draw_indexed(r.start, r.end - r.start); self.triangles += (r.end - r.start) / 3; self.draws += 1; }

    /// Shadow maps hold the plants at rest, so they are drawn at load and again only when something on the ground has moved.
    /// Then one is redrawn each frame, so that picking something up does not hold up a picture.
    pub fn shadows(&mut self, g: &mut Game) {
        if std::mem::take(&mut g.toy_moved) { self.due = 7; }
        let all = std::mem::take(&mut g.relight);
        if self.due == 0 { return; }
        self.matrices(g, &Pose::ID);
        let rests: Vec<f32> = g.flowers.iter().flat_map(|f| f.rest.mat()).collect();
        let (r, u) = sun_axes();
        gl::state(3);
        for (i, (mid, e)) in shadow_areas(g).into_iter().enumerate() {
            if self.due >> i & 1 == 0 { continue; }
            self.due &= !(1 << i);
            self.cast[i * 4..i * 4 + 4].copy_from_slice(&[mid.dot(r), mid.dot(u), mid.dot(SUN), e]);
            gl::target(self.shadows, i as u32, SHADOW_PX, SHADOW_PX);
            gl::clear();
            let row = |a: V3, k: f32| [a.x * k, a.y * k, a.z * k, -a.dot(mid) * k];
            let (a, b, c) = (row(r, 1.0 / e), row(u, 1.0 / e), row(SUN, -1.0 / SHADOW_D));
            let vp: [f32; 16] = std::array::from_fn(|k| [a[k / 4], b[k / 4], c[k / 4], (k / 4 == 3) as u8 as f32][k % 4]);
            self.p.solid_shadow.bind().mat("uVP", &vp).mat("uM", &self.mats).mat("uRest", &rests);
            gl::bind_vao(self.solid);
            let props = self.parts.props.clone();
            self.solid(&props);
            for f in 0..g.flowers.len() { let d = self.parts.flowers[f].plant.clone(); self.solid(&d); }
            if g.carry != Some(Item::Toy) { let d = self.parts.toy.clone(); self.solid(&d); }
            for k in 0..g.decoys.len() { if g.carry != Some(Item::Decoy(k)) && g.decoys[k].o.y > -50.0 { let d = self.parts.decoys[k].clone(); self.solid(&d); } }
            self.p.grass_shadow.bind().mat("uVP", &vp).vec::<1>("uTime", &[0.0]).vec::<4>("uPush", &[0.0, -99.0, 0.0, 0.3]).vec::<4>("uLod", &[4.0, 2.0, 1.0, 0.0]);
            for (k, c) in self.blades.iter().enumerate() {
                if c.near && (!c.meadow || g.retrieve.is_some()) && (c.centre - mid).len() < e * 1.5 + c.radius { gl::bind_vao(self.blade_vaos[k]); gl::draw_strips(9, c.count); }
            }
            if !all { break; }
        }
    }

    pub fn scene(&mut self, g: &Game, marks: [f32; 7]) {
        let cam = g.camera();
        let i = g.animal as usize;
        let t = self.t.as_ref().unwrap();
        let (w, h, scene, lit) = (t.w, t.h, t.scene, t.level[0]);
        let aspect = self.canvas.0 as f32 / self.canvas.1 as f32;
        let vp = mul(&perspective(self.fov[i], aspect, NEAR[i], 400.0), &cam.view());
        let eye_at = [cam.o.x, cam.o.y, cam.o.z];
        (self.triangles, self.draws) = (0, 0);
        self.matrices(g, &cam);
        gl::target(scene, 0, w, h);
        gl::state(3);
        gl::clear();
        gl::texture(0, self.surfaces, 0);
        gl::texture(1, self.surfaces, 1);
        gl::texture(2, self.shadows, 0);
        let cast = self.cast;
        let lit_by = |p: &Program| { p.bind().mat("uVP", &vp).vec::<3>("uEye", &eye_at).vec::<4>("uSh", &cast).tex("tShadow", 2); };
        let ty = (self.fov[i].to_radians() / 2.0).tan();
        let tx = ty * aspect;
        let (cx, cy) = ((1.0 + tx * tx).sqrt(), (1.0 + ty * ty).sqrt());
        let sees = |c: V3, r: f32| { let q = cam.inv_point(c); q.z < r && q.x.abs() < -q.z * tx + r * cx && q.y.abs() < -q.z * ty + r * cy };

        lit_by(&self.p.solid);
        let rests: [f32; 112] = { let mut a = [0.0; 112]; for (k, f) in g.flowers.iter().enumerate() { a[k * 16..k * 16 + 16].copy_from_slice(&f.rest.mat()); } a };
        self.p.solid.mat("uM", &self.mats).mat("uRest", &rests).vec::<1>("uMark", &marks).tex("tMap", 0).tex("tNrm", 1);
        gl::bind_vao(self.solid);
        if g.animal == Animal::Dog {
            let (m, b) = (self.parts.muzzle.clone(), self.parts.bee.clone());
            if g.options.muzzle { self.solid(&m); }
            if sees(g.wild_bee.o, 0.02) { self.solid(&b); }
        }
        if sees(g.toy.o, 0.3) { let r = self.parts.toy.clone(); self.solid(&r); }
        for k in 0..g.decoys.len() { if g.decoys[k].o.y > -50.0 && sees(g.decoys[k].o, 0.3) { let r = self.parts.decoys[k].clone(); self.solid(&r); } }
        for (k, f) in g.flowers.iter().enumerate() {
            if sees(f.base + UP * (f.spec.head.y * 0.5), f.spec.head.y * 0.5 + 0.2) { let r = self.parts.flowers[k].plant.clone(); self.solid(&r); }
            if (f.head.o - cam.o).len() < 1.6 && sees(f.head.o, 0.03) { let r = self.parts.flowers[k].florets.clone(); self.solid(&r); }
        }

        lit_by(&self.p.grass);
        let px = 2.0 * ty / h as f32;
        let mouse = if g.animal == Animal::Dog { [g.dog.x, g.dog.y, g.dog.z, 0.30] } else { [0.0, -99.0, 0.0, 0.3] };
        self.p.grass.vec::<1>("uTime", &[g.t]).vec::<4>("uPush", &mouse).vec::<3>("uCam", &eye_at);
        self.order.clear();
        self.order.extend(self.blades.iter().enumerate().filter(|(_, c)| (!c.meadow || g.retrieve.is_some()) && sees(c.centre, c.radius)).map(|(k, c)| (((c.centre - cam.o).len() - c.radius).max(0.0), k)));
        self.order.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        for &(d, k) in &self.order {
            let c = &self.blades[k];
            let (share, segs) = if c.near { ((5.0 / d.max(0.1)).clamp(0.3, 1.0), if d < 1.2 { 6 } else if d < 4.0 { 4 } else { 2 }) } else { ((16.0 / d.max(0.1)).clamp(0.4, 1.0), 2) };
            let n = (c.count as f32 * share).ceil() as u32;
            self.p.grass.vec::<4>("uLod", &[segs as f32, if share < 1.0 { share } else { 9.0 }, c.count as f32, px]);
            gl::bind_vao(self.blade_vaos[k]);
            gl::draw_strips(segs * 2 + 1, n);
            self.triangles += n * (segs * 2 - 1);
            self.draws += 1;
        }

        lit_by(&self.p.ground);
        let toy = if g.carry == Some(Item::Toy) { g.toy.o } else { v3(0.0, -99.0, 0.0) };
        self.p.ground.tex("tMap", 0).tex("tNrm", 1).vec::<4>("uBlob", &[g.dog.x, g.dog.y, g.dog.z, 0.34, toy.x, toy.y - 0.2, toy.z, 0.16]);
        let ground = self.ground[g.retrieve.is_some() as usize];
        gl::bind_vao(ground.0);
        self.solid(&(0..ground.1));

        self.p.solid.bind();
        gl::bind_vao(self.solid);
        let props = self.parts.props.clone();
        self.solid(&props);

        let (r, u, f) = (cam.x * tx, cam.y * ty, -cam.z);
        gl::state(1);
        gl::texture(3, self.dome, 0);
        gl::texture(4, self.band, 0);
        self.p.sky.bind().tex("tDome", 3).tex("tBand", 4).vec::<3>("uRight", &[r.x, r.y, r.z]).vec::<3>("uUp", &[u.x, u.y, u.z]).vec::<3>("uFwd", &[f.x, f.y, f.z]);
        gl::draw_triangles(3);
        if g.animal == Animal::Dog && sees(g.wild_bee.o, 0.02) {
            gl::state(5);
            self.p.solid.bind();
            let w = self.parts.wings.clone();
            self.solid(&w);
        }
        gl::state(0);
        gl::resolve(scene, lit, w, h);
    }

    fn blur(&self, sigma_px: f32, focal: f32, out: &[u32]) -> (u32, bool) {
        let t = self.t.as_ref().unwrap();
        let p = eye::blur_plan(sigma_px);
        let (w, h) = (t.w >> p.level, t.h >> p.level);
        let g = self.p.gauss.bind();
        g.tex("tS", 3).vec::<2>("uSF", &[p.sigma, focal / (1u32 << p.level) as f32]);
        for (src, dst, d) in [(t.level[p.level], t.tmp[p.level], [1.0, 0.0]), (t.tmp[p.level], out[p.level], [0.0, 1.0])] {
            gl::texture(3, src, 0);
            gl::target(dst, 0, w, h);
            g.vec::<2>("uDir", &d);
            gl::draw_triangles(3);
        }
        (out[p.level], p.level > 0)
    }
    /// Shows the last scene. Compare calls this with `as_person` and leaves the scene alone, so nothing but the eye changes.
    /// raw: 0 normal, 1 fine blur and 2 colour blur without colour conversion, for measuring.
    pub fn view(&self, animal: Animal, preset: Preset, as_person: bool, raw: u32) {
        let t = self.t.as_ref().unwrap();
        gl::state(0);
        let focal = eye::focal_px(t.h as f32, self.fov[animal as usize]);
        let (fine, wide) = eye::sigma_deg(animal, preset);
        let px = |deg: f32| deg.to_radians() * focal;
        let raw = [raw as f32];
        if as_person {
            gl::texture(3, t.level[0], 0);
            gl::target(0, 0, self.canvas.0, self.canvas.1);
            self.p.view[0].bind().tex("tS", 3).vec::<1>("uRaw", &raw);
        } else if animal == Animal::Dog {
            gl::texture(3, t.level[0], 0);
            gl::target(0, 0, self.canvas.0, self.canvas.1);
            let (c, d) = (dog::CATCH_MATRIX, dog::DISPLAY_MATRIX);
            self.p.view[1].bind().tex("tS", 3).vec::<1>("uRaw", &raw).vec::<4>("uRow0", &c[0]).vec::<4>("uRow1", &c[1]).vec::<2>("uD0", &d[0]).vec::<2>("uD1", &d[1]).vec::<2>("uSF", &[px(fine), focal]);
        } else {
            let need = eye::blur_plan(px(wide)).level;
            self.p.down.bind().tex("tS", 3);
            for i in 1..=need { gl::texture(3, t.level[i - 1], 0); gl::target(t.level[i], 0, t.w >> i, t.h >> i); gl::draw_triangles(3); }
            let (a, b) = (self.blur(px(fine), focal, &t.fine), self.blur(px(wide), focal, &t.coarse));
            gl::texture(3, a.0, 0);
            gl::texture(4, b.0, 0);
            gl::target(0, 0, self.canvas.0, self.canvas.1);
            let c = honeybee::CATCH_MATRIX;
            self.p.view[2].bind().tex("tFine", 3).tex("tCoarse", 4).vec::<1>("uRaw", &raw).vec::<4>("uRow0", &c[0]).vec::<4>("uRow1", &c[1]).vec::<4>("uRow2", &c[2]).vec::<2>("uCubic", &[a.1 as u8 as f32, b.1 as u8 as f32]);
        }
        gl::draw_triangles(3);
    }
    /// Replaces the scene with a sine grating, to measure the blur against the profile.
    pub fn grating(&self, cpd: f32, animal: Animal) {
        let t = self.t.as_ref().unwrap();
        gl::state(0);
        gl::target(t.level[0], 0, t.w, t.h);
        make(&[QUAD], &[include_str!("shaders/grating.frag")]).bind().vec::<4>("uG", &[cpd, eye::focal_px(t.h as f32, self.fov[animal as usize]), t.w as f32, 0.0]);
        gl::draw_triangles(3);
    }
    /// Replaces the scene with a flat board `distance` metres away: a grating, or the given color samples (R, G, B, UV) side by side.
    /// It uses the game's camera, anti-aliasing and resolve, so distance, resolution and field of view act as they do on the scene.
    pub fn test_board(&mut self, animal: Animal, distance: f32, grating: [f32; 3], samples: &[[f32; 4]]) {
        let (i, aspect) = (animal as usize, self.canvas.0 as f32 / self.canvas.1 as f32);
        let t = self.t.as_ref().unwrap();
        let mut c = [0.0; 32];
        for (k, s) in samples.iter().take(8).enumerate() { c[k * 4..k * 4 + 4].copy_from_slice(s); }
        gl::state(0);
        gl::target(t.scene, 0, t.w, t.h);
        gl::clear();
        self.board.get_or_insert_with(|| make(&[include_str!("shaders/board.vert")], &[include_str!("shaders/board.frag")])).bind()
            .mat("uP", &perspective(self.fov[i], aspect, NEAR[i], 400.0)).vec::<1>("uD", &[distance])
            .vec::<4>("uG", &[grating[0], grating[1], grating[2], samples.len().min(8) as f32])
            .vec::<1>("uW", &[2.0 * distance * aspect * (self.fov[i].to_radians() / 2.0).tan()]).vec::<4>("uC", &c);
        gl::draw_triangles(3);
        gl::resolve(t.scene, t.level[0], t.w, t.h);
    }
}
pub fn share(m: Marking) -> f32 { if m == Marking::Large { honeybee::LUVP_LARGE_MEAN } else { honeybee::LUVP_SMALL_MEAN } }
pub fn assets(flowers: &[Flower]) -> (Assets, Vec<crate::actors::Post>) {
    let (mesh, parts, posts) = world::build(flowers);
    debug_assert_eq!(Layer::Plain as u32 + 1, SURFACES);
    (Assets { mesh, parts, ground: [world::ground(200), world::ground_retrieve()], grass: world::grass(42000) }, posts)
}
