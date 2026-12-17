# Rebuilding the position illustrations

The Preview build ships static transparent WebPs. The app does not load Three.js or the offline drawing tools. The guide uses the selected attachment and position to choose the correct filenames. Keep those IDs stable.

## Source and render

Use the original Gym Tracker flat library source from `Gym-Tracker-Library.zip`. Unpack its `source/tools/guide-media/render` directory outside the web checkout. The renderer reads the original `figure.mjs`, `man.mjs`, `flesh.mjs`, `kit.mjs` and `lines.mjs`. It adapts them in memory. Keep the unmodified originals for subsequent runs.

Use Node 24 and the project's Playwright Chromium. Install Three.js in a scratch directory. From the repository root in PowerShell, with the archive extracted to `../library`, run

```powershell
npm ci --ignore-scripts
npx playwright install chromium
npm install --prefix ../position-deps --no-save three@0.187.0
$env:GYM_ART_RIG = '../library/source/tools/guide-media/render'
node tools/position-art.mjs --three ../position-deps/node_modules/three
```

If Three.js resolves from the checkout or a parent directory, omit `--three`. Pass `--rig` to override the source location. Use `--gpu swiftshader` where D3D11 is unavailable. Playwright intercepts the offline renderer's requests and responds only with the listed modules.

Use `--only '^(machine low row|plate loaded low row)--'` to rebuild a subset. This regular expression matches the normalized exercise name, two hyphens and the position ID. A fixed extension has an undefined position. Run the full export after any shared figure or camera change.

## Geometry and review

- `tools/position-art.mjs` defines the machines, both poses and independent left/right contact points in metres. The figure faces positive Z. The original skeleton supplies the limb lengths. Each hand closes 60 mm beyond the wrist, on a physical segment of the selected handle.
- `tools/position-scene.mjs` fits one perspective camera around both poses. It projects the same hand meshes into a closer view that omits part of the empty space between handles, retaining relative width. Foot buttons use the same feet and board, viewed normal to the sled. Each thumbnail uses the start render.
- `tools/render-positions.mjs` derives the export list from the setup menus and media resolver. It preserves alpha at the shader samples, including antialiased contours. The exported full frames are 480 px square, thumbnails are 160 px and buttons are 192 px.
- Current scope is 78 grip selections and 15 foot placements. Four leg extensions and two fixed stance presses have no choice button. This produces 390 files for 99 start/finish pairs. The renderer stops on a missed wrist or ankle, clipping, an empty frame or a missing output path.
- Review the full-size poses and the narrow selector separately. Inspect both hands, knee supports, roller contact, plates, cable terminations, unloaded limbs and the relative spacing of the positions. Confirm the selected attachment survives changes to the grip or independent straps switch. Test with synthetic accounts only.

Mechanical references include the [Rogue T-bar assembly drawing](https://assets.roguefitness.com/instructions/IS0180/IS0180_CUST_INSTR_V1), [Hammer Strength assisted dip/chin](https://shop.lifefitness.com/products/hammer-strength-select-assist-dip-chin), [iso-lateral low row](https://shop.lifefitness.com/products/hammer-strength-plate-loaded-iso-lateral-low-row), [Life Fitness leg extension](https://www.lifefitness.com/en-us/catalog/strength-training/selectorized/axiom-series-leg-extension-leg-curl), [linear leg press](https://www.lifefitness.com/en-gb/catalog/strength-training/plate-loaded/life-fitness-linear-leg-press) and [incline press](https://www.lifefitness.com/en-us/catalog/strength-training/plate-loaded/life-fitness-incline-press). Stations are illustrative. Pivot locations and available handles differ by model.

## Verify Preview

```powershell
npm run sw-hash
npm run sw-hash -- --check
npm run lint
npm test
npx playwright test -c playwright.ui.config.js --workers=1
```

Include the generated `Version` and `sw.js` with the images. Keep the display version unchanged. Compare the Preview head and published fingerprint with the publication owner before integrating.
