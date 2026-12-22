# Agent 1 · 21 December 2026

Continue the existing local `codex/mnlc-review` checkout at `5d4e39972eea96ed6ef9597711c43773b9befb84`. Keep all new work in the lab. The supplied parallel baseline stays frozen. Do not copy it over this worktree. No permission to replace shipped assets, edit the picker, commit for integration, publish, merge or deploy is implied by these studies.

## Current review

[Assigned queue](scope.json) · [All inventory and file hashes](../comparisons/library/catalog.json) · [Consumer cross-check](shared-consumers.json) · [Phone run](../comparisons/library/phone.json)

Use the linked coverage export for current counts and open setups. No family snapshots or intermediate approvals are required. Batch compatible drawings together, inspect the results and refresh the library once per batch.

Agent 1 has 521 assigned IDs and 347 options including both Pendulum entries. The user moved Agent 2 to UI work on 21 December. The [former press transfer](agent-2-presses.json) is void and retained as an audit fixture only. All 14 press IDs and 18 grips belong to Agent 1. Agent 2’s original 214 IDs and two options remain reserved for the free-weight return. Agent 3 retains 392 IDs and one option. Prioritize the starter workout and the picker’s Popular exercises before rarer variations. Keep both Pendulum IDs, MG85 narrow and other provisional studies marked as such until the references are confirmed. Keep the existing MG25 Close and Wide labels unbound. Preserve both approved samples and both revised M5800 reverse fly grips.

## Workflow

1. Read the original visual sources and 12-phase brief in `handoff`. Keep approved samples unchanged. Use `scope.json` for current missing rows, then match the exact ID, attachment and position in the pinned manifest. Check the exercise instructions, exact model code and full-size manufacturer source before drawing. An unverified mapping stays open.
2. Keep each family’s renderer, bindings and short source notes in the lab. Inspect the finished sheet at full and reduced sizes. Run these commands from the worktree root with `$manifest` pointing at the frozen assignment directory. A clean checkout also needs `artwork-lab/.cache` for the coverage builder.

```powershell
node artwork-lab/library/index.mjs
node artwork-lab/coordination/ownership.mjs "$manifest"
node artwork-lab/coordination/preflight.mjs "$manifest"
node artwork-lab/coordination/portable.mjs
node artwork-lab/library/verify.mjs
npm run lint
```

The portable package goes to `.cache/portable/Exercise-library.html`. It includes original comparisons for drawn setups, zoom, marked reviews and all 18 attachment previews. The running lab also offers masters where present, other camera studies and the original-only views. The browser phone tests use the actual recoloring and crop at 320, 360, 375, 390, 412 and 430 CSS pixels. See the phone run for clipping in the existing picker and the full-image lab view. These are browser measurements.

## Integration controls

The starter archive SHA-256 is `C77DB542976132CD60F6B39E9C25B020BC4296DAD0A54E9A39B54AD26CACA929`. The three original assignment manifests, the voided transfer fixture and the source hash index are pinned in `ownership.mjs`. Its 22 shared sources match. No new shared release is needed. If a shared fix becomes necessary, version it separately, test against approved images and notify both agents before a switch.

The assignment audit spans 1,127 IDs, 350 choices and 4,260 distinct shipped image paths. Check the live report for all 134 shared paths. No replacement is authorized. Before any later replacement, enumerate all consumers again, inspect them together and call `checkConsumers` with the full consumer keys and the SHA-256 of each intended replacement. A partial set or differing bytes fails.

For returned batches, inspect the assignment and files read-only. Adapt their metadata into a temporary local JSON beside the extracted files. Each list has a string agent number and entries with id, optional attachment, optional position and files. Each file has an asset path relative to the lab and a lowercase SHA-256. Intentional shared files require a common alias and identical bytes. Never execute returned scripts as part of this check. Supply all returned batches together so their keys and paths are reserved across agents.

```powershell
node artwork-lab/coordination/preflight.mjs "$manifest" "$agent2Index" "$agent3Index"
```

The check rejects incorrect owners, repeated setup keys, paths conflicting with the lab or another return, path escapes, absent required roles, wrong digests, missing alpha and clipped images. After it passes, independently inspect anatomy, dimensions, mechanics and phone appearance before considering any integration. The command writes no app files.
