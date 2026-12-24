# Western honeybee

## Evidence

| Quantity | Value | Conditions | Source |
| --- | --- | --- | --- |
| Receptor peaks | 344, 436, 544 nm | Review, citing Menzel and Backhaus 1991 | Hempel de Ibarra et al. 2014 |
| Acceptance angle, front of eye | 1.9° | Light adapted, single-cell recording, 18 cells in all | Rigosi et al. 2017 |
| Acceptance angle, all cells | 2.2° and 2.3° in the two axes; lowest 1.6° | Same | Rigosi et al. 2017 |
| Smallest dark square one receptor signals | 0.6° × 0.6° | Bright screen | Rigosi et al. 2017 |
| Coloured disc detected, with green contrast | 5° | Choice probability 0.6, Y-maze | Giurfa et al. 1996, abstract |
| Coloured disc detected, colour contrast only | 15° | Same | Giurfa et al. 1996, abstract |
| Receptor units needed | 7 with green contrast, more than 59 for colour | Optical model | Hempel de Ibarra et al. 2014 |
| Approach expansion rate | 3.26 ± 0.16 per second (mean, SEM) | 0.15 to 0.35 m from vertical platforms, 309 landings | Goyal et al. 2023 |
| Individual set-point | median 2.93 per second, adjusted in steps | Same | Goyal et al. 2023 |

## Seeing something is not recognising it

One receptor can signal a 0.6° speck. Trained bees need about 5° to find a disc with green contrast and 15° to find one by colour alone. The green receptor carries edges and fine detail, and colour is pooled over a wider area.

The sunflower's UV pattern has almost no green contrast, so it belongs to the slow, wide colour channel. The game keeps two blurs: 1.9° for the green receptor and three times that for colour. The factor of three is our estimate, taken from 15 divided by 5. The square root of 59 over 7 gives 2.9. The pattern fades in as the bee approaches. There is no switch distance.

A 10 cm flower head fills 15° at 38 cm and 60° at about 9 cm. Those distances are geometry, not measured recognition distances.

**Cinematic is much sharper than the evidence.** It uses 0.18 of the modelled blur, because fuller blur made flight and landing hard to steer in the prototype. Colour detail is then about 1° instead of 5.7°, and the pattern shows from much farther away than Research allows. The settings screen should say so.

## False colour

Green receptor is shown in red, blue in green and UV in blue. This follows Vasas et al. 2024. It is a code for reading three signals on a screen, not a claim about how a bee experiences them. A UV-reflecting yellow petal tip appears magenta and an absorbing base appears red.

## Sunflower UV patterns

Todesco et al. 2022 photographed 1,589 wild *Helianthus annuus* from 110 populations and measured the fraction of each ray petal that absorbs UV, called LUVp.

| Genotype | Mean LUVp | SD |
| --- | --- | --- |
| Small | 0.33 | 0.15 |
| Intermediate | 0.59 | 0.18 |
| Large | 0.78 | 0.16 |

- About 46% of plants also had partly absorbing tips, excluding fully absorbing ones. Worth using for variety.
- Drier summers go with larger absorbing bases (R² = 0.51 across populations). A mostly small pattern is therefore the less expected one in Arizona, although individuals vary widely.
- In their Vancouver field trial, plants in the middle range (0.5 to 0.8) got the most visits. Very small patterns (below 0.15) got notably few.
- That is visits, not nectar. **Which bloom is rewarding is a rule of this encounter only.** The field guide must say so.

**Our estimates:** UV reflectance of 0.04 at the base and 0.27 at the tip. The paper gives pattern size from photographs. We found no percent reflectance, so treat the masks as uncalibrated.

## Landing help

Assisted flight holds speed at 3.26 times the distance to the surface. A constant rate never arrives, so there is a floor of 5 cm/s, which is a game choice. The study used vertical platforms, and applying it to tilted flowers is an extrapolation.

## Limits

- Receptor curves are a vertebrate template placed at bee peaks.
- Compound-eye geometry, the wide field of view, polarisation and faster motion vision are not modelled. We show no honeycomb screen.
- Adaptation is to white daylight, not to surrounding leaves.

**Fallback:** a material with no UV data uses one constant, 0.05, everywhere. It cannot create a marking.

**Tests:** twin flowers match for the human and dog and separate for the bee; swapping only the UV maps swaps the patterns; removing UV data leaves a uniform petal; detection curves pass through the measured points without a jump.
