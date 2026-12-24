"""Make the two inspection sheets, using Cycles outputs only for the artwork.
Run after build.py final and poses. Pillow is the only non-stdlib dependency.
"""
import argparse
import json
import tempfile
import math
import statistics
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from validate import REFERENCE, SIZE, OUTPUT

ROOT = Path(__file__).resolve().parent
POSES = Path(tempfile.gettempdir()) / 'aircreach-prism'
PAPER = '#050811'
LINE = '#26334b'
ICE = '#95beff'
BONE = '#eef4ff'
MUTED = '#adbbd5'
MONO = 'consola.ttf'
BODY = 'msyh.ttc'
TITLE = 'msyhl.ttc'


def label(draw, position, string, size, fill=BONE, face=BODY, right=False):
    font = ImageFont.truetype(face, size)
    draw.text(position, string, font=font, fill=fill, anchor='rm' if right else 'lm')


def motion(poses):
    beats = [(1, '静息', '双环初展'), (31, '卷入', '左环聚光'),
             (79, '升力', '切光沿脊上行'), (121, '交汇', '星点达到峰值'),
             (172, '翻转', '右环抬升'), (211, '滑翔', '尾迹舒展')]
    w, h, gap, pad = 920, 460, 20, 32
    row = h + 74
    W, H = w*2 + gap + pad*2, row*3 + 118
    page = Image.new('RGB', (W, H), PAPER)
    d = ImageDraw.Draw(page)
    label(d, (pad, 51), '光之航迹', 38, face=TITLE)
    label(d, (pad+186, 55), 'A I R C R E A C H    /    M O T I O N', 20, ICE, MONO)
    label(d, (W-pad, 55), '08.00 s     /     30 fps     /     240 frames', 22, MUTED, MONO, True)
    for i, (f, title, action) in enumerate(beats):
        x = pad + (i%2)*(w+gap)
        y = 98 + (i//2)*row
        img = Image.open(poses / f'frame-{f:03d}.png').convert('RGB')
        assert img.width == img.height*2
        page.paste(img.resize((w, h), Image.Resampling.LANCZOS), (x, y))
        d.line((x, y, x+w-1, y), fill=LINE, width=1)
        a = y + h + 29
        label(d, (x+5, a), f'F{f:03d}', 23, ICE, MONO)
        label(d, (x+101, a), title, 24)
        label(d, (x+183, a), action, 19, MUTED)
        label(d, (x+w-5, a), f'{(f-1)/30:05.2f} s', 22, ICE if f==121 else MUTED, MONO, True)
    page.save(ROOT/'AirCreach - Motion.png')


def levels(img, rect):
    crop = img.crop(rect)
    raw = list(crop.getdata())
    luma = [.2126*r + .7152*g + .0722*b for r,g,b in raw]
    light = sorted(v for v in luma if v>=36)
    return dict(rect=rect, visible_pct=round(100*len(light)/len(raw),2),
                median=round(statistics.median(light),2), p95=round(light[math.ceil(.95*len(light))-1],2),
                bright_pct=round(100*sum(v>200 for v in light)/len(light),2),
                mean_srgb_visible=[round(sum(rgb[i] for rgb,v in zip(raw,luma) if v>=36)/len(light),2) for i in range(3)])


def compare(reference):
    source = Image.open(reference).convert('RGB').crop((0, 0, *SIZE))
    result = Image.open(ROOT/'AirCreach.png').convert('RGB').resize(SIZE, Image.Resampling.LANCZOS)
    w,h = SIZE
    page = Image.new('RGB', (w, (h+76)*2), PAPER)
    d = ImageDraw.Draw(page)
    stats = {'interpretation': 'Display luma computed in sRGB code values using .2126 R + .7152 G + .0722 B. Visible >= 36. Bright > 200 relative to visible. Includes optical effects, tested at 1672 x 654. Rectangles are not silhouette masks.'}
    samples = {'main': (448,74,1241,443), 'left_turn': (448,308,657,426),
               'top': (760,74,916,202), 'star': (727,234,944,323),
               'right_turn': (1040,148,1241,342), 'tail': (950,358,1224,448)}
    for i,(key,img,name,mode) in enumerate([
            ('source',source,'设计参考','SUPPLIED REFERENCE    /    UPPER PANEL'),
            ('blender',result,'三维重构','BLENDER   ·   CYCLES    /    FRAME 121')]):
        y = i*(h+76)
        label(d,(30,y+38), f'0{i+1}',24,ICE,MONO)
        label(d,(95,y+37), name,26)
        label(d,(w-30,y+39),mode,21,MUTED,MONO,True)
        d.line((0,y+75,w,y+75),fill=LINE)
        page.paste(img,(0,y+76))
        stats[key] = {part:levels(img,rect) for part,rect in samples.items()}
    page.save(OUTPUT/'Comparison.png')
    (OUTPUT/'light.json').write_text(json.dumps(stats, indent=2)+'\n',encoding='utf-8')
    print({k:stats[k]['main'] for k in ['source','blender']})


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--reference',type=Path,default=REFERENCE)
    cli.add_argument('--poses',type=Path,default=POSES)
    cli.add_argument('--sheet',choices=['motion','compare','both'],default='both')
    opts=cli.parse_args()
    if opts.sheet != 'motion': compare(opts.reference)
    if opts.sheet != 'compare': motion(opts.poses)

