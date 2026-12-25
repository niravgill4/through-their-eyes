use std::f32::consts::PI;
use tte::{actors::*, game::*, math::wrap, perception::*, story::*};

/// Reference catches from perception/data/derived_matrices.json (integrated spectra).
#[test]
fn eyes_match_the_reference_data() {
    let tip = [0.88833, 0.63184, 0.0, 0.26568];
    let base = [0.88781, 0.63231, 0.0, 0.04];
    let (t, b) = (bee_display(&tip), bee_display(&base));
    assert!((t[0] - 0.50695).abs() < 0.02 && (t[2] - 0.3021).abs() < 0.03, "{t:?}");
    assert!((b[2] - 0.04).abs() < 0.03, "{b:?}");
    assert!((dog_display(&tip)[2] - dog_display(&base)[2]).abs() < 0.002, "a dog must not see the marking");
    // Showing a dog its own picture changes nothing: the display is a true match under the dog model.
    for c in [[0.45, 0.28, 0.13, 0.1], [0.0424, 0.0605, 0.2547, 0.0], [0.3, 0.05, 0.035, 0.0]] {
        let d = dog_display(&c);
        let again = dog_display(&[d[0], d[1], d[2], 0.0]);
        assert!((0..3).all(|i| (d[i] - again[i]).abs() < 1e-3), "{d:?} {again:?}");
    }
    let (f, w) = sigma_deg(Animal::Bee, Preset::Research);
    assert!((f - 1.9 / 2.3548).abs() < 1e-3 && (w / f - 3.0).abs() < 1e-3);
}

/// Runs the halve, blur and enlarge chain on a one-dimensional grating and compares its contrast with the eye's.
#[test]
fn blur_plan_keeps_the_right_contrast() {
    for sigma in [0.7f32, 1.8, 3.0, 5.4, 10.1, 16.0, 30.2] {
        let p = blur_plan(sigma);
        for period in [2.0 * PI * sigma, 3.0 * PI * sigma] {
            let n = 4096;
            let mut x: Vec<f32> = (0..n).map(|i| (2.0 * PI * (i as f32 + 0.5 - n as f32 / 2.0) / period).cos()).collect();
            for _ in 0..p.level { x = x.chunks(2).map(|c| (c[0] + c[1]) / 2.0).collect(); }
            let m = x.len() as i32;
            let at = |i: i32| x[i.clamp(0, m - 1) as usize];
            let g = |i: i32| { let (mut s, mut w) = (0.0, 0.0); for k in -14..=14 { let q = (-0.5 * (k * k) as f32 / (p.sigma * p.sigma)).exp(); s += at(i + k) * q; w += q; } s / w };
            // Without halving, texel m/2 sits half a pixel off the crest. Otherwise a cubic B-spline reads the exact centre.
            let c = m / 2;
            let got = if p.level == 0 { g(c) / (PI / period).cos() } else { (g(c - 2) + 23.0 * g(c - 1) + 23.0 * g(c) + g(c + 1)) / 48.0 };
            let want = (-2.0 * (PI * sigma / period).powi(2)).exp();
            assert!((got - want).abs() < 0.03, "sigma {sigma} period {period}: {got} not {want} ({p:?})");
        }
    }
}

struct Run { g: Game, said: Vec<Say>, dt: f32 }
impl Run {
    fn new(seed: u32, dt: f32) -> Run {
        let mut g = Game::new(seed, vec![]);
        g.posts = tte::world::build(&g.flowers).2;
        Run { g, said: vec![], dt }
    }
    fn step(&mut self, c: Cmd) { self.g.update(self.dt, &c); self.g.events.clear(); let mut s = std::mem::take(&mut self.g.said); self.said.append(&mut s); }
    fn mouth(&mut self) { self.g.use_mouth(); for _ in 0..(0.8 / self.dt) as u32 { self.step(Cmd::default()); } }
    fn walk_to(&mut self, x: f32, z: f32, near: f32) {
        for _ in 0..(60.0 / self.dt) as u32 {
            let d = &self.g.dog;
            if (x - d.x).hypot(z - d.z) < near { return; }
            let turn = wrap((d.x - x).atan2(d.z - z) - d.yaw);
            self.step(Cmd { my: 1.0, look: (-turn * 0.2, 0.0), ..Default::default() });
        }
        panic!("the dog never reached {x} {z}, stuck at {} {}", self.g.dog.x, self.g.dog.z);
    }
    /// Steers as a player would: turn toward a point in front of the flower, then toward its face.
    fn land_on(&mut self, i: usize) {
        let mut lined_up = false;
        for _ in 0..(60.0 / self.dt) as u32 {
            if self.g.bee.on.is_some() { return; }
            let (f, b) = (&self.g.flowers[i], &self.g.bee);
            let front = f.head.o + f.normal * 0.16;
            lined_up |= (front - b.p).len() < 0.03;
            let d = (if lined_up { f.head.o } else { front } - b.p).norm();
            let (y, p) = (wrap((-d.x).atan2(-d.z) - b.yaw), d.y.clamp(-1.0, 1.0).asin() - b.pitch);
            let k = 1.0 - (-10.0 * self.dt).exp();
            self.step(Cmd { my: if y.abs() < 0.5 { 1.0 } else { 0.0 }, look: (-y * k, -p * k), ..Default::default() });
        }
        panic!("the bee never landed on flower {i}, at {:?} heading for {:?}", self.g.bee.p, self.g.flowers[i].head.o);
    }
    fn drink(&mut self) {
        for _ in 0..(8.0 / self.dt) as u32 {
            // Walk to the middle if the landing was on a petal.
            let on = self.g.bee.on_disc(&self.g.flowers).expect("fell off").1;
            if !on { let Some((h, a, b)) = self.g.bee.on else { unreachable!() }; self.g.bee.on = Some((h, a * 0.98, b * 0.98)); }
            self.step(Cmd::default());
            if self.g.story.drink >= 1.0 { return; }
        }
        panic!("never finished drinking");
    }
    fn take_off(&mut self) { self.step(Cmd { up: true, ..Default::default() }); for _ in 0..(0.7 / self.dt) as u32 { self.step(Cmd { my: -0.6, up: true, ..Default::default() }); } }
}

#[test]
fn the_whole_encounter_can_be_played_at_any_frame_rate() {
    for (seed, dt) in [(1, 1.0 / 60.0), (2, 1.0 / 144.0), (3, 1.0 / 30.0), (4, 1.0 / 60.0)] {
        let mut r = Run::new(seed, dt);
        r.g.switch();
        assert_eq!(r.g.animal, Animal::Dog, "there is no bee to become yet");
        r.walk_to(-0.04, 0.34, 0.9);
        assert_eq!(r.g.story.stage, Stage::Lifted);
        r.g.switch();
        assert_eq!((r.g.animal, r.g.story.stage), (Animal::Bee, Stage::Learn));
        r.land_on(TEACH);
        r.drink();
        assert_eq!(r.g.story.stage, Stage::Choose);
        let right = r.g.story.reward_side;
        let wrong = LEFT + RIGHT - right;
        assert_eq!(r.g.story.marking(right), r.g.story.marking(TEACH));
        assert_ne!(r.g.story.marking(wrong), r.g.story.marking(TEACH));
        r.take_off();
        r.land_on(wrong);
        r.drink();
        assert_eq!((r.g.story.stage, r.said.last()), (Stage::Choose, Some(&Say::Dry)));
        r.take_off();
        r.land_on(right);
        r.drink();
        assert_eq!((r.g.story.stage, r.said.last()), (Stage::Known, Some(&Say::Right)));
        r.g.switch();
        r.walk_to(-0.04, 0.34, 0.8);
        r.mouth();
        assert!(r.g.carry == Some(Item::Toy));
        r.walk_to(0.2, 8.6, 0.6);
        r.mouth();
        assert!(r.g.story.home, "the toy came home");
    }
}

#[test]
fn compare_stops_time() {
    let mut r = Run::new(5, 1.0 / 60.0);
    for _ in 0..30 { r.step(Cmd { my: 1.0, ..Default::default() }); }
    let before = (r.g.t, r.g.dog.z, r.g.flowers[1].bend, r.g.wild_bee.o);
    r.g.frozen = true;
    for _ in 0..30 { r.step(Cmd { my: 1.0, look: (0.1, 0.1), ..Default::default() }); }
    assert_eq!(before, (r.g.t, r.g.dog.z, r.g.flowers[1].bend, r.g.wild_bee.o));
}

#[test]
fn landing_slows_with_distance_and_a_fast_one_can_be_retried() {
    assert!((landing_speed(0.2) - 0.652).abs() < 1e-3 && landing_speed(0.0) == 0.05);
    let mut r = Run::new(6, 1.0 / 60.0);
    r.g.story.stage = Stage::Lifted;
    r.g.switch();
    r.g.options.landing_assist = false;
    let (o, n) = (r.g.flowers[1].head.o, r.g.flowers[1].normal);
    r.g.bee.p = o + n * 0.08;
    r.g.bee.v = n * -2.0;
    for _ in 0..12 { r.step(Cmd::default()); }
    assert!(r.g.bee.on.is_none() && r.said.contains(&Say::TooFast));
    r.g.options.landing_assist = true;
    r.land_on(LEFT);
}
