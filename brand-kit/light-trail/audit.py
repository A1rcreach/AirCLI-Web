"""Check the evaluated sculpture for overlap, closed edges and positive volume.
Run with build.py -- check, or against the saved blend via --python audit.py.
"""
import bmesh
import bpy
import itertools
import json
from pathlib import Path
from mathutils.bvhtree import BVHTree

SAMPLE = (1, 31, 61, 91, 121, 151, 181, 211, 241)
if 'objs' in globals():
    scene, pieces, folder = sc, objs, ROOT
    frames = SAMPLE
else:
    scene = bpy.context.scene
    sculpture = next(c for c in scene.collection.children if c.name.startswith('01 '))
    pieces = sorted((o for o in sculpture.objects if o.type == 'MESH'), key=lambda o:o.name)
    folder = Path(bpy.data.filepath).resolve().parent
    frames = range(scene.frame_start, scene.frame_end+2)
assert len(pieces)==4


def analyze(frame):
    scene.frame_set(frame)
    dg = bpy.context.evaluated_depsgraph_get()
    meshes = []
    result = {}
    for o in pieces:
        bm = bmesh.new()
        bm.from_mesh(o.evaluated_get(dg).data)
        bm.transform(o.matrix_world)
        bm.faces.ensure_lookup_table()
        tree = BVHTree.FromBMesh(bm)
        verts = [set(face.verts) for face in bm.faces]
        overlaps = [(a,b) for a,b in tree.overlap(tree) if a<b and verts[a].isdisjoint(verts[b])]
        data = dict(non_manifold=sum(not e.is_manifold for e in bm.edges),
                    self_contact_pairs=len(overlaps), signed_volume=round(bm.calc_volume(signed=True),7))
        if overlaps:
            data['first_contact_center'] = list(bm.faces[overlaps[0][0]].calc_center_median())
        result[o.name[:2]] = data
        meshes.append((bm,tree))
    pairs = {f'{i+1}/{j+1}': len(meshes[i][1].overlap(meshes[j][1]))
             for i,j in itertools.combinations(range(len(meshes)),2)}
    for bm,_ in meshes: bm.free()
    return dict(solids=result, intersecting_solid_pairs={k:v for k,v in pairs.items() if v})

details, problems = {}, {}
minimum_volume = float('inf')
for i,frame in enumerate(frames):
    report = analyze(frame)
    solids = report['solids'].values()
    minimum_volume = min(minimum_volume,*[r['signed_volume'] for r in solids])
    if frame in SAMPLE: details[frame] = report
    if report['intersecting_solid_pairs'] or any(r['non_manifold'] or r['self_contact_pairs'] or r['signed_volume']<=0 for r in solids):
        problems[frame] = report
        print('Geometry issue in frame',frame,flush=True)
    if i % 30 == 0:
        print('Checked frame',frame,flush=True)
data = {'passed': not problems, 'frames_tested':len(frames), 'range': [min(frames),max(frames)],
        'minimum_world_volume':minimum_volume, 'problems':problems, 'representative_frames':details}
destination=folder/'validation'/'geometry.json'
destination.write_text(json.dumps(data,indent=2)+'\n',encoding='utf-8')
print(f'{len(frames)} frames, {len(problems)} with geometry issues. {destination}',flush=True)
if problems: raise RuntimeError('Geometry verification failed')

