# Build status

Updated 2026-12-25. The game is now built in Rust for the browser, in `rust/`. The browser prototype in `prototype/` is stopped and kept for reference. An Unreal version was also started and stopped, and is not in this branch.

# Rust: the dog view's color and sharpness (`rust/`)

`rust/tests/dog_view.mjs` puts a flat test board in the game's own camera and measures the finished picture against `perception/profiles/dog.json`.

| Checked | Result |
| --- | --- |
| Four color pairs matched in both of the dog's receptor signals | At most 0.04 of 255 apart to the dog, 72 to 131 apart to a person |
| Blue against yellow at equal brightness for the dog, and with either up to 2.6 times brighter than the other | Always told apart by color |
| 48 hues at two set brightnesses, against the separate reference maths | Worst difference 0.03 of 255 |
| Gratings at 704, 1088 and 1440 lines, 40, 62 and 80 degree views, both presets, upright and level bars, middle to edge (240 readings) | Worst contrast error 0.034 |
| Bars at 0.5, 2 and 8 m covering the same angle; one board moved from 0.5 to 3 m | Same picture; fades as the profile says |

**Fixed:** the dog's blur was wrong wherever it is wider than about 0.6 pixels. In Research at 1440 lines, fine bars near the side edges came out at full strength with light and dark swapped.

**What the display cannot show:**

- At the game's 62 degree view the finest detail that can be drawn at the middle is 5.2 cycles per degree at 720 lines, 7.8 at 1080 and 10.5 at 1440. The profile's 12 is never reached, so on ordinary screens the screen limits detail as much as the dog's eye does. The measured dogs ranged from 5.5 to 19.5.
- When the game lowers its resolution to 48% on a 1080 line screen, that falls to 3.8, below every dog measured in bright light, and bars at 2 cycles per degree keep 0.75 of their contrast instead of 0.94.
- 4% of screen colors have no exact dog match on a screen and are pulled toward gray. Pure green is the worst.
- All views share a tone curve that softens strong colors. No screen has been calibrated, so brightness and color on a real panel are unknown.

**Not verified:** a real graphics card or screen, or the cost of the new blur on one. The tests show the game follows its model of a dog. They cannot show that a dog sees this, and the 12 cycles per degree and the shape of the blur are estimates.

# Rust: the lost retrieve (`rust/`)

Playable from start to finish: learn the blue toy by the gate, watch it go, find it in the dry grass beyond the wash, carry it home, and take it up again for a new hiding place. It has only run on a software renderer with scripted input.

| Checked | Evidence |
| --- | --- |
| Three rounds at 30, 60 and 144 steps per second, with every wrong pick, a drop on the way, and a new hiding place each time | `rust/tests/retrieve.rs` |
| Nine hiding places are beyond the wash, clear of trees and stones, and used about evenly. The drawn ground matches the ground things lie on | same |
| The violet roll has the toy's color under the dog model and a different one for a person | same, and from the finished picture in `rust/tests/browser.mjs retrieve` |
| Eye height 0.5 m, stride by speed, and turning no tighter than 9 m/s2 of grip allows | `rust/tests/retrieve.rs` |
| Real key events for pick up, put down, sniff and changing chapter. The test places the dog near each object | `rust/tests/browser.mjs retrieve` |

**Not verified:** play by a person, including how hard the search is; frame rate on a real graphics card. In the software renderer a frame in the meadow took less time than one in the flower patch.

**Estimates:** the dog's stride (a scaling rule after Alexander and Jayes 1983, coefficients from memory and not checked against the paper), its speeds, grip and muzzle size. They suit a medium dog about 50 cm at the shoulder and are not measurements of one.

**Changed in the flower patch too:** the dog's body now turns at a dog's pace instead of sliding sideways, picking up lowers the head, and the muzzle is smaller and can be turned off.

**Next:** the hawk chapter.

# Rust flower patch (`rust/`)

The dog-to-bee encounter is playable from start to finish. It has only run on a software renderer with scripted input.

| Checked | Evidence |
| --- | --- |
| Whole encounter at 30, 60 and 144 steps per second, including a wrong choice and carrying the toy home | `rust/tests/patch.rs` |
| Changing only the ultraviolet pattern leaves a person's picture identical, pixel for pixel, and changes the bee's | `rust/tests/browser.mjs vision` |
| Compare stops time, and letting go gives back the identical picture | same |
| Blur matches the profiles for bee and dog, both presets. Worst contrast error 0.028 | same |
| Learning the marking and choosing the matching flower with real key events. The test places the bee 7 cm in front of each flower | `rust/tests/browser.mjs play` |

**Not verified:** frame rate on any real graphics card, including the 60 fps target; play by a person; mouse capture inside the shared page; sound by ear; a gamepad; the automatic resolution on a slow machine.

**Left out compared with the prototype:** split view, photo mode, key remapping, saved progress, landing on leaves, dew drops, free exploration menu.

**Limits of what it shows** are the same as the prototype's, listed below. Ultraviolet values for surfaces are estimates.

**Next:** get F3 numbers from Nirav's laptop.

# Browser prototype (`prototype/`, stopped)

## State

The opening encounter, dog to honeybee, is playable from start to finish in real-time 3D. It has never run on a physical graphics card. Everything below was checked on a software renderer with scripted input, not by a person playing.

## Implemented and tested

| Area | Evidence |
| --- | --- |
| Whole encounter with hints off: find the toy, become the bee, learn a marking, choose between two flowers, carry the toy home | `tests/render/playthrough.mjs` drives the real input code |
| Two flowers match to a person and differ to a bee; swapping only the UV maps swaps the pattern; no UV data gives no marking | `tests/render/vision.mjs` |
| A pair of colors only a person can tell apart is identical to the dog; blue and yellow of equal brightness stay distinct | same |
| Blur follows visual angle for gratings at 3 distances, 2 heights (720, 1080) and 4 fields of view, both presets. Worst error 0.043 in contrast (dog), 0.003 (bee) | same, writes `gratings.json` |
| Hold Compare freezes the world, and returning gives a pixel-identical picture | `tests/render/system.mjs` |
| Too-fast landing glances off and can be retried, rapid switching, pause and return, restart, save and reload | same |
| Gamepad reaches menus, flight and Compare, using a simulated pad | same |
| Settings: text size, resolution, field of view, preset, motion blur, reduced motion, remapping, compare toggle, word descriptions of markings | same. `tests/unit` also checks that every setting has a control and is read by the game |
| Desktop shell reaches play with no shader errors | Linux Electron with software rendering. The Windows program itself has not been started |

## Not verified

- **Frame rate on any real PC.** The 60 fps at 1440p target is untested. Load per frame, measured: Low 4.3 million triangles and about 480 draw calls, Medium 8.1 million and about 490 (medians, shadows included). Press F3 in the game for frame rate, 99th percentile frame time, internal resolution and quality.
- The Windows program on Windows, sound by ear, a physical gamepad, and play by a person.
- Fullscreen, frame limit, volume and fine sensitivity have controls and code but no automated check of their effect.

## Limits of what it shows

- On screens under about 1650 lines at the default 62 degree view, the screen itself cannot show all the fine detail a dog may see.
- The Cinematic bee is much sharper than the evidence: its blur is 18% of the Research amount, so petal patterns show from much farther away. Research keeps the full amount. The field guide says so.
- UV reflectance values for petals, sand, leaves, canvas and stone are estimates. That a marking predicts nectar is a rule of the game, not a fact about sunflowers.
- The Research bee is blurred evenly, though real bee eyes vary across the view.

## Not built yet

- Choosing time of day and weather in free exploration
- Chapters menu (there is one chapter)
- Dog, hawk and rattlesnake chapters, and the snake's thermal checks
- Recorded sound; everything is synthesized
- Scanned textures; everything is generated by the game's own code
- Animated dog body: only the muzzle is modeled

## Resume here

1. `cd prototype && npm ci && npm run build && npm test && npm run test:render`
2. Get F3 numbers from a real PC at Low and Medium. If Low misses 60 fps, cut `forb`, mesquite leaves and floret shadows first (`COUNT=1 node tools/shot.mjs` lists triangles by material; `node tools/load.mjs` gives totals).
3. Then add time of day and weather to free exploration: `src/render/sky.js` holds a fixed `SUN_DIR`, which `patch.js` and `drops.js` also use.
