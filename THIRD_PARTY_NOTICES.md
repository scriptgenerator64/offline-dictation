# Third-party notices

Offline Dictation includes work by others, under these licenses.

## ONNX Runtime

- **What:** the engine that runs the speech model, as JavaScript and WebAssembly inside `main.js`. It is not modified.
- **Source:** <https://github.com/microsoft/onnxruntime>, version 1.31.1
- **License:** MIT, in [licenses/onnxruntime.txt](licenses/onnxruntime.txt). The parts that ONNX Runtime itself builds on are listed in [its own notices](https://github.com/microsoft/onnxruntime/blob/v1.31.1/ThirdPartyNotices.txt).

## Cohere Transcribe 2 Nano

- **What:** the small speech model, which the plugin downloads during setup. Its vocabulary and the layout of its files are in `assets/` and inside `main.js`.
- **Source:** [Cohere Labs](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano), converted to ONNX by [ryusei-46](https://huggingface.co/ryusei-46/cohere-transcribe-2-nano-ONNX)
- **License:** Apache 2.0, in [licenses/cohere-transcribe-2-nano.txt](licenses/cohere-transcribe-2-nano.txt)
- **Changes:** the model files are cut into parts and compressed for download. The weights are the same.

## Cohere Transcribe 2

- **What:** the big speech model, which the plugin downloads if you choose it. The layout of its files is in `assets/` and inside `main.js`.
- **Source:** [Cohere Labs](https://huggingface.co/CohereLabs/cohere-transcribe-2.0), converted to ONNX by [ryusei-46](https://huggingface.co/ryusei-46/cohere-transcribe-2-ONNX)
- **License:** Apache 2.0, the same text as in [licenses/cohere-transcribe-2-nano.txt](licenses/cohere-transcribe-2-nano.txt)
- **Changes:** the decoder's 4-bit weights are stored as 8-bit, and those of 8 of its layers as 32-bit, which runs faster. The model files are cut into parts and compressed for download.
