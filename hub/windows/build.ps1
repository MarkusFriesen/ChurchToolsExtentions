# Builds the Windows installer from the folder that hub/build/assemble.mjs has put together.
#   hub/windows/build.ps1 -App <folder> -Version 1.0.0 -Output <folder>
# With WINDOWS_CERTIFICATE (a .pfx file as Base64) and WINDOWS_CERTIFICATE_PASSWORD in the environment it signs the
# program and the installer; without them both stay unsigned.
param(
  [Parameter(Mandatory)] [string] $App,
  [Parameter(Mandatory)] [ValidatePattern('^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$')] [string] $Version,
  [Parameter(Mandatory)] [string] $Output
)
$ErrorActionPreference = 'Stop'
$App = (Resolve-Path $App).Path
New-Item -ItemType Directory -Force $Output | Out-Null
$Output = (Resolve-Path $Output).Path

function Invoke-Checked([string] $Program, [string[]] $Arguments) {
  & $Program @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Program ended with $LASTEXITCODE" }
}

function Add-Signature([string] $File) {
  if (-not $env:WINDOWS_CERTIFICATE) { Write-Host "Not signed: $File"; return }
  $signTool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\signtool.exe" |
    Sort-Object { [version] $_.Directory.Parent.Name } | Select-Object -Last 1
  if (-not $signTool) { throw 'signtool.exe was not found' }
  $certificate = Join-Path ([IO.Path]::GetTempPath()) ([IO.Path]::GetRandomFileName() + '.pfx')
  try {
    [IO.File]::WriteAllBytes($certificate, [Convert]::FromBase64String($env:WINDOWS_CERTIFICATE))
    Invoke-Checked $signTool.FullName @('sign', '/f', $certificate, '/p', $env:WINDOWS_CERTIFICATE_PASSWORD,
      '/fd', 'SHA256', '/tr', 'http://timestamp.digicert.com', '/td', 'SHA256', $File)
  } finally {
    Remove-Item $certificate -Force -ErrorAction SilentlyContinue
  }
}

$program = Join-Path $App 'Songs Hub.exe'
$icon = Join-Path $PSScriptRoot '..\assets\icon.ico'
Invoke-Checked "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" @('-nologo', '-target:winexe', '-platform:x64',
  "-win32icon:$icon", '-r:System.Windows.Forms.dll', "-out:$program", (Join-Path $PSScriptRoot 'SongsHub.cs'))
Add-Signature $program

$compiler = (Get-Command iscc -ErrorAction SilentlyContinue).Source
if (-not $compiler) { $compiler = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe" }
if (-not (Test-Path $compiler)) { throw 'Inno Setup 6 (ISCC.exe) was not found' }
$name = "Songs-Hub-$Version-windows-x64"
Invoke-Checked $compiler @('/Qp', "/DAppVersion=$Version", "/DAppFolder=$App", "/O$Output", "/F$name",
  (Join-Path $PSScriptRoot 'installer.iss'))
Add-Signature (Join-Path $Output "$name.exe")
