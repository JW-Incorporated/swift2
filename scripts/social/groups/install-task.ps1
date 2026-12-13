# Sets up the daily page for Facebook group posts: its own copy of the repo, the ledger, and a
# hidden task at 9:00. Run once, by hand. It turns no switch on: without GROUP_POSTS_ENABLED = true
# the task ends without showing anything.
#   Remove it again:  Unregister-ScheduledTask -TaskName 'Long Live Group Post Page'
param([string]$Copy = (Join-Path $env:USERPROFILE '.longlive\swift2'), [string]$TaskName = 'Long Live Group Post Page')

$ErrorActionPreference = 'Stop'
$node = (Get-Command node.exe -ErrorAction Stop).Source
function Invoke-Checked([string]$File, [string[]]$Arguments) {
  & $File @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$File $($Arguments -join ' ') failed with exit code $LASTEXITCODE" }
}

if (-not (Test-Path -LiteralPath $Copy)) {
  $env:GIT_LFS_SKIP_SMUDGE = '1'
  Invoke-Checked git @('clone', '--quiet', '--depth', '1', '--filter=blob:none', '--no-checkout', 'https://github.com/JW-Incorporated/swift2.git', $Copy)
  Invoke-Checked git @('-C', $Copy, 'sparse-checkout', 'set', 'scripts', 'packages', 'supabase/seed')
  Invoke-Checked git @('-C', $Copy, 'checkout', '--quiet', '--detach', 'origin/main')
  [IO.File]::WriteAllText("$Copy.updated", (Get-Date).ToUniversalTime().ToString('o'))
}
$groups = Join-Path $Copy 'scripts\social\groups'
$daily = Join-Path $groups 'daily.mjs'
if (-not (Test-Path -LiteralPath $daily)) { throw "$daily is missing: is this on main yet?" }

$data = if ($env:GROUP_POSTS_DIR) { $env:GROUP_POSTS_DIR } else { Join-Path $env:USERPROFILE '.longlive\groups' }
if (-not (Test-Path -LiteralPath (Join-Path $data 'ledger.jsonl'))) { Invoke-Checked $node @((Join-Path $groups 'cli.mjs'), 'init') }

. (Join-Path $env:USERPROFILE 'bin\hidden\HiddenTask.ps1')
$action = New-HiddenTaskAction -Execute $node -Argument @($daily) -WorkingDirectory $Copy
$trigger = New-ScheduledTaskTrigger -Daily -At '9:00 AM'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 16)
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description 'Shows the Facebook group post of the day, when one is due.' -Force | Out-Null
Write-Output "Registered '$TaskName', every day at 9:00."
