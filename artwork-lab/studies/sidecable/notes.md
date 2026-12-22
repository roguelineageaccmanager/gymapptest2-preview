# Single-arm work beside a tower

[Motion studies](../../comparisons/sidecable/sheet.png) · [Measured poses](../../comparisons/sidecable/views.json) · [Agent 1 bindings](bindings.json) · [Station sources](../mq0b/notes.md) · [Fitted cuff](../crosscable/notes.md)

External rotation uses the far arm with the elbow close to the side and a pulley at elbow height. The whole scene is mirrored to show the left hand and keep the outlet on the same side of all panels. The chest fly sweeps the right hand across the chest from the working-side outlet. The behind-the-back lateral raise takes its load from a low opposite outlet. A rear view exposes its route. All three exercises show the resting hand beside the thigh and both feet.

The cuff clips to a fitted 57 mm wide band just above the wrist and the hand stays open. The moulded D and webbing handles use separate rigid and textile frames and wrapped fingers. The full view can place the moving cable over a limb in projection. Use the larger details to distinguish the contact. Carriage detents, cuff size and internal routing are illustrative.

Run `node artwork-lab/studies/build.mjs sidecable` from the repository root. Eight studies passed 808 sampled poses and 24 endpoint and detail mesh inspections for joint geometry, grip or cuff fit, shoe contact and cable movement. A separate 11-position check per study measured at least 12 mm from the cable and stop envelope to the arm surface vertices. All 32 exports and 24 masters passed alpha, size and edge checks. Visually inspected full-size crops and reductions at 480, 192, 96, 64 and 48 px. Lint passed. All three base IDs and eight attachment setups matched Agent 1. These are local candidates.
