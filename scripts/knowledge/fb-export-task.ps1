param(
  # Daily, the others weekly. scripts/social/groups/install-task.ps1 gives the list of this PC,
  # so run that one; alone, this script goes back to these three.
  [string[]]$TopGroupSlugs = @(
    'taylor-swifts-vault',
    'kulto-ni-taylor-swift',
    'taylor-swifts-vault-2-0'
  )
)

$ErrorActionPreference = 'Stop'
if (-not $TopGroupSlugs -or @($TopGroupSlugs | Select-Object -Unique).Count -ne $TopGroupSlugs.Count) {
  throw 'TopGroupSlugs must contain unique checklist slugs.'
}

. (Join-Path $env:USERPROFILE 'bin\hidden\HiddenTask.ps1')
$runner = Join-Path $PSScriptRoot 'fb-export-run.ps1'
$topGroups = $TopGroupSlugs -join ','
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -WakeToRun -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 5)

function Register-FacebookExportTask($Name, $Cadence, $Trigger, $Description) {
  $action = New-HiddenTaskAction -Execute 'powershell.exe' -Argument @('-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', $runner, '-Cadence', $Cadence, '-TopGroups', $topGroups)
  Register-ScheduledTask -TaskName $Name -Action $action -Trigger $Trigger -Settings $settings -Principal $principal -Description $Description -Force | Out-Null
}

Register-FacebookExportTask 'Long Live Daily Facebook Export' 'daily' (New-ScheduledTaskTrigger -Daily -At '5:00 AM') 'Collect the configured Facebook groups daily, before the comments page is made.'
Register-FacebookExportTask 'Long Live Weekly Facebook Export' 'weekly' (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At '11:30 PM') 'Collect all other Facebook groups weekly.'

Write-Output "Registered the daily Facebook export at 5:00 and the weekly one for the rest. Daily: $topGroups"
