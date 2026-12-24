# AirCreach Folded Horizon

This is an archived Blender modeling study. It reshapes the A into an asymmetric crest that lifts, folds through one crossing and extends into a long reach. The small guiding light sits at the depth exchange. A custom three-quarter view shows the surfaces and cross-section.

## Current files

- `aircreach-folded-horizon.blend` is the editable Blender project. The crest and folded reach each have cyclic shape-key motion.
- `aircreach-folded-horizon.png` is the signature render.
- `aircreach-folded-horizon-angle.png` shows the model from a sculptural three-quarter view.
- `aircreach-folded-horizon-motion-study.jpg` shows five sampled positions from the six-second Blender motion.
- `build_folded_horizon.py` regenerates the Blender project and the two review renders.

The render study is for model review. This revision does not generate webpage assets.

## Regenerate

With Blender 5.3 installed, run:

```powershell
& "D:\App\Office\Blender 5.3\blender.exe" -b -t 8 --python ".\brand-kit\archive\meridian\build_folded_horizon.py"
```

The older Meridian draft remains in the folder under `aircreach-meridian-previous-study.*` for comparison.
