//! What the player is trying to do. No rendering, so the whole encounter runs in a native test.
//! Which marking pays is a rule of this encounter, dealt afresh each time. It is not a claim about real sunflowers.
use crate::math::Rng;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Stage { Find, Lifted, Learn, Choose, Known }
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Marking { Small, Large }
/// Index into World::flowers.
pub const TEACH: usize = 0;
pub const LEFT: usize = 1;
pub const RIGHT: usize = 2;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Say { Start, Lift, Learnt, Dry, Right, Spent, Drained, Home, Got, NotMine, Settle, TooFast, Edge, BeeAgain, DogAgain, Gate, Learn, LeftBehind, Thrown, Found, MissColour, MissShape, HomeAgain }
impl Say {
    pub fn text(self) -> &'static str {
        match self {
            Say::Start => "Somewhere past the grass is a blue canvas toy. It is yours.",
            Say::Lift => "A bee lifts off the seam. Press Tab to go with it.",
            Say::Learnt => "Sweet. This bloom is marked so that you would know it again. Two taller ones lean over the wash.",
            Say::Dry => "Dry. The markings were not the same.",
            Say::Right => "The same markings, and the same sweetness.",
            Say::Spent => "An old bloom. Nothing left in it.",
            Say::Drained => "Already emptied. The others are higher up.",
            Say::Home => "Home, and the toy with you.",
            Say::Got => "Canvas, rope, home. It is yours.",
            Say::NotMine => "Right shape, wrong smell.",
            Say::Settle => "Settle on the dark center to drink.",
            Say::TooFast => "Too fast to hold on. Come in slower.",
            Say::Edge => "Nothing for you out there.",
            Say::BeeAgain => "You are the bee.",
            Say::DogAgain => "You are the dog.",
            Say::Gate => "Your toy, by the gate. Blue canvas, a loop of rope at one end. Press E to take it.",
            Say::Learn => "Canvas, rope, home. This one is yours.",
            Say::LeftBehind => "The toy is still back by the gate.",
            Say::Thrown => "It is thrown long, down through the wash and into the dry grass on the far side. You lost sight of it.",
            Say::Found => "Canvas, rope, home. Yours. Carry it back to the gate.",
            Say::MissColour => "Right shape, wrong smell. Press H if you would like a hint.",
            Say::MissShape => "Not canvas, and not yours. Press H if you would like a hint.",
            Say::HomeAgain => "Home, and the toy with you. Take it up again for another throw.",
        }
    }
}

pub struct Story { pub stage: Stage, pub reward: Marking, pub reward_side: usize, pub misses: u32, pub home: bool, pub drink: f32, tried: Option<usize>, told: bool }
impl Story {
    pub fn new(rng: &mut Rng) -> Story {
        let reward = if rng.f() < 0.5 { Marking::Large } else { Marking::Small };
        let reward_side = if rng.f() < 0.5 { LEFT } else { RIGHT };
        Story { stage: Stage::Find, reward, reward_side, misses: 0, home: false, drink: 0.0, tried: None, told: false }
    }
    pub fn marking(&self, flower: usize) -> Marking {
        let other = if self.reward == Marking::Large { Marking::Small } else { Marking::Large };
        match flower {
            TEACH => self.reward,
            LEFT | RIGHT => if flower == self.reward_side { self.reward } else { other },
            f => if f % 2 == 0 { Marking::Small } else { Marking::Large },
        }
    }
    pub fn can_switch(&self) -> bool { self.stage != Stage::Find }
    pub fn dog_near_toy(&mut self, distance: f32) -> Option<Say> {
        if self.stage == Stage::Find && distance < 1.05 { self.stage = Stage::Lifted; return Some(Say::Lift); }
        None
    }
    pub fn became_bee(&mut self) { if self.stage == Stage::Lifted { self.stage = Stage::Learn; } }
    /// Called while the bee rests on a flower.
    pub fn on_flower(&mut self, id: usize, on_disc: bool, still: bool, dt: f32) -> Option<Say> {
        if self.tried != Some(id) { self.tried = Some(id); self.drink = 0.0; self.told = false; }
        if !on_disc { return if std::mem::replace(&mut self.told, true) { None } else { Some(Say::Settle) }; }
        if !still || self.drink >= 1.0 { return None; }
        self.drink = (self.drink + dt / 2.4).min(1.0);
        if self.drink < 1.0 { return None; }
        Some(match id {
            TEACH if self.stage == Stage::Learn => { self.stage = Stage::Choose; Say::Learnt }
            TEACH => Say::Drained,
            LEFT | RIGHT if self.marking(id) == self.reward => { self.stage = Stage::Known; Say::Right }
            LEFT | RIGHT => { self.misses += 1; Say::Dry }
            _ => Say::Spent,
        })
    }
    pub fn left_flower(&mut self) { self.tried = None; self.drink = 0.0; }
    pub fn dropped(&mut self, z: f32) -> Option<Say> {
        if !self.home && z > 7.4 { self.home = true; return Some(Say::Home); }
        None
    }
    /// Says where to put attention. Describes the marking in words only after a miss.
    pub fn hint(&self, bee: bool) -> String {
        if !bee {
            return match self.stage {
                Stage::Find => "Something of yours lies past the tall grass, under two yellow flowers. Hold F to follow your nose.",
                Stage::Lifted => "The bee is still close by. Press Tab to go with it.",
                _ if self.home => "Nothing is needed of you. Wander.",
                _ => "Your toy could go home, back through the gate. Press E to pick it up.",
            }.into();
        }
        match self.stage {
            Stage::Find | Stage::Lifted | Stage::Learn => "A small flower stands low, left of the toy. Fly to its face and settle on the dark center.".into(),
            Stage::Choose => {
                let words = match (self.misses, self.reward) {
                    (0, _) => "",
                    (_, Marking::Large) => " The sweet one was dark almost to its petal tips.",
                    (_, Marking::Small) => " The sweet one had wide bright petal tips around a small dark middle.",
                };
                format!("Two tall flowers lean over the wash. Fly close until their markings appear.{words} Hold C to see what a person would.")
            }
            Stage::Known => "You know this patch now. Wander, or press Tab to go back to the dog.".into(),
        }
    }
}
