//! The lost retrieve: learn the toy by the gate, find it beyond the crossing, carry it home. No rendering.
use crate::{land::*, math::*, story::Say};

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Stage { Learn, Held, Search, Carry, Home }
/// What else lies in the grass. The first two exist in the flower patch too.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Kind { Straw, Rust, Violet, Branch }
pub const KINDS: [Kind; 4] = [Kind::Straw, Kind::Rust, Kind::Violet, Kind::Branch];
pub const TOY_BLUE: [f32; 3] = [0.053, 0.076, 0.318];
/// Worked out so that both of the dog's receptor signals equal those of TOY_BLUE. To the modelled dog the two are one colour.
pub const VIOLET: [f32; 3] = [0.22, 0.034, 0.3079];
pub const START: (f32, f32) = (0.25, 8.4);
pub const TOY_START: (f32, f32) = (0.05, 7.05);
/// The gate end of the path. Nearer the gate than this counts as home.
pub const HOME_Z: f32 = 6.2;

pub struct Retrieve { pub stage: Stage, pub misses: u32, pub toy_spot: usize, pub decoy_spots: [usize; 4], timer: f32, told: bool }
impl Retrieve {
    pub fn new(last: usize) -> Retrieve { Retrieve { stage: Stage::Learn, misses: 0, toy_spot: last, decoy_spots: [0; 4], timer: 0.0, told: false } }
    /// Shuffles the hiding places. The toy never lies where it lay last time.
    pub fn deal(&mut self, rng: &mut Rng) {
        let mut s: [usize; SPOTS.len()] = std::array::from_fn(|i| i);
        for i in (1..s.len()).rev() { s.swap(i, (rng.f() * (i + 1) as f32) as usize % (i + 1)); }
        if s[0] == self.toy_spot { s.swap(0, 1); }
        self.toy_spot = s[0];
        self.decoy_spots = std::array::from_fn(|i| s[i + 1]);
    }
    pub fn took_toy(&mut self) -> Option<Say> {
        match self.stage {
            Stage::Learn => { (self.stage, self.timer) = (Stage::Held, 2.6); Some(Say::Learn) }
            Stage::Home => { (self.stage, self.timer) = (Stage::Held, 0.9); None }
            Stage::Search => { self.stage = Stage::Carry; Some(Say::Found) }
            _ => None,
        }
    }
    pub fn took_other(&mut self, k: Kind) -> Say {
        self.misses += 1;
        if matches!(k, Kind::Straw | Kind::Rust) { Say::MissColour } else { Say::MissShape }
    }
    pub fn dropped_toy(&mut self, z: f32) -> Option<Say> {
        if self.stage != Stage::Carry { return None; }
        if z < HOME_Z { return None; }
        self.stage = Stage::Home;
        Some(Say::HomeAgain)
    }
    /// Counts down to the throw. True when the eyes should shut.
    pub fn wait(&mut self, dt: f32) -> bool {
        if self.stage != Stage::Held || self.timer <= 0.0 { return false; }
        self.timer -= dt;
        self.timer <= 0.0
    }
    pub fn walked(&mut self, z: f32) -> Option<Say> {
        (self.stage == Stage::Learn && z < 3.5 && !std::mem::replace(&mut self.told, true)).then_some(Say::LeftBehind)
    }
    /// Says more after each wrong pick, and only when asked.
    pub fn hint(&self, carrying_toy: bool, z: f32) -> String {
        match self.stage {
            Stage::Learn => "Your toy lies on the path by the gate. Go close, look it over, and press E to take it.".into(),
            Stage::Held => "Hold on to it a moment.".into(),
            Stage::Home => "Nothing is needed of you. Take the toy up again and it will be thrown somewhere new.".into(),
            Stage::Carry if carrying_toy && z >= HOME_Z => "You are home. Press E to put the toy down.".into(),
            Stage::Carry if carrying_toy => "Home is back through the wash and up the path, by the fence with the open gate.".into(),
            Stage::Carry => "You put it down on the way. Go back, take it up, and carry it to the gate.".into(),
            Stage::Search if z > -4.0 => "Past the flowers the ground drops into a sandy wash. Cross it. The toy came down in the dry grass beyond.".into(),
            Stage::Search => match self.misses {
                0 => "Dry grass is yellow to you, and your toy is not. Trot through and look from several sides, because the grass hides what lies behind it.".into(),
                1 => "Color alone can mislead. Yours is a long canvas roll with a loop of rope at one end.".into(),
                _ => {
                    let x = SPOTS[self.toy_spot].0;
                    let side = if x < -1.2 { "left" } else if x > 2.0 { "right" } else { "middle" };
                    format!("Let your nose settle it: hold F close to a shape before you take it. With the wash behind you, try the {side} of the grass.")
                }
            },
        }
    }
}
