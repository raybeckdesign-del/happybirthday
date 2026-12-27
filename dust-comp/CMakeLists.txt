cmake_minimum_required(VERSION 3.22)
set(CMAKE_OSX_DEPLOYMENT_TARGET "10.13" CACHE STRING "")
set(CMAKE_OSX_ARCHITECTURES "arm64;x86_64" CACHE STRING "")
project(DustComp VERSION 0.1.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
  set(CMAKE_BUILD_TYPE Release)
endif()
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")

# Uses a local checkout if -DFETCHCONTENT_SOURCE_DIR_JUCE=/path/to/JUCE is given.
include(FetchContent)
FetchContent_Declare(JUCE
  GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
  GIT_TAG 8.0.15
  GIT_SHALLOW ON)
FetchContent_MakeAvailable(JUCE)

set(formats VST3)
if(APPLE)
  list(APPEND formats AU)
endif()

juce_add_plugin(DustComp
  PRODUCT_NAME "DUST COMP"
  COMPANY_NAME "Raybeck Design"
  BUNDLE_ID com.raybeckdesign.dustcomp
  PLUGIN_MANUFACTURER_CODE Rayb
  PLUGIN_CODE DstC
  FORMATS ${formats}
  VST3_CATEGORIES Fx Dynamics Distortion
  AU_MAIN_TYPE kAudioUnitType_Effect)

set(sources Source/PluginProcessor.cpp Source/PluginEditor.cpp)
set(definitions JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0 JUCE_DISPLAY_SPLASH_SCREEN=0)
set(libs juce::juce_audio_utils juce::juce_dsp)
set(flags juce::juce_recommended_config_flags juce::juce_recommended_warning_flags)

target_sources(DustComp PRIVATE ${sources})
target_compile_definitions(DustComp PUBLIC ${definitions})
target_link_libraries(DustComp PRIVATE ${libs} PUBLIC ${flags})

enable_testing()
add_executable(DspTests Tests/DspTests.cpp)
add_test(NAME dsp COMMAND DspTests)

# Runs the full plugin class headlessly; also renders the panel to a PNG.
juce_add_console_app(PluginTests PRODUCT_NAME "PluginTests")
target_sources(PluginTests PRIVATE Tests/PluginTests.cpp ${sources})
target_compile_definitions(PluginTests PRIVATE ${definitions} JucePlugin_Name="DUST COMP")
target_compile_definitions(PluginTests PRIVATE JUCE_MODAL_LOOPS_PERMITTED=1)
target_link_libraries(PluginTests PRIVATE ${libs} ${flags})
add_test(NAME plugin COMMAND PluginTests)
