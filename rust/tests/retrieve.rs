use tte::{actors::*, game::*, land::*, math::*, perception::*, retrieve::*, story::Say};

struct Run { g: Game, said: Vec<Say>, events: Vec<Event>, dt: f32 }
impl Run {
    fn new(seed: u32, dt: f32) -> Run {
        let mut g = Game::new(seed, vec![]);
        g.posts = tte::world::build(&g.flowers).2;
        g.restart(Chapter::Retrieve);
        Run { g, said: vec![], events: vec![], dt }
    }
    fn step(&mut self, c: Cmd) { self.g.update(self.dt, &c); self.events.append(&mut self.g.events); self.said.append(&mut self.g.said); }
    fn rest(&mut self, s: f32) { for _ in 0..(s / self.dt) as u32 { self.step(Cmd::default()); } }
    fn mouth(&mut self) { self.g.use_mouth(); self.rest(0.8); }
    fn stage(&self) -> Stage { self.g.retrieve.as_ref().unwrap().stage }
    /// Steers with the view, as a player does, and swings wide when something blocks the way.
    fn walk_to(&mut self, x: f32, z: f32, near: f32) {
        let (mut stuck, mut swing) = (0.0, 0.0f32);
        for _ in 0..(90.0 / self.dt) as u32 {
            let d = &self.g.dog;
            let left = (x - d.x).hypot(z - d.z);
            if left < near { return; }
            stuck = if d.speed.abs() < 0.5 { stuck + self.dt } else { 0.0 };
            if stuck > 0.8 { swing = 1.2; stuck = 0.0; }
            swing = (swing - self.dt).max(0.0);
            let aim = if swing > 0.0 { 1.3 } else { 0.0 };
            let turn = wrap((d.x - x).atan2(d.z - z) + aim - d.yaw);
            self.step(Cmd { my: if left < 1.6 { 0.5 } else { 1.0 }, look: (-turn * ease(10.0, self.dt), 0.0), ..Default::default() });
        }
        panic!("the dog never reached {x} {z}, stuck at {} {}", self.g.dog.x, self.g.dog.z);
    }
    fn face(&mut self, p: V3) { for _ in 0..(1.0 / self.dt) as u32 { let d = &self.g.dog; let t = wrap((d.x - p.x).atan2(d.z - p.z) - d.yaw); self.step(Cmd { look: (-t * ease(10.0, self.dt), 0.0), ..Default::default() }); } }
    fn take(&mut self, p: V3) { self.walk_to(p.x, p.z, 0.7); self.face(p); self.mouth(); }
}

#[test]
fn the_retrieve_can_be_played_and_replayed_at_any_frame_rate() {
    for (seed, dt) in [(1, 1.0 / 60.0), (2, 1.0 / 144.0), (3, 1.0 / 30.0)] {
        let mut r = Run::new(seed, dt);
        r.take(r.g.toy.o);
        assert_eq!((r.g.carry, r.stage()), (Some(Item::Toy), Stage::Held));
        let mut last = usize::MAX;
        for round in 0..3 {
            r.rest(3.5);
            assert_eq!((r.g.carry, r.stage()), (None, Stage::Search));
            assert!(r.events.contains(&Event::Blink));
            let spot = r.g.retrieve.as_ref().unwrap().toy_spot;
            assert_ne!(spot, last, "a new hiding place each time");
            last = spot;
            if round == 0 {
                // One wrong pick of each kind, put straight back down.
                r.walk_to(0.0, -5.0, 0.8);
                for i in 0..KINDS.len() {
                    r.take(r.g.decoys[i].o);
                    assert_eq!(r.g.carry, Some(Item::Decoy(i)));
                    r.mouth();
                    assert_eq!(r.g.carry, None);
                    let p = r.g.decoys[i].o;
                    assert!((p.y - height(p.x, p.z) - 0.0285).abs() < 1e-3, "it settles on the ground");
                }
                assert_eq!(r.g.retrieve.as_ref().unwrap().misses, 4);
                assert!(r.g.hint().contains("nose"));
            }
            r.take(r.g.toy.o);
            assert_eq!((r.g.carry, r.stage()), (Some(Item::Toy), Stage::Carry));
            r.walk_to(0.0, -4.5, 0.8);
            r.mouth(); // set down halfway: not home yet, and it can be picked up again
            assert_eq!(r.stage(), Stage::Carry);
            r.take(r.g.toy.o);
            r.walk_to(0.1, 7.4, 0.6);
            r.mouth();
            assert_eq!((r.g.carry, r.stage(), r.said.last()), (None, Stage::Home, Some(&Say::HomeAgain)));
            r.take(r.g.toy.o);
        }
    }
}

#[test]
fn hiding_places_are_shuffled_fair_and_clear() {
    let (mut seen, mut last) = ([0; SPOTS.len()], usize::MAX);
    let (mut deal, mut rng) = (Retrieve::new(last), Rng::new(9));
    for _ in 0..900 {
        deal.deal(&mut rng);
        assert_ne!(deal.toy_spot, last);
        last = deal.toy_spot;
        seen[last] += 1;
        let mut all = deal.decoy_spots.to_vec();
        all.push(last);
        all.sort();
        all.dedup();
        assert_eq!(all.len(), 5, "one thing to a place");
    }
    assert!(seen.iter().all(|&n| n > 60), "{seen:?}");
    let r = Run::new(1, 0.02);
    for (x, z) in SPOTS {
        assert!(wash(x, z) == 0.0 && z < -6.0, "beyond the crossing");
        for p in &r.g.posts { assert!((p.x - x).hypot(p.z - z) > p.r + 0.6, "{x} {z} is blocked by something at {} {}", p.x, p.z); }
    }
    let (v, i) = tte::world::ground_retrieve();
    assert!(v.len() < 60_000 && i.len() < 300_000, "{} {}", v.len(), i.len());
    // The ground drawn agrees with the ground things lie on, to within a third of the toy's thickness.
    for (x, z) in SPOTS.into_iter().chain([TOY_START, START]) {
        let hit = i.chunks(3).find_map(|t| {
            let [a, b, c] = [0, 1, 2].map(|k| v[t[k] as usize].p);
            let d = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
            let (s, u) = (((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / d, ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / d);
            (s >= 0.0 && u >= 0.0 && s + u <= 1.0).then(|| a.y + (b.y - a.y) * s + (c.y - a.y) * u)
        }).unwrap();
        assert!((hit - height(x, z)).abs() < TOY_R * 2.0 / 3.0, "{x} {z}: drawn {hit}, felt {}", height(x, z));
    }
}

#[test]
fn color_misleads_only_where_it_should() {
    let dog = |c: [f32; 3]| dog_display(&[c[0], c[1], c[2], 0.0]);
    let far = |a: [f32; 3], b: [f32; 3]| (0..3).map(|i| (a[i] - b[i]).abs()).fold(0.0, f32::max);
    assert!(far(dog(TOY_BLUE), dog(VIOLET)) < 0.002, "one color to the modelled dog: {:?} {:?}", dog(TOY_BLUE), dog(VIOLET));
    assert!(far(TOY_BLUE, VIOLET) > 0.15, "two colors to a person");
    // Dry grass from grass.frag. It is yellow to the dog and the toy is blue.
    for grass in [[0.60, 0.43, 0.19], [0.42, 0.28, 0.125]] {
        let (g, t) = (dog(grass), dog(TOY_BLUE));
        assert!(g[0] > g[2] * 1.5 && t[2] > t[0] * 2.0, "{g:?} {t:?}");
    }
}

#[test]
fn the_dog_moves_like_one_build() {
    assert_eq!(DOG_EYE, 0.5);
    for (v, low, high) in [(DOG_WALK, 0.6, 0.9), (DOG_TROT, 0.9, 1.3), (DOG_SPRINT, 1.7, 2.4)] { let s = stride(v); assert!(s > low && s < high, "{v} m/s: {s} m"); }
    // Ask for a sharp turn at a sprint and measure the circle.
    let (mut d, mut ev) = (Dog::new(), vec![]);
    let o = Options { reduced_motion: false, landing_assist: true, muzzle: true };
    (d.x, d.z, d.yaw, d.body) = (0.0, -8.0, 0.0, 0.0);
    for _ in 0..90 { d.update(1.0 / 60.0, &Cmd { my: 1.0, fast: true, ..Default::default() }, &o, &[], &mut ev); }
    assert!(d.speed > 4.5, "{}", d.speed);
    let (v, was) = (d.speed, d.body);
    d.update(1.0 / 60.0, &Cmd { my: 1.0, fast: true, look: (-1.0, 0.0), ..Default::default() }, &o, &[], &mut ev);
    let radius = v / 60.0 / wrap(d.body - was).abs();
    assert!(radius > 0.95 * v * v / DOG_GRIP, "{radius} m at {v} m/s");
    // Level eyes: the head never swings more than 2 cm in a trot.
    let (mut lo, mut hi) = (f32::MAX, f32::MIN);
    let mut d = Dog::new();
    for _ in 0..200 { d.update(1.0 / 60.0, &Cmd { my: 1.0, ..Default::default() }, &o, &[], &mut ev); let h = d.camera().o.y - d.y; lo = lo.min(h); hi = hi.max(h); }
    assert!(hi - lo < 0.02 && lo > 0.48, "{lo} {hi}");
}

#[test]
fn scent_is_words_and_only_works_close() {
    let mut r = Run::new(4, 1.0 / 60.0);
    r.g.throw_now();
    let sniff = |r: &mut Run| { for _ in 0..60 { r.step(Cmd { sniff: true, ..Default::default() }); } r.g.scent().unwrap() };
    assert!(sniff(&mut r).contains("Nothing of yours"));
    let p = r.g.toy.o;
    (r.g.dog.x, r.g.dog.z, r.g.dog.yaw, r.g.dog.body) = (p.x, p.z + 0.6, 0.0, 0.0);
    assert!(sniff(&mut r).contains("home"));
    let p = r.g.decoys[2].o;
    (r.g.dog.x, r.g.dog.z) = (p.x, p.z + 0.4);
    assert!(sniff(&mut r).contains("Nobody you know"));
}
