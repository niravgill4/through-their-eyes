# Research

What was measured, what we estimated and what we changed for play. No view here claims to show what an animal experiences.

| File | Covers |
| --- | --- |
| [dog.md](dog.md) | *Canis lupus familiaris* |
| [honeybee.md](honeybee.md) | *Apis mellifera* and sunflower UV patterns |
| [harris_hawk.md](harris_hawk.md) | *Parabuteo unicinctus* |
| [western_diamondback.md](western_diamondback.md) | *Crotalus atrox* |
| [regional_plausibility.md](regional_plausibility.md) | Species, habitat and season for the valley |
| [sources.json](sources.json) | Every citation, and how much of it was read |

## How sources were checked

Sources were read on 24 December 2026. Many of the linked PubMed pages returned a browser check, so the same papers were read from PubMed Central's open data, the publisher or an institutional copy. `sources.json` marks each one as full text, abstract, accepted manuscript or secondary summary. An abstract cannot confirm methods or sample details, and we say so where it matters.

## Shared model

**Colour.** Reflectance, D65 daylight and receptor sensitivity are multiplied and summed over 300 to 780 nm in 5 nm steps, in photon units, and divided by the result for white. That division stands in for colour constancy. Vasas et al. 2024 make the same simplification.

**From four bands to receptors.** A game cannot render a spectrum per pixel, so a matrix maps R, G, B and UV to each receptor. It was fitted to 2,400 synthetic reflectances and tested on 600 others and on 24 ColorChecker patches. Vasas et al. fit their camera the same way, but to 2,244 real flower spectra. Ours are authored shapes, so the fit figures describe internal consistency, not accuracy on real plants.

| Receptor | R² held-out synthetic | Largest error | R² ColorChecker |
| --- | --- | --- | --- |
| Dog S | 0.988 | 0.10 | 0.992 |
| Dog L | 1.000 | 0.01 | 1.000 |
| Bee UV | 0.956 | 0.11 | 0.785* |
| Bee blue | 0.997 | 0.05 | 0.999 |
| Bee green | 1.000 | 0.01 | 1.000 |

\*Patch data starts at 380 nm and was held flat below that, so this row is not a real test of UV.

**Receptor curves.** Only peak wavelengths come from the species sources. The curves use a standard vertebrate pigment template. For the bee this crosses from vertebrates to insects.

**Daylight only.** The matrices assume D65. Dusk and shade change the light's colour, and that shift is not modelled.

**Detail.** Limits are applied as a Gaussian blur in degrees, so they hold across resolution and field of view. At 1440p with a 60 degree vertical view the screen centre carries at most 10.9 cycles per degree. That is below our dog setting of 12, and far below the hawk.
