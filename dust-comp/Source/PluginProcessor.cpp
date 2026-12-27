#include "PluginProcessor.h"
#include "PluginEditor.h"

namespace
{
constexpr int oversamplingStages = 2; // 4x

struct Preset
{
    const char* name;
    std::vector<std::pair<const char*, float>> values; // anything not listed goes to its default
};

const std::vector<Preset>& presets()
{
    static const std::vector<Preset> list {
        { "Default", {} },
        { "Drum bus glue",   { { "threshold", -12 }, { "ratio", 10 }, { "time", 1 }, { "schpf", 90 }, { "distortion", 20 }, { "distlevel", -18 }, { "output", 3 } } },
        { "Colour and punch",{ { "threshold", -15 }, { "ratio", 30 }, { "time", 0 }, { "schpf", 110 }, { "distortion", 45 }, { "tone", 6500 }, { "distlevel", -8 }, { "output", 3 } } },
        { "Smashed room",    { { "threshold", -26 }, { "ratio", 45 }, { "time", 0 }, { "schpf", 40 }, { "distortion", 60 }, { "tone", 5000 }, { "distlevel", -3 }, { "output", 5 } } },
        { "Parallel dirt",   { { "threshold", -24 }, { "ratio", 35 }, { "time", 0 }, { "distortion", 80 }, { "tone", 4000 }, { "distlevel", 2 }, { "mainlevel", -60 }, { "mix", 35 } } },
        { "Compressor only", { { "threshold", -15 }, { "ratio", 30 }, { "time", 0 }, { "distlevel", -60 }, { "output", 4 } } },
    };
    return list;
}
}

juce::AudioProcessorValueTreeState::ParameterLayout DustCompProcessor::createLayout()
{
    using Range = juce::NormalisableRange<float>;
    juce::AudioProcessorValueTreeState::ParameterLayout layout;

    auto add = [&] (const char* id, const char* name, Range range, float def,
                    std::function<juce::String (float, int)> toText, std::function<float (const juce::String&)> fromText = {})
    {
        layout.add (std::make_unique<juce::AudioParameterFloat> (juce::ParameterID { id, 1 }, name, range, def,
            juce::AudioParameterFloatAttributes().withStringFromValueFunction (std::move (toText))
                                                 .withValueFromStringFunction (std::move (fromText))));
    };
    auto choice = [&] (const char* id, const char* name, juce::StringArray items, int def)
    {
        layout.add (std::make_unique<juce::AudioParameterChoice> (juce::ParameterID { id, 1 }, name, items, def));
    };

    auto number  = [] (const juce::String& s) { return s.getFloatValue(); };
    auto db      = [] (float v, int) { return (v > 0 ? "+" : "") + juce::String (v, 1) + " dB"; };
    auto level   = [] (float v, int) { return v <= -59.9f ? juce::String ("Off") : (v > 0 ? "+" : "") + juce::String (v, 1) + " dB"; };
    auto unlevel = [] (const juce::String& s) { return s.trim().equalsIgnoreCase ("off") ? -60.0f : s.getFloatValue(); };
    auto percent = [] (float v, int) { return juce::String (juce::roundToInt (v)) + " %"; };
    auto hz      = [] (float v, int) { return v >= 1000 ? juce::String (v / 1000, 2) + " kHz" : juce::String (juce::roundToInt (v)) + " Hz"; };
    auto unhz    = [] (const juce::String& s) { return s.getFloatValue() * (s.containsIgnoreCase ("k") ? 1000.0f : 1.0f); };

    auto skewed = [] (float lo, float hi, float centre, float step) { Range r (lo, hi, step); r.setSkewForCentre (centre); return r; };
    const auto levels = skewed (-60, 12, -12, 0.1f);

    // Threshold runs backwards so that clockwise means more compression, like the hardware.
    const Range threshold (-40, 0,
        [] (float lo, float hi, float n) { return hi - n * (hi - lo); },
        [] (float lo, float hi, float v) { return (hi - v) / (hi - lo); },
        [] (float lo, float hi, float v) { return juce::jlimit (lo, hi, std::round (v * 10.0f) / 10.0f); });

    add ("input",      "Input",            Range (-20, 20, 0.1f), 0,   db, number);
    add ("threshold",  "Threshold",        threshold,             -15, db, number);
    choice ("time",    "Time Constant",    { "1", "2", "3", "4", "5", "6" }, 0);
    add ("ratio",      "DC Threshold",     Range (0, 100, 0.1f),  30,  percent, number);
    add ("schpf",      "Sidechain HPF",    skewed (20, 300, 90, 1), 80, hz, unhz);
    choice ("stereo",  "Stereo Mode",      { "Linked", "Left / Right", "Lat / Vert" }, 0);
    add ("distortion", "Distortion",       Range (0, 100, 0.1f),  35,  percent, number);
    add ("tone",       "Distortion Tone",  skewed (1000, 16000, 5000, 1), 8000, hz, unhz);
    add ("distlevel",  "Distortion Level", levels,                -9,  level, unlevel);
    add ("mainlevel",  "Main Level",       levels,                0,   level, unlevel);
    add ("mix",        "Mix",              Range (0, 100, 0.1f),  100, percent, number);
    add ("output",     "Output",           Range (-20, 20, 0.1f), 0,   db, number);
    return layout;
}

DustCompProcessor::DustCompProcessor()
    : AudioProcessor (BusesProperties().withInput ("Input", juce::AudioChannelSet::stereo())
                                       .withOutput ("Output", juce::AudioChannelSet::stereo())),
      params (*this, nullptr, "DustComp", createLayout())
{
}

bool DustCompProcessor::isBusesLayoutSupported (const BusesLayout& layout) const
{
    const auto out = layout.getMainOutputChannelSet();
    return out == layout.getMainInputChannelSet()
        && (out == juce::AudioChannelSet::mono() || out == juce::AudioChannelSet::stereo());
}

void DustCompProcessor::prepareToPlay (double sampleRate, int maxBlock)
{
    // Linear-phase, so Mix and the main/distortion blend stay phase-coherent.
    oversampling = std::make_unique<juce::dsp::Oversampling<float>> ((size_t) juce::jmax (1, getTotalNumOutputChannels()),
        oversamplingStages, juce::dsp::Oversampling<float>::filterHalfBandFIREquiripple, true, true);
    oversampling->initProcessing ((size_t) juce::jmax (1, maxBlock));
    setLatencySamples (juce::roundToInt (oversampling->getLatencyInSamples()));

    engine.apply (readSettings (false));
    engine.prepare (sampleRate * (1 << oversamplingStages));
}

void DustCompProcessor::reset()
{
    if (oversampling != nullptr)
    {
        oversampling->reset();
        engine.prepare (getSampleRate() * (1 << oversamplingStages));
    }
}

dustcomp::Settings DustCompProcessor::readSettings (bool bypassed) const
{
    dustcomp::Settings s;
    s.inputDb      = value ("input");
    s.thresholdDb  = value ("threshold");
    s.timeConstant = juce::roundToInt (value ("time"));
    s.ratio        = value ("ratio") * 0.01;
    s.sidechainHz  = value ("schpf");
    s.stereo       = (dustcomp::StereoMode) juce::roundToInt (value ("stereo"));
    s.distortion   = value ("distortion") * 0.01;
    s.toneHz       = value ("tone");
    s.distLevelDb  = value ("distlevel");
    s.mainLevelDb  = value ("mainlevel");
    s.mix          = bypassed ? 0.0 : value ("mix") * 0.01;
    s.outputDb     = bypassed ? 0.0 : value ("output");
    return s;
}

void DustCompProcessor::run (juce::AudioBuffer<float>& buffer, bool bypassed)
{
    juce::ScopedNoDenormals noDenormals;
    if (oversampling == nullptr || buffer.getNumSamples() == 0) return;

    engine.apply (readSettings (bypassed));
    juce::dsp::AudioBlock<float> block (buffer);
    auto up = oversampling->processSamplesUp (block);
    engine.process (up.getChannelPointer (0), up.getNumChannels() > 1 ? up.getChannelPointer (1) : nullptr, (int) up.getNumSamples());
    oversampling->processSamplesDown (block);

    const auto reduction = engine.gainReductionDb();
    for (size_t c = 0; c < 2; ++c) gainReduction[c] = bypassed ? 0.0f : (float) reduction[c];
    outputPeak = juce::jmax (outputPeak.load(), buffer.getMagnitude (0, buffer.getNumSamples()));
}

void DustCompProcessor::processBlock (juce::AudioBuffer<float>& buffer, juce::MidiBuffer&)         { run (buffer, false); }
void DustCompProcessor::processBlockBypassed (juce::AudioBuffer<float>& buffer, juce::MidiBuffer&) { run (buffer, true); }

juce::StringArray DustCompProcessor::presetNames()
{
    juce::StringArray names;
    for (auto& p : presets()) names.add (p.name);
    return names;
}

void DustCompProcessor::loadPreset (int index)
{
    if (! juce::isPositiveAndBelow (index, (int) presets().size())) return;
    const auto& preset = presets()[(size_t) index];

    for (auto* p : getParameters())
    {
        auto* param = dynamic_cast<juce::RangedAudioParameter*> (p);
        if (param == nullptr) continue;
        float target = param->getDefaultValue();
        for (auto& [id, v] : preset.values)
            if (param->paramID == id) target = param->convertTo0to1 (v);
        param->beginChangeGesture();
        param->setValueNotifyingHost (target);
        param->endChangeGesture();
    }
}

void DustCompProcessor::getStateInformation (juce::MemoryBlock& data)
{
    if (auto xml = params.copyState().createXml()) copyXmlToBinary (*xml, data);
}

void DustCompProcessor::setStateInformation (const void* data, int size)
{
    if (auto xml = getXmlFromBinary (data, size))
        if (xml->hasTagName (params.state.getType()))
            params.replaceState (juce::ValueTree::fromXml (*xml));
}

juce::AudioProcessorEditor* DustCompProcessor::createEditor() { return new DustCompEditor (*this); }
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter()     { return new DustCompProcessor(); }
