#!/usr/bin/env python3
"""Derive receptor matrices for the real-time 4-band renderer.

Integrates reflectance x illuminant x receptor sensitivity over wavelength in
photon units, then fits a no-intercept linear map from the four bands a game can
render (R, G, B, UV) to receptor quantum catch. This follows the transformation
step of Vasas et al. 2024 (doi:10.1371/journal.pbio.3002444).

Requires: pip install numpy colour-science
Writes:   data/spectra_5nm.json, data/derived_matrices.json
"""
import json, pathlib, warnings
import numpy as np
warnings.filterwarnings("ignore")
import colour

ROOT = pathlib.Path(__file__).resolve().parents[1]
WL = np.arange(300, 781, 5.0)
SHAPE = colour.SpectralShape(300, 780, 5)
UV_BAND = (320.0, 400.0)
RNG = np.random.default_rng(20261224)


def govardovskii(wl, lmax):
    """Govardovskii et al. 2000 vitamin A1 template, alpha + beta bands."""
    x = lmax / wl
    a = 0.8795 + 0.0459 * np.exp(-((lmax - 300) ** 2) / 11940)
    alpha = 1 / (np.exp(69.7 * (a - x)) + np.exp(28 * (0.922 - x))
                 + np.exp(-14.9 * (1.104 - x)) + 0.674)
    lb = 189 + 0.315 * lmax
    b = -40.5 + 0.195 * lmax
    beta = 0.26 * np.exp(-(((wl - lb) / b) ** 2)) if lmax >= 400 else 0.0
    s = alpha + beta
    return s / s.max()


cmfs = colour.MSDS_CMFS["CIE 1931 2 Degree Standard Observer"].copy().align(
    SHAPE, extrapolator_kwargs={"method": "Constant", "left": 0, "right": 0}).values
d65 = colour.SDS_ILLUMINANTS["D65"].copy().align(SHAPE).values
photon = d65 * WL                                   # relative photon flux
XYZ2RGB = colour.RGB_COLOURSPACES["sRGB"].matrix_XYZ_to_RGB
white = XYZ2RGB @ (cmfs * d65[:, None]).sum(0)


def bands(refl):
    """(R, G, B, U): linear, white reflector = 1 in every band."""
    rgb = (refl * d65) @ cmfs @ XYZ2RGB.T / white
    m = (WL >= UV_BAND[0]) & (WL <= UV_BAND[1])
    uv = (refl[:, m] * photon[m]).sum(1) / photon[m].sum()
    return np.column_stack([rgb, uv])


def catches(refl, sens):
    w = photon[:, None] * sens
    return refl @ w / w.sum(0)


def sig(c, w):
    return 1 / (1 + np.exp(-(WL - c) / w))


def gau(c, w):
    return np.exp(-((WL - c) / w) ** 2 / 2)


def training(n):
    """Authored parametric family of natural-looking reflectances (ESTIMATE)."""
    out = []
    for i in range(n):
        k = i % 6
        u = RNG.uniform
        uvb = u(0, .6) * gau(u(335, 370), u(18, 35))
        if k == 0:   # long-pass petals: yellow to red, independent UV bump
            r = u(.02, .08) + u(.3, .8) * sig(u(480, 600), u(6, 18)) + uvb
        elif k == 1: # blue and violet petals or dyed canvas
            r = u(.02, .1) + u(.1, .6) * gau(u(420, 490), u(25, 50)) + u(0, .5) * sig(u(640, 700), 12) + .5 * uvb
        elif k == 2: # foliage
            r = u(.02, .06) + u(.04, .2) * gau(552, u(18, 28)) + u(.2, .5) * sig(u(695, 710), 9)
        elif k == 3: # sand, soil, bark, dry grass
            r = u(.02, .1) + u(.15, .6) * sig(u(480, 620), u(50, 110))
        elif k == 4: # greys with a UV edge (white petals, paint)
            r = u(.05, .9) * (u(.05, 1) + (1 - u(.05, 1)) * sig(u(370, 410), u(5, 14)))
        else:        # smooth mixtures
            r = u(.02, .1) + sum(u(0, .35) * gau(u(320, 720), u(30, 90)) for _ in range(3))
        out.append(np.clip(r, 0, 1))
    return np.array(out)


def fit(B, Q, cols):
    """Least squares with rows constrained to sum to 1, so white stays white."""
    X = B[:, cols]
    base = X[:, -1:]
    A = X[:, :-1] - base
    M = np.zeros((Q.shape[1], 4))
    sol = np.linalg.lstsq(A, Q - base, rcond=None)[0].T
    M[:, cols[:-1]] = sol
    M[:, cols[-1]] = 1 - sol.sum(1)
    return M


def report(M, B, Q):
    P = B @ M.T
    e = P - Q
    r2 = 1 - (e ** 2).sum(0) / ((Q - Q.mean(0)) ** 2).sum(0)
    return {"r2": r2.round(4).tolist(), "rmse": np.sqrt((e ** 2).mean(0)).round(4).tolist(),
            "maxAbsError": np.abs(e).max(0).round(4).tolist(), "n": len(Q)}


train, held = training(2400), training(600)
measured = []
for sd in colour.SDS_COLOURCHECKERS["ColorChecker N Ohta"].values():
    measured.append(np.interp(WL, sd.wavelengths, sd.values))  # flat below 380 nm
measured = np.array(measured)

species = {
    "dog": {"names": ["S", "L"], "lmax": [429, 555], "cols": [0, 1, 2], "cut": 400},
    "honeybee": {"names": ["UV", "B", "G"], "lmax": [344, 436, 544], "cols": [0, 1, 2, 3], "cut": None},
}
spectra = {"wavelength_nm": WL.tolist(), "illuminant_D65": d65.tolist(),
           "cie1931_xyz": cmfs.round(8).tolist(), "xyz_to_linear_srgb": XYZ2RGB.tolist(),
           "uv_band_nm": UV_BAND, "receptors": {}, "reflectance": {}}
derived = {"bandOrder": ["R", "G", "B", "U"], "species": {}}
for name, s in species.items():
    S = np.column_stack([govardovskii(WL, l) for l in s["lmax"]])
    if s["cut"]:
        S = S * (WL >= s["cut"])[:, None]
    Q = catches(train, S)
    M = fit(bands(train), Q, s["cols"])
    derived["species"][name] = {
        "receptors": s["names"], "lambdaMax_nm": s["lmax"], "matrix": M.round(6).tolist(),
        "heldOutSynthetic": report(M, bands(held), catches(held, S)),
        "colorCheckerMeasured": report(M, bands(measured), catches(measured, S))}
    spectra["receptors"][name] = {n: S[:, i].round(8).tolist() for i, n in enumerate(s["names"])}

# How much would UV through the dog lens matter? (lens T50 335 nm, Douglas & Jeffery 2014)
lens = sig(335, 12)
Sd = govardovskii(WL, 429)[:, None] * lens[:, None]
yellow = .04 + .72 * sig(515, 9)
ex = {"sunflower_ligule_tip": yellow + .35 * gau(360, 24), "sunflower_ligule_base": yellow,
      "sunflower_disc": .03 + .05 * sig(600, 40), "foliage": .035 + .1 * gau(552, 22) + .4 * sig(702, 9),
      "dry_grass": .06 + .5 * sig(560, 70), "wet_sand": .04 + .22 * sig(560, 70),
      "dry_sand": .08 + .5 * sig(550, 80), "blue_canvas": .05 + .22 * gau(455, 32) + .3 * sig(690, 14)}
ex = {k: np.clip(v, 0, 1) for k, v in ex.items()}
derived["dogUvSensitivityCheck"] = {
    "tipSCatchWithUvLens": float(catches(ex["sunflower_ligule_tip"][None], Sd)[0, 0]),
    "baseSCatchWithUvLens": float(catches(ex["sunflower_ligule_base"][None], Sd)[0, 0])}
derived["exemplarBands_RGBU"] = {}
for k, v in ex.items():
    spectra["reflectance"][k] = v.round(6).tolist()
    derived["exemplarBands_RGBU"][k] = bands(v[None])[0].round(5).tolist()
    derived.setdefault("exemplarCatches", {})[k] = {
        n: catches(v[None], np.column_stack(list(map(np.array, spectra["receptors"][n].values()))))[0].round(5).tolist()
        for n in species}
(ROOT / "data").mkdir(exist_ok=True)
json.dump(spectra, open(ROOT / "data/spectra_5nm.json", "w"))
json.dump(derived, open(ROOT / "data/derived_matrices.json", "w"), indent=1)
print(json.dumps(derived, indent=1))
