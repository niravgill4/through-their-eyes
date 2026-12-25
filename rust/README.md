# Through Their Eyes in Rust, for the browser

Two chapters, the dog's lost retrieve and the dog-to-bee flower patch, compiled to WebAssembly and drawn with WebGL 2. No runtime libraries, no downloaded assets.

```
rustup target add wasm32-unknown-unknown
node tools/build.mjs                 # writes dist/index.html, one file; open it in a browser
cargo test --release                 # rules, movement, landing, eye maths
node tests/browser.mjs vision        # what each eye sees, Compare, blur (needs Playwright and Chromium)
node tests/dog_view.mjs color         # the dog's colors, on matched and brightness-controlled samples
node tests/dog_view.mjs 704          # the dog's sharpness, on gratings. Also 1088, 1440 and distance
node tests/browser.mjs play          # the flower patch with real key events
node tests/browser.mjs retrieve      # the lost retrieve with real key events, about 2 minutes
```

| Path | What it holds |
| --- | --- |
| `build.rs` | Turns `../perception/profiles` into constants. Species numbers live only there |
| `src/retrieve.rs` | The lost retrieve: stages, shuffled hiding places, look-alikes, hints |
| `src/story.rs`, `actors.rs`, `game.rs` | Goals, dog, bee, flowers. No drawing, so they run in native tests |
| `src/world.rs`, `mesh.rs`, `land.rs` | Geometry, made at load |
| `src/render.rs`, `gl.rs`, `shaders/` | Drawing. The color step is `../perception/shaders/tte_perception.glslh`, unchanged |
| `src/page.rs` | The functions the page calls, and the automatic resolution |
| `web/` | WebGL calls, input, menus, sound |

## How a frame works

1. The scene is drawn into four light bands: red, green, blue and ultraviolet. Ultraviolet reflectance is set per material, never worked out from color.
2. The animal's blur, receptors and display colors are applied, or none of them for a person.

Holding Compare skips step 1, so the scene cannot change.

The dog's blur is one pass of 9 texture reads. Where it is wider than about 0.9 pixels, toward the edges of a large picture in Research, it takes 25.

## What keeps it light

- Shadows are drawn once with every plant at rest and looked up at the rest position. Swaying plants carry theirs along. They are redrawn only when something is picked up or put down, one map a frame. Each chapter puts its three maps where the player looks closely (`shadow_areas`).
- All solid objects share one buffer and one shader. A frame is 22 to 96 draw calls and 300,000 to 610,000 triangles in the views measured.
- The meadow beyond the wash, and the ground sheet that is fine there, are drawn only in the lost retrieve.
- Distant grass thins out and uses fewer segments. Wide bee blurs run on reduced copies of the picture.
- When frames are slow, the page lowers its drawing resolution in steps to 48%. Settings can turn this off. F3 shows the numbers.
