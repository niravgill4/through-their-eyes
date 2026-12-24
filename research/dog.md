# Domestic dog

## Evidence

| Quantity | Value | Conditions | Source |
| --- | --- | --- | --- |
| Cone pigment peaks | about 429 and 555 nm | Three dogs, behavioural spectral sensitivity and colour matching | Neitz et al. 1989, abstract |
| Colour over brightness | 7 of 8 dogs chose by colour significantly; the eighth scored 7 of 10 | Printed papers in daylight, one unrewarded test per session | Kasparson et al. 2013 |
| Acuity, bright | 5.5 to 19.5 cycles per degree | Six dogs, 43 cd/m² | Lind et al. 2017 |
| Acuity, dim | 1.8 to 3.5 cycles per degree | Five dogs, 0.0087 cd/m² | Lind et al. 2017 |
| Lens at UV | 50% transmission at 335 nm, 61.3% of UVA passed | Two labrador lenses | Douglas and Jeffery 2014 |

In the acuity study a pug scored highest at 19.5 and the whippets ranged from 6.7 to 15.8 in the discussion, although the text also groups two whippets with earlier results near 6. Two pugs were dropped for poor performance, so the sample is small and selected.

## What we do

- Two receptor signals, S and L. The display colour has equal red and green and produces the same two signals as the scene. Yellow and blue survive, and red darkens without vanishing. It is not a grayscale filter.
- The L signal is kept exactly, even when a colour is pulled into the screen's range. Human luminance is not preserved, because it is not the dog's.
- Acuity is set to 12 cycles per degree. That is our pick within the range, not a published average. On most screens the blur is slight, and that is correct.

## Limits

- **UV is left out.** Dog lenses pass UV, so the S cone probably responds to some. With the lens included, the two ends of our sunflower petal give S signals of 0.09 and 0.05. A dog might get a faint hint of the pattern. We found no behavioural test of this, so the game shows none.
- No contrast sensitivity, motion sensitivity, field of view or rod vision is modelled. The dim acuity range is recorded but not yet used.
- Scent is a separate gameplay cue and never appears in the eyesight model.

**Fallback:** missing UV has no effect, because the dog's UV weight is zero.

**Tests:** matched red and green are confused; brightness-matched blue and straw are not; the output is a true match for the scene under the model; gratings behave the same at three resolutions and three fields of view.

**For the lost toy:** blue canvas against dry grass keeps a strong blue-yellow difference. Red or orange decoys would sink into the grass, which makes them fair distractors.
