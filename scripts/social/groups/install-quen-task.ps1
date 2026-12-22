# Sets up the hidden daily task that hands the comments of the day to Quen, the owner's local agent
# session, which posts them from the owner's own Facebook (docs/social/group-comments.md, "Quen posts
# them"). Run install-task.ps1 first: this task runs comments\quen.mjs from the clone that one makes.
# The program stays in charge for the whole run (one card at a time, 4 to 8 minutes apart), so one
# start can last hours: the time limit below is above the longest a 15-card day can take (worstRunMs
# in comments\quen.mjs, a little over 7.5 hours; a test holds the two together). A start while one runs is ignored. Before the first run the
# owner signs in once in the Chrome profile kept for this (docs, "Signing in the Quen profile").
# Safe to run again.
#   -Remove   takes the task away
param(
  [switch]$Remove,
  [string]$Root = (Join-Path $env:USERPROFILE '.longlive\group-page'),
  [switch]$WithoutTask
)

$ErrorActionPreference = 'Stop'
$taskName = 'Long Live Facebook Comments Quen'

if ($Remove) {
  if (-not $WithoutTask -and (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue)) { Unregister-ScheduledTask -TaskName $taskName -Confirm:$false }
  return
}

$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$tool = Join-Path $Root 'code\scripts\social\groups\comments\quen.mjs'
if (-not (Test-Path -LiteralPath $tool)) { throw 'The clone has no quen.mjs yet: pull main in it, or run install-task.ps1 first.' }
$hidden = Join-Path $env:USERPROFILE 'bin\hidden'
if (-not $WithoutTask -and -not (Test-Path -LiteralPath (Join-Path $hidden 'run-hidden.exe'))) { throw 'run-hidden.exe is missing: nothing may run in a window here.' }

if (-not $WithoutTask) {
  & gh auth status *> $null
  if ($LASTEXITCODE -ne 0) { throw 'gh is not signed in on this PC, so the switches (SOCIAL_FREEZE) could not be read.' }
  . (Join-Path $hidden 'HiddenTask.ps1')
  $action = New-HiddenTaskAction -Execute $node -Argument @($tool) -WorkingDirectory $Root
  # After the page is made (7:00, with up to three hours of waiting, and 12:00). One run a day posts; the other starts find the day done, or try again when it was refused.
  $triggers = @((New-ScheduledTaskTrigger -Daily -At '7:50 AM'), (New-ScheduledTaskTrigger -Daily -At '10:40 AM'), (New-ScheduledTaskTrigger -Daily -At '12:10 PM'))
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 9)
  $principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $triggers -Settings $settings -Principal $principal -Description 'Hands the group comments of the day to Quen, one at a time, and checks every answer.' -Force | Out-Null
  Write-Output "Registered '$taskName', every day at 7:50, 10:40 and 12:10."
}
