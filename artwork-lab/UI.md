# UI artwork handoff

Use [ui-icons.json](ui-icons.json) with the [exports](exports/) folder. All paths are relative to the repository root. Resolve them against the app base URL, including its project subdirectory.

Match the exact exercise ID, attachment and position. Missing selectors are null. Each row points to the start, finish, thumbnail and optional detail. Keep the existing artwork for absent combinations. Review provisional rows before shipping. The attachments list contains the separate hardware thumbnails and full views.

The [complete inventory](comparisons/library/catalog.json) includes pending setups, original paths and image hashes. Check [all shared consumers](coordination/shared-consumers.json) before any replacement. This branch is an artwork source for UI development. It contains no app or picker edits. Take only the required lab files into a current UI checkout.
