# Only files listed in this lab's manifest may enter the offline review archive.
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$manifest = Join-Path $root 'manifest.json'
$spec = Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json -AsHashtable
$entries = @($spec.outputs) + @(@{file='manifest.json';sha256=(Get-FileHash -LiteralPath $manifest -Algorithm SHA256).Hash})
$path = Join-Path $root 'Agent-2-custom-123.zip'
$temp = Join-Path $root ('Agent-2-' + [Guid]::NewGuid().ToString('N') + '.zip')
$zip = [IO.Compression.ZipFile]::Open($temp, [IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($entry in $entries) {
    $file = $entry.file
    $source = [IO.Path]::GetFullPath([IO.Path]::Combine($root,$file))
    if (!$source.StartsWith($root + [IO.Path]::DirectorySeparatorChar) -or $file.Contains('..')) { throw 'Invalid archive path' }
    $level = if ($file -match '\.(webp|png)$') { [IO.Compression.CompressionLevel]::NoCompression } else { [IO.Compression.CompressionLevel]::Fastest }
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$source,$file,$level)
  }
} finally { $zip.Dispose() }
$archive = [IO.Compression.ZipFile]::OpenRead($temp)
try {
  if ($archive.Entries.Count -ne $entries.Count) { throw 'Archive count differs' }
  foreach ($entry in $entries) {
    $stream = $archive.GetEntry($entry.file).Open()
    try {
      $hash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream))
      if ($hash -ne $entry.sha256) { throw ('Checksum mismatch for ' + $entry.file) }
    } finally { $stream.Dispose() }
  }
} finally { $archive.Dispose() }
[IO.File]::Move($temp,$path,$true)
Write-Output ("Verified " + $entries.Count + " archive entries")
Get-FileHash -LiteralPath $path -Algorithm SHA256 | Select-Object -ExpandProperty Hash
