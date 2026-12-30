# For the pipeline, on a computer without Songs Hub: installs it silently, starts it, turns it off, updates it and
# uninstalls it, and looks at what is left in the Start menu and in the autostart of the person each time.
#   hub/build/try-installer.ps1 -Setup <installer> -ClickTrack <yes | no>
param(
  [Parameter(Mandatory)] [string] $Setup,
  [Parameter(Mandatory)] [ValidateSet('yes', 'no')] [string] $ClickTrack
)
$ErrorActionPreference = 'Stop'

# GitHub's TEMP has a short name in it (RUNNER~1), which is not a path to compare with
$folder = Join-Path $(if ($env:RUNNER_TEMP) { $env:RUNNER_TEMP } else { [IO.Path]::GetTempPath() }) 'Songs Hub'
$programs = [Environment]::GetFolderPath('Programs')
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$approvedKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run'

function Get-Entry([string] $Key) {
  if (Test-Path $Key) { (Get-Item $Key).GetValue('Songs Hub') }
}
if ((Test-Path $folder) -or $null -ne (Get-Entry $runKey)) { throw 'Songs Hub is installed on this computer' }

function Install-Hub([string[]] $Options = @()) {
  $all = @('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', "/DIR=`"$folder`"") + $Options
  $process = Start-Process $Setup -Wait -PassThru -ArgumentList $all
  if ($process.ExitCode -ne 0) { throw "The installer ended with $($process.ExitCode)" }
}
function Uninstall-Hub {
  Start-Process "$folder/unins000.exe" -Wait -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART'
  if (Test-Path "$folder/node/node.exe") { throw 'The uninstaller left the program behind' }
  if ($null -ne (Get-Entry $runKey) -or $null -ne (Get-Entry $approvedKey)) { throw 'The autostart is left behind' }
  if (Test-Path "$programs/Songs Hub.lnk") { throw 'The Start menu entry is left behind' }
}
function Assert-Autostart([string] $Expected, [string] $When) {
  $state = node "$PSScriptRoot/autostart.mjs" "$folder/launcher"
  if ($state -ne $Expected) { throw "$When the autostart is $state, not $Expected" }
  Write-Output "$When the autostart is $state"
}
function Set-Autostart([string] $To) {
  if ((node "$PSScriptRoot/autostart.mjs" "$folder/launcher" $To) -ne $To) { throw "The switch does not turn $To" }
}

# entries that a version 1.0 has left
foreach ($name in 'Quit Songs Hub', 'Songs Hub beenden') { New-Item "$programs/$name.lnk" -ItemType File -Force | Out-Null }
Install-Hub
Assert-Autostart 'on' 'After a first installation'
if ((Get-Entry $runKey) -ne "`"$folder\Songs Hub.exe`"") { throw "Wrong autostart entry: $(Get-Entry $runKey)" }
if (-not (Test-Path "$programs/Songs Hub.lnk")) { throw 'The Start menu entry is missing' }
foreach ($name in 'Quit Songs Hub', 'Songs Hub beenden') {
  if (Test-Path "$programs/$name.lnk") { throw "$name is still in the Start menu" }
}

node "$PSScriptRoot/smoke.mjs" $ClickTrack "$folder/Songs Hub.exe"
if ($LASTEXITCODE -ne 0) { throw 'The installed Songs Hub does not run' }

Set-Autostart 'off'
Install-Hub
Assert-Autostart 'off' 'Switched off and updated,'
Set-Autostart 'on'
# as the Task Manager switches it off
if (-not (Test-Path $approvedKey)) { New-Item $approvedKey -Force | Out-Null }
Set-ItemProperty $approvedKey 'Songs Hub' ([byte[]] (3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)) -Type Binary
Assert-Autostart 'off' 'Switched off in the Task Manager,'
Set-Autostart 'on'
Install-Hub
Assert-Autostart 'on' 'Switched on and updated,'
Uninstall-Hub

Install-Hub '/MERGETASKS=!autostart'
Assert-Autostart 'off' 'Installed without it,'
Uninstall-Hub
