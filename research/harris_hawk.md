# Harris's hawk

## Evidence

All vision figures are from Potier et al. 2018: three adult females, two per experiment, trained to choose between gratings.

| Quantity | Value | Conditions |
| --- | --- | --- |
| Finest achromatic grating | 62.3 and 39.5 cycles per degree | Extrapolated from contrast functions, two birds, 175 cd/m² |
| Same birds, measured directly earlier | 35.3 and 42.8 cycles per degree | Earlier study by the same group |
| Red-green gratings of equal brightness | 21.6 and 16.4 cycles per degree | Two birds, indoors |
| Peak contrast sensitivity | 12.7 at 5.3 and 10.8 at 7.9 cycles per degree | Same two birds as the first row |
| Faintest contrast seen at the peak | about 8 to 9% | Michelson contrast |

The bird that gave the headline 62.3 had scored 35.3 when tested directly. The authors partly blame head movements in the earlier test. They also describe the hawk's contrast sensitivity as roughly ten times lower than a human's.

Habitat and behaviour come from Cornell's species account: semi-open desert lowland, often among mesquite and saguaro; mostly medium-sized mammals such as rabbits and hares; groups of up to seven; cooperative hunting and "backstanding".

## What we do

- Acuity is 42.8 cycles per degree, the middle of the five reported values. 62.3 is stored as the measured maximum and drives nothing.
- **The monitor is the limit.** At 1440p with a 60 degree view, the screen centre carries about 10.9 cycles per degree, roughly a quarter of the setting. `displayLimit()` reports this. We never sharpen to fake the rest.
- Faint contrast is softened, more so in fine detail. Half of a detail's contrast survives at the bird's threshold. Strong silhouettes are untouched.
- Magnified inspection is a player aid. It must be labelled, and Research turns it off.

## Limits

- **Colour is unknown.** The study states that no data exist on this species' retina and modelled it from the common buzzard. We keep human colour and claim nothing about hawk colour, including ultraviolet.
- The contrast curve below its peak is held flat, and its shape above the peak is a smooth curve through two known points.
- Motion vision, the two foveas and head-turning gaze are not modelled as vision.

**Fallback:** if the contrast pass is too costly, turn it off and mark hawk contrast as not modelled.

**Tests:** high and low contrast separately; loss grows with spatial frequency; sensitivity reaches its limits at the stated points; the screen limit is reported.

**For the crossing:** a rabbit seen against pale sand has strong contrast. Against dark brush it may be near the hawk's threshold. That is a sound reason for the player to change perch, and it needs no outline or lock-on.
