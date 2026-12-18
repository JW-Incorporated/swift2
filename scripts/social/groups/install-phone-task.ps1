# Sets up the hidden daily task that sends the comments of the day to the owner's phone and the
# counts of each day to the repo (docs/social/group-comments.md, "On the phone"). Run install-task.ps1
# first: this task runs comments\phone.mjs from the clone that one makes. Safe to run again.
#   -WebhookFromClipboard  takes the webhook address from the clipboard (Discord: Copy Webhook URL)
#                          and empties the clipboard; without it, and without phone.env, it asks
#   -NewWebhook            replaces the address that is there
#   -Remove                takes the task away; phone.env stays
# The address is written to <groups>\phone.env and never shown.
param(
  [switch]$Remove,
  [switch]$NewWebhook,
  [switch]$WebhookFromClipboard,
  [string]$Root = (Join-Path $env:USERPROFILE '.longlive\group-page'),
  [string]$GroupsDir = $(if ($env:GROUP_POSTS_DIR) { $env:GROUP_POSTS_DIR } else { Join-Path $env:USERPROFILE '.longlive\groups' }),
  [switch]$WithoutTask
)

$ErrorActionPreference = 'Stop'
$taskName = 'Long Live Facebook Comments Phone'

if ($Remove) {
  if (-not $WithoutTask -and (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue)) { Unregister-ScheduledTask -TaskName $taskName -Confirm:$false }
  return
}

# The task reads the folder the way the tool does, so another one is only for a trial without it.
$taskGroups = $(if ($env:GROUP_POSTS_DIR) { $env:GROUP_POSTS_DIR } else { Join-Path $env:USERPROFILE '.longlive\groups' })
if (-not $WithoutTask -and [IO.Path]::GetFullPath($GroupsDir) -ne [IO.Path]::GetFullPath($taskGroups)) { throw "The task reads $taskGroups. Another -GroupsDir works only with -WithoutTask." }

$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$tool = Join-Path $Root 'code\scripts\social\groups\comments\phone.mjs'
if (-not (Test-Path -LiteralPath $tool)) { throw 'The clone has no phone.mjs yet: run install-task.ps1 first.' }
$hidden = Join-Path $env:USERPROFILE 'bin\hidden'
if (-not $WithoutTask -and -not (Test-Path -LiteralPath (Join-Path $hidden 'run-hidden.exe'))) { throw 'run-hidden.exe is missing: nothing may run in a window here.' }
if (-not $WithoutTask) {
  & gh auth status *> $null
  if ($LASTEXITCODE -ne 0) { throw 'gh is not signed in on this PC, so the counts could not reach the repo.' }
}

$envFile = Join-Path $GroupsDir 'phone.env'
if ($NewWebhook -or -not (Test-Path -LiteralPath $envFile)) {
  if ($WebhookFromClipboard) {
    $address = [string](Get-Clipboard -Raw)
    Set-Clipboard -Value ' '
  } else {
    $secure = Read-Host -AsSecureString 'Paste the webhook address of the private Discord channel'
    $address = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
  }
  $address = $address.Trim()
  if ($address -notmatch '^https://(canary\.|ptb\.)?discord(app)?\.com/api/webhooks/\d+/[\w-]+$') { throw 'That is not the address of a Discord webhook. Nothing was changed.' }
  New-Item -ItemType Directory -Force -Path $GroupsDir | Out-Null
  Set-Content -LiteralPath $envFile -Value "GROUP_COMMENTS_WEBHOOK_URL=$address" -Encoding ascii
  $address = $null
}
$env:GROUP_POSTS_DIR = $GroupsDir
& $node $tool '--check'
if ($LASTEXITCODE -ne 0) { throw 'phone.env could not be read.' }

if (-not $WithoutTask) {
  . (Join-Path $hidden 'HiddenTask.ps1')
  $action = New-HiddenTaskAction -Execute $node -Argument @($tool) -WorkingDirectory $Root
  # After each start of the page (7:00, with up to three hours of waiting, and 12:00).
  $triggers = @((New-ScheduledTaskTrigger -Daily -At '7:45 AM'), (New-ScheduledTaskTrigger -Daily -At '10:30 AM'), (New-ScheduledTaskTrigger -Daily -At '12:30 PM'))
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 1)
  $principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
  Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $triggers -Settings $settings -Principal $principal -Description 'Sends the group comments of the day to the phone, and the counts to the repo. A person posts them.' -Force | Out-Null
  Write-Output "Registered '$taskName', every day at 7:45, 10:30 and 12:30."
}
