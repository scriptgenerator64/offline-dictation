# Offline Dictation

**Talk, and your words appear in your note.** Free, private and offline: no account, no API key, no cloud. A local alternative to Whisper.

![A note in Obsidian during dictation. The text is in the note, and the status bar shows a red dot and the time.](https://raw.githubusercontent.com/scriptgenerator64/offline-dictation/main/docs/obsidian.png)

## Get started

1. In Obsidian, go to **Settings → Community plugins → Browse**, search for **Offline Dictation**, then install and enable it.
2. Open the plugin's settings and press **Open** next to **First-time setup**. Download the speech model, then turn on your shortcut.
3. Start talking: swipe down on a note on your phone, or press Alt+Q on your computer (Option+Q on a Mac). Do the same to stop.

That's it. Your text appears at the cursor, or at the end of a note you have just opened.

## Good to know

- **Phone and computer:** iPhone, iPad, Android, Windows, Mac and Linux.
- **14 languages:** English, Arabic, Chinese, Dutch, French, German, Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish and Vietnamese.
- **Private:** your voice never leaves your device. The plugin goes online once, to download the speech model (256 MB) from Hugging Face. The model stays outside your vault, so it never syncs.
- **Uninstalling?** Press **Remove** next to **Speech model** in the settings first, to free up the space.

## How it works

A 450-million-parameter speech model runs inside the plugin itself, even on an iPhone 13.

- **It fits on a phone.** The model goes from storage into the speech engine piece by piece, so it never takes up memory twice.
- **It keeps up with you.** It transcribes overlapping pieces while you talk. The model says when each word was spoken, so the pieces join exactly between two words. When you stop, only the last few seconds are left to do.
- **It uses what your device has:** the graphics processor, several processor cores, or just one.

---

Built on [Cohere Transcribe 2 Nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano), its [ONNX version](https://huggingface.co/ryusei-46/cohere-transcribe-2-nano-ONNX) by ryusei-46 (Apache 2.0), and [ONNX Runtime](https://onnxruntime.ai) (MIT).
