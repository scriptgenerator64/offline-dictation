# Offline Dictation

**Like Whisper, but local. On your phone too.** Talk, and your words land in your note.

Free, private speech to text. No cloud, no account, no API key.

![Demo: Alt+Q is pressed and a sentence is spoken. Alt+Q is pressed again, and a second later the sentence is in the note, punctuated and without the “um”.](https://raw.githubusercontent.com/scriptgenerator64/offline-dictation/main/docs/demo.gif)

## Why it exists

Voice plugins used to make you choose. The accurate ones sent your voice to the cloud. The local ones made many more mistakes, or were too slow for a phone.

Then in December 2026, Cohere released two new speech models. The small one [gets about 30% fewer English words wrong than OpenAI's largest Whisper](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano#results) while running over 40x faster. This is a breakthrough.

This plugin runs compressed copies of both right inside Obsidian, on your phone or computer. It transcribes while you talk. With the small one, your text is there almost instantly when you stop, even on an old iPhone 13 in low power mode.

## How to use

1. Turn on the plugin, and setup opens. Pick a speech model and download it, once per device.
2. Open a note. On a phone, swipe down from the title bar. On a computer, press **Alt+Q** (**⌥Q** on a Mac). Then talk.
3. Do it again to stop. Your text is in the note.

## Two speech models

- **Cohere Transcribe 2 Nano** (256 MB) is small and fast, even on a phone. Not sure? Pick this one.
- **Cohere Transcribe 2 Full** (1.5 GB) makes [14% fewer mistakes than Nano in English, and a third fewer across all 14 languages](https://huggingface.co/CohereLabs/cohere-transcribe-2.0#results). It's slower, and needs about 3 GB of memory.

Switch any time in the plugin's settings.

## Good to know

- Your voice never leaves your device. The plugin goes online only to download a speech model from Hugging Face.
- It adds punctuation and drops the “um”.
- It works on iPhone, iPad, Android, Windows, Mac and Linux.
- It knows 14 languages and detects yours: Arabic, Chinese, Dutch, English, French, German, Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish and Vietnamese. Its menus come in those languages too.
- On Obsidian Sync's Standard plan, install and update it on each device yourself. It's too big for that plan to sync.
- On a phone, it takes over swiping down. You can change that in Obsidian's settings, under “Pull-down command” (“Quick Action” in older versions).
- Before you uninstall, delete the speech models in the plugin's settings. Obsidian doesn't delete them for you.

## Open source

MIT license. Built on Cohere Transcribe 2 ([credits](https://github.com/scriptgenerator64/offline-dictation/blob/main/THIRD_PARTY_NOTICES.md)).

Found a bug? [Report it](https://github.com/scriptgenerator64/offline-dictation/issues/new/choose). Pull requests are welcome.
