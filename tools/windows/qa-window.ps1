# 本机测试窗口（基准 01 第 5.2 节「本机测试的标准做法」，主人 2026-12-02 定）：
# 起本地网页服务 → Edge 应用窗口直接以最小化启动（?debug=1、静音、调试端口 9332、固定用户目录；先正常打开再最小化会占住主人的键盘焦点）
# → ssh -R 把 9332 转到 252（252 上 CDP_PORT=9332 node tools/cocos/cdp.mjs eval/shot，或 Playwright connectOverCDP）。
# 用法：powershell -NoProfile -ExecutionPolicy Bypass -File tools\windows\qa-window.ps1 [-PlayRoot C:\work\orchard-qa] [-Query "level=12&play=1"]
#       窗口全程最小化。开好后先在 252 上 CDP_PORT=9332 node tools/cocos/cdp.mjs keepalive：最小化的 Cocos 网页包本来每秒只出 1–2 帧，
#       它在页面加载前把 requestAnimationFrame 换成隐藏时走 16 毫秒定时器，再刷新页面（基准 01，2026-12-02）
#       测完：同一脚本加 -Stop（关窗口、服务、转发；只关这里记下的进程）
param(
    [string]$PlayRoot = 'C:\work\orchard-play',
    [string]$Query = '',
    [int]$HttpPort = 8782,
    [int]$CdpPort = 9332,
    [switch]$Stop
)
$ErrorActionPreference = 'Stop'
Add-Type -Namespace QaWin -Name U32 -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr h, int n);
[DllImport("user32.dll")] public static extern bool IsIconic(System.IntPtr h);
[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr h);
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr h, System.IntPtr pid);
[DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
[DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct STARTUPINFO {
  public int cb; public string lpReserved; public string lpDesktop; public string lpTitle;
  public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
  public short wShowWindow, cbReserved2; public System.IntPtr lpReserved2, hStdInput, hStdOutput, hStdError; }
[StructLayout(LayoutKind.Sequential)] public struct PROCESS_INFORMATION { public System.IntPtr hProcess, hThread; public int dwProcessId, dwThreadId; }
[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] public static extern bool CreateProcess(string app, System.Text.StringBuilder cmd,
  System.IntPtr pa, System.IntPtr ta, bool inherit, uint flags, System.IntPtr env, string dir, ref STARTUPINFO si, out PROCESS_INFORMATION pi);
[DllImport("kernel32.dll")] public static extern bool CloseHandle(System.IntPtr h);
/// <summary>按 SW_SHOWMINNOACTIVE（7）起进程：第一个窗口就是最小化、不激活（.NET 的 WindowStyle Minimized 是 SW_SHOWMINIMIZED，会激活、抢键盘焦点）</summary>
public static int StartMinNoActivate(string exe, string args) {
  var si = new STARTUPINFO(); si.cb = Marshal.SizeOf(si); si.dwFlags = 1; si.wShowWindow = 7;
  PROCESS_INFORMATION pi;
  if (!CreateProcess(exe, new System.Text.StringBuilder("\"" + exe + "\" " + args), System.IntPtr.Zero, System.IntPtr.Zero, false, 0, System.IntPtr.Zero, null, ref si, out pi))
    throw new System.ComponentModel.Win32Exception();
  CloseHandle(pi.hThread); CloseHandle(pi.hProcess); return pi.dwProcessId; }
/// <summary>前台交回 prev：挂到当前前台窗口的输入线程上再 SetForegroundWindow（后台进程直接调会被前台锁拒掉）</summary>
public static bool GiveBack(System.IntPtr prev) {
  var fg = GetForegroundWindow(); uint me = GetCurrentThreadId(); uint other = GetWindowThreadProcessId(fg, System.IntPtr.Zero);
  bool att = other != 0 && other != me && AttachThreadInput(me, other, true);
  try { return SetForegroundWindow(prev); } finally { if (att) AttachThreadInput(me, other, false); } }
'@
# 这个项目的测试窗口（按固定用户目录找 Edge 主进程的窗口）
function Find-QaWindow {
    Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*\_qa-profile\orchard*' -and $_.CommandLine -notlike '*--type=*' } |
        ForEach-Object { Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue } | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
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
$prevFg = [QaWin.U32]::GetForegroundWindow()
# 用 CreateProcess + SW_SHOWMINNOACTIVE 起：第一帧就是最小化、不激活（12-02 冒烟测试：Start-Process -WindowStyle Minimized 起完前台还是 Edge）
$recorded += [QaWin.U32]::StartMinNoActivate($edge, $edgeArgs)

# 3. 等窗口出来，ShowWindow(句柄, 6)：SW_MINIMIZE 最小化并把前台交给下一个窗口（7 只最小化、前台仍是 Edge，披萨 12-02 实测抢了焦点）；
#    前台还是 Edge 就交回启动前的窗口（照抄披萨 tools/qa/pizza_qa_start.ps1，基准 01）
$hwnd = [IntPtr]::Zero
$deadline = (Get-Date).AddSeconds(15)
while ($hwnd -eq [IntPtr]::Zero -and (Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 200
    $w = Find-QaWindow
    if ($w) { $hwnd = $w.MainWindowHandle; $title = $w.MainWindowTitle }
}
if ($hwnd -eq [IntPtr]::Zero) { throw 'Edge 窗口 15 秒内没出来' }
# Edge 窗口出来后几秒内还会自己再要一次前台（页面加载完前后；12-02 复测 3 轮里 1 轮在标题换好之后才抢），
# 所以至少盯 8 秒（标题没换好就盯到 15 秒），每 250 毫秒看一次：没最小化就 ShowWindow(6)，前台是 Edge 就交回启动前的窗口
$script:giveBacks = 0
function Keep-Quiet {
    if (![QaWin.U32]::IsIconic($hwnd)) { [QaWin.U32]::ShowWindow($hwnd, 6) | Out-Null }
    if ([QaWin.U32]::GetForegroundWindow() -eq $hwnd -and $prevFg -ne [IntPtr]::Zero -and $prevFg -ne $hwnd) { [QaWin.U32]::GiveBack($prevFg) | Out-Null; $script:giveBacks++ }
}
$t0 = Get-Date
do {
    Keep-Quiet
    Start-Sleep -Milliseconds 250
    $w = Find-QaWindow
    if ($w) { $title = $w.MainWindowTitle }
    $age = ((Get-Date) - $t0).TotalSeconds
} while ($age -lt 8 -or ($age -lt 15 -and ($title -like '127.0.0.1*' -or !$title)))

# 4. 调试端口转到 252
$ssh = Start-Process -FilePath ssh.exe -ArgumentList "-N -o BatchMode=yes -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -i C:/Users/Administrator/.ssh/orca_claude_251 -p 2222 -R ${CdpPort}:127.0.0.1:${CdpPort} dev@192.168.1.252" -WindowStyle Hidden -PassThru
$recorded += $ssh.Id
Set-Content -LiteralPath $pids -Value $recorded -Encoding ASCII
Start-Sleep -Seconds 2
if ($ssh.HasExited) { throw "端口转发失败（252 上 $CdpPort 可能被占着）" }
Keep-Quiet
Start-Sleep -Milliseconds 300
$fgEdge = [QaWin.U32]::GetForegroundWindow() -eq $hwnd
$iconic = [QaWin.U32]::IsIconic($hwnd)
Write-Output "QA_WINDOW READY url=$url cdp=$CdpPort title=$title hwnd=$hwnd minimized=$iconic foreground_is_edge=$fgEdge give_backs=$script:giveBacks"
