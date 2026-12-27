#pragma once
// DUST COMP signal path. Framework-free so it can be tested on its own.
//
//   in -> input gain -> vari-mu compressor (feedback) -> tube stage -+-> main level --+-> (+) -> mix -> out
//                                                                    +-> distortion --+
//                                                                        -> tone -> distortion level
// Everything, including the dry side of Mix, runs inside the same oversampled
// block, so the parallel paths always stay time-aligned and never comb-filter.
#include <algorithm>
#include <array>
#include <cmath>

namespace dustcomp
{
inline double dbToGain (double db) { return std::exp (db * 0.11512925464970229); }
inline double gainToDb (double g)  { return 8.685889638065037 * std::log (std::max (g, 1.0e-9)); }
constexpr double pi = 3.14159265358979323846;

// Per-sample coefficient for a one-pole that covers 63% of a step in `seconds`.
inline double onePole (double seconds, double fs) { return 1.0 - std::exp (-1.0 / (seconds * fs)); }

enum class StereoMode { linked, dual, midSide };

struct Settings
{
    double inputDb = 0, thresholdDb = -20, ratio = 0.3; // ratio: 0 = soft 2:1 ... 1 = hard 20:1
    int timeConstant = 0;                               // 0..5 -> positions 1..6
    double sidechainHz = 20;
    StereoMode stereo = StereoMode::linked;
    double distortion = 0.35, toneHz = 8000;            // distortion: 0..1
    double distLevelDb = -9, mainLevelDb = 0;           // -60 or below means off
    double mix = 1, outputDb = 0;
};

inline double levelGain (double db) { return db <= -59.9 ? 0.0 : dbToGain (db); }

// The six switch positions. Positions 5 and 6 are program dependent: short peaks
// recover quickly while sustained compression charges the slower stages.
struct TimeConstant { double attack, release, slowRelease, slowestRelease; };
constexpr std::array<TimeConstant, 6> timeConstants {{
    { 0.0002, 0.3, 0,  0 },
    { 0.0002, 0.8, 0,  0 },
    { 0.0004, 2.0, 0,  0 },
    { 0.0008, 5.0, 0,  0 },
    { 0.0004, 2.0, 10, 0 },
    { 0.0002, 0.3, 10, 25 },
}};

// Gain-reduction curve seen from the *output* level, as in a feedback design.
struct GainCurve
{
    double threshold = -20, slope = 1, knee = 20;

    void set (double thresholdDb, double ratio)
    {
        threshold = thresholdDb;
        slope = std::pow (19.0, ratio);         // feedback slope = ratio - 1
        knee  = 18.0 - 15.0 * ratio;
    }

    // Returns gain reduction (dB) and its derivative with respect to output level.
    std::pair<double, double> operator() (double outDb) const
    {
        const double x = outDb - threshold;
        double over, d;
        if (x <= -knee * 0.5)      return { 0.0, 0.0 };
        if (x >= knee * 0.5)       { over = x; d = 1.0; }
        else                       { const double t = x + knee * 0.5; over = t * t / (2.0 * knee); d = t / knee; }
        // Vari-mu: the harder it is hit, the higher the ratio climbs.
        return { slope * over * (1.0 + over / 24.0), slope * d * (1.0 + over / 12.0) };
    }
};

class GainCell
{
public:
    static constexpr double maxReduction = 40.0;
    void reset() { fast = slow = slowest = 0; }
    double reduction() const { return std::max ({ fast, slow, slowest }); }

    void set (const TimeConstant& tc, double fs)
    {
        attack = onePole (tc.attack, fs);
        release = onePole (tc.release, fs);
        hasSlow = tc.slowRelease > 0;       hasSlowest = tc.slowestRelease > 0;
        // Charge slower than the fast stage releases, so one hit alone can't fill it.
        slowUp = onePole (2.0 * tc.release, fs);        slowestUp = onePole (6.0, fs);
        slowDown = hasSlow ? onePole (tc.slowRelease, fs) : 0;
        slowestDown = hasSlowest ? onePole (tc.slowestRelease, fs) : 0;
        if (! hasSlow) slow = 0;
        if (! hasSlowest) slowest = 0;
    }

    void update (double detectedPeak, const GainCurve& curve)
    {
        const auto [target, d] = curve (gainToDb (detectedPeak));
        // Dividing by the loop slope keeps the closed loop at the stated attack
        // time and unconditionally stable, whatever the ratio.
        if (target > fast) fast = std::min (maxReduction, fast + attack * (target - fast) / (1.0 + d));
        else               fast += release * (target - fast);

        if (hasSlow)    slow    += (0.9 * fast > slow    ? slowUp    : slowDown)    * (0.9 * fast - slow);
        if (hasSlowest) slowest += (0.8 * fast > slowest ? slowestUp : slowestDown) * (0.8 * fast - slowest);
    }

private:
    double fast = 0, slow = 0, slowest = 0;
    double attack = 0, release = 0, slowUp = 0, slowDown = 0, slowestUp = 0, slowestDown = 0;
    bool hasSlow = false, hasSlowest = false;
};

// 12 dB/oct high-pass (TPT state-variable, Butterworth).
struct HighPass
{
    double g = 0, a1 = 0, s1 = 0, s2 = 0;
    static constexpr double k = 1.4142135623730951;
    void set (double hz, double fs) { g = std::tan (pi * hz / fs); a1 = 1.0 / (1.0 + g * (g + k)); }
    void reset() { s1 = s2 = 0; }
    double operator() (double x)
    {
        const double hp = (x - (g + k) * s1 - s2) * a1;
        const double bp = g * hp + s1;  s1 = g * hp + bp;
        const double lp = g * bp + s2;  s2 = g * bp + lp;
        return hp;
    }
};

struct DcBlock
{
    double c = 0, s = 0;
    void set (double fs) { c = onePole (1.0 / (2.0 * pi * 5.0), fs); }
    double operator() (double x) { s += c * (x - s); return x - s; }
};

// Gentle always-on tube colour: unity gain for small signals, mostly 2nd harmonic.
inline double tubeStage (double x)
{
    constexpr double drive = 0.35, bias = 0.25;
    static const double t = std::tanh (bias), norm = 1.0 / (drive * (1.0 - t * t));
    return (std::tanh (drive * x + bias) - t) * norm;
}

// Triode-style asymmetric stage into a symmetric push-pull clipper.
inline double distort (double x, double drive)
{
    constexpr double bias = 0.35;
    static const double t = std::tanh (bias);
    const double a = std::tanh (drive * x + bias) - t;
    return std::tanh ((1.0 + 0.15 * drive) * a);
}

class Engine
{
public:
    void prepare (double sampleRate)
    {
        fs = sampleRate;
        smooth = onePole (0.01, fs);
        for (auto& c : ch) { c = {}; c.mainDc.set (fs); c.distDc.set (fs); }
        meter = { 0.0, 0.0 };
        apply (settings);
        g = goal;
    }

    void apply (const Settings& s)
    {
        settings = s;
        curve.set (s.thresholdDb, s.ratio);
        for (auto& c : ch)
        {
            c.cell.set (timeConstants[(size_t) std::clamp (s.timeConstant, 0, 5)], fs);
            c.sidechain.set (s.sidechainHz, fs);
        }
        toneCoeff = 1.0 - std::exp (-2.0 * pi * s.toneHz / fs);

        const double drive = dbToGain (32.0 * s.distortion);
        // Hold a -9 dBFS peak at the same level, so the knob changes colour, not volume.
        constexpr double ref = 0.355;
        const double level = 0.5 * (distort (ref, drive) - distort (-ref, drive));
        goal = { dbToGain (s.inputDb), drive, ref / level, levelGain (s.distLevelDb),
                 levelGain (s.mainLevelDb), s.mix, dbToGain (s.outputDb) };
    }

    // In place. `right` may be null for mono.
    void process (float* left, float* right, int n)
    {
        const int channels = right != nullptr ? 2 : 1;
        const bool ms = channels == 2 && settings.stereo == StereoMode::midSide;
        const bool linked = channels == 2 && settings.stereo == StereoMode::linked;
        std::array<double, 2> peakReduction {};

        for (int i = 0; i < n; ++i)
        {
            for (size_t p = 0; p < g.size(); ++p) g[p] += smooth * (goal[p] - g[p]);
            const auto [in, drive, makeup, distLevel, mainLevel, mix, out] = g;

            std::array<double, 2> dry { left[i], right != nullptr ? right[i] : 0.0 };
            std::array<double, 2> x { dry[0] * in, dry[1] * in };
            if (ms) x = { 0.5 * (x[0] + x[1]), 0.5 * (x[0] - x[1]) };

            std::array<double, 2> peak {};
            for (int c = 0; c < channels; ++c)
            {
                auto& s = ch[(size_t) c];
                const double r = s.cell.reduction();
                peakReduction[(size_t) c] = std::max (peakReduction[(size_t) c], r);
                x[(size_t) c] *= dbToGain (-r);
                peak[(size_t) c] = std::abs (s.sidechain (x[(size_t) c]));
            }
            if (linked) peak[0] = peak[1] = std::max (peak[0], peak[1]);
            for (int c = 0; c < channels; ++c) ch[(size_t) c].cell.update (peak[(size_t) c], curve);

            if (ms) x = { x[0] + x[1], x[0] - x[1] };

            for (int c = 0; c < channels; ++c)
            {
                auto& s = ch[(size_t) c];
                const double main = s.mainDc (tubeStage (x[(size_t) c]));
                const double raw = s.distDc (distort (x[(size_t) c], drive)) * makeup;
                s.tone += toneCoeff * (raw - s.tone);
                const double wet = main * mainLevel + s.tone * distLevel;
                const double y = (dry[(size_t) c] + mix * (wet - dry[(size_t) c])) * out;
                (c == 0 ? left : right)[i] = (float) y;
            }
        }
        if (linked || channels == 1) peakReduction[1] = peakReduction[0];
        meter = peakReduction;
    }

    std::array<double, 2> gainReductionDb() const { return meter; }

private:
    struct Channel { GainCell cell; HighPass sidechain; DcBlock mainDc, distDc; double tone = 0; };
    std::array<Channel, 2> ch;
    GainCurve curve;
    Settings settings;
    std::array<double, 7> g {}, goal {};
    std::array<double, 2> meter {};
    double fs = 48000, smooth = 0, toneCoeff = 1;
};
} // namespace dustcomp
