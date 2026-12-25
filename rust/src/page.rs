//! What the web page can call. Plain numbers go in and out; text is read from a buffer after `poll`.
use crate::{actors::*, game::{Chapter, Game, Item}, perception::{Animal, Preset}, render::*, story::Marking};
use std::cell::RefCell;

struct App { g: Game, r: Renderer, held: [bool; 9], axis: (f32, f32), look: (f32, f32), preset: Preset, out: Vec<String>, text: String, playing: bool, scent: Option<&'static str>, pace: Pace, no_uv: bool, swap: bool, samples: Vec<[f32; 4]> }
/// Lowers the drawing resolution when frames are slow and raises it when there is room.
struct Pace { on: bool, frames: u32, dt: f32, gpu: f32, gpu_n: u32, step: usize, dropped: bool, before: f32, useless: u32 }
const STEPS: [(f32, u32); 7] = [(1.0, 4), (0.87, 4), (0.75, 4), (0.75, 2), (0.65, 2), (0.56, 2), (0.48, 2)];
impl Pace {
    /// Returns the next step when it should change.
    fn watch(&mut self, dt: f32, gpu_ms: f32) -> Option<usize> {
        if !self.on || dt > 0.2 { return None; }
        self.frames += 1;
        self.dt += dt * 1000.0;
        if gpu_ms >= 0.0 { self.gpu += gpu_ms; self.gpu_n += 1; }
        if self.frames < 45 { return None; }
        let dt = self.dt / self.frames as f32;
        let gpu = (self.gpu_n > 4).then(|| self.gpu / self.gpu_n as f32);
        (self.frames, self.dt, self.gpu, self.gpu_n) = (0, 0.0, 0.0, 0);
        let slow = match gpu { Some(g) => g > 14.0 || g > 10.0 && dt > 18.5, None => dt > 18.5 };
        let room = gpu.is_some_and(|g| g < 6.5) && dt < 18.0 && !self.dropped;
        if slow && self.step + 1 < STEPS.len() {
            // Without a GPU timer, a slow screen or processor looks the same as a slow GPU. Give up if fewer pixels do not help.
            if gpu.is_none() && self.before > 0.0 && dt > self.before * 0.95 { self.useless += 1; if self.useless >= 2 { self.on = false; return Some(0); } }
            (self.before, self.dropped, self.step) = (dt, true, self.step + 1);
            return Some(self.step);
        }
        if room && self.step > 0 { self.step -= 1; return Some(self.step); }
        None
    }
}
thread_local!(static APP: RefCell<Option<App>> = const { RefCell::new(None) });
fn app<T>(f: impl FnOnce(&mut App) -> T) -> T { APP.with(|a| f(a.borrow_mut().as_mut().expect("load first"))) }

impl App {
    fn marks(&self) -> [f32; 7] {
        std::array::from_fn(|i| if self.no_uv { -1.0 } else {
            let m = self.g.story.marking(i);
            share(if self.swap && i < 3 { if m == Marking::Large { Marking::Small } else { Marking::Large } } else { m })
        })
    }
    fn draw(&mut self) {
        if !self.g.frozen {
            self.r.shadows(&mut self.g);
            let m = self.marks();
            self.r.scene(&self.g, m);
        }
        self.r.view(self.g.animal, self.preset, self.g.frozen, 0);
    }
}

/// Builds the world on the first call, then paints textures. Returns progress from 0 to 1.
#[unsafe(no_mangle)]
pub extern "C" fn load(step: u32, seed: u32) -> f32 {
    if step == 0 {
        let mut g = Game::new(seed, vec![]);
        let (a, posts) = assets(&g.flowers);
        g.posts = posts;
        let pace = Pace { on: true, frames: 0, dt: 0.0, gpu: 0.0, gpu_n: 0, step: 0, dropped: false, before: 0.0, useless: 0 };
        let app = App { g, r: Renderer::new(a), held: [false; 9], axis: (0.0, 0.0), look: (0.0, 0.0), preset: Preset::Cinematic, out: vec![], text: String::new(), playing: false, scent: None, pace, no_uv: false, swap: false, samples: vec![] };
        APP.with(|a| *a.borrow_mut() = Some(app));
        return 0.2;
    }
    app(|a| if a.r.paint(step - 1) { 0.2 + step as f32 * 0.036 } else { 1.0 })
}
#[unsafe(no_mangle)]
pub extern "C" fn resize(w: u32, h: u32) { app(|a| { a.r.canvas = (w, h); a.r.resize(); }) }
/// 0 the flower patch, 1 the lost retrieve.
#[unsafe(no_mangle)]
pub extern "C" fn restart(chapter: u32) { app(|a| { a.g.restart(if chapter == 1 { Chapter::Retrieve } else { Chapter::Flowers }); a.held = [false; 9]; a.swap = false; a.no_uv = false; }) }
#[unsafe(no_mangle)]
pub extern "C" fn play(on: u32) { app(|a| { a.playing = on != 0; if !a.playing { a.held = [false; 9]; a.g.frozen = false; } }) }
/// 0 forward, 1 back, 2 left, 3 right, 4 fast, 5 up, 6 down, 7 sniff, 8 compare.
#[unsafe(no_mangle)]
pub extern "C" fn hold(action: usize, on: u32) { app(|a| if let Some(h) = a.held.get_mut(action) { *h = on != 0 }) }
/// 0 change animal, 1 pick up or put down, 2 hint.
#[unsafe(no_mangle)]
pub extern "C" fn press(action: u32) {
    app(|a| match action { 0 => a.g.switch(), 1 => a.g.use_mouth(), _ => { let h = a.g.hint(); a.out.push(format!("c{h}")) } })
}
#[unsafe(no_mangle)]
pub extern "C" fn look(x: f32, y: f32) { app(|a| { a.look.0 += x; a.look.1 += y; }) }
#[unsafe(no_mangle)]
pub extern "C" fn stick(x: f32, y: f32) { app(|a| a.axis = (x, y)) }
/// 0 research view, 1 reduced motion, 2 landing help, 3 automatic resolution, 4 show the muzzle.
#[unsafe(no_mangle)]
pub extern "C" fn option(id: u32, v: f32) {
    let on = v > 0.5;
    app(|a| match id { 0 => a.preset = if on { Preset::Research } else { Preset::Cinematic }, 1 => a.g.options.reduced_motion = on, 2 => a.g.options.landing_assist = on, 4 => a.g.options.muzzle = on, _ => a.pace.on = on })
}
#[unsafe(no_mangle)]
pub extern "C" fn frame(dt: f32, gpu_ms: f32) {
    app(|a| {
        if let Some(s) = a.pace.watch(dt, gpu_ms) { (a.r.scale, a.r.samples) = STEPS[s]; a.r.resize(); }
        let h = a.held;
        let d = |p: usize, n: usize| h[p] as u8 as f32 - h[n] as u8 as f32;
        let (mut x, mut y) = (d(3, 2) + a.axis.0, d(0, 1) + a.axis.1);
        let l = x.hypot(y);
        if l > 1.0 { x /= l; y /= l; }
        let look = std::mem::take(&mut a.look);
        a.g.frozen = h[8] && a.playing;
        if a.playing {
            let c = Cmd { mx: x, my: y, look, fast: h[4], up: h[5], down: h[6], sniff: h[7] };
            a.g.update(dt.min(0.05), &c);
            for s in std::mem::take(&mut a.g.said) { a.out.push(format!("c{}", s.text())); }
            for e in std::mem::take(&mut a.g.events) { a.out.push(match e { Event::Step(v) => format!("s{v}"), Event::Landed => "l".into(), Event::Launched => "u".into(), Event::Tap | Event::Missed => "t".into(), Event::Blink => "b".into(), Event::Edge | Event::Mouth => continue }); }
            let scent = a.g.scent();
            if scent != a.scent { a.scent = scent; a.out.push(format!("n{}", scent.unwrap_or(""))); }
        }
        a.draw();
    })
}
/// Moves the next message into the text buffer and returns its length, or 0. The first letter is its kind.
#[unsafe(no_mangle)]
pub extern "C" fn poll() -> usize { app(|a| { if a.out.is_empty() { return 0; } a.text = a.out.remove(0); a.text.len() }) }
#[unsafe(no_mangle)]
pub extern "C" fn text() -> *const u8 { app(|a| a.text.as_ptr()) }
#[unsafe(no_mangle)]
pub extern "C" fn info(i: u32) -> f32 {
    app(|a| match i {
        0 => a.g.story.stage as u32 as f32,
        1 => a.g.animal as u32 as f32,
        2 => a.g.can_switch() as u32 as f32,
        3 => if a.g.bee.on.is_some() { a.g.story.drink } else { 0.0 },
        4 => a.g.bee.v.len(),
        5 => a.r.triangles as f32,
        6 => a.r.draws as f32,
        7 => a.r.size().0 as f32,
        8 => a.r.size().1 as f32,
        9 => a.r.samples as f32,
        10 => a.g.t,
        11 => a.g.story.reward_side as f32,
        12 => a.g.bee.on.is_some() as u32 as f32,
        13 => a.g.retrieve.is_some() as u32 as f32,
        14 => a.g.retrieve.as_ref().map_or(-1.0, |r| r.stage as u32 as f32),
        15 => a.g.retrieve.as_ref().map_or(0.0, |r| r.misses as f32),
        16 => match a.g.carry { None => 0.0, Some(Item::Toy) => 1.0, Some(Item::Decoy(i)) => 2.0 + i as f32 },
        // 20, 21 the toy's x and z; then each look-alike's
        20.. => { let k = (i as usize - 20) / 2; let p = if k == 0 { a.g.toy } else { a.g.decoys[(k - 1).min(3)] }; if i % 2 == 0 { p.o.x } else { p.o.z } }
        _ => 0.0,
    })
}

// ---------- for tests/browser.mjs ----------
/// Puts the animal somewhere, looking along yaw and pitch.
#[unsafe(no_mangle)]
pub extern "C" fn test_place(x: f32, y: f32, z: f32, yaw: f32, pitch: f32) {
    app(|a| {
        if a.g.animal == Animal::Dog { let d = &mut a.g.dog; (d.x, d.z, d.yaw, d.pitch, d.body, d.speed) = (x, z, yaw, pitch, yaw, 0.0); d.y = crate::land::height(x, z); }
        else { let b = &mut a.g.bee; b.on = None; b.v = Default::default(); b.p = crate::math::v3(x, y, z); (b.yaw, b.pitch, b.roll) = (yaw, pitch, 0.0); }
    })
}
/// Puts the bee in front of a flower at a distance, facing it.
#[unsafe(no_mangle)]
pub extern "C" fn test_face(flower: usize, distance: f32) {
    let (p, n) = app(|a| (a.g.flowers[flower].head.o, a.g.flowers[flower].normal));
    let q = p + n * distance;
    test_place(q.x, q.y, q.z, n.x.atan2(n.z), (-n.y).asin());
}
/// 0 normal, 1 markings swapped between flowers, 2 no ultraviolet data.
#[unsafe(no_mangle)]
pub extern "C" fn test_uv(mode: u32) { app(|a| { a.swap = mode == 1; a.no_uv = mode == 2; }) }
#[unsafe(no_mangle)]
pub extern "C" fn test_draw(as_person: u32) { app(|a| { a.g.frozen = false; let m = a.marks(); a.r.scene(&a.g, m); a.r.view(a.g.animal, a.preset, as_person != 0, 0); }) }
#[unsafe(no_mangle)]
pub extern "C" fn test_grating(cpd: f32, raw: u32) { app(|a| { a.r.grating(cpd, a.g.animal); a.r.view(a.g.animal, a.preset, false, raw); }) }
#[unsafe(no_mangle)]
pub extern "C" fn test_sigma(wide: u32) -> f32 { app(|a| { let s = crate::perception::sigma_deg(a.g.animal, a.preset); if wide != 0 { s.1 } else { s.0 } }) }
/// Field of view in degrees from top to bottom, 0 for the game's own.
#[unsafe(no_mangle)]
pub extern "C" fn test_fov(deg: f32) { app(|a| { let i = a.g.animal as usize; a.r.fov[i] = if deg > 0.0 { deg } else { FOV[i] }; }) }
/// Drawing resolution as a share of the window, which the game lowers by itself on a slow machine.
#[unsafe(no_mangle)]
pub extern "C" fn test_scale(k: f32) { app(|a| { a.r.scale = k; a.r.resize(); }) }
/// A sine grating with bars `period` metres apart on a board `distance` metres away. raw as in `Renderer::view`.
#[unsafe(no_mangle)]
pub extern "C" fn test_bars(period: f32, distance: f32, contrast: f32, level: u32, raw: u32) { app(|a| { a.r.test_board(a.g.animal, distance, [period, contrast, level as f32], &[]); a.r.view(a.g.animal, a.preset, false, raw); }) }
/// Adds one color sample in linear light. `test_samples` shows up to 8 and clears them.
#[unsafe(no_mangle)]
pub extern "C" fn test_sample(r: f32, g: f32, b: f32, uv: f32) { app(|a| a.samples.push([r, g, b, uv])) }
#[unsafe(no_mangle)]
pub extern "C" fn test_samples(as_person: u32) { app(|a| { let s = std::mem::take(&mut a.samples); a.r.test_board(a.g.animal, 1.0, [1.0, 0.0, 0.0], &s); a.r.view(a.g.animal, a.preset, as_person != 0, 0); }) }
