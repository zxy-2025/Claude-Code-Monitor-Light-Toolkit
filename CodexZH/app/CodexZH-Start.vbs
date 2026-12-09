' CodexZH 静默启动器（路径无关版）
' ---------------------------------------------------------------------------
' 用途：由 Explorer（注册表 Run 项 / 启动文件夹 / 计划任务）调用，
'       以【完全无窗口】的方式拉起 mock\startup.mjs。
'
' 为什么不用 .cmd：cmd.exe 启动 Explorer 早期阶段不稳定（Console/ConPTY 尚未
' 就绪时 `start /min` 可能创建了进程却没能真正执行），这正是之前"开机自启
' 没有任何日志"的根因。wscript.exe 不依赖控制台，且退出后不会牵连子进程。
'
' 路径解析：所有路径都基于本脚本自身所在目录（Scripting.FileSystemObject
' 的 GetParentFolderName），因此整个目录可以随意搬移到别的电脑/别的盘符。
'
' Run(cmd, 0, False)：
'   0    = 隐藏窗口（SW_HIDE）
'   False= 不等待子进程（wscript 可以立即退出，node 作为独立进程继续存活）
Option Explicit

Dim fso, sh, nodeExe, rootDir, startupMjs, logFile, cmd, wsh

Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

' --- 定位自身目录 ---
rootDir = fso.GetParentFolderName(WScript.ScriptFullName)
startupMjs = fso.BuildPath(fso.BuildPath(rootDir, "mock"), "startup.mjs")

If Not fso.FileExists(startupMjs) Then
    Set logFile = fso.CreateTextFile(fso.BuildPath(rootDir, "startup-error.log"), True)
    logFile.WriteLine "ERROR: startup.mjs not found at " & startupMjs
    logFile.Close
    WScript.Quit 1
End If

' --- 定位 node.exe ---
nodeExe = sh.ExpandEnvironmentStrings("%ProgramFiles%\nodejs\node.exe")
If Not fso.FileExists(nodeExe) Then
    nodeExe = sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%\nodejs\node.exe")
End If
If Not fso.FileExists(nodeExe) Then
    ' 从 PATH 查找
    Set wsh = CreateObject("WScript.Shell")
    nodeExe = wsh.ExpandEnvironmentStrings("%APPDATA%\npm\node.exe")
End If
If Not fso.FileExists(nodeExe) Then
    Set logFile = fso.CreateTextFile(fso.BuildPath(fso.BuildPath(rootDir, "mock"), "startup.log"), True)
    logFile.WriteLine "ERROR: node.exe not found, startup skipped"
    logFile.Close
    WScript.Quit 1
End If

cmd = """" & nodeExe & """ """ & startupMjs & """"

sh.Run cmd, 0, False
