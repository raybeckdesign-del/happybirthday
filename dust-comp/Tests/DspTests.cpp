// Measures the DSP against its stated behaviour. Exit code = number of failures.
#include "../Source/Dsp.h"
#include <cstdio>
#include <vector>
using namespace dustcomp;

static int failures = 0;
static void check (bool ok, const char* what, double value)
{
    std::printf ("%s  %-58s %.4g\n", ok ? "ok  " : "FAIL", what, value);
    if (! ok) ++failures;
}
constexpr double fs = 192000;

static std::vector<float> sine (double hz, double db, double seconds)
{
    std::vector<float> v ((size_t) (fs * seconds));
    for (size_t i = 0; i < v.size(); ++i) v[i] = (float) (dbToGain (db) * std::sin (2 * pi * hz * (double) i / fs));
    return v;
}
static double tone (const std::vector<float>& v, double hz) // amplitude over the last 0.1 s
{
    const size_t n = (size_t) (fs * 0.1), start = v.size() - n; double a = 0, b = 0;
    for (size_t i = 0; i < n; ++i) { const double p = 2 * pi * hz * (double) i / fs; a += v[start + i] * std::cos (p); b += v[start + i] * std::sin (p); }
    return 2.0 * std::sqrt (a * a + b * b) / (double) n;
}
static double thd (const std::vector<float>& v, double hz)
{
    double s = 0; for (int h = 2; h <= 10; ++h) s += std::pow (tone (v, hz * h), 2);
    return 100.0 * std::sqrt (s) / tone (v, hz);
}
static Settings clean() { Settings s; s.thresholdDb = 0; s.distLevelDb = -60; return s; }
static std::vector<float> run (const Settings& s, std::vector<float> v)
{
    Engine e; e.apply (s); e.prepare (fs); e.process (v.data(), nullptr, (int) v.size()); return v;
}
static double steadyReduction (const Settings& s, double db)
{
    auto v = sine (1000, db, 1.0); Engine e; e.apply (s); e.prepare (fs);
    e.process (v.data(), nullptr, (int) v.size() - 2000); e.process (v.data() + v.size() - 2000, nullptr, 2000);
    return e.gainReductionDb()[0];
}

int main()
{
    { // Mix at 0 is an exact bypass
        auto s = Settings(); s.mix = 0; auto in = sine (1000, -6, 0.2), out = run (s, in); double d = 0;
        for (size_t i = 0; i < in.size(); ++i) d = std::max (d, (double) std::abs (in[i] - out[i]));
        check (d < 1e-6, "mix 0%: largest difference from input", d);
    }
    { // Clean settings: unity gain and low harmonic content
        auto out = run (clean(), sine (1000, -30, 0.5));
        check (std::abs (gainToDb (tone (out, 1000)) + 30) < 0.1, "below threshold: gain error (dB)", gainToDb (tone (out, 1000)) + 30);
    }
    { // More input -> more reduction; ratio stays in the advertised range
        for (double r : { 0.0, 1.0 })
        {
            Settings s = clean(); s.thresholdDb = -30; s.ratio = r;
            double last = -1; bool rising = true;
            for (double db = -50; db <= 0; db += 5) { const double x = steadyReduction (s, db); rising &= x >= last - 0.01; last = x; }
            check (rising, r == 0 ? "soft: reduction rises with level, max dB" : "hard: reduction rises with level, max dB", last);
            const double ratio = 6.0 / (6.0 - (steadyReduction (s, -12) - steadyReduction (s, -18)));
            check (r == 0 ? (ratio > 1.8 && ratio < 6) : ratio > 12, r == 0 ? "soft: ratio" : "hard: ratio", ratio);
        }
    }
    { // Attack and release at every switch position, driven straight at the gain cell
        GainCurve c; c.set (-30, 0.5);
        for (size_t i = 0; i < timeConstants.size(); ++i)
        {
            const auto& tc = timeConstants[i]; GainCell cell; cell.set (tc, fs);
            double settled = 0; { GainCell x; x.set (timeConstants[0], fs); for (int n = 0; n < 40000; ++n) x.update (dbToGain (-10 - x.reduction()), c); settled = x.reduction(); }
            int n = 0; while (cell.reduction() < 0.632 * settled && n < 100000) { cell.update (dbToGain (-10 - cell.reduction()), c); ++n; }
            char name[80]; std::snprintf (name, sizeof name, "position %d: attack ms (nominal %.1f)", (int) i + 1, tc.attack * 1000);
            const double ms = 1000.0 * n / fs; check (ms > 0.5 * tc.attack * 1000 && ms < 2.0 * tc.attack * 1000, name, ms);
            for (int k = 0; k < 4000; ++k) cell.update (dbToGain (-10 - cell.reduction()), c);
            const double start = cell.reduction(); n = 0;
            while (cell.reduction() > start * 0.368 && n < 20 * fs) { cell.update (0, c); ++n; }
            std::snprintf (name, sizeof name, "position %d: release after a short peak s (nominal %.1f)", (int) i + 1, tc.release);
            check (std::abs (n / fs - tc.release) < 0.15 * tc.release, name, n / fs);
        }
        GainCell cell; cell.set (timeConstants[5], fs);
        for (int k = 0; k < 10 * fs; ++k) cell.update (dbToGain (-10 - cell.reduction()), c);
        const double start = cell.reduction(); int n = 0;
        while (cell.reduction() > start * 0.368 && n < 40 * fs) { cell.update (0, c); ++n; }
        check (n / fs > 6, "position 6: release after 10 s of sustained level (s)", n / fs);
    }
    { // Sidechain filter lets lows through uncompressed
        auto s = clean(); s.thresholdDb = -30; auto v = sine (40, -10, 1); Engine a, b;
        a.apply (s); a.prepare (fs); auto x = v; a.process (x.data(), nullptr, (int) x.size());
        s.sidechainHz = 200; b.apply (s); b.prepare (fs); x = v; b.process (x.data(), nullptr, (int) x.size());
        check (a.gainReductionDb()[0] > b.gainReductionDb()[0] + 6, "sidechain HPF: 40 Hz reduction saved (dB)", a.gainReductionDb()[0] - b.gainReductionDb()[0]);
    }
    { // Distortion: harmonics climb with the knob while peak level stays put
        double last = 0, lo = 99, hi = -99; bool rising = true;
        for (double d : { 0.0, 0.25, 0.5, 0.75, 1.0 })
        {
            auto s = clean(); s.mainLevelDb = -60; s.distLevelDb = 0; s.distortion = d; s.toneHz = 16000;
            auto out = run (s, sine (1000, -9, 0.5)); const double t = thd (out, 1000); rising &= t > last; last = t;
            const double l = gainToDb (tone (out, 1000)); lo = std::min (lo, l); hi = std::max (hi, l);
            std::printf ("      distortion %3.0f%%: THD %.1f%%, level %.1f dB\n", d * 100, t, l);
        }
        check (rising && last > 25, "distortion: THD at maximum (%)", last);
        check (hi - lo < 4, "distortion: level change across the knob (dB)", hi - lo);
    }
    { // Blend: the two level controls are independent and add in phase
        auto s = clean(); s.mainLevelDb = -60; auto off = run (s, sine (1000, -9, 0.3));
        check (tone (off, 1000) < 1e-9, "both levels down: silence", tone (off, 1000));
        s.distLevelDb = 0; const double d = tone (run (s, sine (1000, -9, 0.3)), 1000);
        s.mainLevelDb = 0; const double both = tone (run (s, sine (1000, -9, 0.3)), 1000);
        s.distLevelDb = -60; const double m = tone (run (s, sine (1000, -9, 0.3)), 1000);
        check (both > 0.97 * (m + d), "blend: sum / (main + distortion)", both / (m + d));
    }
    { // Mid/side: a centred signal leaves the side channel alone; linked keeps balance
        Settings s = clean(); s.thresholdDb = -30; s.stereo = StereoMode::midSide; auto l = sine (1000, -6, .3), r = l;
        Engine e; e.apply (s); e.prepare (fs); e.process (l.data(), r.data(), (int) l.size());
        check (e.gainReductionDb()[0] > 5 && e.gainReductionDb()[1] < 0.01, "mid/side: side reduction on mono input (dB)", e.gainReductionDb()[1]);
        s.stereo = StereoMode::linked; l = sine (1000, -6, .3); r = sine (1000, -26, .3);
        Engine f; f.apply (s); f.prepare (fs); f.process (l.data(), r.data(), (int) l.size());
        const double diff = gainToDb (tone (l, 1000) / tone (r, 1000));
        check (std::abs (diff - 20) < 0.5, "linked: 20 dB left/right offset is kept (dB)", diff);
    }
    { // Stability: extreme settings, noise far above full scale
        bool ok = true; double worst = 0; unsigned seed = 1;
        for (int tc = 0; tc < 6; ++tc) for (double r : { 0.0, 1.0 })
        {
            Settings s; s.timeConstant = tc; s.ratio = r; s.thresholdDb = -40; s.inputDb = 24; s.distortion = 1; s.distLevelDb = 12; s.mainLevelDb = 12;
            Engine e; e.apply (s); e.prepare (fs); std::vector<float> a (50000), b (50000);
            for (size_t i = 0; i < a.size(); ++i) { seed = seed * 1664525u + 1013904223u; a[i] = (float) (int) seed / 5e8f; b[i] = i % 7000 < 200 ? 8.f : 0.f; }
            e.process (a.data(), b.data(), (int) a.size());
            for (size_t i = 0; i < a.size(); ++i) { ok &= std::isfinite (a[i]) && std::isfinite (b[i]); worst = std::max (worst, (double) std::abs (a[i])); }
        }
        check (ok && worst < 100, "abuse test: finite, largest sample", worst);
    }
    std::printf ("\n%d failure(s)\n", failures);
    return failures;
}
