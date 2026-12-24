#!/usr/bin/env python3
"""First-time authoring of profiles/*.json. After that, edit the JSON files directly.
Only the two matrices need regenerating, with: python3 tools/make_profiles.py --matrices
"""
import json, pathlib, sys
R = pathlib.Path(__file__).resolve().parents[1]
D = json.load(open(R / "data/derived_matrices.json"))["species"]
def P(value, status, source, note, unit=""):
    return {"value": value, "unit": unit, "status": status, "source": source, "note": note}
def dogdisp():
    S, L = D["dog"]["matrix"]
    a, b, c, d = S[0] + S[1], S[2], L[0] + L[1], L[2]      # catches = [[a,b],[c,d]] . (y, blue)
    k = a * d - b * c
    return [[round(d / k, 6), round(-b / k, 6)], [round(-c / k, 6), round(a / k, 6)]]
MAT = {"dog": {"catchMatrix": D["dog"]["matrix"], "displayMatrix": dogdisp()},
       "honeybee": {"catchMatrix": D["honeybee"]["matrix"]}}
FIT = "Fit by tools/derive_spectral.py to integrated reflectance x D65 x receptor templates. Columns are R, G, B, UV."
GAUSS = "Shape of the blur is a Gaussian by assumption. The study gives a limit, not a transfer function."
soft = lambda n: {"blurScale": P(n, "playability", None, "Cinematic keeps more detail than the evidence supports, for comfort.")}
profiles = [
 {"id": "human", "species": "Human reference at this eye height", "displayMode": "human", "parameters": {
   "uvFallback": P(0.05, "estimated", None, "Carried for parity. Human reference ignores UV.")},
  "presets": {"research": {}, "cinematic": {}}},
 {"id": "dog", "species": "Canis lupus familiaris", "displayMode": "dichromat", "parameters": {
   "receptorPeaksNm": P([429, 555], "measured", "neitz1989", "S and L cone pigments computed from behaviour of three dogs.", "nm"),
   "catchMatrix": P(MAT["dog"]["catchMatrix"], "estimated", "derive_spectral", FIT + " Rows S, L. Below 400 nm is excluded, so UV weight is 0."),
   "displayMatrix": P(MAT["dog"]["displayMatrix"], "estimated", "derive_spectral", "Inverse of the catch matrix restricted to R = G. Output has the same modelled S and L catches as the scene. Must be regenerated with catchMatrix."),
   "uvFallback": P(0.05, "estimated", None, "Unused while the UV weight is 0. A dog lens does transmit UV (61.3% of UVA, two lenses, douglas2014), so this is a known omission."),
   "acuityCpd": P(12, "estimated", "lind2017", "Chosen inside the measured 5.5 to 19.5 cpd at 43 cd/m2 (six dogs). It is not an average reported by the study.", "cpd"),
   "acuityRangeCpd": P([5.5, 19.5], "measured", "lind2017", "Individual range, bright light.", "cpd"),
   "acuityDimRangeCpd": P([1.8, 3.5], "measured", "lind2017", "Individual range at 0.0087 cd/m2.", "cpd"),
   "modulationAtAcuity": P(0.1, "estimated", None, GAUSS + " A grating at the limit keeps 10% of its contrast."),
   "brightnessWeberFraction": P([0.22, 0.27], "measured", "kasparson2013", "Cited there from earlier work. For test stimuli, not used in rendering."),
   "eyeHeightM": P(0.5, "playability", None, "Medium build. Set to match the chosen dog model.", "m")},
  "presets": {"research": {"blurScale": P(1, "estimated", "lind2017", "Blur from acuityCpd.")}, "cinematic": soft(0.6)}},
 {"id": "honeybee", "species": "Apis mellifera (worker forager)", "displayMode": "beeFalseColour", "parameters": {
   "receptorPeaksNm": P([344, 436, 544], "measured", "hempel2014", "Review value, citing Menzel and Backhaus 1991.", "nm"),
   "catchMatrix": P(MAT["honeybee"]["catchMatrix"], "estimated", "derive_spectral", FIT + " Rows UV, B, G. Curves are a vertebrate pigment template applied to bee peaks, not measured bee curves."),
   "uvFallback": P(0.05, "estimated", None, "Constant for any material without UV data. One value everywhere cannot create a marking."),
   "acceptanceFwhmDeg": P(1.9, "measured", "rigosi2017", "Mean at the front of the eye, light adapted, intracellular. Whole-sample means were 2.2 and 2.3; individual cells reached 1.6.", "deg"),
   "chromaticPoolingRatio": P(3, "estimated", "giurfa1996", "Colour is pooled more widely than green contrast. 3 is the ratio of the 15 and 5 degree limits; the 59 and 7 ommatidia in hempel2014 give 2.9."),
   "detectGreenContrastDeg": P(5, "measured", "giurfa1996", "Disc detected with probability 0.6 when it has green-receptor contrast.", "deg"),
   "detectColourOnlyDeg": P(15, "measured", "giurfa1996", "Same criterion, chromatic contrast only.", "deg"),
   "detectSlope": P(4, "estimated", None, "Steepness of the psychometric curve against log angle. Not reported in the pages read."),
   "singleReceptorObjectDeg": P(0.6, "measured", "rigosi2017", "Dark square that one frontal photoreceptor signals reliably. Detecting something is not recognising its pattern.", "deg"),
   "landingExpansionRate": P(3.26, "measured", "goyal2023", "Average approach, 0.15 to 0.35 m from a vertical platform. SEM 0.16. Individual set-point median 2.93.", "1/s"),
   "landingTouchdownSpeed": P(0.05, "playability", None, "A constant expansion rate never reaches the surface, so assisted flight keeps this floor.", "m/s"),
   "landingMaxSpeed": P(1.2, "playability", None, "Cap for assisted approach only.", "m/s"),
   "liguleUvBase": P(0.04, "estimated", "todesco2022", "UV-absorbing by photography. The study reports pattern size, not percent reflectance.", "reflectance"),
   "liguleUvTip": P(0.27, "estimated", "todesco2022", "UV-reflecting by photography. Percent reflectance is our estimate.", "reflectance"),
   "liguleUvEdge": P(0.12, "estimated", None, "Width of the transition as a fraction of ligule length."),
   "luvpSmall": P({"mean": 0.33, "sd": 0.15}, "measured", "todesco2022", "Absorbing fraction of ligule length, SS genotype, wild H. annuus."),
   "luvpIntermediate": P({"mean": 0.59, "sd": 0.18}, "measured", "todesco2022", "Heterozygous."),
   "luvpLarge": P({"mean": 0.78, "sd": 0.16}, "measured", "todesco2022", "LL genotype.")},
  "presets": {"research": {"blurScale": P(1, "measured", "rigosi2017", "Full acceptance-angle blur.")}, "cinematic": soft(0.18)}},
 {"id": "harris_hawk", "species": "Parabuteo unicinctus", "displayMode": "human", "parameters": {
   "acuityCpd": P(42.8, "estimated", "potier2018", "Median of the reported per-bird values 35.3, 39.5, 42.8, 43.7 and 62.3. Some are repeat measurements of the same birds.", "cpd"),
   "acuityMaxCpd": P(62.3, "measured", "potier2018", "Extrapolated from one bird's contrast function at 175 cd/m2. The same bird measured 35.3 directly.", "cpd"),
   "chromaticAcuityCpd": P([16.4, 21.6], "measured", "potier2018", "Red-green isoluminant gratings, one value per bird, two birds.", "cpd"),
   "modulationAtAcuity": P(0.1, "estimated", None, GAUSS),
   "contrastPeak": P(11.7, "estimated", "potier2018", "Mean of two birds, 10.8 and 12.7 (reciprocal Michelson contrast)."),
   "contrastPeakCpd": P(6.5, "estimated", "potier2018", "Between the two birds' peaks at 5.3 and 7.9.", "cpd"),
   "uvFallback": P(0.05, "estimated", None, "Not displayed."),
   "colour": P(None, "unknown", "potier2018", "No retinal data exist for this species; the study modelled cones from the common buzzard. We keep human colour and claim nothing about hawk colour."),
   "inspectionZoom": P(3, "playability", None, "Player aid. Always labelled, off in Research.")},
  "presets": {
   "research": {"blurScale": P(1, "estimated", "potier2018", "Usually invisible: most screens run out of detail first."), "contrastLoss": P(1, "estimated", "potier2018", "Fine, faint contrast is softened."), "allowInspectionZoom": P(False, "playability", None, "Off.")},
   "cinematic": {"blurScale": P(0, "playability", None, "No added blur."), "contrastLoss": P(0.5, "playability", None, "Half of the modelled contrast loss."), "allowInspectionZoom": P(True, "playability", None, "Available, labelled as a player aid.")}}},
 {"id": "western_diamondback", "species": "Crotalus atrox", "displayMode": "human", "parameters": {
   "acuityCpd": P(4.25, "estimated", "baker2007", "From another species: midland banded water snake, seven animals, evoked potentials. No rattlesnake value was found.", "cpd"),
   "modulationAtAcuity": P(0.1, "estimated", None, GAUSS),
   "colour": P(None, "unknown", None, "No Crotalus atrox pigment data could be read. We keep human colour and claim nothing about snake colour."),
   "uvFallback": P(0.05, "estimated", None, "Not displayed."),
   "spreadFwhmDeg": P(10, "estimated", "clark2022", "Crotalus oreganus showed no response to 9 degree detail. Real spread differs by direction, 10 to 23 degree half-angle (bakken2007).", "deg"),
   "surroundFwhmDeg": P(40, "estimated", None, "Background a pit compares against. Authored.", "deg"),
   "direction": P({"azimuthDeg": 20, "elevationDeg": 12, "sigmaDeg": 30}, "estimated", "kohl2012", "Peak direction is measured in six Crotalus atrox. The width is our guess; the study gives no half-width.", "deg"),
   "thresholdK": P(0.3, "estimated", "bakken2007", "Source contrast filling the field. From a 0.0025 K membrane response and a modelled source-to-membrane ratio near 0.0087. Not a measurement.", "K"),
   "surfaceTau": P({"boulder": 10800, "cobble": 3600, "sand": 2400, "burrow": 86400}, "playability", None, "One-node cooling. Real rock conducts heat through its depth.", "s"),
   "retreatCoolK": P(303.15, "measured", "krochmal2004", "Cool refuge in a 40 C chamber, twelve pitviper species. Known only from the journal news summary.", "K"),
   "retreatHotK": P(313.15, "measured", "krochmal2004", "Chamber temperature in the same trials.", "K")},
  "presets": {"research": {"blurScale": P(1, "estimated", "baker2007", "Borrowed acuity."), "thermalOpacity": P(1, "estimated", None, "Cue at modelled strength.")},
   "cinematic": {"blurScale": P(0.5, "playability", None, "Sharper eyesight for comfort."), "thermalOpacity": P(0.7, "playability", None, "Lighter overlay so the scene stays readable.")}}},
]
if "--matrices" in sys.argv:
    for i, m in MAT.items():
        f = R / f"profiles/{i}.json"; p = json.load(open(f))
        for k, val in m.items(): p["parameters"][k]["value"] = val
        f.write_text(json.dumps(p, indent=2, ensure_ascii=False) + "\n")
else:
    for p in profiles:
        p = {"schemaVersion": 1, "id": p["id"], "profileVersion": "1.0.0", **{k: x for k, x in p.items() if k != "id"}}
        (R / f"profiles/{p['id']}.json").write_text(json.dumps(p, indent=2, ensure_ascii=False) + "\n")
