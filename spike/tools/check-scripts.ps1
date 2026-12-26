# Compiles the spike's script against the game's own (r6\cache\final.redscripts), alone and beside
# Codeware's, then with the game's own compiler on a scratch copy of the game's layout. One compile
# error in the game stops every script, so run this before the script goes into the game.
# After VATS's tools\check-scripts.ps1. Nothing is written next to the game's own files.
#
#   .\tools\check-scripts.ps1 [-GameDir <game folder>] [-Cli <redscript-cli.exe>]

param(
  [string]$GameDir = 'E:\SteamLibrary\steamapps\common\Cyberpunk 2077',
  [string]$Cli = 'E:\Modding\Tools\redscript-cli\redscript-cli.exe'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root 'scripts'
$out = Join-Path $root 'out\scripts-check'
New-Item -ItemType Directory -Force $out | Out-Null

$bundle = Join-Path $GameDir 'r6\cache\final.redscripts'
if (-not (Test-Path $bundle)) { throw "No game scripts at $bundle" }
$base = Join-Path $out 'base.redscripts'
Copy-Item $bundle $base -Force

function Check([string]$what, [string[]]$extra) {
  $cliArgs = @('compile', '-s', $src)
  foreach ($e in $extra) { $cliArgs += @('-s', $e) }
  $cliArgs += @('-b', $base, '-o', (Join-Path $out 'check.redscripts'))
  $lines = & $Cli @cliArgs 2>&1 | ForEach-Object { $_.ToString() }
  $mine = @($lines | Select-String -CaseSensitive -Pattern 'ERROR' -Context 0, 3 | Where-Object { $_.Line -match [regex]::Escape($src) })
  $all = @($lines | Select-String -CaseSensitive -Pattern 'ERROR').Count
  if ($mine.Count) {
    $mine | ForEach-Object { $_.ToString() } | Write-Host
    throw "$what`: $($mine.Count) error(s) in the spike's script"
  }
  Write-Host "$what`: 0 errors in the spike's script ($all in all)"
}

Check 'Alone' @()
$codeware = Join-Path $GameDir 'red4ext\plugins\Codeware\Scripts'
if (Test-Path $codeware) { Check 'Beside Codeware' @($codeware) } else { Write-Host 'Codeware not installed: that check skipped' }

$scc = Join-Path $GameDir 'engine\tools\scc.exe'
if (Test-Path $scc) {
  $box = Join-Path $out 'scc'
  if (Test-Path $box) { Remove-Item -Recurse -Force $box }
  foreach ($d in 'engine\tools', 'r6\cache', 'r6\scripts', 'r6\logs') { New-Item -ItemType Directory -Force (Join-Path $box $d) | Out-Null }
  Copy-Item $scc, (Join-Path $GameDir 'engine\tools\scc_lib.dll') (Join-Path $box 'engine\tools') -Force
  $bk = Join-Path $GameDir 'r6\cache\final.redscripts.bk'
  Copy-Item ($(if (Test-Path $bk) { $bk } else { $bundle })) (Join-Path $box 'r6\cache\final.redscripts') -Force
  Copy-Item (Join-Path $src 'JackInSpike') (Join-Path $box 'r6\scripts\JackInSpike') -Recurse -Force
  if (Test-Path $codeware) { Copy-Item $codeware (Join-Path $box 'r6\scripts\Codeware') -Recurse -Force }
  & (Join-Path $box 'engine\tools\scc.exe') -compile (Join-Path $box 'r6\scripts') 2>&1 | Out-Null
  $log = Get-Content (Join-Path $box 'r6\logs\redscript_rCURRENT.log') -ErrorAction SilentlyContinue
  $errors = @($log | Select-String -CaseSensitive -Pattern '\[ERROR' -Context 0, 3)
  if ($errors.Count) {
    $errors | ForEach-Object { $_.ToString() } | Write-Host
    throw "The game's compiler: $($errors.Count) error(s)"
  }
  if (-not ($log | Select-String 'Compilation complete')) { throw "The game's compiler did not finish: see $box\r6\logs" }
  Write-Host "The game's compiler (scc.exe): 0 errors, beside Codeware"
} else {
  Write-Host "No engine\tools\scc.exe in the game folder: the game's compiler check skipped"
}
