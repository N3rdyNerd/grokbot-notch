# Polls virtual-key state for GrokBot-Notch.
# GetAsyncKeyState sees physical keys and keys another app injects with
# SendInput (VoiceAttack), including while a fullscreen game is in front.
# A low-level hook was not used: Electron's globalShortcut has no key-up,
# and a hook installed by a non-elevated process can miss keys under UIPI
# when the game runs as administrator. This poll reports state only.
param(
  [Parameter(Mandatory = $true)]
  [string]$VirtualKeys
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$OutputEncoding = [Console]::OutputEncoding

Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class NotchKeyState {
  [DllImport("user32.dll")]
  public static extern short GetAsyncKeyState(int virtualKey);

  public static bool IsDown(int virtualKey) {
    return (GetAsyncKeyState(virtualKey) & 0x8000) != 0;
  }
}
"@

$seen = New-Object System.Collections.Generic.List[int]
foreach ($part in $VirtualKeys.Split(",")) {
  $trimmed = $part.Trim()
  if ($trimmed.Length -eq 0) { continue }
  $number = 0
  if (-not [int]::TryParse($trimmed, [ref]$number)) { continue }
  if ($number -lt 1 -or $number -gt 254) { continue }
  if (-not $seen.Contains($number)) { [void]$seen.Add($number) }
}

if ($seen.Count -eq 0) { exit 2 }

[Console]::Out.WriteLine("ready")
[Console]::Out.Flush()

while ($true) {
  $parts = New-Object System.Collections.Generic.List[string]
  foreach ($virtualKey in $seen) {
    $bit = 0
    if ([NotchKeyState]::IsDown($virtualKey)) { $bit = 1 }
    $parts.Add(("{0}:{1}" -f $virtualKey, $bit))
  }
  [Console]::Out.WriteLine(($parts -join " "))
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 8
}
