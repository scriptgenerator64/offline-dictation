# Contributing

Bug reports, ideas and pull requests are welcome.

## Report a bug

[Open an issue](https://github.com/scriptgenerator64/offline-dictation/issues/new/choose) and say which device you use. Reports from Android, Mac, iPad and Linux are especially useful, and so are corrections to the translations.

## Build it

You need [Node.js](https://nodejs.org) 24 or later.

```sh
git clone https://github.com/scriptgenerator64/offline-dictation
cd offline-dictation
npm ci
npm test
npm run build
```

Copy `main.js`, `manifest.json` and `styles.css` to `<your vault>/.obsidian/plugins/offline-dictation/`, then enable the plugin in Obsidian. `npm run dev` rebuilds after every change.

## Find your way around

| Path | What it does |
| --- | --- |
| `src/main.ts` | Commands, and the life of a recording |
| `src/recorder.ts` | Microphone input |
| `src/segmenter.ts` | Cuts speech into overlapping pieces and joins their text |
| `src/engine/` | The speech engine, which runs in a worker |
| `src/setup.ts`, `src/settings.ts` | What the user sees |
| `src/texts.ts` | Everything the plugin says, in every language |
| `scripts/` | Prepares the model files for download |

## Send a pull request

- Keep it to one change, and say why it is needed.
- Prefer the model's own judgment to special rules in code.
- Make sure that `npm test` and `npm run build` pass.
