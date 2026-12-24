"""Make the WebP assets and verify the exported GLB before copying it."""

import json
import shutil
import struct
from pathlib import Path

from PIL import Image


HERE = Path(__file__).resolve().parent
WEB = HERE.parents[2]/'src/assets/brand/horizon'


def glb_info(path):
    data = path.read_bytes()
    assert struct.unpack_from('<4sII', data) == (b'glTF', 2, len(data))
    length, chunk_type = struct.unpack_from('<I4s', data, 12)
    assert chunk_type == b'JSON'
    contents = json.loads(data[20:20+length])
    primitives = [p for m in contents['meshes'] for p in m['primitives']]
    names = [n.get('name', '') for n in contents['nodes']]
    assert sum('swept optical glass' in name or 'Möbius ribbon' in name for name in names) == 2
    assert sum('COLOR_0' in p['attributes'] for p in primitives) >= 2
    assert not contents.get('cameras') and 'KHR_lights_punctual' not in contents.get('extensionsUsed', [])
    return {
        'size_bytes': len(data),
        'nodes': len(names),
        'meshes': len(contents['meshes']),
        'triangles': sum(contents['accessors'][p['indices']]['count']//3 for p in primitives if 'indices' in p),
        'extensions': contents.get('extensionsUsed', []),
    }


if __name__ == '__main__':
    asset = HERE/'aircreach-horizon.glb'
    report = glb_info(asset)
    WEB.mkdir(parents=True, exist_ok=True)
    with Image.open(HERE/'aircreach-horizon.png') as source:
        hero = source.convert('RGB')
        hero.thumbnail((1600,900), Image.Resampling.LANCZOS)
        hero.save(WEB/'aircreach-horizon.webp', quality=91, method=6)
    with Image.open(HERE/'aircreach-horizon-transparent.png') as source:
        mark = source.convert('RGBA')
        assert mark.getchannel('A').getextrema() == (0,255)
        mark.thumbnail((1280,600), Image.Resampling.LANCZOS)
        mark.save(WEB/'aircreach-horizon-symbol.webp', quality=92, method=6)
    shutil.copy2(asset, WEB/asset.name)
    for image in WEB.glob('*.webp'):
        with Image.open(image) as encoded:
            encoded.verify()
        print(image.name, image.stat().st_size, 'bytes')
    print(json.dumps(report, indent=2))
