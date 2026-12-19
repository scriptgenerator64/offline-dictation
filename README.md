<h1 align="center">Offline Dictation</h1>

<p align="center"><strong>Talk, and it's in your note.</strong><br>Free, open source, and entirely on your own device.</p>

<p align="center">
<a href="https://github.com/scriptgenerator64/offline-dictation/releases/latest"><img src="https://img.shields.io/github/v/release/scriptgenerator64/offline-dictation?style=flat-square&label=release&color=6a3df0" alt="Latest release"></a>
<a href="https://github.com/scriptgenerator64/offline-dictation/blob/main/LICENSE"><img src="https://img.shields.io/github/license/scriptgenerator64/offline-dictation?style=flat-square&color=6a3df0" alt="MIT license"></a>
</p>

<p align="center"><img src="https://raw.githubusercontent.com/scriptgenerator64/offline-dictation/main/docs/dictation.webp" width="100%" alt="Demo: press Alt+Q, speak, and press Alt+Q again. The sentence appears in the note, punctuated and without the “um”."></p>

- **Private.** No account, no API key, no cloud. A local alternative to Whisper.
- **Clean.** Adds the punctuation, leaves out the “um”.
- **Everywhere.** iPhone, iPad, Android, Windows, Mac and Linux.
- **14 languages.** Detected automatically.

## How to use

1. Open **First-time setup** in the plugin's settings.
2. Swipe down on a note, or press <kbd>Alt</kbd> <kbd>Q</kbd> on a computer. Talk, then do the same to stop.

The plugin goes online once, to download its speech model (256 MB). To uninstall, press **Remove** in the settings first.

<details>
<summary><strong>How it works</strong></summary>

<br>

A 450-million-parameter speech model runs inside the plugin itself, even on an iPhone 13.

- **It fits on a phone.** The model goes from storage into the speech engine piece by piece, so it never takes up memory twice.
- **It keeps up with you.** Overlapping pieces are transcribed while you talk. The model says when each word was spoken, so the pieces join exactly between two words.
- **It uses what your device has:** the graphics processor, several processor cores, or just one.

Built on [Cohere Transcribe 2 Nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano), its [ONNX version](https://huggingface.co/ryusei-46/cohere-transcribe-2-nano-ONNX) by ryusei-46, and [ONNX Runtime](https://onnxruntime.ai).

</details>

<details>
<summary><strong>Languages</strong></summary>

<br>

Arabic, Chinese, Dutch, English, French, German, Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish and Vietnamese.

</details>

---

[Report a bug](https://github.com/scriptgenerator64/offline-dictation/issues/new/choose) · [Contribute](https://github.com/scriptgenerator64/offline-dictation/blob/main/CONTRIBUTING.md) · [MIT license](https://github.com/scriptgenerator64/offline-dictation/blob/main/LICENSE) · [Third-party notices](https://github.com/scriptgenerator64/offline-dictation/blob/main/THIRD_PARTY_NOTICES.md)
