# Gym Tracker Preview · Agent 2

## Free weights, bodyweight and portable equipment

You are Agent 2 of three. Start with **Bench Press** (stored ID `barbell bench press`). Make one original study in your own art lab. Return the visual proof for approval before batch work. The repository has the source and reference artwork. No folder or user backup is required.

**[Your exact assignment list](agent-2.csv)** · [Raw CSV](https://raw.githubusercontent.com/roguelineageaccmanager/gymapptest2-preview/refs/heads/codex/art-team-assignments-2027/art-team/agent-2.csv) · **333 review items** (333 base drawings). Check existing work first. Some items already have useful lab renders.

## Match this drawing

The quality target is the **MG25 overhand study** from the original art lab. The older drawings labeled No position, Close and Wide are comparison material. Match the top study’s detailed frame, realistic athlete, physical contact, proportions and linework. Use the actual equipment for your movement.

| Start | Finish | Contact | 40 px |
|---|---|---|---|
| <img src="https://raw.githubusercontent.com/roguelineageaccmanager/gymapptest2-preview/8af0de4587c4c40d8bf7eacecdf596fac1f793db/artwork-lab/exports/mg25/overhand-start.webp" width="200" alt="MG25 start"> | <img src="https://raw.githubusercontent.com/roguelineageaccmanager/gymapptest2-preview/8af0de4587c4c40d8bf7eacecdf596fac1f793db/artwork-lab/exports/mg25/overhand-finish.webp" width="200" alt="MG25 finish"> | <img src="https://raw.githubusercontent.com/roguelineageaccmanager/gymapptest2-preview/8af0de4587c4c40d8bf7eacecdf596fac1f793db/artwork-lab/exports/mg25/overhand-detail.webp" width="132" alt="MG25 detail"> | <img src="https://raw.githubusercontent.com/roguelineageaccmanager/gymapptest2-preview/8af0de4587c4c40d8bf7eacecdf596fac1f793db/artwork-lab/exports/mg25/overhand-thumb.webp" width="40" alt="MG25 thumb"> |

[Full-size comparison](https://github.com/roguelineageaccmanager/gymapptest2-preview/blob/8af0de4587c4c40d8bf7eacecdf596fac1f793db/artwork-lab/comparisons/mg25/sheet.png) · [MG25 source](https://github.com/roguelineageaccmanager/gymapptest2-preview/blob/8af0de4587c4c40d8bf7eacecdf596fac1f793db/artwork-lab/studies/mg25/scene.mjs) · [Geometry notes](https://github.com/roguelineageaccmanager/gymapptest2-preview/blob/8af0de4587c4c40d8bf7eacecdf596fac1f793db/artwork-lab/studies/mg25/notes.md) · [Technogym MG25](https://www.technogym.com/en-INT/product/pure-strength-low-row_MG25.html)

## Your work

First reference to inspect in full size — [Technogym Olympic Flat Bench PG07](https://www.technogym.com/en-GB/product/olympic-flat-bench_PG07.html). Use the [machine photo library](https://roguelineageaccmanager.github.io/gymapptest2-preview/machine-types.html) and official Technogym product photos, dimensions and motion footage. Verify model codes and the actual station before deciding geometry. Record any assumptions.

Own the free-weight, bodyweight and portable exercise IDs assigned in your CSV. The station-specific T-Bar setup review belongs to Agent 1. The existing 467 protected rows in your list are visual references only.

**First study.** Show the flat barbell bench press. Use the real bench pad, supports, bar, sleeves, collars and plate proportions. Show the start above the shoulders and the lower position over the chest. Keep both shoes planted, head and upper back supported, wrists stacked over forearms, hands physically wrapped around one straight bar and plates clear of the face at 40 px. Adjust the whole camera to solve the overlap. Keep the same bar length, plate diameter and camera through both poses. Show a wrist, bar and palm close-up from the very same pose.

**Next, once approved.** Barbell Back Squat, Romanian Deadlift, Dumbbell Lateral Raise, then Dumbbell Curl, Flat Dumbbell Bench Press and Hammer Curl. Keep heel contact and squat depth legible, trace the hinge and bar close to the legs in the RDL, and separate the dumbbell heads from both hands at thumbnail size. Use [Technogym PG04](https://www.technogym.com/en-US/product/adjustable-bench_PG04.html) for relevant adjustable-bench work. For bodyweight movements verify anatomy and contact points without adding a machine. Protect reviewed exercises even when a related variation needs a new drawing.

## Get the material without a file transfer

1. Inspect `git status -sb` in [Gym Tracker Preview](https://github.com/roguelineageaccmanager/gymapptest2-preview). Fetch the current Preview main and preserve uncommitted changes. Use an isolated worktree on a unique branch. If you have no checkout, clone the Preview repository first. Never reset an existing checkout.
2. The following PowerShell works from a Preview repository with its GitHub remote named `origin`. Choose unused folder and branch names if yours already exist. Reuse an existing clean worktree for this assignment if present.

```powershell
git fetch origin refs/heads/main:refs/remotes/origin/main refs/heads/codex/gym-artwork-handoff:refs/remotes/origin/codex/gym-artwork-handoff refs/heads/codex/art-team-assignments-2027:refs/remotes/origin/codex/art-team-assignments-2027
git worktree add -b codex/art-next-2 ../preview-art-2 origin/main
git worktree add --detach ../preview-art-source-2 8af0de4587c4c40d8bf7eacecdf596fac1f793db
git show origin/codex/art-team-assignments-2027:art-team/agent-2.csv | ConvertFrom-Csv | Where-Object { [int]$_.wave -le 5 } | Select-Object -First 12 wave,action,exercise_id,attachment,position
```

Use `../preview-art-2` for your own work. Verify it started on the fetched main commit. The ID list was validated on `3f979edb7c27f686df04e986e62803755a24ee84`. If main has advanced, recheck the exact tuples and preserve newly reviewed work. Get the CSV from this page or the fetched assignment branch. No cherry-pick is required.

3. The second worktree contains the [frozen art lab](https://github.com/roguelineageaccmanager/gymapptest2-preview/tree/8af0de4587c4c40d8bf7eacecdf596fac1f793db/artwork-lab). Inspect the [articulated character](https://github.com/roguelineageaccmanager/gymapptest2-preview/blob/8af0de4587c4c40d8bf7eacecdf596fac1f793db/artwork-lab/character/articulated.mjs), [camera fit](https://github.com/roguelineageaccmanager/gymapptest2-preview/blob/8af0de4587c4c40d8bf7eacecdf596fac1f793db/artwork-lab/cameras/fit.mjs), [ink renderer](https://github.com/roguelineageaccmanager/gymapptest2-preview/blob/8af0de4587c4c40d8bf7eacecdf596fac1f793db/artwork-lab/renderer/ink.mjs), [production playbook](https://github.com/roguelineageaccmanager/gymapptest2-preview/blob/8af0de4587c4c40d8bf7eacecdf596fac1f793db/artwork-lab/documentation/production-playbook.md) and [original visual research](https://github.com/roguelineageaccmanager/gymapptest2-preview/blob/8af0de4587c4c40d8bf7eacecdf596fac1f793db/artwork-lab/handoff/01-visual-sources.txt). Older ownership lists and historical release instructions do not grant permission for this task. Keep the source worktree frozen. Work in a private copy of the lab outside the app. Use its lockfile with Node 24. No original ZIP is required.
4. Read `AGENTS.md`, `docs/PROJECT_MEMORY.md`, `docs/UI_GUIDE.md` and the exercise art docs on Preview main. Consult the [current illustration brief](https://roguelineageaccmanager.github.io/gymapptest2-preview/icon-briefs.html), the [original 12 phases](https://github.com/roguelineageaccmanager/gymapptest2-preview/blob/8af0de4587c4c40d8bf7eacecdf596fac1f793db/artwork-lab/handoff/02-original-brief.txt) and [Preview phone](https://roguelineageaccmanager.github.io/gymapptest2-preview/phone.html). Use local demo data only. Keep the handling of old IDs and prior approvals intact.

## Ownership and acceptance

- The CSV owns exact **exercise_id + attachment + position** combinations. An empty field is specific. `KEEP` protects reviewed art. `ALIAS` is a shortcut or history check. `HOLD WIDTH` and `VERIFY` need evidence before mapping. `COLLISION` flags visually identical choices. `REVIEW` means inspect first. A missing reviewed base can still be usable. The wave and priority columns give review order, not user activity.
- Use the same white faceless athlete, charcoal shorts, controlled contour weights, soft neutral shading and transparent background. Build original geometry. Use Technogym for shape and mechanics. Keep manufacturer photos, logos and textures out of the drawings. Verify against the full machine including the hidden side. Show where force travels and keep hands, knees, shoes and supports readable. Use a fixed orthographic three-quarter view and fit both poses together. No detached hands, mirrored labels, cropped limbs, floating contacts or plates that shrink between frames. Width and palm direction must be verified independently.
- Keep new files under your private `artwork-lab/agent-2/`. Only Agent 1 coordinates shared changes. Never edit another agent’s ID, shared renderer, app files, bindings, picker, UI, backend, worker or production assets in this assignment. Keep shared legacy files intact. Inspect all consumers before proposing replacements. If an ID or model is ambiguous, mark it for review.
- Show one side-by-side proof with the previous image, both new full poses, one contact close-up from the same geometry, a 40 px thumbnail and phone screenshots at 320, 375, 390 and 430 px. Check light, Graphite and colored Glass with clear backgrounds and outlines toggled. Verify transparency, crop, hand contact, movement and legibility. Save the exact IDs, model, reference URLs, output paths, SHA-256, review status and unresolved issues in your manifest.
- Stop after the study for visual approval. No app installation, batch generation, commit, push, merge or deployment is authorized here. Return a short review summary and the images in your own chat.
