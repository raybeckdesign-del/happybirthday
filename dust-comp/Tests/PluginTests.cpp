// Exercises the real plugin class. Pass a path to also render the panel to a PNG.
#include "../Source/PluginProcessor.h"
#include <chrono>
#include <iostream>

static int failures = 0;
static void check (bool ok, const juce::String& what)
{
    std::cout << (ok ? "ok    " : "FAIL  ") << what << std::endl;
    if (! ok) ++failures;
}
static void set (DustCompProcessor& p, const char* id, float v)
{
    auto* x = p.params.getParameter (id); x->setValueNotifyingHost (x->convertTo0to1 (v));
}
static void drums (juce::AudioBuffer<float>& b, double fs) // synthetic kick + snare loop
{
    juce::Random rnd (1);
    for (int i = 0; i < b.getNumSamples(); ++i)
    {
        const double t = std::fmod (i / fs, 1.0), s = std::fmod (i / fs + 0.5, 1.0);
        const float v = (float) (0.7 * std::exp (-t * 9) * std::sin (2 * juce::MathConstants<double>::pi * (50 * t - 3 * std::exp (-t * 30)))
                               + 0.4 * std::exp (-s * 14) * (rnd.nextFloat() * 2 - 1));
        for (int c = 0; c < b.getNumChannels(); ++c) b.setSample (c, i, v);
    }
}
static void process (DustCompProcessor& p, juce::AudioBuffer<float>& b, int block, bool bypass = false)
{
    juce::MidiBuffer midi;
    for (int i = 0; i < b.getNumSamples(); i += block)
    {
        juce::AudioBuffer<float> part (b.getArrayOfWritePointers(), b.getNumChannels(), i, juce::jmin (block, b.getNumSamples() - i));
        if (bypass) p.processBlockBypassed (part, midi); else p.processBlock (part, midi);
    }
}

int main (int argc, char** argv)
{
    juce::ScopedJuceInitialiser_GUI gui;
    DustCompProcessor p;

    for (double fs : { 44100.0, 48000.0, 96000.0 })
    {
        p.setPlayConfigDetails (2, 2, fs, 512); p.prepareToPlay (fs, 512);
        juce::AudioBuffer<float> in (2, (int) fs); drums (in, fs);

        // Bypass must equal the input delayed by exactly the latency reported to the host.
        // Compare on a mid-band tone: the oversampling filters roll off near Nyquist.
        juce::AudioBuffer<float> toneIn (2, (int) fs);
        for (int i = 0; i < toneIn.getNumSamples(); ++i) for (int c = 0; c < 2; ++c) toneIn.setSample (c, i, 0.5f * std::sin (0.1f * (float) i));
        auto out = toneIn; process (p, out, 512, true);
        // engine state may hold a mix ramp at the start; skip it
        float worst = 0; const int lat = p.getLatencySamples();
        for (int i = (int) (fs / 2); i < out.getNumSamples(); ++i) worst = juce::jmax (worst, std::abs (out.getSample (0, i) - toneIn.getSample (0, i - lat)));
        check (worst < 0.003f, "bypass matches input at " + juce::String (fs) + " Hz, latency " + juce::String (lat) + " samples, error " + juce::String (worst, 5));

        p.reset(); out = in;
        const auto t0 = std::chrono::steady_clock::now(); process (p, out, 512);
        const double cpu = std::chrono::duration<double> (std::chrono::steady_clock::now() - t0).count() * 100;
        check (cpu < 25, "stereo CPU at " + juce::String (fs) + " Hz: " + juce::String (cpu, 1) + " % of one core");
        check (out.getMagnitude (0, out.getNumSamples()) > 0.05f && out.getMagnitude (0, out.getNumSamples()) < 4, "drum loop peak " + juce::String (out.getMagnitude (0, out.getNumSamples()), 2));
    }

    p.setPlayConfigDetails (2, 2, 48000, 512); p.prepareToPlay (48000, 512);
    juce::AudioBuffer<float> loop (2, 96000); drums (loop, 48000);
    const auto names = DustCompProcessor::presetNames();
    for (int i = 0; i < names.size(); ++i)
    {
        p.loadPreset (i); p.reset(); auto out = loop; float gr = 0;
        juce::MidiBuffer m;
        for (int s = 0; s + 512 <= out.getNumSamples(); s += 512) { juce::AudioBuffer<float> b (out.getArrayOfWritePointers(), 2, s, 512); p.processBlock (b, m); gr = juce::jmax (gr, p.gainReduction[0].load()); }
        check (gr > 2 && gr < 30 && out.getMagnitude (0, 96000) < 2, "preset " + names[i] + ": max reduction " + juce::String (gr, 1) + " dB, peak " + juce::String (juce::Decibels::gainToDecibels (out.getMagnitude (0, 96000)), 1)
               + " dB, RMS " + juce::String (juce::Decibels::gainToDecibels (out.getRMSLevel (0, 0, 96000)), 1) + " dB (in " + juce::String (juce::Decibels::gainToDecibels (loop.getRMSLevel (0, 0, 96000)), 1) + ")");
    }

    { // Save and restore a session
        p.loadPreset (3); set (p, "threshold", -13.5f); set (p, "time", 4);
        juce::MemoryBlock state; p.getStateInformation (state);
        DustCompProcessor q; q.setStateInformation (state.getData(), (int) state.getSize()); bool same = true;
        for (int i = 0; i < p.getParameters().size(); ++i) same &= std::abs (p.getParameters()[i]->getValue() - q.getParameters()[i]->getValue()) < 1e-4f;
        check (same, "session save / restore keeps every control");
    }
    { // Typed values
        auto* t = p.params.getParameter ("tone"); check (std::abs (t->convertFrom0to1 (t->getValueForText ("5 kHz")) - 5000) < 2, "typing '5 kHz' sets 5000 Hz");
        auto* h = p.params.getParameter ("threshold"); check (h->convertTo0to1 (-30) > h->convertTo0to1 (-10), "threshold: clockwise compresses more");
        auto* l = p.params.getParameter ("distlevel"); check (l->getCurrentValueAsText().isNotEmpty() && l->getValueForText ("Off") < 1e-6f, "typing 'Off' mutes distortion level");
    }

    if (argc > 1)
    {
        p.loadPreset (2); p.reset(); auto out = loop; juce::AudioBuffer<float> hit (out.getArrayOfWritePointers(), 2, 0, 1536); process (p, hit, 512);
        std::unique_ptr<juce::AudioProcessorEditor> ed (p.createEditor());
        ed->setVisible (true);
        for (int i = 0; i < 20; ++i) juce::MessageManager::getInstance()->runDispatchLoopUntil (40);
        juce::File file (juce::File::getCurrentWorkingDirectory().getChildFile (argv[1])); file.deleteFile();
        juce::FileOutputStream stream (file);
        check (juce::PNGImageFormat().writeImageToStream (ed->createComponentSnapshot (ed->getLocalBounds(), true, 2.0f), stream), "panel rendered");
    }
    std::cout << "\n" << failures << " failure(s)" << std::endl;
    return failures;
}
