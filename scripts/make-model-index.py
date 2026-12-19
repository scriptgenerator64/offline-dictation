"""Write a weightless copy of an ONNX file whose tensors point back into the original file."""
import sys, onnx
from onnx import TensorProto
src, dst, location = sys.argv[1:4]
blob = open(src, 'rb').read()
model = onnx.load_from_string(blob)
cursor = moved = kept = 0
def graphs(g):
    yield g
    for n in g.node:
        for a in n.attribute:
            if a.HasField('g'): yield from graphs(a.g)
for g in graphs(model.graph):
    for t in g.initializer:
        raw = t.raw_data
        if len(raw) < 1024: kept += 1; continue
        at = blob.find(raw, cursor)
        if at < 0: at = blob.find(raw)
        assert at >= 0 and blob[at:at+len(raw)] == raw, t.name
        cursor = at + len(raw)
        t.ClearField('raw_data')
        t.data_location = TensorProto.EXTERNAL
        for k, v in (('location', location), ('offset', at), ('length', len(raw))):
            e = t.external_data.add(); e.key = k; e.value = str(v)
        moved += 1
out = model.SerializeToString(); open(dst, 'wb').write(out)
import gzip
print(dst, f'{moved} tensors external, {kept} small kept, stub {len(out)/1e3:.0f} kB, gz {len(gzip.compress(out))/1e3:.0f} kB')
