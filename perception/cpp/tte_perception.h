// Through Their Eyes: C++ mirror of js/perception.mjs. Header only, C++14, no engine types.
// Conventions are the same: linear bands in order R, G, B, U; degrees; cycles per degree; kelvin; seconds.
#pragma once
#include <algorithm>
#include <cmath>

namespace tte {
constexpr double Pi = 3.14159265358979323846;
constexpr double D2R = Pi / 180.0;
struct Vec3 { double x, y, z; };
struct Bands { double r, g, b, u; };   // set u to the profile's UvFallback when a material has no UV data

inline double Clamp(double x, double a, double b) { return std::min(b, std::max(a, x)); }

template <typename M>
inline double Catch(const M& row, const Bands& s) {
    return std::max(0.0, row[0] * s.r + row[1] * s.g + row[2] * s.b + row[3] * s.u);
}
// Display colour of a dog's S and L catches: R = G, same modelled catches as the scene.
template <typename M>
inline Vec3 DichromatDisplay(double s, double l, const M& d) {
    double y = d[0][0] * s + d[0][1] * l, b = d[1][0] * s + d[1][1] * l;
    const double low = std::min(y, b);
    if (low < 0) { const double t = l / (l - low); y = l + (y - l) * t; b = l + (b - l) * t; }
    return {y, y, b};
}
template <typename C, typename D>
inline Vec3 PerceiveDog(const Bands& s, const C& catchM, const D& displayM) {
    return DichromatDisplay(Catch(catchM[0], s), Catch(catchM[1], s), displayM);
}
// Rows are UV, B, G. Green receptor to red, blue to green, UV to blue.
template <typename C>
inline Vec3 PerceiveBee(const Bands& s, const C& m) { return {Catch(m[2], s), Catch(m[1], s), Catch(m[0], s)}; }

inline double SigmaFromFwhm(double w) { return w / (2 * std::sqrt(2 * std::log(2.0))); }
inline double GaussianMtf(double cpd, double sigma) { const double a = Pi * sigma * cpd; return std::exp(-2 * a * a); }
inline double SigmaFromAcuity(double acuity, double mod) { return std::sqrt(-std::log(mod) / 2) / (Pi * acuity); }
inline double FocalPixels(double height, double vfov) { return height / (2 * std::tan(vfov * D2R / 2)); }
struct PixelDensity { double radial, tangential; };
inline PixelDensity PixelsPerDegree(double height, double vfov, double offset = 0) {
    const double f = FocalPixels(height, vfov), k = (offset / f) * (offset / f);
    return {f * (1 + k) * D2R, f * std::sqrt(1 + k) * D2R};
}
inline double DisplayNyquistCpd(double height, double vfov) { return PixelsPerDegree(height, vfov).radial / 2; }
inline double VisualAngle(double size, double distance) { return 2 * std::atan(size / (2 * distance)) / D2R; }
inline double DetectionProbability(double angle, double threshold, double slope,
                                   double pAt = 0.6, double chance = 0.5, double lapse = 0.05) {
    if (angle <= 0) return chance;
    const double span = 1 - chance - lapse, h = (pAt - chance) / span;
    const double mid = std::log(threshold) - std::log(h / (1 - h)) / slope;
    return chance + span / (1 + std::exp(-slope * (std::log(angle) - mid)));
}
inline double ContrastSensitivity(double cpd, double peak, double peakCpd, double acuity) {
    if (cpd <= peakCpd) return peak;
    const double t = std::log(cpd / peakCpd) / std::log(acuity / peakCpd);
    return std::pow(peak, 1 - t * t);
}
inline double ContrastGain(double c, double threshold) { return c * c / (c * c + threshold * threshold); }

inline double LiguleUv(double t, double luvp, double base, double tip, double edge) {
    if (luvp >= 1) return base;
    if (luvp <= 0) return tip;
    const double x = Clamp((t - (luvp - edge / 2)) / edge, 0, 1);
    return base + (tip - base) * x * x * (3 - 2 * x);
}
inline double LandingSpeed(double distance, double rate, double touchdown, double max) {
    return Clamp(rate * distance, touchdown, max);
}

inline double RadiantContrast(double t, double bg) { return (std::pow(t, 4) - std::pow(bg, 4)) / (4 * std::pow(bg, 3)); }
inline double DiscFill(double diameter, double fwhm) {
    const double s = SigmaFromFwhm(fwhm), a = diameter / 2;
    return 1 - std::exp(-(a * a) / (2 * s * s));
}
struct PitDirection { double azimuth, elevation, sigma; };
inline double PitDirectionalGain(double az, double el, const PitDirection& d) {
    const double da = std::max(0.0, std::abs(az) - d.azimuth), de = el - d.elevation;
    return std::exp(-(da * da + de * de) / (2 * d.sigma * d.sigma));
}
// One sample per ray, holding only the nearest opaque surface. Never add hits behind it.
struct ThermalSample { double az, el, tempK, weight; };
inline double ThermalCue(double az, double el, const ThermalSample* p, int n,
                         double spread, double surround, const PitDirection& dir) {
    const double sc = SigmaFromFwhm(spread), ss = SigmaFromFwhm(surround);
    double c = 0, cw = 0, s = 0, sw = 0;
    for (int i = 0; i < n; ++i) {
        const double da = p[i].az - az, de = p[i].el - el, d2 = da * da + de * de, e = std::pow(p[i].tempK, 4);
        const double wc = p[i].weight * std::exp(-d2 / (2 * sc * sc)), ws = p[i].weight * std::exp(-d2 / (2 * ss * ss));
        c += wc * e; cw += wc; s += ws * e; sw += ws;
    }
    if (cw == 0 || sw == 0) return 0;
    return RadiantContrast(std::pow(c / cw, 0.25), std::pow(s / sw, 0.25)) * PitDirectionalGain(az, el, dir);
}
inline double CueStrength(double contrastK, double thresholdK) { return ContrastGain(std::abs(contrastK), thresholdK); }
inline double StepSurfaceTemperature(double t, double air, double solarRise, double sunlit, double tau, double dt) {
    const double eq = air + solarRise * Clamp(sunlit, 0, 1);
    return eq + (t - eq) * std::exp(-dt / tau);
}
}  // namespace tte
