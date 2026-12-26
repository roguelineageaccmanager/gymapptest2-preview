# UI artwork handoff

## Artwork snapshot

This source collection has 1,604 WebPs in the lab. The [UI manifest](ui-icons.json) covers 402 base entries, 191 setup choices and 18 hardware items. The exercise rows include 9 approved entries, 576 studies and 8 provisional mappings. Each exported file has a stable path. Some appear in more than one setup. Additional comparison views are outside the UI manifest.

The [MNFC scene](studies/mnfc/scene.mjs) is unfinished geometry only. It has no exported artwork or app binding. Leave the existing app icon in place. Local reference photographs and temporary render caches are excluded.

The separate [Agent 2 pack](https://github.com/roguelineageaccmanager/gymapptest2-preview/tree/3287d81f3ec33c01764dea2229f8d834b4f47894/artwork-lab/coordination/agent2) and [Agent 3 shortlist](https://github.com/roguelineageaccmanager/gymapptest2-preview/tree/4d89cb3a4f9cee52c56ef4e2e380e2624158eb45/artwork-lab/comparisons/library/agent3-shortlist) retain their original review records. Current Preview uses its own reviewed lookup for the three contributors.

## Using the manifest

Use [ui-icons.json](ui-icons.json) with the [exports](exports/) folder. All paths are relative to the repository root. Resolve them against the app base URL, including its project subdirectory.

Match the exact exercise ID, attachment and position. Missing selectors are null. Each row points to the start, finish, thumbnail and optional detail. Keep the existing artwork for absent combinations. Review provisional rows before shipping. The attachments list contains the separate hardware thumbnails and full views.

The [complete inventory](comparisons/library/catalog.json) includes pending setups, original paths and image hashes. Check [all shared consumers](coordination/shared-consumers.json) before any replacement. This branch is an artwork source for UI development. It contains no app or picker edits. Take only the required lab files into a current UI checkout.
