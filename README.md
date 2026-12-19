# Offline Dictation

**Like Whisper, but local.** Talk, and your words land in your note. On your phone too.

Free. No account, no API key, no cloud.

![Demo: Alt+Q is pressed and a sentence is spoken. Alt+Q is pressed again, and a second later the sentence is in the note, punctuated and without the “um”.](https://raw.githubusercontent.com/scriptgenerator64/offline-dictation/main/docs/demo.webp)

## Why it exists

You used to have to pick. Accurate voice plugins send your voice to the cloud, so you need an API key and an internet connection. Offline ones get more words wrong, or need a separate app on your computer.

Then in December 2026, Cohere released a small speech model that [gets fewer words wrong than OpenAI's largest Whisper](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano#results): 5.8% against 8.2%. Compressed, it fits on a phone. This plugin runs it right inside Obsidian and transcribes while you talk, so your text is there almost the moment you stop. Even on an old iPhone 13.

## How to use

1. Open **First-time setup** in the plugin's settings. Download the speech model (256 MB, once) and turn on your shortcut.
2. On your phone, swipe down on a note. On your computer, press **Alt+Q**. Talk.
3. Do it again to stop. Your text is in the note.

## Good to know

- It adds punctuation and drops the “um”.
- It works on iPhone, iPad, Android, Windows, Mac and Linux.
- It knows 14 languages and detects which one you speak: Arabic, Chinese, Dutch, English, French, German, Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish and Vietnamese.
- It goes online once, to download the speech model from Hugging Face. Your voice never leaves your device.

## Open source

[MIT license](https://github.com/scriptgenerator64/offline-dictation/blob/main/LICENSE). Built on [Cohere Transcribe 2 Nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano), its [ONNX version](https://huggingface.co/ryusei-46/cohere-transcribe-2-nano-ONNX) by ryusei-46, and [ONNX Runtime](https://onnxruntime.ai) ([notices](https://github.com/scriptgenerator64/offline-dictation/blob/main/THIRD_PARTY_NOTICES.md)).

Found a bug? [Tell us](https://github.com/scriptgenerator64/offline-dictation/issues/new/choose). [Pull requests](https://github.com/scriptgenerator64/offline-dictation/blob/main/CONTRIBUTING.md) are welcome.
