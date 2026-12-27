#include "PluginEditor.h"

namespace
{
const juce::Colour metal { 0xff4d565c }, metalDark { 0xff353c41 }, ink { 0xffece7d8 },
                   dim { 0xffb4b8b3 }, rust { 0xffd9683a }, dial { 0xfff1e6c4 }, black { 0xff17191b };

juce::Font font (float size, bool bold = false)
{
    return juce::Font (juce::FontOptions (size, bold ? juce::Font::bold : juce::Font::plain));
}
constexpr float sweep = 2.4f; // radians either side of 12 o'clock
}

//==============================================================================
PanelLook::PanelLook()
{
    setColour (juce::Slider::textBoxTextColourId, ink);
    setColour (juce::Slider::textBoxOutlineColourId, juce::Colours::transparentBlack);
    setColour (juce::Slider::textBoxHighlightColourId, rust);
    setColour (juce::Label::textWhenEditingColourId, ink);
    setColour (juce::TextEditor::backgroundColourId, black);
    setColour (juce::ComboBox::backgroundColourId, black);
    setColour (juce::ComboBox::textColourId, ink);
    setColour (juce::ComboBox::outlineColourId, metalDark);
    setColour (juce::ComboBox::arrowColourId, dim);
    setColour (juce::PopupMenu::backgroundColourId, black);
    setColour (juce::PopupMenu::textColourId, ink);
    setColour (juce::PopupMenu::highlightedBackgroundColourId, rust);
}

juce::Font PanelLook::getLabelFont (juce::Label&) { return font (14.0f); }

void PanelLook::drawRotarySlider (juce::Graphics& g, int x, int y, int w, int h, float pos, float start, float end, juce::Slider& s)
{
    const auto area = juce::Rectangle<int> (x, y, w, h).toFloat();
    const auto c = area.getCentre();
    const float r = juce::jmin (area.getWidth(), area.getHeight()) * 0.5f;
    const bool accent = s.getName() == "accent";

    // Scale marks: one per position on stepped knobs, eleven otherwise.
    const int marks = s.getInterval() >= 1.0 && s.getRange().getLength() < 10 ? (int) s.getRange().getLength() + 1 : 11;
    for (int i = 0; i < marks; ++i)
    {
        const float a = start + (end - start) * (float) i / (float) (marks - 1);
        g.setColour (dim);
        g.drawLine ({ c.getPointOnCircumference (r * 0.86f, a), c.getPointOnCircumference (r * 0.98f, a) }, 1.5f);
    }

    const float k = r * 0.76f;
    g.setColour (juce::Colours::black.withAlpha (0.35f));
    g.fillEllipse (juce::Rectangle<float> (k * 2, k * 2).withCentre (c.translated (0, 3)));
    g.setGradientFill ({ accent ? rust : juce::Colour (0xff34383b), c.x, c.y - k, accent ? rust.darker (0.6f) : black, c.x, c.y + k, false });
    g.fillEllipse (juce::Rectangle<float> (k * 2, k * 2).withCentre (c));
    g.setColour (juce::Colours::white.withAlpha (0.10f));
    g.drawEllipse (juce::Rectangle<float> (k * 1.4f, k * 1.4f).withCentre (c), 1.0f);

    const float a = start + pos * (end - start);
    g.setColour (ink);
    g.drawLine ({ c.getPointOnCircumference (k * 0.42f, a), c.getPointOnCircumference (k * 0.94f, a) }, 3.0f);
}

//==============================================================================
void ReductionMeter::push (float left, float right)
{
    const std::array<float, 2> target { left, right };
    bool moved = false;
    for (size_t i = 0; i < 2; ++i)
    {
        const float next = needle[i] + (target[i] > needle[i] ? 0.6f : 0.25f) * (target[i] - needle[i]);
        moved |= std::abs (next - needle[i]) > 0.005f;
        needle[i] = next;
    }
    if (moved) repaint();
}

void ReductionMeter::setDual (bool d) { if (dual != d) { dual = d; repaint(); } }

void ReductionMeter::paint (juce::Graphics& g)
{
    const auto b = getLocalBounds().toFloat();
    g.setColour (black);
    g.fillRoundedRectangle (b, 6);
    const auto face = b.reduced (7);
    g.setGradientFill ({ dial, face.getCentreX(), face.getY(), dial.darker (0.18f), face.getCentreX(), face.getBottom(), false });
    g.fillRoundedRectangle (face, 3);

    const juce::Point<float> pivot (face.getCentreX(), face.getBottom() + 26);
    const float radius = face.getHeight() - 8;
    // Square-root scale gives the first few dB, where most mixing happens, the most room.
    auto angle = [] (float db) { return 0.80f - 1.60f * std::sqrt (juce::jlimit (0.0f, 30.0f, db) / 30.0f); };

    juce::Path arc;
    arc.addCentredArc (pivot.x, pivot.y, radius, radius, 0, angle (30), angle (0), true);
    g.setColour (black);
    g.strokePath (arc, juce::PathStrokeType (1.5f));
    g.setFont (font (13, true));
    for (int db : { 0, 1, 3, 6, 10, 15, 20, 30 })
    {
        const float a = angle ((float) db);
        g.drawLine ({ pivot.getPointOnCircumference (radius, a), pivot.getPointOnCircumference (radius + 6, a) }, 1.5f);
        g.drawText (juce::String (db), juce::Rectangle<float> (30, 14).withCentre (pivot.getPointOnCircumference (radius + 15, a)), juce::Justification::centred);
    }
    g.setFont (font (12));
    g.drawText ("GAIN REDUCTION dB", face.withTrimmedTop (face.getHeight() * 0.60f).withHeight (16), juce::Justification::centred);

    g.saveState();
    g.reduceClipRegion (face.toNearestInt());
    for (int i = dual ? 1 : 0; i >= 0; --i)
    {
        g.setColour (i == 0 ? black : rust.darker (0.2f));
        g.drawLine ({ pivot, pivot.getPointOnCircumference (radius + 3, angle (needle[(size_t) i])) }, 2.0f);
    }
    g.restoreState();
}

//==============================================================================
Knob::Knob (DustCompProcessor& p, const char* id, juce::String text)
    : slider (juce::Slider::RotaryHorizontalVerticalDrag, juce::Slider::TextBoxBelow),
      caption (std::move (text)),
      attachment (p.params, id, slider)
{
    if (juce::String (id) == "distortion" || juce::String (id) == "distlevel") slider.setName ("accent");
    slider.setTitle (caption);
    slider.setRotaryParameters (juce::MathConstants<float>::twoPi - sweep, juce::MathConstants<float>::twoPi + sweep, true);
    auto* param = p.params.getParameter (id);
    slider.setDoubleClickReturnValue (true, param->convertFrom0to1 (param->getDefaultValue()));
    addAndMakeVisible (slider);
}

void Knob::paint (juce::Graphics& g)
{
    g.setColour (ink);
    g.setFont (font (14, true));
    g.drawText (caption, getLocalBounds().removeFromTop (18), juce::Justification::centred);
}

void Knob::resized()
{
    slider.setTextBoxStyle (juce::Slider::TextBoxBelow, false, juce::jmin (90, getWidth()), 20);
    slider.setBounds (getLocalBounds().withTrimmedTop (20));
}

//==============================================================================
Panel::Panel (DustCompProcessor& p)
    : processor (p),
      input (p, "input", "INPUT"), threshold (p, "threshold", "THRESHOLD"), time (p, "time", "TIME CONSTANT"),
      ratio (p, "ratio", "DC THRESHOLD"), sidechain (p, "schpf", "SIDECHAIN HPF"),
      distortion (p, "distortion", "DISTORTION"), tone (p, "tone", "TONE"),
      distLevel (p, "distlevel", "DIST LEVEL"), mainLevel (p, "mainlevel", "MAIN LEVEL"),
      mix (p, "mix", "MIX"), output (p, "output", "OUTPUT")
{
    setLookAndFeel (&look);
    for (auto* k : { &input, &threshold, &time, &ratio, &sidechain, &distortion, &tone, &distLevel, &mainLevel, &mix, &output })
        addAndMakeVisible (k);
    addAndMakeVisible (meter);

    preset.addItemList (DustCompProcessor::presetNames(), 1);
    preset.setTextWhenNothingSelected ("Presets");
    preset.setTitle ("Presets");
    preset.onChange = [this] { processor.loadPreset (preset.getSelectedItemIndex()); };
    addAndMakeVisible (preset);

    stereo.addItemList (p.params.getParameter ("stereo")->getAllValueStrings(), 1);
    stereo.setTitle ("Stereo mode");
    stereoAttachment = std::make_unique<juce::AudioProcessorValueTreeState::ComboBoxAttachment> (p.params, "stereo", stereo);
    addAndMakeVisible (stereo);

    setSize (width, height);
    startTimerHz (30);
}

Panel::~Panel() { setLookAndFeel (nullptr); }

void Panel::resized()
{
    preset.setBounds (250, 24, 190, 26);
    stereo.setBounds (520, 24, 140, 26);

    input.setBounds (24, 86, 140, 156);
    threshold.setBounds (174, 86, 140, 156);
    meter.setBounds (330, 88, 300, 152);
    time.setBounds (646, 86, 140, 156);
    ratio.setBounds (796, 86, 140, 156);

    sidechain.setBounds (24, 304, 116, 130);
    distortion.setBounds (182, 290, 130, 146);
    tone.setBounds (318, 304, 106, 130);
    distLevel.setBounds (430, 290, 130, 146);
    mainLevel.setBounds (566, 290, 130, 146);
    mix.setBounds (730, 304, 100, 130);
    output.setBounds (836, 304, 100, 130);
}

void Panel::paint (juce::Graphics& g)
{
    g.setGradientFill ({ metal, 0, 0, metal.darker (0.22f), 0, (float) height, false });
    g.fillAll();

    g.setColour (ink);
    g.setFont (font (30, true));
    g.drawText ("DUST COMP", 24, 16, 200, 40, juce::Justification::centredLeft);
    g.setFont (font (14));
    g.setColour (dim);
    g.drawText ("STEREO", 450, 24, 64, 26, juce::Justification::centredRight);
    g.drawText ("OUT PEAK", 740, 24, 90, 26, juce::Justification::centredRight);

    g.setColour (black);
    g.fillRoundedRectangle (peakArea.toFloat(), 3);
    g.setColour (peakDb > 0 ? rust : ink);
    g.drawText (peakDb < -90 ? juce::String ("-inf dB") : juce::String (peakDb, 1) + " dB", peakArea, juce::Justification::centred);

    // The blend section: distortion chain and main level share one recessed plate.
    g.setColour (metalDark);
    g.fillRoundedRectangle (164, 272, 548, 170, 8);
    g.setColour (juce::Colours::black.withAlpha (0.3f));
    g.fillRect (24, 68, width - 48, 1);
    g.fillRect (24, 256, width - 48, 1);
}

void Panel::timerCallback()
{
    meter.setDual (stereo.getSelectedItemIndex() > 0);
    meter.push (processor.gainReduction[0], processor.gainReduction[1]);

    const float now = juce::Decibels::gainToDecibels (processor.outputPeak.exchange (0.0f), -100.0f);
    const float next = juce::jmax (now, peakDb - 0.7f, -100.0f);
    if (std::abs (next - peakDb) > 0.01f) { peakDb = next; repaint (peakArea); }
}

//==============================================================================
DustCompEditor::DustCompEditor (DustCompProcessor& p) : AudioProcessorEditor (p), panel (p)
{
    addAndMakeVisible (panel);
    setResizable (true, true);
    getConstrainer()->setFixedAspectRatio ((double) Panel::width / Panel::height);
    setResizeLimits (Panel::width * 2 / 3, Panel::height * 2 / 3, Panel::width * 2, Panel::height * 2);
    setSize (Panel::width, Panel::height);
}

void DustCompEditor::resized()
{
    panel.setTransform (juce::AffineTransform::scale ((float) getWidth() / Panel::width));
}
