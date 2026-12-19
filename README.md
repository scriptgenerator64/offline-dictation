# Offline Dictation

Swipe down, speak, swipe down again. Your words appear at the cursor, transcribed on your device.

It works on Windows, macOS, Linux, iOS and Android. There is no account, API key or server. It does the job of the Whisper plugins with a newer speech model, [Cohere Transcribe 2 Nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano).

## Use

Run **Toggle recording**. The first time, it opens a three-step setup: download the speech model, try it, and set the shortcut (the pull-down gesture on a phone, a hotkey on a computer).

After that, the same command starts and stops a recording. The text goes to the cursor, or to today's daily note if no note is open. **Discard recording** throws a recording away.

It understands Arabic, Chinese, Dutch, English, French, German, Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish and Vietnamese.

## Network use

The plugin goes online once on each device, to download the speech model from `huggingface.co` (256 MB, 333 MB on disk). Your voice and your text never leave the device.

The model is kept in Obsidian's private storage, outside the vault, so it does not sync. Remove it in the settings before you uninstall the plugin.

## Limits

- iOS needs version 16.4 or later. On iOS, keep Obsidian open while you record.
- The text arrives when you stop, not word by word.
- Long recordings are cut at a quiet moment about every 15 seconds. If you speak without a pause, a full stop can land in the middle of a sentence.

## Development

`npm install`, then `npm test` and `npm run build`. The model files in `assets` and on Hugging Face are made with the two scripts in `scripts`.

## Credits

[Cohere Transcribe 2 Nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano) by Cohere Labs and its [ONNX version](https://huggingface.co/ryusei-46/cohere-transcribe-2-nano-ONNX) by ryusei-46 (both Apache 2.0). [ONNX Runtime](https://onnxruntime.ai) by Microsoft (MIT).
