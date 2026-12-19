# Offline Dictation

**Talk, and your words appear in your note.** Free and private: no account, no API key, no cloud. An alternative to Whisper that runs entirely on your own phone or computer.

## Get started

1. In Obsidian, go to **Settings → Community plugins → Browse**, search for **Offline Dictation**, then install and enable it.
2. Open the plugin's settings and press **Open** next to **First-time setup**. It downloads the speech model, lets you try it, and sets your shortcut.
3. Swipe down on a note (phone) or press your hotkey (computer), speak, and do it again to stop.

That's it. Your text appears at the cursor, or at the end of a note you have just opened.

## Good to know

- **Works everywhere:** iPhone, iPad, Android, Windows, Mac and Linux.
- **14 languages:** English, Arabic, Chinese, Dutch, French, German, Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish and Vietnamese.
- **Private:** your voice never leaves your device. The plugin goes online once, to download the speech model (256 MB) from Hugging Face. The model is kept in Obsidian's own storage on each device, outside your vault, so it never syncs.
- **Uninstalling?** Press **Remove** next to **Speech model** in the settings first, to free up the space.

## How it works

A 450-million-parameter speech model runs inside the plugin itself, even on an iPhone 13.

- **It fits on a phone.** The model goes from storage straight into the speech engine, piece by piece, so it never takes up memory twice.
- **It keeps up with you.** The model hears at most 35 seconds at a time and remembers nothing in between. So the plugin transcribes overlapping pieces while you talk. The model also says when each word was spoken, so one piece hands over to the next exactly between two words, in every language. When you stop, only the last few seconds are left to do.
- **It uses what your device has.** Graphics processor, several processor cores, or just one: the plugin uses what is there.

---

Built on [Cohere Transcribe 2 Nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano), its [ONNX version](https://huggingface.co/ryusei-46/cohere-transcribe-2-nano-ONNX) by ryusei-46 (Apache 2.0), and [ONNX Runtime](https://onnxruntime.ai) (MIT).
