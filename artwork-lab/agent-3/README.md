# Agent 3 · Gym Tracker Preview cable artwork

[Latest gallery](final-review/gallery.html) · [Coverage index](final-review/coverage.json) · [Last 16 drawings](final-review/manifest.json) · [Phone checks](final-review/qa.json)

The standalone gallery works offline after download. The three hardware studies are [wide behind-neck pulldown](final-review/behind-neck.png), [rear delt row](final-review/rear-delt.png) and [low pulley row to neck](final-review/neck-row.png). These studies remain outside the app mappings. Seven exact setups stay on hold. The user authorized the other 328 for Preview after the art checkpoint.

The full artwork, approved pilot, source, checksums and earlier galleries are in the split Git bundle. Keep this archive branch separate from application branches. The lab commit is **cfbd0851b9ffdab79307eb7fe9e85fdf6e4be1df** on top of **3f979edb7c27f686df04e986e62803755a24ee84**. Fetch this branch, then run these commands from its checkout to extract into a fresh sibling worktree. No separate app bindings are needed for review.

```powershell
$parts = @(Get-ChildItem -LiteralPath 'artwork-lab/agent-3' -Filter 'agent3.bundle.*' -File | Sort-Object Name)
if ($parts.Count -ne 26) { throw 'Incomplete bundle' }
$file = Join-Path ([IO.Path]::GetTempPath()) ([IO.Path]::GetRandomFileName()+'.bundle')
$out = [IO.File]::Open($file,[IO.FileMode]::CreateNew)
try {
  foreach ($part in $parts) {
    $stream = $part.OpenRead()
    try { $stream.CopyTo($out) } finally { $stream.Dispose() }
  }
} finally { $out.Dispose() }
if ((Get-FileHash -LiteralPath $file).Hash -ne '28682BE0FC9BB9907327B7726CF66C4B623D7A49C9BF89AC3F3BA43AB69C0410') { throw 'Digest mismatch' }
git bundle verify $file
if ($LASTEXITCODE) { throw 'Check the base commit' }
git fetch $file refs/heads/codex/art-next-3
if ($LASTEXITCODE) { throw 'Fetch failed' }
git worktree add --detach ../agent3-cable-review cfbd0851b9ffdab79307eb7fe9e85fdf6e4be1df
```

Open `../agent3-cable-review/artwork-lab/agent-3/README.md` for the complete reproduction notes.
