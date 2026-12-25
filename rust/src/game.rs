//! One chapter at a time: dog, toy, bee, flowers. Owns everything that changes, and draws nothing.
use crate::{actors::*, land::SPOTS, math::*, perception::Animal, retrieve::{self, Kind, Retrieve, KINDS}, story::*};

pub const DECOYS: [(f32, f32, f32); 2] = [(-2.3, 3.5, 0.7), (2.1, 2.3, 2.1)];
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Chapter { Flowers, Retrieve }
/// Something moving between the ground and the mouth.
struct Move { item: Item, from: Pose, t: f32 }
const MOVE_TIME: f32 = 0.16;
const BLINK_AT: f32 = 0.35;
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Item { Toy, Decoy(usize) }
const AWAY: Pose = Pose { o: v3(0.0, -90.0, 0.0), ..Pose::ID };
pub struct Game {
    pub t: f32, pub animal: Animal, pub frozen: bool, pub dog: Dog, pub bee: Bee, pub flowers: Vec<Flower>, pub posts: Vec<Post>,
    pub toy: Pose, pub decoys: [Pose; KINDS.len()], pub carry: Option<Item>, pub story: Story, pub retrieve: Option<Retrieve>, pub options: Options,
    pub said: Vec<Say>, pub events: Vec<Event>, /// Things on the ground changed, so their shadows are out of date.
    pub toy_moved: bool, /// So much changed that every shadow must be redrawn before the next picture.
    pub relight: bool, moving: Option<Move>, blink: Option<f32>, last_spot: usize, wild: f32, pub wild_bee: Pose, sniffing: f32, edge: f32, rng: Rng,
}
fn flowers() -> Vec<Flower> {
    let f = |base, head: [f32; 3], face, seed, leaves| FlowerSpec { base, head: v3(head[0], head[1], head[2]), face, seed, leaves, hero: true, rays: 27, ray_len: 0.049, droop: 0.0, age: 0.05 };
    vec![
        f((-0.50, 0.10), [-0.035, 0.40, 0.055], (-24.0, 30.0), 11, 5),
        f((-0.13, -0.40), [-0.115, 1.06, 0.13], (-32.0, 6.0), 23, 8),
        f((0.17, -0.44), [0.075, 1.11, 0.15], (-14.0, 7.0), 37, 8),
        // Older blooms: drooping, no nectar left.
        FlowerSpec { hero: false, rays: 21, ray_len: 0.040, droop: 0.34, age: 0.95, ..f((-1.28, -0.30), [-0.10, 0.92, 0.10], (-70.0, -38.0), 51, 7) },
        FlowerSpec { hero: false, rays: 23, ray_len: 0.042, droop: 0.30, age: 0.8, ..f((1.42, -0.42), [0.16, 1.22, 0.06], (40.0, -44.0), 67, 8) },
        FlowerSpec { hero: false, age: 0.3, ..f((2.05, 0.35), [0.06, 0.86, 0.10], (12.0, 4.0), 83, 7) },
        FlowerSpec { hero: false, age: 0.25, ..f((-2.25, 0.30), [0.05, 1.18, 0.12], (-20.0, 10.0), 97, 8) },
    ].into_iter().map(Flower::new).collect()
}
impl Game {
    pub fn new(seed: u32, posts: Vec<Post>) -> Game { Game::chapter(Chapter::Flowers, seed, posts, usize::MAX) }
    fn chapter(chapter: Chapter, seed: u32, posts: Vec<Post>, last_spot: usize) -> Game {
        let mut rng = Rng::new(seed);
        let toy = lie(-0.04, 0.34, 1.25);
        let mut flowers = flowers();
        for f in &mut flowers { f.update(0.0, 0.0); }
        let mut g = Game {
            t: 0.0, animal: Animal::Dog, frozen: false, dog: Dog::new(), bee: Bee::new(&toy), flowers, posts, toy, decoys: std::array::from_fn(|i| DECOYS.get(i).map_or(AWAY, |d| lie(d.0, d.1, d.2))), carry: None,
            story: Story::new(&mut rng), retrieve: None, options: Options { reduced_motion: false, landing_assist: true, muzzle: true }, said: vec![], events: vec![], toy_moved: true, relight: true, moving: None, blink: None, last_spot, wild: 0.0, wild_bee: Pose::ID, sniffing: 0.0, edge: 0.0, rng,
        };
        if chapter == Chapter::Retrieve {
            let (x, z) = retrieve::START;
            (g.dog.x, g.dog.z, g.dog.y, g.dog.pitch) = (x, z, crate::land::height(x, z), -0.24);
            (g.dog.yaw, g.dog.body) = (0.05, 0.05);
            g.toy = lie(retrieve::TOY_START.0, retrieve::TOY_START.1, 0.5);
            g.decoys = [AWAY; KINDS.len()];
            g.wild_bee = AWAY;
            g.retrieve = Some(Retrieve::new(last_spot));
        } else { g.fly_wild(0.0); }
        g
    }
    pub fn restart(&mut self, chapter: Chapter) {
        let (posts, o) = (std::mem::take(&mut self.posts), self.options);
        *self = Game::chapter(chapter, (self.rng.f() * 4e9) as u32, posts, self.last_spot);
        self.options = o;
        self.said.push(if chapter == Chapter::Retrieve { Say::Gate } else { Say::Start });
    }
    /// For tests: skips the wait by the gate.
    pub fn throw_now(&mut self) { self.throw(); }
    /// The throw: while the eyes are shut the toy goes to one hiding place and the look-alikes to others.
    fn throw(&mut self) {
        let Some(r) = &mut self.retrieve else { return };
        r.deal(&mut self.rng);
        r.stage = retrieve::Stage::Search;
        self.last_spot = r.toy_spot;
        (self.carry, self.moving) = (None, None);
        let at = |i: usize, a: f32| lie(SPOTS[i].0, SPOTS[i].1, a);
        self.toy = at(r.toy_spot, self.rng.range(0.0, 6.28));
        for (i, d) in self.decoys.iter_mut().enumerate() { *d = at(r.decoy_spots[i], self.rng.range(0.0, 6.28)); }
        (self.toy_moved, self.relight) = (true, true);
        self.said.push(Say::Thrown);
    }
    pub fn camera(&self) -> Pose { if self.animal == Animal::Dog { self.dog.camera() } else { self.bee.camera() } }
    pub fn can_switch(&self) -> bool { self.retrieve.is_none() && self.story.can_switch() }
    pub fn switch(&mut self) {
        if !self.can_switch() || self.frozen { return; }
        if self.animal == Animal::Dog { self.animal = Animal::Bee; self.story.became_bee(); } else { self.animal = Animal::Dog; }
    }
    /// The nearest thing the mouth could take.
    fn in_reach(&self) -> Option<Item> {
        let (x, z) = self.dog.front();
        let d = |p: &Pose| (p.o.x - x).hypot(p.o.z - z) + if p.o.y < -50.0 { 1e3 } else { 0.0 };
        let all = std::iter::once((Item::Toy, d(&self.toy))).chain(self.decoys.iter().enumerate().map(|(i, p)| (Item::Decoy(i), d(p))));
        all.min_by(|a, b| a.1.total_cmp(&b.1)).filter(|b| b.1 < 0.62).map(|b| b.0)
    }
    /// Lowers the head. The mouth closes or opens when it gets there.
    pub fn use_mouth(&mut self) {
        if self.animal != Animal::Dog || self.frozen || self.blink.is_some() || self.moving.is_some() { return; }
        if self.carry.is_none() && self.in_reach().is_none() { return; }
        if self.options.reduced_motion { self.mouth_down() } else { self.dog.reach(); }
    }
    fn place(&mut self, item: Item) -> &mut Pose { match item { Item::Toy => &mut self.toy, Item::Decoy(i) => &mut self.decoys[i] } }
    fn mouth_down(&mut self) {
        if self.blink.is_some() { return; }
        if let Some(item) = self.carry.take() {
            let from = *self.place(item);
            self.moving = Some(Move { item, from, t: 0.0 });
            if item == Item::Toy {
                let z = from.o.z;
                let s = match &mut self.retrieve { Some(r) => r.dropped_toy(z), None => self.story.dropped(z) };
                self.said.extend(s);
            }
            return;
        }
        let Some(item) = self.in_reach() else { return };
        let from = *self.place(item);
        (self.carry, self.moving, self.toy_moved) = (Some(item), Some(Move { item, from, t: 0.0 }), true);
        self.events.push(Event::Tap);
        let s = match (&mut self.retrieve, item) {
            (Some(r), Item::Toy) => r.took_toy(),
            (Some(r), Item::Decoy(i)) => Some(r.took_other(KINDS[i])),
            (None, Item::Toy) => Some(Say::Got),
            (None, _) => Some(Say::NotMine),
        };
        self.said.extend(s);
    }
    /// Keeps what is held in the mouth, and lets what was dropped fall and settle.
    fn carry_things(&mut self, dt: f32) {
        let k = match &mut self.moving { Some(m) => { m.t += dt / MOVE_TIME; m.t.min(1.0) } None => 1.0 };
        if let Some(item) = self.carry {
            let held = self.dog.held();
            *self.place(item) = match &self.moving { Some(m) => m.from.toward(&held, k), None => held };
        } else if let Some(m) = &self.moving {
            let (item, from) = (m.item, m.from);
            let rest = lie(from.o.x, from.o.z, (-from.x.z).atan2(from.x.x));
            *self.place(item) = from.toward(&rest, k * k);
            if k >= 1.0 { self.toy_moved = true; self.events.push(Event::Tap); }
        }
        if k >= 1.0 { self.moving = None; }
    }
    pub fn update(&mut self, dt: f32, c: &Cmd) {
        if self.frozen { return; }
        self.t += dt;
        for f in &mut self.flowers { f.update(self.t, dt); }
        let (n, idle) = (self.events.len(), Cmd::default());
        if self.animal == Animal::Dog {
            self.dog.update(dt, c, &self.options, &self.posts, &mut self.events);
            if self.events[n..].contains(&Event::Mouth) { self.mouth_down(); }
            if self.retrieve.is_none() { self.said.extend(self.story.dog_near_toy((self.toy.o.x - self.dog.x).hypot(self.toy.o.z - self.dog.z))); }
            self.sniffing = if c.sniff { self.sniffing + dt } else { 0.0 };
            if self.bee.on.is_some() {
                let toy = (self.carry != Some(Item::Toy)).then_some(&self.toy);
                self.bee.update(dt, self.t, &idle, &self.options, &mut self.flowers, toy, &self.posts, &mut self.events);
            }
            if self.retrieve.is_none() { self.fly_wild(dt); }
        } else {
            self.dog.update(dt, &idle, &self.options, &self.posts, &mut self.events);
            let toy = (self.carry != Some(Item::Toy)).then_some(&self.toy);
            self.bee.update(dt, self.t, c, &self.options, &mut self.flowers, toy, &self.posts, &mut self.events);
            match self.bee.on_disc(&self.flowers) {
                Some((id, disc)) => self.said.extend(self.story.on_flower(id, disc, self.bee.walking < 0.05, dt)),
                None => self.story.left_flower(),
            }
        }
        if let Some(t) = &mut self.blink {
            let old = *t;
            *t += dt;
            let (now, done) = (old < BLINK_AT && *t >= BLINK_AT, *t > BLINK_AT * 2.0);
            if now { self.throw(); }
            if done { self.blink = None; }
        }
        self.carry_things(dt);
        if let Some(r) = &mut self.retrieve {
            self.said.extend(r.walked(self.dog.z));
            if r.wait(dt) { self.blink = Some(0.0); self.events.push(Event::Blink); }
        }
        self.edge -= dt;
        for e in &self.events[n..] {
            match e {
                Event::Missed => self.said.push(Say::TooFast),
                Event::Edge if self.edge <= 0.0 => { self.edge = 12.0; self.said.push(Say::Edge); }
                _ => {}
            }
        }
    }
    /// The bee the dog sees: on the toy until it lifts off, then hovering where the player will take over.
    fn fly_wild(&mut self, dt: f32) {
        let seat = self.toy.point(v3(-0.05, toy_radius(0.3) + 0.004, 0.0));
        self.wild += if self.story.stage == Stage::Find { 0.0 } else { dt };
        let up = smooth(0.0, 1.6, self.wild);
        let t = self.t;
        let wob = v3((t * 1.7).sin() * 0.05, (t * 2.9).sin() * 0.025, (t * 1.3).cos() * 0.05) * up;
        let p = if self.bee.on.is_some() { self.bee.p } else { seat.lerp(self.bee.p, up) + wob };
        self.wild_bee = Pose::look(self.bee.yaw + (t * 0.8).sin() * 0.5 * up, 0.0, 0.0).at(p);
    }
    pub fn hint(&self) -> String {
        match &self.retrieve { Some(r) => r.hint(self.carry == Some(Item::Toy), self.dog.z), None => self.story.hint(self.animal == Animal::Bee) }
    }
    pub fn wings_beating(&self) -> bool { if self.animal == Animal::Bee { self.bee.on.is_none() } else { self.wild > 0.0 && self.bee.on.is_none() } }
    /// Scent is told in words. It never touches the picture.
    pub fn scent(&self) -> Option<&'static str> {
        if self.animal != Animal::Dog || self.sniffing < 0.5 || self.carry == Some(Item::Toy) { return None; }
        let (dx, dz) = (self.toy.o.x - self.dog.x, self.toy.o.z - self.dog.z);
        if let Some(r) = &self.retrieve {
            // Close work only: here the nose confirms, and points the way over the last few steps.
            if let Some(Item::Decoy(i)) = self.carry.or(self.in_reach()) {
                return Some(match KINDS[i] { Kind::Branch => "Sap and dry bark. Only wood.", Kind::Violet => "New dye and rubber. Nobody you know.", _ => "Old canvas, but a stranger's." });
            }
            if r.stage == retrieve::Stage::Search && dx.hypot(dz) > 3.5 { return Some("Dust, rain, dry grass. Nothing of yours this close."); }
        }
        if dx.hypot(dz) < 0.9 { return Some("Canvas and home, right under your nose."); }
        let (s, c) = self.dog.yaw.sin_cos();
        let a = (dx * c - dz * s).atan2(-dx * s - dz * c);
        Some(if a.abs() < 0.35 { "Your toy's scent is straight ahead." } else if a.abs() > 2.4 { "The scent is behind you." } else if a > 0.0 { "The scent is stronger to your right." } else { "The scent is stronger to your left." })
    }
}
