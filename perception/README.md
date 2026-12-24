# Perception

Species profiles and the math that turns a rendered scene into each animal's view. Evidence is in [`../research`](../research/README.md).

| Path | Use |
| --- | --- |
| `profiles/*.json` | Edit these. Every value has a unit, an evidence status, a source and a note |
| `js/perception.mjs` | Reference math. No dependencies, works in a browser |
| `js/profiles.generated.mjs` | The profiles as a module, for bundlers |
| `cpp/tte_perception.h`, `cpp/tte_profiles.generated.h` | The same math and constants for Unreal. C++14, no engine types |
| `shaders/tte_perception.glslh` | One shader file for GLSL ES 3.00 and HLSL (`#define TTE_HLSL 1`) |
| `tools/derive_spectral.py` | Integrates spectra and fits the receptor matrices |
| `data/` | Its output |

After editing a profile: `npm run build && npm test`. After changing the spectral model: `python3 tools/derive_spectral.py && python3 tools/make_profiles.py --matrices`, then the same two commands. Running `make_profiles.py` without `--matrices` overwrites hand edits.

## The frame

1. **Scene.** Render linear light to RGBA. RGB is ordinary radiance. A is UV-band radiance: UV reflectance times the same light, with a white reflector at 1. Never compute UV from RGB. Use `uvFallback` for a material that has no UV data.
2. **Species.** Multiply by `catchMatrix` (columns R, G, B, UV) to get receptor catches.
3. **Detail.** Blur by `sigmaDeg`, converted to pixels with `tteSigmaPixels`. Bees use two blurs, joined by `tteBeeCombine`.
4. **Display.** `tteDogDisplay`, `tteBeeFalseColour`, or unchanged RGB.
5. **Exposure and tone mapping**, the same for every view. Then the UI, unfiltered.

Hold Compare freezes the output of step 1 and switches steps 2 to 4. Human reference is that buffer's RGB. The breakdown of colour, detail and extra senses is each of those steps on its own.

```js
import { compileProfile, perceiveColour } from './js/perception.mjs';
import { PROFILES } from './js/profiles.generated.mjs';
const bee = compileProfile(PROFILES.honeybee, 'research'); // plain numbers, ready for uniforms
perceiveColour(bee, [0.80, 0.56, 0.02, 0.27]);             // R, G, B, UV
```

`presetDifferences(profile)` lists what Cinematic changes. `claimsByStatus(profile)` groups values for the field guide. `displayLimit()` says when the screen, not the animal, sets the finest visible detail.

**Very small blurs.** Sampling a Gaussian narrower than about 0.6 pixels blurs too little, and skipping it drops the dog's detail limit at low resolutions. Below that width, use a 3-tap kernel per axis with side weights `sigma² / 2` and centre weight `1 - sigma²`, which has the right variance. The flower patch prototype found this and measured grating contrast within 0.05 of `gaussianMtf` after the fix.

## Hawk contrast

Build a Laplacian pyramid of the scene. For each level, take the level's centre frequency from its pixels per degree, set the threshold to `1 / tteContrastSensitivity(...)`, and pass detail and mean to `tteContrastBand`. Add the levels back up.

## Rattlesnake heat

Give each surface a temperature and render it to its own depth-tested buffer. Depth testing is what stops heat passing through rock. Blur the buffer by `spreadFwhmDeg` and by `surroundFwhmDeg`, then call `tteThermalCue`. Draw the result as a soft warm or cool wash and label the combined view an illustration. `stepSurfaceTemperature` cools surfaces independently of frame rate.

## Evidence status

- `measured`: reported for this species, or for sunflowers, in the source named. Read the note for conditions.
- `estimated`: our inference, including values borrowed from another species.
- `playability`: chosen for the game.
- `unknown`: no value, and nothing is claimed.
