#pragma once
#include "PluginProcessor.h"

class PanelLook final : public juce::LookAndFeel_V4
{
public:
    PanelLook();
    void drawRotarySlider (juce::Graphics&, int, int, int, int, float, float, float, juce::Slider&) override;
    juce::Font getLabelFont (juce::Label&) override;
};

// Moving-coil style gain-reduction meter: rests at 0 on the right, swings left.
class ReductionMeter final : public juce::Component
{
public:
    void paint (juce::Graphics&) override;
    void push (float left, float right);
    void setDual (bool);

private:
    std::array<float, 2> needle {};
    bool dual = false;
};

class Knob final : public juce::Component
{
public:
    Knob (DustCompProcessor&, const char* id, juce::String caption);
    void paint (juce::Graphics&) override;
    void resized() override;

private:
    juce::Slider slider;
    juce::String caption;
    juce::AudioProcessorValueTreeState::SliderAttachment attachment;
};

class Panel final : public juce::Component, private juce::Timer
{
public:
    static constexpr int width = 960, height = 460;
    explicit Panel (DustCompProcessor&);
    ~Panel() override;
    void paint (juce::Graphics&) override;
    void resized() override;

private:
    void timerCallback() override;

    DustCompProcessor& processor;
    PanelLook look;
    ReductionMeter meter;
    juce::ComboBox preset, stereo;
    std::unique_ptr<juce::AudioProcessorValueTreeState::ComboBoxAttachment> stereoAttachment;
    Knob input, threshold, time, ratio, sidechain, distortion, tone, distLevel, mainLevel, mix, output;
    float peakDb = -100;
    juce::Rectangle<int> peakArea { 838, 24, 98, 26 };
};

class DustCompEditor final : public juce::AudioProcessorEditor
{
public:
    explicit DustCompEditor (DustCompProcessor&);
    void resized() override;

private:
    Panel panel;
    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (DustCompEditor)
};
