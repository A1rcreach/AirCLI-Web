"""Rasterize the manually observed structural edge and compare a registered Blender matte."""
import argparse
import json
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
OUTPUT = HERE / 'validation'
REFERENCE = Path('C:/Users/30645/AppData/Local/Temp/codex-clipboard-46ce76b4-a737-45d4-a6c3-8f1a9528242d.png')
SIZE = (1672, 654)
AA = 4
ANCHORS = {'crest': (839, 75), 'inner_crest': (839, 167), 'left_tangent': (448, 370),
           'left_foot': (580, 423), 'right_tangent': (1240, 185), 'right_tail': (1223, 442)}
THRESHOLD = 128
TARGET_IOU = .90
HOLE_NAMES = ("left eye", "A arch", "small inner opening", "under central crossover", "right eye upper", "right eye lower")

# Direct trace in source-image pixels. Each row is two handles and an endpoint.
# The source image is the only geometry input for these contours.
OUTER = [(839, 74.5),
    (872, 74.5, 914, 128, 953, 195),
    (982, 187, 1021, 177, 1050, 171),
    (1096, 161, 1143, 152, 1180, 153),
    (1216, 153.5, 1240, 162, 1240, 184),
    (1241, 220, 1170, 288, 1042, 338),
    (1080, 401, 1144, 441, 1223, 442),
    (1119, 444, 1050, 440, 982, 408),
    (910, 373, 836, 312, 782, 302),
    (743, 329, 693, 382, 651, 406),
    (608, 431, 544, 428, 488, 405),
    (463, 395, 447, 385, 448, 367),
    (449, 337, 485, 306, 518, 286),
    (574, 254, 646, 241, 707, 242),
    (762, 164, 804, 74.5, 839, 74.5)]

HOLES = [
    # Lower-left eye, between the return and rising branches.
    [(653, 317), (614, 334, 569, 349, 543, 348),
     (520, 348, 505, 336, 514, 314), (526, 280, 569, 265, 601, 258),
     (630, 251, 669, 248, 701, 254), (684, 278, 668, 300, 653, 317)],
    # Arch above the front crossing.
    [(760, 248), (785, 208, 807, 168, 839, 167),
     (866, 167, 890, 196, 908, 235), (877, 240, 843, 248, 806, 258),
     (792, 253, 767, 249, 760, 248)],
    # Small interstice left of the crossing within the arch.
    [(742, 277), (746, 271, 750, 264, 752, 260),
     (760, 261, 773, 264, 782, 265), (765, 270, 752, 274, 742, 277)],
    # Between the descending return and the front crossing beneath the star.
    [(838, 271), (852, 265, 885, 254, 913, 248),
     (929, 280, 949, 322, 962, 338), (932, 315, 882, 282, 838, 271)],
    # High right eye, split by the sweeping front edge.
    [(954, 196.5), (983, 188.5, 1021, 178.5, 1050, 172.5),
     (1081, 166, 1102, 163, 1126, 164),
     (1183, 168, 1205, 192, 1148, 250), (1111, 228, 1052, 220, 972, 227),
     (967, 218, 960, 204, 954, 196.5)],
    [(984, 237), (1040, 230, 1100, 226, 1147, 251),
     (1119, 284, 1085, 310, 1041, 337), (1019, 306, 999, 265, 984, 237)]
]

def cubic_points(path):
    a = path[0]
    yield tuple(round(v*AA) for v in a)
    for x1, y1, x2, y2, x3, y3 in path[1:]:
        n = max(10, int((abs(x3-a[0])+abs(y3-a[1]))*.75))
        for i in range(1, n+1):
            t = i/n
            u = 1-t
            yield (round(AA*(u**3*a[0]+3*u*u*t*x1+3*u*t*t*x2+t**3*x3)),
                   round(AA*(u**3*a[1]+3*u*u*t*y1+3*u*t*t*y2+t**3*y3)))
        a = (x3,y3)

def shape_image():
    return Image.new('L', (SIZE[0]*AA, SIZE[1]*AA))

def resized(image):
    return image.resize(SIZE, Image.Resampling.LANCZOS)

def trace():
    image = shape_image()
    draw = ImageDraw.Draw(image)
    draw.polygon(list(cubic_points(OUTER)), fill=255)
    for hole in HOLES:
        draw.polygon(list(cubic_points(hole)), fill=0)
    return resized(image)

def rasterize_hole(path):
    image = shape_image()
    ImageDraw.Draw(image).polygon(list(cubic_points(path)), fill=255)
    return binary(resized(image))

def binary(image):
    return image.convert('L').point([0]*THRESHOLD + [255]*(256-THRESHOLD))

def pixel_count(mask):
    return mask.histogram()[255]

def centroid(mask):
    x0, y0, x1, y1 = mask.getbbox()
    mask = mask.crop((x0, y0, x1, y1))
    count = pixel_count(mask)
    sum_x = sum(x*pixel_count(mask.crop((x,0,x+1,mask.height))) for x in range(mask.width))
    sum_y = sum(y*pixel_count(mask.crop((0,y,mask.width,y+1))) for y in range(mask.height))
    return [round(x0 + sum_x/count, 2), round(y0 + sum_y/count, 2)]

def outline(mask):
    return ImageChops.subtract(mask, mask.filter(ImageFilter.MinFilter(3)))

def nearest_outline_distance(edge, xy, limit=65):
    x, y = xy
    x0, y0, x1, y1 = max(0, x-limit), max(0, y-limit), min(SIZE[0], x+limit+1), min(SIZE[1], y+limit+1)
    distances = [(math.hypot(i+x0-x,j+y0-y), i+x0, j+y0)
                 for j in range(y1-y0) for i in range(x1-x0) if edge.getpixel((i+x0,j+y0))]
    return min(distances) if distances else (None, None, None)

def assess(reference_path, matte_path, trace_mask):
    with Image.open(reference_path) as original:
        if original.size != (1672, 941):
            raise ValueError(f'Unexpected registration source size {original.size}')
        source = original.convert('RGB').crop((0, 0, *SIZE))
    with Image.open(matte_path) as raw_matte:
        if raw_matte.size != SIZE:
            raise ValueError(f'Matte size {raw_matte.size} mismatches reference crop {SIZE}')
        if 'A' in raw_matte.getbands():
            flat_matte = Image.new('RGB', SIZE, 'black')
            flat_matte.paste(raw_matte, mask=raw_matte.getchannel('A'))
        else:
            flat_matte = raw_matte
        matte = binary(flat_matte)
    target = binary(trace_mask)
    both = ImageChops.multiply(target, matte)
    ref_only = ImageChops.subtract(target, matte)
    matte_only = ImageChops.subtract(matte, target)
    union = ImageChops.lighter(target, matte)
    ni, nu, nr, nm = map(pixel_count, (both, union, target, matte))
    if not nm:
        raise ValueError('Matte does not contain any core pixels at threshold')
    edge = outline(matte)
    anchor_limit = .015 * (ANCHORS['right_tangent'][0] - ANCHORS['left_tangent'][0])
    anchors = {}
    for name, xy in ANCHORS.items():
        dist, x, y = nearest_outline_distance(edge, xy)
        anchors[name] = {
            'reference_xy_px': xy, 'nearest_matte_edge_xy_px': [x,y] if dist is not None else None,
            'distance_to_edge_px': round(dist, 2) if dist is not None else None,
            'within_limit': dist is not None and dist <= anchor_limit
        }

    zones = {}
    # Detection rectangles are mutually exclusive for area attribution.
    for name, box in {
        'Left loop and foot': (420, 227, 705, 455), 'Crest and upper opening': (705,65,970,227),
        'Central crossings': (705,227,972,352), 'Right turn': (972,143,1255,352),
        'Lower bridge and tail': (705,352,1255,455)
    }.items():
        zn = pixel_count(union.crop(box))
        zones[name] = {'box_xyxy_px':box, 'iou': round(pixel_count(both.crop(box))/zn,4) if zn else None,
                       'reference_only_px':pixel_count(ref_only.crop(box)), 'matte_only_px':pixel_count(matte_only.crop(box))}

    open_spaces = {}
    for name, path in zip(HOLE_NAMES, HOLES):
        cavity = ImageChops.subtract(rasterize_hole(path), target)
        room = pixel_count(cavity)
        filled = pixel_count(ImageChops.multiply(cavity, matte))
        open_spaces[name] = {'reference_interior_px':room, 'model_occlusion_px':filled,
                             'reference_space_kept_fraction':round(1-filled/room,4) if room else None}

    render_centroid, reference_centroid = centroid(matte), centroid(target)
    report = {
        'source_image': reference_path.name, 'source_crop_xyxy_px': [0,0,*SIZE],
        'reference_mask_method': 'Manually traced Bézier boundary and negative spaces, line-art judgment on a luminous composite. Includes dim glass, excludes outer orbit, star, glow and typography.',
        'model_mask_method': 'Registered flat silhouette pass, threshold display luminance at 128 / 255.',
        'metric_caveat': 'Edges hidden by halo/transparency are interpretive. Nearest-edge distances measure registration, not material, 3D fidelity or exact landmark correspondence.',
        'iou': round(ni/nu, 6), 'iou_target': TARGET_IOU, 'iou_passed': ni/nu >= TARGET_IOU,
        'intersection_area_px': ni, 'union_area_px': nu, 'reference_area_px': nr, 'matte_area_px': nm,
        'reference_only_px': pixel_count(ref_only), 'matte_only_px':pixel_count(matte_only),
        'reference_bbox_xyxy_px': target.getbbox(), 'matte_bbox_xyxy_px': matte.getbbox(),
        'centroid_reference_xy_px': reference_centroid, 'centroid_matte_xy_px': render_centroid,
        'centroid_shift_xy_px': [round(m-r,2) for m,r in zip(render_centroid,reference_centroid)],
        'anchor_limit_px': round(anchor_limit,2), 'anchors': anchors, 'zones': zones, 'negative_spaces': open_spaces
    }
    (OUTPUT/'front_mask_validation.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf-8')

    # Full 1:1 source coordinates preserved. Add legend outside the reference crop.
    overlay = source.point(lambda v: round(v*.50))
    for mask, colour, opacity in [(both,'#91a8c9',.25), (ref_only,'#ffad57',.80), (matte_only,'#4edbff',.80)]:
        overlay.paste(colour, (0,0,*SIZE), mask.point(lambda v:int(v*opacity)))
    overview = Image.new('RGB', (SIZE[0], SIZE[1]+91), '#080b14')
    overview.paste(overlay)
    draw = ImageDraw.Draw(overview)
    def typeface(name, size):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            return ImageFont.load_default(size=size)
    title = typeface("segoeuib.ttf", 27)
    body = typeface("segoeui.ttf", 16)
    number = typeface("segoeui.ttf", 26)
    draw.line((0, SIZE[1], SIZE[0], SIZE[1]), fill='#343e58')
    draw.text((29, 665), 'AIRCREACH   /   FRONT REGISTRATION', fill='#f4f6ff', font=title)
    draw.text((30, 705), 'Core geometry   ·   1672 × 654 px   ·   Orthographic', fill='#aeb9d1', font=body)
    for x, label, colour in [(627,'Reference only','#ffad57'), (799,'Blender only','#4edbff'), (954,'Overlap','#91a8c9')]:
        draw.rounded_rectangle((x,681,x+15,696), radius=3, fill=colour)
        draw.text((x+24,677), label, fill='#e0e7f6', font=body)
    draw.text((SIZE[0]-30, 665), f'{ni/nu:.1%} IoU', fill='#f4f6ff', font=number, anchor='ra')
    draw.text((SIZE[0]-30, 705), '90% silhouette target', fill='#aeb9d1', font=body, anchor='ra')
    overview.save(OUTPUT/'front_overlay_reference.png')
    return report

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reference', type=Path, default=REFERENCE)
    parser.add_argument('--matte', type=Path, default=OUTPUT/'matte.png')
    parser.add_argument('--trace-only', action='store_true')
    args = parser.parse_args()
    OUTPUT.mkdir(exist_ok=True)
    mask = trace()
    mask.save(OUTPUT/'reference-mask.png')
    if not args.trace_only:
        report = assess(args.reference, args.matte, mask)
        print(json.dumps({k:report[k] for k in ('iou','iou_passed','centroid_shift_xy_px','zones')}))

if __name__ == '__main__':
    main()
