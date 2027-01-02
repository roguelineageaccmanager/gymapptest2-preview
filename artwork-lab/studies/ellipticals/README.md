# Excite Live elliptical pair

The `elliptical` binding uses DFH-DGE Synchro. The `variable stride elliptical` binding uses DFF-DGE Vario. The two poses on the latter deliberately change horizontal separation from 220 to 486 mm. The user stays on both platforms and the moving handles throughout each stride.

## Reference and geometry

* [Synchro specification](https://media.wpd.digital/qicraft/uploads/sites/11/2020/08/Excite-live-Synchro-specs.pdf#page=1) gives a nominal 2180 × 700 × 1685 mm envelope. A rear crank with 256 mm throw drives a 1114 mm spar on the incline. The roller ties into a 465 mm link and an 853 mm rocker.
* [Vario specification](https://media.wpd.digital/qicraft/uploads/sites/11/2020/08/Excite-live-Vario-specs.pdf#page=1) gives a 1900 × 750 × 1800 mm envelope. The [user guide, page 9](https://media.wpd.digital/qicraft/uploads/sites/12/2020/11/0SM01162_VarioExciteLive_eng_AA.pdf#page=9) describes the moving levers and adjustable stride. A rocker hanging from each overhead pivot drives a tilting 699 mm foot spar with a cable return to the housing.
* [Installation drawings, figures 26 and 28](https://media.wpd.digital/qicraft/uploads/sites/12/2022/03/INST_REQ_EXCITE-LIVE-2.0_EN.pdf#page=32) and the side views informed the silhouettes. Link dimensions are estimates for illustration. The arm paths are planar and the enclosed drives are omitted. On Vario the side arms partially conceal the upper legs in this view. The oblique view leaves the feet, lower legs and shoulder movement visible. No reference photos are distributed.

## Checkpoint

From the repository root, run `node artwork-lab/studies/build.mjs ellipticals` and `node artwork-lab/studies/cycles/review.mjs ellipticals`. See `artwork-lab/comparisons/ellipticals/` for the pose sheet, actual smaller sizes and machine-readable checks. Each of the two stations has two transparent masters, two pose exports and one thumbnail. All ten files passed alpha and bounds checks and had distinct pixel content. Both sheets were visually checked. Scoped ESLint passed.

Validated 201 instants per station. The stationary frame was identical between endpoints. The moving links, wrists, soles, heel and toe contact, limb lengths, limits and continuity passed. The largest numerical residual was under 0.001 mm. The fingers of both hands were checked against the grips at both rendered endpoints.
