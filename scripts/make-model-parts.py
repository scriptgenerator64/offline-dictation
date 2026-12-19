"""Cut model files into 8 MiB parts and gzip each, which is how the plugin downloads them.

python scripts/make-model-parts.py <output folder> <file.onnx>...
"""
import gzip, pathlib, sys

PART = 8 * 1024 * 1024  # The same as in src/engine/files.ts.
out = pathlib.Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
total = 0
for source in map(pathlib.Path, sys.argv[2:]):
    with source.open('rb') as file:
        for number in range(source.stat().st_size // PART + 1):
            if part := gzip.compress(file.read(PART), 9, mtime=0):
                total += (out / f'{source.name}.{number}.gz').write_bytes(part)
print(total, 'bytes to download')
