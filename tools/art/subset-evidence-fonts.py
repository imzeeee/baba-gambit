"""Offline rebuild: python tools/art/subset-evidence-fonts.py <source-directory>
Requires FontTools with Brotli. See public/fonts/licenses/evidence.md for sources.
"""
import re
import sys
from pathlib import Path
from shutil import copyfile

from fontTools import subset
from fontTools.ttLib import TTFont


ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/fonts'
roster = (ROOT / 'src/story/foodRoster.ts').read_text(encoding='utf8')
names = re.findall(r"number:\s*'\d{2}',\s*name:\s*'([^']+)'", roster)
if len(names) != 17:
    raise ValueError("Check the roster format and count before rebuilding.")
# Both pens keep the original character case. 留晚市 is drawn, never typeset.
copy = ('领班怎么混进配菜筐了？东 D08别洗泥！变绿发苦了他们嫌磕碜，会连筐倒门口！'
        '别信，前辈走那天，门里飘的是炖汤味。09 号NO.0123456789 PCS')
notes = {
    'Carbon': '谁挤下头名，赏一筐好菜。你盯后门，我守筐。',
    'Chalk': '翻三天的账，防着抄箱！',
}
punctuation = set("!?,.:-/+*#()'、…：；·「」“”《》（）—％～【】")


def build(src, upstream, face):
    source = src / (upstream + '-Regular.ttf')
    font = TTFont(source, recalcTimestamp=False)
    cmap = set(map(chr, font.getBestCmap()))
    required = set(''.join(names) + copy + notes[face])
    if required - cmap:
        raise ValueError(f'{source.name} lacks {sorted(required - cmap)}')
    chars = required | (punctuation & cmap)
    opts = subset.Options()
    opts.hinting = False
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    builder = subset.Subsetter(options=opts)
    builder.populate(unicodes=list(map(ord, sorted(chars))))
    builder.subset(font)
    family = 'Coldroom ' + face
    for record in font['name'].names:
        if record.nameID in (1, 3, 4, 6):
            value = family if record.nameID != 6 else family.replace(' ', '') + '-Regular'
            record.string = value.encode(record.getEncoding())
    dest = OUT / ('coldroom-' + face.lower() + '.woff2')
    font.flavor = 'woff2'
    font.save(dest)
    subset_chars = set(map(chr, TTFont(dest).getBestCmap()))
    if chars != subset_chars or dest.stat().st_size > 50000:
        raise ValueError(f'Unexpected coverage or size for {dest.name}')
    license_name = upstream + '-OFL.txt'
    copyfile(src / license_name, OUT / 'licenses' / license_name)
    print(f'{dest.name}: {len(chars)} characters, {dest.stat().st_size} bytes, {len(names)} names')


if __name__ == '__main__':
    build(Path(sys.argv[1]), 'LongCang', 'Carbon')
    build(Path(sys.argv[1]), 'Xiaolai', 'Chalk')
