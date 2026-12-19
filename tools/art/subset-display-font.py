"""Build the locally hosted display subset from an official Fusion Pixel release zip.

Usage: python tools/art/subset-display-font.py path/to/release.zip
Requires offline fontTools + brotli; neither is a game/runtime dependency.
The upstream archive and complete notices must be retained by the build operator.
"""
import hashlib
import io
import json
import sys
import zipfile
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
archive = Path(sys.argv[1])
with zipfile.ZipFile(archive) as z:
    raw = z.read('fusion-pixel-12px-proportional-zh_hans.ttf.woff2')
    assert hashlib.sha256(raw).hexdigest() == '36af87a9bfee40173d7eff551558f02258a98304b1ec74dab4773e9931682fc7', 'Use official 2026.11.10 source'
    font = TTFont(io.BytesIO(raw))
    chars = set(range(32, 127))
    for path in (ROOT / 'src').rglob('*'):
        if path.suffix in ('.ts', '.tsx'):
            chars.update(map(ord, path.read_text(encoding='utf-8')))
    chars &= set(font.getBestCmap())
    options = subset.Options()
    options.flavor, options.hinting, options.recalc_timestamp = 'woff2', False, False
    builder = subset.Subsetter(options=options)
    builder.populate(unicodes=sorted(chars))
    builder.subset(font)
    for name in font['name'].names:
        if name.nameID in (1, 3, 4, 6, 16, 17):
            value = 'Regular' if name.nameID == 17 else 'ColdroomDisplay' if name.nameID == 6 else 'Coldroom Display'
            name.string = value.encode(name.getEncoding(), errors='replace')
    target = ROOT / 'public/fonts'
    target.mkdir(parents=True, exist_ok=True)
    font.flavor = 'woff2'
    font.save(target / 'coldroom-display.woff2')
    for name in z.namelist():
        if name.endswith('.txt'):
            output = target / 'licenses' / name
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_bytes(z.read(name))
    print(json.dumps({'glyphs': len(chars), 'bytes': (target / 'coldroom-display.woff2').stat().st_size}))
