# Força a janela oculta do NW.js a aparecer
Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public class NwShow {
  public delegate bool CB(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(CB cb, IntPtr l);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  public struct RECT { public int L; public int T; public int R; public int B; }
}
"@

$deadline = (Get-Date).AddSeconds(15)
$shown = $false

while ((Get-Date) -lt $deadline -and -not $shown) {
  Start-Sleep -Milliseconds 400
  $nwIds = @{}
  Get-Process nw -ErrorAction SilentlyContinue | ForEach-Object { $nwIds[$_.Id] = $true }
  if ($nwIds.Count -eq 0) { continue }

  [NwShow]::EnumWindows({
    param($h, $l)
    if ($shown) { return $true }
    $procId = [uint32]0
    [NwShow]::GetWindowThreadProcessId($h, [ref]$procId) | Out-Null
    if (-not $nwIds.ContainsKey([int]$procId)) { return $true }

    $r = New-Object NwShow+RECT
    [NwShow]::GetWindowRect($h, [ref]$r) | Out-Null
    $w = $r.R - $r.L
    $ht = $r.B - $r.T
    # Janela principal do app (não IME / notificação)
    if ($w -gt 400 -and $ht -gt 300) {
      [NwShow]::ShowWindow($h, 9) | Out-Null  # SW_RESTORE
      [NwShow]::ShowWindow($h, 5) | Out-Null  # SW_SHOW
      [NwShow]::BringWindowToTop($h) | Out-Null
      [NwShow]::SetForegroundWindow($h) | Out-Null
      $script:shown = $true
    }
    return $true
  }, [IntPtr]::Zero) | Out-Null
}

if (-not $shown) {
  # Não mostra MessageBox automaticamente para não atrapalhar; loga em arquivo
  "Falha ao exibir janela em $(Get-Date)" | Out-File "$PSScriptRoot\launch-error.log" -Append
}
