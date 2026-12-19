# Offline Dictation

**Like Whisper, but it runs on your own phone or computer.** Talk, and your words appear in your note. Free and private: no account, no API key, no cloud.

![Demo: Alt+Q is pressed and a sentence is spoken. Alt+Q is pressed again, and a second later the sentence is in the note, punctuated and without the “um”.](https://raw.githubusercontent.com/scriptgenerator64/offline-dictation/main/docs/offline-dictation.webp)

## Why it exists

Voice plugins used to make you choose. The accurate ones send your recordings to the cloud: you need an API key, most charge by the minute, and nothing works offline. The offline ones use a small model that gets more words wrong, or need a separate program on a computer.

Offline Dictation is accurate, offline, and runs well on a phone. The speech model that makes this possible, Cohere's [Transcribe 2 Nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano), did not exist before December 2026. It scores better than OpenAI's largest Whisper on the public [Open ASR Leaderboard](https://huggingface.co/spaces/hf-audio/open_asr_leaderboard), yet it is small enough to run inside the plugin on an iPhone 13, even in Low Power Mode.

## How to use

1. Open **First-time setup** in the plugin's settings. Download the speech model (256 MB, only once) and turn on your shortcut.
2. Swipe down on a note on your phone, or press **Alt+Q** on your computer, and talk.
3. Do the same again to stop. Your text appears in the note.

## Good to know

- **Clean:** it adds the punctuation and leaves out the “um”.
- **Everywhere:** iPhone, iPad, Android, Windows, Mac and Linux.
- **14 languages:** Arabic, Chinese, Dutch, English, French, German, Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish and Vietnamese. It detects which one you speak.
- **Offline:** it goes online once, to download the speech model from Hugging Face.

## Free and open source

Released under the [MIT license](https://github.com/scriptgenerator64/offline-dictation/blob/main/LICENSE). Built on Cohere Transcribe 2 Nano, its [ONNX version](https://huggingface.co/ryusei-46/cohere-transcribe-2-nano-ONNX) by ryusei-46, and [ONNX Runtime](https://onnxruntime.ai); see the [third-party notices](https://github.com/scriptgenerator64/offline-dictation/blob/main/THIRD_PARTY_NOTICES.md). [Bug reports](https://github.com/scriptgenerator64/offline-dictation/issues/new/choose) and [pull requests](https://github.com/scriptgenerator64/offline-dictation/blob/main/CONTRIBUTING.md) are welcome.
