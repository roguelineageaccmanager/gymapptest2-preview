# Rebuild the transparent guide

This offline tool uses the **source** folder in the original Gym-Tracker-Library.zip, including its mesh definitions, joint solver, camera setup, ink shader and variant list. The runtime has no new dependencies. The source archive stays outside the repository. Use a fresh scratch directory beside the checkout for each build. Use Node 24, Three.js r187, sharp 0.35.6 and the app's Playwright Chromium installation. Three and sharp resolve from the parent node_modules directory.

Run from the repository root. In this example the archive is unpacked at ../library. Extract commit 03858f23aa5c32d9f35d451d87b94b57f2decf23 into ../recovered before export. The recovered.json list supplies complete image sets from that tree.

```powershell
node tools/guide-art/prepare.mjs ../library/source/tools/guide-media ../original
node tools/guide-art/prepare.mjs ../library/source/tools/guide-media ../study --studies
$renderArgs = @('--three','../node_modules/three','--playwright','node_modules','--gpu','d3d11','--look','b','--size','448')
node ../original/render.mjs @renderArgs --out ../fresh
node ../original/render.mjs @renderArgs --out ../fresh --variants ../original/pairs.json
node ../study/render.mjs @renderArgs --out ../custom --keys ../study/selection.json
node ../study/render.mjs @renderArgs --out ../custom --variants ../study/cables.json
node ../study/render.mjs @renderArgs --out ../custom --variants ../study/handles.json
node tools/guide-art/export.mjs ../original ../fresh ../custom ../staged ../recovered
```

D3D11 is for Windows. Omit the GPU option to use the renderer's software backend. Allocating disjoint key lists to multiple renderer processes is safe. For variants the selection key is the three fields in pairs.json joined by a vertical bar.

The export reads the tracked paths. Each PNG comes from an RGBA framebuffer with transparent clear color, geometry coverage, and a supersampled ink pass. The original build script that flattens the artwork to RGB is never run. The later setup poses, additional exercises and historical grip drawings that have no matching source rig use their existing RGBA pixels. Each WebP is lossless. The staging pass checks dimensions, alpha channel, transparent and opaque pixels and antialiased coverage. Inspect audit.csv for edge bounds. Intentional close-ups, clipped cable towers and long barbells can reach the edge of a frame.

Use an empty staging directory if changing the code or dependencies. Check the export exit status and compare the audit with the tracked inventory before copying staged assets/guide into the checkout. Run npm run sw-hash, lint, unit tests and the phone UI suite after replacing the files. Do not run the old index builder over Agent A's catalog.
