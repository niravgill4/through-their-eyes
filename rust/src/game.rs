//! One encounter: dog, toy, bee, flowers. Owns everything that changes, and draws nothing.
use crate::{actors::*, math::*, perception::Animal, story::*};

pub const DECOYS: [(f32, f32, f32); 2] = [(-2.3, 3.5, 0.7), (2.1, 2.3, 2.1)];
#[derive(Clone, Copy, PartialEq)]
pub enum Item { Toy, Decoy(usize) }
pub struct Game {
    pub t: f32, pub animal: Animal, pub frozen: bool, pub dog: Dog, pub bee: Bee, pub flowers: Vec<Flower>, pub posts: Vec<Post>,
    pub toy: Pose, pub decoys: [Pose; 2], pub carry: Option<Item>, pub story: Story, pub options: Options,
    pub said: Vec<Say>, pub events: Vec<Event>, pub toy_moved: bool, wild: f32, pub wild_bee: Pose, sniffing: f32, edge: f32, rng: Rng,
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
    pub fn new(seed: u32, posts: Vec<Post>) -> Game {
        let mut rng = Rng::new(seed);
        let toy = lie(-0.04, 0.34, 1.25);
        let mut flowers = flowers();
        for f in &mut flowers { f.update(0.0, 0.0); }
        let mut g = Game {
            t: 0.0, animal: Animal::Dog, frozen: false, dog: Dog::new(), bee: Bee::new(&toy), flowers, posts, toy, decoys: DECOYS.map(|(x, z, a)| lie(x, z, a)), carry: None,
            story: Story::new(&mut rng), options: Options { reduced_motion: false, landing_assist: true }, said: vec![], events: vec![], toy_moved: true, wild: 0.0, wild_bee: Pose::ID, sniffing: 0.0, edge: 0.0, rng,
        };
        g.fly_wild(0.0);
        g
    }
    pub fn restart(&mut self) {
        let (posts, o) = (std::mem::take(&mut self.posts), self.options);
        *self = Game::new((self.rng.f() * 4e9) as u32, posts);
        self.options = o;
        self.said.push(Say::Start);
    }
    pub fn camera(&self) -> Pose { if self.animal == Animal::Dog { self.dog.camera() } else { self.bee.camera() } }
    pub fn switch(&mut self) {
        if !self.story.can_switch() || self.frozen { return; }
        if self.animal == Animal::Dog { self.animal = Animal::Bee; self.story.became_bee(); } else { self.animal = Animal::Dog; }
    }
    pub fn use_mouth(&mut self) {
        if self.animal != Animal::Dog || self.frozen { return; }
        if let Some(item) = self.carry.take() {
            let (s, c) = self.dog.yaw.sin_cos();
            let p = lie(self.dog.x - s * 0.45, self.dog.z - c * 0.45, self.dog.yaw + 0.3);
            match item { Item::Toy => { self.toy = p; self.said.extend(self.story.dropped(p.o.z)); } Item::Decoy(i) => self.decoys[i] = p }
            self.toy_moved = true;
            return;
        }
        let d = |p: &Pose| (p.o.x - self.dog.x).hypot(p.o.z - self.dog.z);
        let best = [(Item::Toy, d(&self.toy)), (Item::Decoy(0), d(&self.decoys[0])), (Item::Decoy(1), d(&self.decoys[1]))].into_iter().min_by(|a, b| a.1.total_cmp(&b.1)).unwrap();
        if best.1 < 0.95 {
            self.carry = Some(best.0);
            self.toy_moved = true;
            self.said.push(if best.0 == Item::Toy { Say::Got } else { Say::NotMine });
        }
    }
    pub fn update(&mut self, dt: f32, c: &Cmd) {
        if self.frozen { return; }
        self.t += dt;
        for f in &mut self.flowers { f.update(self.t, dt); }
        let (n, idle) = (self.events.len(), Cmd::default());
        if self.animal == Animal::Dog {
            self.dog.update(dt, c, &self.options, &self.posts, &mut self.events);
            self.said.extend(self.story.dog_near_toy((self.toy.o.x - self.dog.x).hypot(self.toy.o.z - self.dog.z)));
            self.sniffing = if c.sniff { self.sniffing + dt } else { 0.0 };
            if let Some(item) = self.carry {
                let p = Pose::look(self.dog.yaw, 0.0, 0.0).at(self.dog.mouth());
                match item { Item::Toy => self.toy = p, Item::Decoy(i) => self.decoys[i] = p }
            }
            if self.bee.on.is_some() {
                let toy = (self.carry != Some(Item::Toy)).then_some(&self.toy);
                self.bee.update(dt, self.t, &idle, &self.options, &mut self.flowers, toy, &self.posts, &mut self.events);
            }
            self.fly_wild(dt);
        } else {
            self.dog.update(dt, &idle, &self.options, &self.posts, &mut self.events);
            let toy = (self.carry != Some(Item::Toy)).then_some(&self.toy);
            self.bee.update(dt, self.t, c, &self.options, &mut self.flowers, toy, &self.posts, &mut self.events);
            match self.bee.on_disc(&self.flowers) {
                Some((id, disc)) => self.said.extend(self.story.on_flower(id, disc, self.bee.walking < 0.05, dt)),
                None => self.story.left_flower(),
            }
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
    pub fn wings_beating(&self) -> bool { if self.animal == Animal::Bee { self.bee.on.is_none() } else { self.wild > 0.0 && self.bee.on.is_none() } }
    /// Scent is told in words. It never touches the picture.
    pub fn scent(&self) -> Option<&'static str> {
        if self.animal != Animal::Dog || self.sniffing < 0.5 || self.carry == Some(Item::Toy) { return None; }
        let (dx, dz) = (self.toy.o.x - self.dog.x, self.toy.o.z - self.dog.z);
        if dx.hypot(dz) < 0.9 { return Some("Canvas and home, right under your nose."); }
        let (s, c) = self.dog.yaw.sin_cos();
        let a = (dx * c - dz * s).atan2(-dx * s - dz * c);
        Some(if a.abs() < 0.35 { "Your toy's scent is straight ahead." } else if a.abs() > 2.4 { "The scent is behind you." } else if a > 0.0 { "The scent is stronger to your right." } else { "The scent is stronger to your left." })
    }
}
