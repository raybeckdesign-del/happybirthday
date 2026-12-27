# DUST COMP

A drum-bus compressor plugin (VST3, plus AU on macOS): a feedback vari-mu
compressor modelled on the behaviour of the Fairchild 660/670, feeding a separate
distortion path that you blend against the main signal.

    in → INPUT → vari-mu compressor → tube stage ─┬─ MAIN LEVEL ───────────────┬→ MIX → OUTPUT
                                                  └─ DISTORTION → TONE → DIST LEVEL ┘

![DUST COMP panel](panel.png)

## Controls

| Control | What it does |
|---|---|
| Input | Level into the compressor (±20 dB). Compensate with Output. |
| Threshold | Turn clockwise for more compression. |
| Time Constant | Six positions, below. |
| DC Threshold | Compression shape. Low: soft knee, about 2:1. High: hard limiting. The ratio also climbs the harder you hit it. |
| Sidechain HPF | Stops the kick from driving the compression. 20 Hz is effectively off. |
| Stereo | Linked, Left / Right (independent), or Lat / Vert (mid / side). |
| Distortion | How hard the distortion path is driven. Level-compensated, so it changes colour more than volume. |
| Tone | Low-pass on the distortion path only. |
| Dist Level / Main Level | The blend. All the way down is off. |
| Mix | Processed vs. untouched input, for parallel compression. |
| Output | Final trim. |

Double-click a knob to reset it; click its value to type one.

| Position | Attack | Release |
|---|---|---|
| 1 | 0.2 ms | 0.3 s |
| 2 | 0.2 ms | 0.8 s |
| 3 | 0.4 ms | 2 s |
| 4 | 0.8 ms | 5 s |
| 5 | 0.4 ms | 2 s, slowing to 10 s under sustained compression |
| 6 | 0.2 ms | 0.3 s, slowing to 10 to 25 s under sustained compression |

This is a behavioural model tuned to the commonly published figures, not a
circuit simulation or a comparison against a real unit. Processing runs at 4x
oversampling, and the latency is reported to the host.

## Install

Each push that touches this folder builds both platforms: repository **Actions**
tab → **DUST COMP plugin** → latest run → **Artifacts**.

- **macOS**: copy `DUST COMP.vst3` to `~/Library/Audio/Plug-Ins/VST3` and
  `DUST COMP.component` to `~/Library/Audio/Plug-Ins/Components`. The build is not
  notarised, so clear the download flag once:
  `xattr -dr com.apple.quarantine ~/Library/Audio/Plug-Ins/VST3/"DUST COMP.vst3" ~/Library/Audio/Plug-Ins/Components/"DUST COMP.component"`
- **Windows**: copy `DUST COMP.vst3` to `C:\Program Files\Common Files\VST3`.

Then rescan plugins in your DAW.

## Build

    cmake -B build
    cmake --build build --config Release --parallel 4
    ctest --test-dir build -C Release --output-on-failure

`Source/Dsp.h` holds the whole signal path with no framework dependency;
`Tests/DspTests.cpp` measures it, and `Tests/PluginTests.cpp` runs the plugin itself.

JUCE is dual-licensed (AGPLv3 or commercial). Check its terms before selling or
distributing closed-source builds.
