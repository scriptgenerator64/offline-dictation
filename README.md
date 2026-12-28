# Offline Dictation

**Talk instead of typing. On your phone too.** Your words land in your note, with punctuation and without the “um”.

Free. No cloud, no account, no API key.

![Demo: Alt+Q is pressed and a sentence is spoken. Alt+Q is pressed again, and a second later the sentence is in the note, punctuated and without the “um”.](https://cdn.jsdelivr.net/gh/scriptgenerator64/offline-dictation@0.5.4/docs/demo.gif)

In December 2026, Cohere released Transcribe 2 Nano, a speech model that [gets about 30% fewer English words wrong than OpenAI's largest Whisper](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano#results), yet is small enough for a phone.

This plugin runs a compressed copy of it right inside Obsidian. When you stop talking, your text is there almost instantly, even on an old iPhone 13 in low power mode.

## How to use

- **Phone:** swipe down from the title bar, talk, then swipe again to stop.
- **Computer:** press **Alt+Q** (**⌥Q** on a Mac), talk, then press it again to stop.

## Good to know

- It works offline and never sends your voice anywhere. It goes online only to download its speech model (256 MB) from Hugging Face.
- It knows 14 languages and detects yours: Arabic, Chinese (Mandarin), Dutch, English, French, German, Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish and Vietnamese.
- Want even fewer mistakes? Pick the bigger model, Transcribe 2 Full. It's slower, and needs a powerful device.
- On a phone, it takes over swiping down. You can change that in Obsidian's settings.
- If you use Obsidian Sync, you may have to install the plugin on each device yourself.
- Before you uninstall, delete the speech models in the plugin's settings. Obsidian leaves them behind.

Runs on ONNX Runtime with WebGPU and WebAssembly. MIT license. [Credits](https://github.com/scriptgenerator64/offline-dictation/blob/main/THIRD_PARTY_NOTICES.md). [Report a bug](https://github.com/scriptgenerator64/offline-dictation/issues/new/choose).
