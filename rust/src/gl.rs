//! The few WebGL2 calls the game needs. web/host.js supplies them; handles index a table there.
#[link(wasm_import_module = "gl")]
unsafe extern "C" {
    fn program(vs: *const u8, vl: usize, fs: *const u8, fl: usize) -> u32;
    fn location(p: u32, s: *const u8, l: usize) -> i32;
    fn uniform(loc: i32, kind: u32, data: *const f32, floats: usize);
    fn buffer(target: u32, data: *const u8, bytes: usize) -> u32;
    pub safe fn use_program(p: u32);
    pub safe fn vao(index_buffer: u32) -> u32;
    pub safe fn bind_vao(id: u32);
    /// kind: 0 float, 1 signed byte normalised, 2 unsigned byte normalised, 3 unsigned byte integer.
    pub safe fn attrib(buffer: u32, slot: u32, size: u32, kind: u32, stride: u32, offset: u32, per_instance: u32);
    pub safe fn colour_target(w: u32, h: u32, repeat: u32) -> u32;
    pub safe fn surface_arrays(size: u32, layers: u32) -> u32;
    pub safe fn shadow_array(size: u32, layers: u32) -> u32;
    pub safe fn scene_target(w: u32, h: u32, samples: u32) -> u32;
    /// Target 0 is the page's canvas.
    pub safe fn target(id: u32, layer: u32, w: u32, h: u32);
    pub safe fn scissor(x: u32, w: u32, h: u32);
    pub safe fn finish_mips(id: u32);
    pub safe fn resolve(scene: u32, to: u32, w: u32, h: u32);
    pub safe fn texture(unit: u32, id: u32, which: u32);
    pub safe fn release(id: u32);
    /// Bits: 1 test depth, 2 write depth, 4 fixed-share blending.
    pub safe fn state(bits: u32);
    pub safe fn clear();
    pub safe fn draw_indexed(first: u32, count: u32);
    pub safe fn draw_triangles(count: u32);
    pub safe fn draw_strips(verts: u32, instances: u32);
}

pub const VERTICES: u32 = 0x8892;
pub const INDICES: u32 = 0x8893;
pub fn upload<T>(kind: u32, data: &[T]) -> u32 { unsafe { buffer(kind, data.as_ptr().cast(), size_of_val(data)) } }

/// A shader program with its uniform locations looked up once.
pub struct Program { id: u32, locs: std::cell::RefCell<Vec<(&'static str, i32)>> }
impl Program {
    pub fn new(vs: &str, fs: &str) -> Program {
        Program { id: unsafe { program(vs.as_ptr(), vs.len(), fs.as_ptr(), fs.len()) }, locs: Default::default() }
    }
    pub fn bind(&self) -> &Self { use_program(self.id); self }
    fn loc(&self, name: &'static str) -> i32 {
        let mut l = self.locs.borrow_mut();
        if let Some(e) = l.iter().find(|e| e.0 == name) { return e.1; }
        let i = unsafe { location(self.id, name.as_ptr(), name.len()) };
        l.push((name, i));
        i
    }
    fn send(&self, name: &'static str, kind: u32, d: &[f32]) -> &Self { unsafe { uniform(self.loc(name), kind, d.as_ptr(), d.len()) }; self }
    /// Vectors of N floats, or an array of them back to back.
    pub fn vec<const N: usize>(&self, name: &'static str, d: &[f32]) -> &Self { self.send(name, N as u32, d) }
    pub fn mat(&self, name: &'static str, d: &[f32]) -> &Self { self.send(name, 16, d) }
    pub fn tex(&self, name: &'static str, unit: u32) -> &Self { self.send(name, 0, &[unit as f32]) }
}
