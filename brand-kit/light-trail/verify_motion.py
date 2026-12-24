"""Run after loading the saved file with Blender -b ... --python verify_motion.py.

Only the timeline in this process is advanced. The project is never saved.
All measurements use Blender's evaluated meshes, not a copy of the rig math.
"""
import json
from pathlib import Path

import bpy
import numpy as np


OUTPUT = Path(__file__).resolve().parent / "validation" / "motion.json"
PARTS = (
    "01  /  A   ·   Ascending crest",
    "02  /  Flight   ·   Half-turn",
    "03  /  Reach   ·   Leading edge",
    "04  /  Reach   ·   Return facet",
)
VERTEX = (2 * 52 - 1) * 32
SCALE = 100.0  # 1672 x 654 reference projection
EPS = 2e-6


def xyz(obj):
    pts = np.empty((len(obj.data.vertices), 3), dtype=np.float32)
    obj.data.vertices.foreach_get("co", pts.ravel())
    matrix = np.asarray(obj.matrix_world)
    if np.array_equal(matrix, np.eye(4)):
        return pts
    return pts @ matrix[:3, :3].T + matrix[:3, 3]


def project(point):
    return np.array((836.0, 327.0)) + np.asarray(point)[:2] * (SCALE, -SCALE)


def peak_length(delta):
    return float(np.sqrt(np.max(np.sum(delta * delta, axis=-1))))


def seam(samples):
    """Corresponding values and first differences on each side of the seam."""
    a, b, c = (samples[i] for i in (0, 1, 2))
    x, y, z = (samples[i] for i in (240, 241, 242))
    return {
        "positions_1_241": peak_length(b-y),
        "positions_2_242": peak_length(c-z),
        "forward_velocity_error": peak_length((c-b)-(z-y)),
        "backward_velocity_error": peak_length((b-a)-(y-x)),
        "central_velocity_error": peak_length(((c-a)-(z-x))*0.5),
    }


def modifier_status(obj):
    status = {"enabled": False}
    for mod in obj.modifiers:
        if mod.type != "NODES" or not mod.node_group:
            continue
        tree = mod.node_group
        slider = next((s for s in tree.interface.items_tree if s.name == "Motion Strength"), None)
        if not slider:
            continue
        amp = getattr(mod.properties.inputs, slider.identifier).value
        status = {
            "group": tree.name,
            "strength": amp,
            "enabled": mod.show_viewport and mod.show_render and amp > 0,
            "uses_scene_time": any(n.type == "INPUT_SCENE_TIME" for n in tree.nodes),
            "deforms_vertices": any(n.type == "SET_POSITION" for n in tree.nodes),
        }
    return status


def emission(material):
    node = next(n for n in material.node_tree.nodes if n.type == "EMISSION")
    return node.inputs["Strength"].default_value


def verify(sc):
    objects = sc.objects
    body = [objects[n] for n in PARTS]
    crest, _, lip, _ = body
    anchor = objects["Star   /   bound to crossing"]
    core = objects["Sirius   /   core"]
    lamp = objects["Guiding point   /   local light"]
    rays = [objects["Star   /   ray " + str(k)] for k in range(1, 5)]
    master = objects["01   Signature   /   Master"]
    fixed = [master, *(o for o in bpy.data.collections["07    AIRCREACH   /   custom lettering"].objects
                       if o.visible_camera)]
    cards = [o for o in objects if o.animation_data and o.animation_data.action
             and o.type == "MESH" and not o.visible_camera]
    mats = {
        "star": core.active_material,
        "diffraction": rays[0].active_material,
        "wake": objects["Far passage   /   inclined orbit"].active_material,
    }
    raw = {o: xyz(o) for o in body}
    crown_id = int(np.argmax(raw[crest][:, 1]))
    rest_height = float(np.ptp(raw[crest][:, 1])) * SCALE
    rest_apex = raw[crest][crown_id]
    rigs = {o.name: modifier_status(o) for o in objects if o in body or o.name.startswith("Edge light")}
    parts = {o: {
        "vertices": len(raw[o]), "faces": len(o.data.polygons), "same_counts": True,
        "max_travel_world": 0.0, "max_travel_xy_px": 0.0, "max_depth_change_world": 0.0,
        "max_step_world": 0.0,
    } for o in body}
    saved = {o: {} for o in body}
    previous, signed_heights, crown_travel, crossing, star_xy = {}, [], [], [], []
    star_errors, child_errors, lamp_errors = [], [], []
    energy = {k: [] for k in (*mats, "bounce")}
    card_samples = {o: [] for o in cards}
    fixed_error = 0.0
    fixed_matrices = np.asarray([o.matrix_world for o in fixed])

    for f in range(243):
        sc.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        for obj in body:
            current = obj.evaluated_get(dg)
            points = xyz(current)
            data = parts[obj]
            if points.shape != raw[obj].shape or not np.isfinite(points).all():
                raise ValueError(f"{obj.name} has invalid vertices on frame {f}")
            data["same_counts"] &= len(current.data.polygons) == data["faces"]
            if f in (0, 1, 2, 240, 241, 242):
                saved[obj][f] = points
            if f == 121:
                data["rest_error_world"] = peak_length(points - raw[obj])
            if 1 <= f <= 240:
                delta = points - raw[obj]
                for key, amount in (
                    ("max_travel_world", peak_length(delta)),
                    ("max_travel_xy_px", SCALE * peak_length(delta[:, :2])),
                    ("max_depth_change_world", float(np.abs(delta[:, 2]).max())),
                ):
                    if amount > data[key]:
                        data[key] = amount
                        if key == "max_travel_world":
                            data["largest_travel_frame"] = f
                if obj == crest:
                    signed_heights.append(float(points[:, 1].max() - rest_apex[1]) * SCALE)
                    crown_travel.append((points[crown_id] - rest_apex) * SCALE)
                elif obj == lip:
                    crossing.append(points[VERTEX])
            if 2 <= f <= 241:
                data["max_step_world"] = max(data["max_step_world"], peak_length(points - previous[obj]))
            previous[obj] = points

        def location(obj):
            return np.asarray(obj.evaluated_get(dg).matrix_world.translation)

        if 1 <= f <= 240:
            origin = location(anchor)
            star_xy.append(project(origin))
            star_errors.append(origin - crossing[-1] - (0, 0, 0.027))
            child_errors.extend(location(child) - origin for child in [core, *rays])
            lamp_errors.append(location(lamp) - origin - (0, 0, 0.12))
            fixed_now = np.asarray([o.evaluated_get(dg).matrix_world for o in fixed])
            fixed_error = max(fixed_error, float(np.abs(fixed_now - fixed_matrices).max()))
        for key, material in mats.items():
            energy[key].append([emission(material.evaluated_get(dg))])
        energy["bounce"].append([lamp.evaluated_get(dg).data.energy])
        for card in cards:
            card_samples[card].append(location(card))

    for obj in body:
        parts[obj]["seam_world"] = seam(saved[obj])
    lights = {}
    for key, samples in energy.items():
        values = np.asarray(samples)
        visible = values[1:241, 0]
        lights[key] = {"peak_frame": int(np.argmax(visible)) + 1, "min": float(visible.min()),
                       "max": float(visible.max()), "seam": seam(values)}
    panels = {}
    for obj, samples in card_samples.items():
        values = np.asarray(samples)
        panels[obj.name] = {"max_travel_world": peak_length(values[1:241] - values[121]),
                            "seam_world": seam(values)}

    crown_xy = peak_length(np.asarray(crown_travel)[:, :2])
    max_height = max(abs(min(signed_heights)), abs(max(signed_heights)))
    limit = rest_height * 0.015
    parent_ok = (anchor.parent == lip and anchor.parent_type == "VERTEX" and
                 anchor.parent_vertices[0] == VERTEX and all(o.parent == anchor for o in [core, *rays, lamp]))
    star = {
        "parent_verified": parent_ok, "vertex": anchor.parent_vertices[0],
        "target_vertex": VERTEX, "xy_px_121": star_xy[120].tolist(),
        "max_anchor_offset_error_world": peak_length(np.asarray(star_errors)),
        "max_core_or_ray_offset_error_world": peak_length(np.asarray(child_errors)),
        "max_light_offset_error_world": peak_length(np.asarray(lamp_errors)),
        "max_drift_from_reference_px": peak_length(np.asarray(star_xy) - (838., 271.)),
    }
    externals = sorted(set(bpy.utils.blend_paths(absolute=True, packed=False)))
    fps = sc.render.fps / sc.render.fps_base
    checks = {
        "eight_seconds_at_30fps": (sc.frame_start, sc.frame_end, fps, sc.frame_step) == (1, 240, 30, 1),
        "no_unpacked_file_dependencies": not externals,
        "geometry_nodes_active": all(v["enabled"] and v["uses_scene_time"] and v["deforms_vertices"]
                                     for v in rigs.values()),
        "constant_mesh_counts": all(d["same_counts"] for d in parts.values()),
        "reference_pose_121": all(d["rest_error_world"] <= EPS for d in parts.values()),
        "periodic_geometry_and_velocity": all(max(d["seam_world"].values()) <= EPS for d in parts.values()),
        "all_parts_move_in_3d": all(min(d["max_travel_xy_px"], d["max_depth_change_world"]) > EPS
                                   for d in parts.values()),
        "crown_within_1_5_percent": max(max_height, crown_xy) <= limit,
        "star_bound_to_crossing": parent_ok and star["max_drift_from_reference_px"] <= 0.1
            and max(star[k] for k in star if k.endswith("_error_world")) <= EPS,
        "star_peaks_at_121": all(lights[k]["peak_frame"] == 121 and lights[k]["min"] < lights[k]["max"]
                                 for k in ("star", "diffraction", "bounce")),
        "late_wake_peak": 196 <= lights["wake"]["peak_frame"] <= 240,
        "moving_cards": bool(panels) and all(d["max_travel_world"] > EPS for d in panels.values()),
        "periodic_lighting_and_velocity": all(max(d["seam"].values()) <= EPS for d in lights.values())
            and all(max(d["seam_world"].values()) <= EPS for d in panels.values()),
        "camera_and_lettering_fixed": fixed_error <= EPS,
    }
    return {
        "passed": all(checks.values()), "checks": checks, "seam_error_tolerance": EPS,
        "project": Path(bpy.data.filepath).name, "blender": bpy.app.version_string,
        "timeline": {"start": sc.frame_start, "end": sc.frame_end, "fps": fps,
                     "frames_sampled": 240, "additional_seam_frames": [0, 241, 242],
                     "markers": {m.frame: m.name for m in sc.timeline_markers}},
        "external_dependencies": externals, "rigs": rigs,
        "geometry": {o.name: d for o, d in parts.items()},
        "crown": {
            "rest_vertex": crown_id, "rest_xy_px": project(rest_apex).tolist(),
            "crest_height_px": rest_height, "limit_px": limit,
            "tracked_vertex_max_xy_drift_px": crown_xy,
            "silhouette_top_signed_change_px_up_positive": [min(signed_heights), max(signed_heights)],
            "max_height_change_percent": max_height * 100 / rest_height,
        },
        "star": star, "energy": lights, "animated_cards": panels,
        "camera_and_lettering_max_transform_error": fixed_error,
    }


if __name__ == "__main__":
    scene = bpy.context.scene
    initial, subframe = scene.frame_current, scene.frame_subframe
    try:
        report = verify(scene)
    finally:
        scene.frame_set(initial, subframe=subframe)
    OUTPUT.parent.mkdir(exist_ok=True, parents=True)
    OUTPUT.write_text(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf8")
    print("Motion report:", OUTPUT, report["checks"], flush=True)
    if not report["passed"]:
        raise RuntimeError("Motion checks failed: " + ", ".join(k for k, v in report["checks"].items() if not v))
