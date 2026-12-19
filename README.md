<h1 align="center">Offline Dictation</h1>

<p align="center"><strong>Talk, and it's in your note.</strong><br>Private speech to text for Obsidian that runs entirely on your own phone or computer.</p>

<p align="center">
<a href="https://github.com/scriptgenerator64/offline-dictation/releases/latest"><img src="https://img.shields.io/github/v/release/scriptgenerator64/offline-dictation?style=flat-square&label=release&color=6a3df0" alt="Latest release"></a>
<a href="https://github.com/scriptgenerator64/offline-dictation/actions/workflows/check.yml"><img src="https://img.shields.io/github/actions/workflow/status/scriptgenerator64/offline-dictation/check.yml?branch=main&style=flat-square&label=checks" alt="Checks"></a>
<a href="https://github.com/scriptgenerator64/offline-dictation/blob/main/LICENSE"><img src="https://img.shields.io/github/license/scriptgenerator64/offline-dictation?style=flat-square&color=6a3df0" alt="MIT license"></a>
</p>

<p align="center"><img src="https://raw.githubusercontent.com/scriptgenerator64/offline-dictation/main/docs/demo.webp" width="100%" alt="Demo: press Alt+Q, speak, and press Alt+Q again. The sentence appears in the note, punctuated and without the “um”."></p>

## Why Offline Dictation

- **Private by design.** Your speech is transcribed on your device and never leaves it. No account, no API key, no cloud.
- **Ready when you are.** It transcribes while you talk, so there is little left to do when you stop.
- **Clean text.** Punctuation and capitals go in. “Um”, repeated words and false starts stay out. Prefer every word? Turn it off.
- **On all your devices.** iPhone, iPad, Android, Windows, Mac and Linux.
- **14 languages, detected automatically.** Arabic, Chinese, Dutch, English, French, German, Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish and Vietnamese.
- **Free and open source.** A local alternative to Whisper services, with nothing to subscribe to.

## How to use

1. **Set up once.** In the plugin's settings, open **First-time setup**. Download the speech model and turn on your shortcut.
2. **Dictate.** Swipe down on a note on your phone, or press <kbd>Alt</kbd> <kbd>Q</kbd> on your computer (<kbd>Option</kbd> <kbd>Q</kbd> on a Mac). Talk, then do the same to stop.

Your text appears at the cursor, or at the end of a note you have just opened.

## How it works

A 450-million-parameter speech model runs inside the plugin itself, even on an iPhone 13.

- **It fits on a phone.** The model goes from storage into the speech engine piece by piece, so it never takes up memory twice.
- **It keeps up with you.** Overlapping pieces are transcribed while you talk. The model says when each word was spoken, so the pieces join exactly between two words.
- **It uses what your device has:** the graphics processor, several processor cores, or just one.

## Privacy

The plugin goes online only to download the speech model (256 MB) from [Hugging Face](https://huggingface.co/coedsterm3/cohere-transcribe-2-nano-parts). There is no tracking of any kind. Recordings are discarded once they are transcribed. If transcription ever fails, the recording is saved in your vault, so you lose nothing.

The model is stored outside your vault and does not sync. Before you uninstall the plugin, press **Remove** next to **Speech model** in its settings to free up the space.

## Contributing

Found a bug or have an idea? [Open an issue](https://github.com/scriptgenerator64/offline-dictation/issues/new/choose). To build the plugin or change it, see [CONTRIBUTING.md](https://github.com/scriptgenerator64/offline-dictation/blob/main/CONTRIBUTING.md).

## Credits and license

Offline Dictation is released under the [MIT license](https://github.com/scriptgenerator64/offline-dictation/blob/main/LICENSE). It is built on [Cohere Transcribe 2 Nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano), its [ONNX version](https://huggingface.co/ryusei-46/cohere-transcribe-2-nano-ONNX) by ryusei-46 (Apache 2.0), and [ONNX Runtime](https://onnxruntime.ai) (MIT). See the [third-party notices](https://github.com/scriptgenerator64/offline-dictation/blob/main/THIRD_PARTY_NOTICES.md).
