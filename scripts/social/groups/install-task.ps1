# Sets up the daily page for Facebook group posts in ~\.longlive\group-page, with a hidden task and
# the shortcut "Long Live group post" on the desktop. It turns no switch on: without
# GROUP_POSTS_ENABLED = true no post is ever shown. Safe to run again, also after a run that broke off.
#   code  a clone for the tool. It changes only when this script is run again.
#   data  a clone with nothing but the stories. The tool updates it every day.
# -Remove takes all of it away without a word, and keeps the ledger and the list of groups.
param(
  [switch]$Remove,
  [string]$Root = (Join-Path $env:USERPROFILE '.longlive\group-page'),
  [string]$TaskName = 'Long Live Group Post Page',
  # For a trial run elsewhere:
  [string]$From = 'https://github.com/JW-Incorporated/swift2.git',
  [string]$ShortcutFolder = [Environment]::GetFolderPath('Desktop'),
  [switch]$WithoutTask
)

$ErrorActionPreference = 'Stop'
$Root = [IO.Path]::GetFullPath($Root)
$shortcut = Join-Path $ShortcutFolder 'Long Live group post.lnk'

function Invoke-Checked([string]$File, [string[]]$Arguments) {
  & $File @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$File $($Arguments -join ' ') failed with exit code $LASTEXITCODE" }
}

# Only ever names inside $Root that this script or the tool made.
function Remove-Own([string[]]$Names) {
  foreach ($name in $Names) {
    $target = Join-Path $Root $name
    if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Recurse -Force }
  }
}

# The task and the page it may have open, also one that the shortcut started.
function Stop-Page {
  if (-not $WithoutTask) { Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue | Stop-ScheduledTask }
  $daily = Join-Path $Root 'code\scripts\social\groups\daily.mjs'
  $running = @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($daily) })
  foreach ($process in $running) {
    Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
    Wait-Process -Id $process.ProcessId -Timeout 10 -ErrorAction SilentlyContinue
  }
}

# A fresh clone under another name, put in place only when it is complete.
function Install-Clone([string]$Name, [string[]]$Folders) {
  $new = Join-Path $Root "$Name.new"
  Remove-Own @("$Name.new", "$Name.old")
  Invoke-Checked git @('clone', '--quiet', '--depth', '1', '--filter=blob:none', '--no-checkout', '--branch', 'main', '-c', 'core.symlinks=false', $From, $new)
  Invoke-Checked git (@('-C', $new, 'sparse-checkout', 'set', '--no-cone') + $Folders)
  Invoke-Checked git @('-C', $new, 'checkout', '--quiet', '--detach', 'origin/main')
  if (Test-Path -LiteralPath (Join-Path $Root $Name)) { Rename-Item -LiteralPath (Join-Path $Root $Name) -NewName "$Name.old" }
  Rename-Item -LiteralPath $new -NewName $Name
  Remove-Own @("$Name.old")
}

if ($Remove) {
  Stop-Page
  if (-not $WithoutTask -and (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue)) { Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false }
  if (Test-Path -LiteralPath $shortcut) { Remove-Item -LiteralPath $shortcut -Force }
  Remove-Own @('code', 'code.new', 'code.old', 'data', 'data.new', 'data.old', 'data.updated', 'opened.json', 'health.json', 'health.json.lock', 'log.txt')
  if ((Test-Path -LiteralPath $Root) -and -not (Get-ChildItem -LiteralPath $Root -Force)) { Remove-Item -LiteralPath $Root }
  return
}

# Node 24: the permission model that shuts the archive in, and .ts files without a build.
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$version = (& $node --version).TrimStart('v')
if ([version]$version -lt [version]'24.0.0') { throw "Node 24 or newer is needed, and this is $version." }
$hidden = Join-Path $env:USERPROFILE 'bin\hidden'
$launcher = Join-Path $hidden 'run-hidden.exe'
if (-not (Test-Path -LiteralPath $launcher)) { throw "$launcher is missing: nothing may run in a window here." }

New-Item -ItemType Directory -Force -Path $Root | Out-Null
Stop-Page
$env:GIT_LFS_SKIP_SMUDGE = '1'
Install-Clone 'code' @('/package.json', '/scripts/', '/packages/shared/')
Install-Clone 'data' @('/supabase/seed/')
[IO.File]::WriteAllText((Join-Path $Root 'data.updated'), (Get-Date).ToUniversalTime().ToString('o'))

$code = Join-Path $Root 'code'
$daily = Join-Path $code 'scripts\social\groups\daily.mjs'
if (-not (Test-Path -LiteralPath $daily)) { throw "$daily is missing: is this on main yet?" }
$ledger = if ($env:GROUP_POSTS_DIR) { $env:GROUP_POSTS_DIR } else { Join-Path $env:USERPROFILE '.longlive\groups' }
if (-not (Test-Path -LiteralPath (Join-Path $ledger 'ledger.jsonl'))) { Invoke-Checked $node @((Join-Path $code 'scripts\social\groups\cli.mjs'), 'init') }
Invoke-Checked $node @($daily, '--check')

$link = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcut)
$link.TargetPath = $launcher
$link.Arguments = "`"$node`" `"$daily`" --asked"
$link.WorkingDirectory = $Root
$link.Description = 'Shows the Facebook group post of today, or says that there is none.'
$link.Save()

if (-not $WithoutTask) {
  . (Join-Path $hidden 'HiddenTask.ps1')
  $action = New-HiddenTaskAction -Execute $node -Argument @($daily) -WorkingDirectory $Root
  # The second start shows a card again that a restart took away. Otherwise it does nothing.
  $triggers = @((New-ScheduledTaskTrigger -Daily -At '9:00 AM'), (New-ScheduledTaskTrigger -Daily -At '3:00 PM'))
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 20)
  $principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
  Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $triggers -Settings $settings -Principal $principal -Description 'Shows the Facebook group post of the day, when one is due.' -Force | Out-Null
  Write-Output "Registered '$TaskName', every day at 9:00 and 15:00."
}
Write-Output "The shortcut is $shortcut"
