# CodexZH-Watch.ps1 -- 常驻进程监视器
#
# 以单个常驻 PowerShell 实例持续枚举 ChatGPT.exe 的【主进程】（不含
# --type= 子进程与 crashpad-handler），并在结果发生变化时把列表写入文件。
#
# 为什么写文件而不是走 stdout 管道：
#   1) 用 stdout 管道时，监视器必须由 Node 以子进程方式持有；一旦父进程
#      异常退出，Windows 的控制台拆除会连带杀掉子进程，监控就瞎了。
#   2) DETACHED_PROCESS 模式下 PowerShell 会立即以 0 退出，无法使用。
#   写文件的方式让监视器与任何父进程彻底解耦，谁启动它都能用。
#
# 为什么不用每次轮询都新起一个 powershell.exe：
#   每次 exec powershell 大约 200~400ms 的进程创建开销，400ms 轮询下 CPU
#   占用明显且检测有延迟。常驻实例把延迟压到 150ms 以内。
#
# 输出文件：watcher.out，每行 "pid|命令行"。变化时整体覆盖写。
$ErrorActionPreference = 'SilentlyContinue'

# 路径必须相对脚本自身解析，否则换机器/换目录后监视器会写到别处，
# guard 读不到文件 → 接管逻辑彻底失效（表现为"开机后任务栏启动不汉化"）。
$scriptRoot = $PSScriptRoot
if ([string]::IsNullOrWhiteSpace($scriptRoot)) {
    try { $scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path } catch { }
}
if ([string]::IsNullOrWhiteSpace($scriptRoot)) {
    $scriptRoot = (Get-Location).Path
}

$outFile = [System.IO.Path]::Combine($scriptRoot, 'watcher.out')
$last = ''

while ($true) {
    # -Property 只取需要的两列：默认会加载每个进程的全部 WMI 属性，
    # 在这台机器上要多花约 300ms，直接影响"用户点完图标后多久被接管"。
    $cur = Get-CimInstance Win32_Process -Filter "Name='ChatGPT.exe'" -Property ProcessId, CommandLine |
        Where-Object {
            $_.CommandLine -and
            $_.CommandLine -notmatch '--type=' -and
            $_.CommandLine -notmatch 'crashpad-handler'
        } |
        ForEach-Object { "$($_.ProcessId)|$($_.CommandLine)" }

    $sig = ($cur -join "`n")
    if ($sig -ne $last) {
        $last = $sig
    }
    # Always (re)write the file, even when the content is unchanged: the guard
    # uses the file's mtime to tell whether the watcher is still alive.
    try { [System.IO.File]::WriteAllText($outFile, $sig) } catch { }

    Start-Sleep -Milliseconds 150
}
