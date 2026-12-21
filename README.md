# Offline Dictation

**Like Whisper, but local.** Talk, and your words land in your note. On your phone too.

It's free, and you don't need an account or an API key.

![Demo: Alt+Q is pressed and a sentence is spoken. Alt+Q is pressed again, and a second later the sentence is in the note, punctuated and without the “um”.](https://raw.githubusercontent.com/scriptgenerator64/offline-dictation/main/docs/demo.gif)

## Why it exists

With voice plugins, you used to have to choose; accurate but your voice gets sent to the cloud, or local with many more mistakes, or too slow to run on mobile.

Then in December 2026, Cohere released a small speech model that [gets fewer words wrong than OpenAI's largest Whisper](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano#results) while running about 40 times faster. This is a breakthrough.

This plugin runs a compressed copy of that model right inside Obsidian, on your phone or computer. It transcribes while you talk, so when you stop, your text is there almost instantly. The performance is top-notch, even on an old iPhone 13 running in low power mode.

## How to use

1. In the plugin's settings, open **First-time setup**. Download the speech model (256 MB, once per device) and turn on the shortcut.
2. Open a note. Swipe down on your phone, or press **Alt+Q** on your computer, and talk.
3. Do it again to stop. Your text is in the note.

## Good to know

- Your voice never leaves your device. The plugin goes online once, to download the speech model from Hugging Face.
- It adds punctuation and drops the “um”.
- On a phone, if you've scrolled down in the note, start the swipe in the empty space of the title bar. On the text, Obsidian takes it as scrolling.
- If you sync plugins with Obsidian Sync Standard, install and update this one on each device yourself. Its main file is over that plan's 5 MB limit, so it doesn't sync.
- It works on iPhone, iPad, Android, Windows, Mac and Linux.
- It knows 14 languages and detects yours: Arabic, Chinese, Dutch, English, French, German, Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish and Vietnamese.

## Open source

MIT license. Built on Cohere Transcribe 2 Nano, its ONNX version by ryusei-46, and ONNX Runtime ([credits](https://github.com/scriptgenerator64/offline-dictation/blob/main/THIRD_PARTY_NOTICES.md)).

Found a bug? [Report it](https://github.com/scriptgenerator64/offline-dictation/issues/new/choose). Pull requests are welcome.
