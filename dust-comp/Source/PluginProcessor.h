#pragma once
#include <juce_audio_utils/juce_audio_utils.h>
#include <juce_dsp/juce_dsp.h>
#include "Dsp.h"

class DustCompProcessor final : public juce::AudioProcessor
{
public:
    DustCompProcessor();

    void prepareToPlay (double, int) override;
    void releaseResources() override {}
    void reset() override;
    bool isBusesLayoutSupported (const BusesLayout&) const override;
    void processBlock (juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    void processBlockBypassed (juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    using AudioProcessor::processBlock;
    using AudioProcessor::processBlockBypassed;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }

    const juce::String getName() const override { return "DUST COMP"; }
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return 0; }

    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram (int) override {}
    const juce::String getProgramName (int) override { return "Default"; }
    void changeProgramName (int, const juce::String&) override {}

    void getStateInformation (juce::MemoryBlock&) override;
    void setStateInformation (const void*, int) override;

    static juce::StringArray presetNames();
    void loadPreset (int index);

    juce::AudioProcessorValueTreeState params;
    std::array<std::atomic<float>, 2> gainReduction {};
    std::atomic<float> outputPeak { 0 };   // reset by the editor when it reads it

private:
    static juce::AudioProcessorValueTreeState::ParameterLayout createLayout();
    dustcomp::Settings readSettings (bool bypassed) const;
    void run (juce::AudioBuffer<float>&, bool bypassed);
    float value (const char* id) const { return params.getRawParameterValue (id)->load(); }

    dustcomp::Engine engine;
    std::unique_ptr<juce::dsp::Oversampling<float>> oversampling;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (DustCompProcessor)
};
