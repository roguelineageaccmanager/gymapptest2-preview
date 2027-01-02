# Single-arm row studies

Open [index.html](index.html) locally. It shows one grip on one station at a time. The review uses Preview's canvas cutout code and simulated theme surfaces. No app files or saved setups are changed.

## Camera

Use [camera.mjs](camera.mjs) for subsequent row drawings. This is the user's selected three-quarter view, yaw +65° and elevation 32°. The grip close-up is yaw +28° and elevation 61°. Fit both poses and every grip on a station together. Use the same camera for the thumbnail. Keep the previously approved seated Leg Press pose pair intact.

## Scope

- [MG25](https://www.technogym.com/en-INT/product/pure-strength-low-row_MG25.html) is the Single-Arm Plate-Loaded Low Row. The upper pivot moves one loaded horn. The far lever stays parked and the free hand uses the fixed central support.
- [MG30](https://www.technogym.com/en-INT/product/pure-strength-row_MG30.html) is the Single-Arm Plate-Loaded Row. The reference photo and planning model show a lower pivot, one sloping inside grip, a horizontal return and a fixed centre support. The local study uses reconstructed geometry with an adjustable seat height. The travel limits are illustrative.

No width is inferred from palm direction. No automatic mapping to all four combinations on MG30. The two stations remain separate. The [manifest](manifest.json) records the current Preview path and hash of each colliding setup, the two geometry reports and the browser checks. Treat the reviewed stack Low Row base separately from its two generic width results. Keep the approved base and all existing bindings intact.

## Rebuild

From the private artwork-lab directory with Node 24 and the frozen lab dependencies, run:

```powershell
node agent-1/rows/render.mjs mg25single
node agent-1/rows/render.mjs mg30
node agent-1/rows/review.mjs <path-to-Preview-checkout>
```

The self-contained viewer can be opened without running these commands. The work is a local review only.
