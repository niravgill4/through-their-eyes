//! What each animal's eye keeps. Numbers come from perception/profiles through build.rs; the colour maths that runs on
//! screen is perception/shaders/tte_perception.glslh, used unchanged. The functions here mirror it for tests and blur sizes.
pub mod profiles { include!(concat!(env!("OUT_DIR"), "/profiles.rs")); }
use profiles::{dog, honeybee};

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Animal { Dog, Bee }
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Preset { Research, Cinematic }

const FWHM_TO_SIGMA: f32 = 0.424_660_9;
/// Gaussian blur in degrees of visual angle: (fine detail, colour pooling).
pub fn sigma_deg(a: Animal, p: Preset) -> (f32, f32) {
    let pick = |r, c| if p == Preset::Research { r } else { c };
    match a {
        Animal::Dog => {
            let s = (-dog::MODULATION_AT_ACUITY.ln() / 2.0).sqrt() / (std::f32::consts::PI * dog::ACUITY_CPD) * pick(dog::BLUR_RESEARCH, dog::BLUR_CINEMATIC);
            (s, s)
        }
        Animal::Bee => {
            let s = honeybee::ACCEPTANCE_FWHM_DEG * FWHM_TO_SIGMA * pick(honeybee::BLUR_RESEARCH, honeybee::BLUR_CINEMATIC);
            (s, s * honeybee::CHROMATIC_POOLING_RATIO)
        }
    }
}
pub fn focal_px(height_px: f32, vfov_deg: f32) -> f32 { height_px / (2.0 * (vfov_deg.to_radians() / 2.0).tan()) }
pub fn gaussian_mtf(cpd: f32, sigma_deg: f32) -> f32 { (-2.0 * (std::f32::consts::PI * sigma_deg * cpd).powi(2)).exp() }

/// How to blur by sigma pixels cheaply: halve the picture `level` times, blur by `sigma` there, enlarge with a cubic B-spline.
/// The halvings and the spline blur too, so their variance is taken out of the Gaussian.
#[derive(Clone, Copy, Debug)]
pub struct BlurPlan { pub level: usize, pub sigma: f32 }
pub const MAX_LEVEL: usize = 5;
pub fn blur_plan(sigma_px: f32) -> BlurPlan {
    let mut level = 0;
    while level < MAX_LEVEL && sigma_px / (2u32 << level) as f32 >= 0.9 { level += 1; }
    let k = 4f32.powi(level as i32);
    let var = sigma_px * sigma_px / k - (1.0 - 1.0 / k) / 12.0 - if level > 0 { 1.0 / 3.0 } else { 0.0 };
    BlurPlan { level, sigma: var.max(0.0).sqrt() }
}

fn dot4(m: &[f32; 4], b: &[f32; 4]) -> f32 { m.iter().zip(b).map(|(x, y)| x * y).sum::<f32>().max(0.0) }
/// Bands are linear R, G, B, UV.
pub fn dog_display(b: &[f32; 4]) -> [f32; 3] {
    let (s, l) = (dot4(&dog::CATCH_MATRIX[0], b), dot4(&dog::CATCH_MATRIX[1], b));
    let d = dog::DISPLAY_MATRIX;
    let (mut y, mut z) = (d[0][0] * s + d[0][1] * l, d[1][0] * s + d[1][1] * l);
    let low = y.min(z);
    if low < 0.0 { let t = l / (l - low); y = l + (y - l) * t; z = l + (z - l) * t; }
    [y, y, z]
}
/// Green receptor in red, blue receptor in green, UV receptor in blue.
pub fn bee_display(b: &[f32; 4]) -> [f32; 3] {
    let m = honeybee::CATCH_MATRIX;
    [dot4(&m[2], b), dot4(&m[1], b), dot4(&m[0], b)]
}
