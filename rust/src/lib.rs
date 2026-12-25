//! Through Their Eyes, a dog's lost retrieve and a flower patch. The browser page in web/ calls the functions at the bottom of this file.
pub mod actors;
pub mod game;
pub mod land;
pub mod math;
pub mod mesh;
pub mod perception;
pub mod retrieve;
pub mod story;
pub mod world;

#[cfg(target_arch = "wasm32")]
mod gl;
#[cfg(target_arch = "wasm32")]
mod render;
#[cfg(target_arch = "wasm32")]
mod page;
