# The one script that sets up the daily comments page (docs/social/group-comments.md). Safe to run
# again, and that is also how the tool is updated. It
#   1. puts a clone of the tool in ~\.longlive\group-page\code; it changes only when this runs again
#   2. replaces the old task and shortcut for group posts by the task for the comments page
#   3. moves the daily Facebook export to 5:00 and to the groups the page needs, with the script
#      of the checkout that the export runs from, which has to be on the newest main
# -Remove takes the page and its task away. The export, the ledger and the list of groups stay.
param(
  [switch]$Remove,
  [string]$Root = (Join-Path $env:USERPROFILE '.longlive\group-page'),
  [string]$ExportCheckout = (Join-Path $env:USERPROFILE 'Documents\Claude\Projects\Swift2'),
  # For a trial run elsewhere:
  [string]$From = 'https://github.com/JW-Incorporated/swift2.git',
  [switch]$WithoutTask
)

$ErrorActionPreference = 'Stop'
$Root = [IO.Path]::GetFullPath($Root)
$taskName = 'Long Live Facebook Comments Page'
$oldTask = 'Long Live Group Post Page'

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

# The tasks and whatever of this tool still runs.
function Stop-Tool([string[]]$Tasks) {
  if (-not $WithoutTask) {
    foreach ($name in $Tasks) {
      $task = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
      if ($task) { $task | Stop-ScheduledTask; Unregister-ScheduledTask -TaskName $name -Confirm:$false }
    }
  }
  $scripts = Join-Path $Root 'code\scripts\social\groups\'
  foreach ($process in @(Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($scripts) })) {
    Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue
    Wait-Process -Id $process.ProcessId -Timeout 10 -ErrorAction SilentlyContinue
  }
}

if ($Remove) {
  Stop-Tool @($taskName, $oldTask)
  Remove-Own @('code', 'code.new', 'code.old', 'log.txt')
  if ((Test-Path -LiteralPath $Root) -and -not (Get-ChildItem -LiteralPath $Root -Force)) { Remove-Item -LiteralPath $Root }
  return
}

# Everything that can be missing, before anything is changed.
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$version = (& $node --version).TrimStart('v')
if ([version]$version -lt [version]'24.0.0') { throw "Node 24 or newer is needed, and this is $version." }
$hidden = Join-Path $env:USERPROFILE 'bin\hidden'
$exportTask = Join-Path $ExportCheckout 'scripts\knowledge\fb-export-task.ps1'
if (-not $WithoutTask) {
  if (-not (Test-Path -LiteralPath (Join-Path $hidden 'run-hidden.exe'))) { throw 'run-hidden.exe is missing: nothing may run in a window here.' }
  if (-not (Test-Path -LiteralPath (Join-Path $env:USERPROFILE 'bin\lc\lc.mjs'))) { throw 'lc, the way to the local model, is missing.' }
  if (-not (Test-Path -LiteralPath (Join-Path $ExportCheckout 'scripts\knowledge\fb-lively-posts.mjs'))) { throw "$ExportCheckout does not have the new export yet: pull main there first." }
}

# A fresh clone under another name, put in place only when it is complete.
New-Item -ItemType Directory -Force -Path $Root | Out-Null
$env:GIT_LFS_SKIP_SMUDGE = '1'
$new = Join-Path $Root 'code.new'
Remove-Own @('code.new', 'code.old')
Invoke-Checked git @('clone', '--quiet', '--depth', '1', '--filter=blob:none', '--no-checkout', '--branch', 'main', '-c', 'core.symlinks=false', $From, $new)
Invoke-Checked git @('-C', $new, 'sparse-checkout', 'set', '--no-cone', '/package.json', '/scripts/', '/packages/shared/')
Invoke-Checked git @('-C', $new, 'checkout', '--quiet', '--detach', 'origin/main')
if (-not (Test-Path -LiteralPath (Join-Path $new 'scripts\social\groups\comments\make.mjs'))) { throw 'The comments page is not on main yet.' }
Invoke-Checked $node @((Join-Path $new 'scripts\social\groups\comments\make.mjs'), '--check')

# Which groups the export opens daily stands in the list on this PC, never in the repo.
$slugs = @(& $node (Join-Path $new 'scripts\social\groups\comments\make.mjs') '--export-slugs')
if ($LASTEXITCODE -ne 0) { throw 'The list of groups could not be read.' }
$slugs = @($slugs | Where-Object { $_ })
if (-not $WithoutTask -and -not $slugs) { throw 'No group on the list may get comments, so there is nothing to collect.' }

Stop-Tool @($oldTask, $taskName)
if (Test-Path -LiteralPath (Join-Path $Root 'code')) { Rename-Item -LiteralPath (Join-Path $Root 'code') -NewName 'code.old' }
Rename-Item -LiteralPath $new -NewName 'code'
# What the page for group posts left behind.
Remove-Own @('code.old', 'data', 'data.new', 'data.old', 'data.updated', 'opened.json', 'health.json', 'health.json.lock')

if (-not $WithoutTask) {
  $shortcut = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Long Live group post.lnk'
  if (Test-Path -LiteralPath $shortcut) { Remove-Item -LiteralPath $shortcut -Force }
  . (Join-Path $hidden 'HiddenTask.ps1')
  $action = New-HiddenTaskAction -Execute $node -Argument @((Join-Path $Root 'code\scripts\social\groups\comments\make.mjs')) -WorkingDirectory $Root
  # The first start waits for the export. The second one tries again when the first gave nothing.
  $triggers = @((New-ScheduledTaskTrigger -Daily -At '7:00 AM'), (New-ScheduledTaskTrigger -Daily -At '12:00 PM'))
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 6)
  $principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $triggers -Settings $settings -Principal $principal -Description 'Makes the page with comments for the fan groups. A person posts them.' -Force | Out-Null
  Write-Output "Registered '$taskName', every day at 7:00 and 12:00."
  & $exportTask -TopGroupSlugs $slugs
}
