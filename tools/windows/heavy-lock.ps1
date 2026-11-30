# win-orca 重活排队（主人 2026-11-30 定，两个项目同时打包把 CPU 跑到 95%）：Cocos 构建、Gradle、签名、开 Cocos 编辑器、开安卓模拟器，
# 同一时间只许一个项目做。重活脚本 dot-source 本文件，用 try/finally 包住：
#   . (Join-Path $PSScriptRoot 'heavy-lock.ps1')
#   Enter-HeavyWork; try { ...重活... } finally { Exit-HeavyWork }
# Enter：拿锁（E:\work\_tools\buildlock.ps1 acquire orchard-bazaar，有人在用每 30 秒等一次），再把本进程降到 BelowNormal
#（之后起的 Cocos、Gradle、Java 子进程继承这个优先级）。Exit：恢复优先级、释放锁；成功失败都要走到。锁 2 小时没释放自动失效，一次重活别超过 2 小时。
$script:HeavyLockTool = 'E:\work\_tools\buildlock.ps1'
$script:HeavyProject = 'orchard-bazaar'
$script:HeavyPriorityBefore = $null

function Enter-HeavyWork {
    if (!(Test-Path -LiteralPath $script:HeavyLockTool)) { throw "缺排队锁脚本：$script:HeavyLockTool" }
    # 边等边打印（WAITING 每 30 秒一行），拿到后才往下走
    $lines = @(& powershell -NoProfile -ExecutionPolicy Bypass -File $script:HeavyLockTool acquire $script:HeavyProject | ForEach-Object { Write-Host "buildlock $_"; $_ })
    if (!($lines -match '^ACQUIRED')) { throw "没拿到排队锁：$($lines -join ' ')" }
    $me = Get-Process -Id $PID
    $script:HeavyPriorityBefore = $me.PriorityClass
    $me.PriorityClass = 'BelowNormal'
}

function Exit-HeavyWork {
    try {
        if ($script:HeavyPriorityBefore) { (Get-Process -Id $PID).PriorityClass = $script:HeavyPriorityBefore }
    } catch { Write-Warning "恢复进程优先级失败：$($_.Exception.Message)" }
    $lines = & powershell -NoProfile -ExecutionPolicy Bypass -File $script:HeavyLockTool release $script:HeavyProject
    $lines | ForEach-Object { Write-Host "buildlock $_" }
}
