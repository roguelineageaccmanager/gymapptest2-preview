# Rows and linear press · review 2

The user approved the illustrated MNLC character, camera, grips, machine and finish and kept the second approval before the library rollout. This checkpoint covers only the single-arm MNHC, bilateral MG25 and five MG75 stances. All are lab candidates. The picker redesign stays paused.

## Reproduce

From the repository root on Node 24, after installing both dependency sets as in the lab README, use the commands below.

```powershell
npm --prefix artwork-lab run studies
npm --prefix artwork-lab run studies:test
npm --prefix artwork-lab run studies:review
npm --prefix artwork-lab start
```

Open [the studies](../review/checkpoint-2.html) on the local server. The historic MNLC study is available in [the original viewer](../review/index.html). Machine modules live under [studies](../studies/), with a shared [seated rig](../character/articulated.mjs), [exporter](../studies/build.mjs) and the original CPU renderer. Each machine has a common camera fit across all full poses and a separate common fit for details. Each setup produces 480 px start and finish, 160 px thumbnail, 288 px detail, and three 1536 px masters. The manifest lives in each machine’s comparisons folder.

Technogym product photos and model data stay in the local private reference cache. Source URLs are in [provenance](../references/provenance.json). Review links can be used without the cache. Neither this lab nor the coverage audit writes into the app.

## Stored options

A neutral hold on the inner MG25 rails and a pronated hold on the horizontal rails are independent studies. The historic Close and Wide choices encode width. Neither has been reassigned. A decision about the mapping is still needed before integration. The MNHC has a fixed off-hand brace. Its single-arm entry has no grip selector.

The [coverage audit](../studies/coverage.mjs) reads the current inventory, including shared paths, by stable exercise ID and attachment/position combination. It treats shared defaults separately. A study does not confer approval on another exercise with a similar name. Keep the combined D-handle / Soft Handle control and exclude lifting straps. No picker changes, network writes, publication or migration belong to this checkpoint.

## Mechanical and visual review

- [MNHC](../studies/mnhc/notes.md) shows the central brace, lower pivot, covered transmission and parked arm. Its unused grip partially overlaps at reach. The detail separates all contacts.
- [MG25](../studies/mg25/notes.md) separates lifting and storage horns. Use the overhead detail for the far wrist, partly hidden at the finish.
- [MG75](../studies/mg75/notes.md) uses both shoes and lower legs on a fixed-size split tread. The rear frame follows the exercise demonstration.
- An independent reviewer compared all three studies with manufacturer photos. They identified both MG25 grips, the MNHC brace and independent arm, and all five press stances. They saw no obvious floating hands. Their MG75 edge and extension concerns led to revised foot and knee positions and a registered detail view.
- [Inspect motion](../review/travel.html) projects the actual 3D contacts, pivots, horn centres and foot positions at 13 steps. Every step uses fixed framing. Slider endpoints are checked against the exported images. All named measurements are model results. Real-machine stops and individual adjustment settings remain unverified.

## Validation on 19 December 2026

The [geometry and file audit](../comparisons/checkpoint-2.json) covers 808 sampled poses, actual grip and finger mesh checks, continuous motion, stable body dimensions, common framing, and distinct transparent pixels in 32 WebPs and 24 masters. The minimum clear border is three pixels. All 18 MNLC files re-render identically. The [phone check](../comparisons/study-phone.json) uses the real app theme and cutout modules, plus isolated samples of the guide and selector CSS. It exercises eight setups, six widths, four themes and two crop settings. The current hand crop loses ink in 72 simulated states. The square viewport loses none. MNHC has no live grip choice, so its hand tile is only a stress test. The MG25 simulations do not bind either grip to a stored choice. The MG75 tiles use the existing foot viewport. At 48 px the silhouettes and contact spacing carry more information than finger orientation. Labels remain important.

The original lab audit, 76 MNLC phone states, review navigation and zoom, lint, 115 app tests and service-worker hash verification passed. Browser checks use desktop Chromium at phone widths, without physical device verification.

## Approval on 19 December 2026

The user approved all three studies and requested the full library. See the [current review](../review/library.html) and [work log](library.md). Use the generated `.cache/coverage.json` inventory when planning the remaining families. It currently records 1,127 IDs, 350 setup rows including aliases, 78 distinct grip studies, 15 foot placements, 18 attachment keys, 96 machine references, 24 cardio designs, 29 reference gaps and 19 treadmill modes. The inventory is the source of IDs, separate from the evolving catalog of candidate bindings.
