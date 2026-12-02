# 本机测试窗口（基准 01 第 5.2 节「本机测试的标准做法」，主人 2026-12-02 定）：
# 起本地网页服务 → Edge 应用窗口直接以最小化启动（?debug=1、静音、调试端口 9332、固定用户目录；先正常打开再最小化会占住主人的键盘焦点）
# → ssh -R 把 9332 转到 252（252 上 CDP_PORT=9332 node tools/cocos/cdp.mjs eval/shot，或 Playwright connectOverCDP）。
# 用法：powershell -NoProfile -ExecutionPolicy Bypass -File tools\windows\qa-window.ps1 [-PlayRoot C:\work\orchard-qa] [-Query "level=12&play=1"]
#       操控前：-Show（ShowWindow 4 显示但不激活、不抢焦点，挪到屏幕右下角）；操控完：-Hide（ShowWindow 7 最小化）
#       ——最小化的 Cocos 网页包每秒只出 1–2 帧，三个不降速参数也救不回来（披萨 2026-12-02 实测，基准 01 已更新），所以截图、点按期间要显示
#       测完：同一脚本加 -Stop（关窗口、服务、转发；只关这里记下的进程）
param(
    [string]$PlayRoot = 'C:\work\orchard-play',
    [string]$Query = '',
    [int]$HttpPort = 8782,
    [int]$CdpPort = 9332,
    [switch]$Stop,
    [switch]$Show,
    [switch]$Hide
)
$ErrorActionPreference = 'Stop'
Add-Type -Namespace QaWin -Name U32 -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr h, int n);
[DllImport("user32.dll")] public static extern bool GetWindowRect(System.IntPtr h, out RECT r);
[DllImport("user32.dll")] public static extern bool SetWindowPos(System.IntPtr h, System.IntPtr after, int x, int y, int cx, int cy, uint flags);
public struct RECT { public int Left, Top, Right, Bottom; }
'@
# 这个项目的测试窗口（按固定用户目录找 Edge 主进程的窗口）
function Find-QaWindow {
    Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*\_qa-profile\orchard*' -and $_.CommandLine -notlike '*--type=*' } |
        ForEach-Object { Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue } | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
}
if ($Show -or $Hide) {
    $w = Find-QaWindow
    if (!$w) { throw '测试窗口没开（先跑本脚本不带参数）' }
    $h = $w.MainWindowHandle
    if ($Hide) { [QaWin.U32]::ShowWindow($h, 7) | Out-Null; Write-Output "QA_WINDOW HIDDEN hwnd=$h"; exit 0 }
    # 4 = SW_SHOWNOACTIVATE；再挪到工作区右下角，SWP_NOSIZE|SWP_NOZORDER|SWP_NOACTIVATE
    [QaWin.U32]::ShowWindow($h, 4) | Out-Null
    Add-Type -AssemblyName System.Windows.Forms
    $area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    $r = New-Object QaWin.U32+RECT
    [QaWin.U32]::GetWindowRect($h, [ref]$r) | Out-Null
    $x = $area.Right - ($r.Right - $r.Left); $y = $area.Bottom - ($r.Bottom - $r.Top)
    [QaWin.U32]::SetWindowPos($h, [IntPtr]::Zero, $x, $y, 0, 0, 0x0001 -bor 0x0004 -bor 0x0010) | Out-Null
    Write-Output "QA_WINDOW SHOWN hwnd=$h x=$x y=$y"
    exit 0
}
$pids = Join-Path $PlayRoot 'qa-window.pids'
function Stop-Recorded {
    if (!(Test-Path -LiteralPath $pids)) { return }
    foreach ($id in (Get-Content -LiteralPath $pids)) { if ($id -match '^\d+$') { Stop-Process -Id ([int]$id) -Force -ErrorAction SilentlyContinue } }
    # Edge 应用窗口会派生子进程：按这次的用户目录把剩下的也关掉
    Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*\_qa-profile\orchard*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Remove-Item -LiteralPath $pids -Force
}
if ($Stop) { Stop-Recorded; Write-Output 'QA_WINDOW STOPPED'; exit 0 }
Stop-Recorded
$web = Join-Path $PlayRoot 'web'
if (!(Test-Path -LiteralPath (Join-Path $web 'index.html'))) { throw "没有打好的包：$web（先跑 build-web-play.ps1）" }
$recorded = @()

# 1. 本地网页服务（只监听 127.0.0.1；它不是测试窗口，可以不显示）
$node = (Get-Command node.exe -CommandType Application).Source
$srv = Start-Process -FilePath $node -ArgumentList ('"' + (Join-Path $PlayRoot 'static-server.cjs') + '" "' + $web + '" ' + $HttpPort) -WindowStyle Hidden -PassThru
$recorded += $srv.Id
$deadline = (Get-Date).AddSeconds(10)
while (!(Get-NetTCPConnection -LocalPort $HttpPort -State Listen -ErrorAction SilentlyContinue)) {
    if ((Get-Date) -gt $deadline) { throw "网页服务没起来（端口 $HttpPort）" }
    Start-Sleep -Milliseconds 150
}

# 2. Edge 应用窗口：静音、调试端口、独立用户目录、最小化后不降速；窗口标题就是游戏标题
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (!$edge) { throw '找不到 Edge' }
$q = if ($Query) { "?debug=1&$Query" } else { '?debug=1' }
$url = "http://127.0.0.1:$HttpPort/$q"
$profileDir = 'C:\work\_qa-profile\orchard'
New-Item -ItemType Directory -Force -Path $profileDir | Out-Null
$edgeArgs = "--app=$url --mute-audio --remote-debugging-port=$CdpPort --user-data-dir=`"$profileDir`" --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --window-size=430,932 --no-first-run --no-default-browser-check --disable-sync --disable-features=msImplicitSignin,msSignInPromo,msEdgeSyncConsent"
$ed = Start-Process -FilePath $edge -ArgumentList $edgeArgs -WindowStyle Minimized -PassThru
$recorded += $ed.Id

# 3. 等窗口出来；保险起见再 ShowWindow(句柄, 7)（最小化且不激活）
$hwnd = [IntPtr]::Zero
$deadline = (Get-Date).AddSeconds(15)
while ($hwnd -eq [IntPtr]::Zero -and (Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 200
    $w = Find-QaWindow
    if ($w) { $hwnd = $w.MainWindowHandle; $title = $w.MainWindowTitle }
}
if ($hwnd -eq [IntPtr]::Zero) { throw 'Edge 窗口 15 秒内没出来' }
[QaWin.U32]::ShowWindow($hwnd, 7) | Out-Null

# 4. 调试端口转到 252
$ssh = Start-Process -FilePath ssh.exe -ArgumentList "-N -o BatchMode=yes -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -i C:/Users/Administrator/.ssh/orca_claude_251 -p 2222 -R ${CdpPort}:127.0.0.1:${CdpPort} dev@192.168.1.252" -WindowStyle Hidden -PassThru
$recorded += $ssh.Id
Set-Content -LiteralPath $pids -Value $recorded -Encoding ASCII
Start-Sleep -Seconds 2
if ($ssh.HasExited) { throw "端口转发失败（252 上 $CdpPort 可能被占着）" }
Write-Output "QA_WINDOW READY url=$url cdp=$CdpPort title=$title hwnd=$hwnd minimized=1"
