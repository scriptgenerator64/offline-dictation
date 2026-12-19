# Offline Dictation

Talk, and it's in your note. Free, private speech to text that runs entirely on your own device.

![Demo: press Alt+Q, speak, and press Alt+Q again. The sentence appears in the note, punctuated and without the “um”.](https://raw.githubusercontent.com/scriptgenerator64/offline-dictation/main/docs/dictation.webp)

## Features

- **Private:** no account, no API key, no cloud. A local alternative to Whisper.
- **Clean:** adds the punctuation and leaves out the “um”.
- **Everywhere:** iPhone, iPad, Android, Windows, Mac and Linux.
- **14 languages:** Arabic, Chinese, Dutch, English, French, German, Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish and Vietnamese.

## How to use

1. Open **First-time setup** in the plugin's settings. Download the speech model (256 MB, only once) and turn on your shortcut.
2. Swipe down on a note on your phone, or press **Alt+Q** on your computer, and talk.
3. Do the same again to stop. Your text appears in the note.

## How it works

A speech model with 450 million parameters runs inside the plugin, even on an iPhone 13. It transcribes overlapping pieces while you talk and joins them between words, so most of the work is already done when you stop. Where it can, it uses your graphics processor.

## Contributing

[Bug reports](https://github.com/scriptgenerator64/offline-dictation/issues/new/choose) and [pull requests](https://github.com/scriptgenerator64/offline-dictation/blob/main/CONTRIBUTING.md) are welcome.

## License

[MIT](https://github.com/scriptgenerator64/offline-dictation/blob/main/LICENSE). Built on [Cohere Transcribe 2 Nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano) and [ONNX Runtime](https://onnxruntime.ai), with thanks to [ryusei-46](https://huggingface.co/ryusei-46/cohere-transcribe-2-nano-ONNX) for the ONNX version. See the [third-party notices](https://github.com/scriptgenerator64/offline-dictation/blob/main/THIRD_PARTY_NOTICES.md).
