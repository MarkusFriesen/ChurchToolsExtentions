; Inno Setup script of the Windows installer; hub/windows/build.ps1 compiles it.
; Installs for the person who runs it, without administrator rights. The data (%LOCALAPPDATA%\Songs Hub) is not part of
; the installation: updates and the uninstaller leave it alone.

#ifndef AppVersion
  #error Pass /DAppVersion=1.0.0
#endif
#ifndef AppFolder
  #error Pass /DAppFolder=<folder made by hub/build/assemble.mjs>
#endif

[Setup]
; the AppId ties updates to the installation: never change it
AppId={{6F0B0C5E-6C0F-4B51-9C39-6D1C5E0B7A42}
AppName=Songs Hub
AppVersion={#AppVersion}
AppVerName=Songs Hub {#AppVersion}
AppPublisher=Songs for ChurchTools
AppPublisherURL=https://github.com/MarkusFriesen/ChurchToolsExtentions
DefaultDirName={autopf}\Songs Hub
DisableProgramGroupPage=yes
DisableDirPage=auto
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
SetupIconFile=..\assets\icon.ico
UninstallDisplayIcon={app}\Songs Hub.exe
UninstallDisplayName=Songs Hub
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
; Songs Hub is stopped below; it has no window that Windows could close
CloseApplications=no

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "de"; MessagesFile: "compiler:Languages\German.isl"

[CustomMessages]
en.StopHub=Quit Songs Hub
de.StopHub=Songs Hub beenden
en.StillRunning=Songs Hub is still running. Quit it and try again.
de.StillRunning=Songs Hub ist noch offen. Bitte beenden und erneut versuchen.

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; Flags: unchecked

[InstallDelete]
; files of the version before, which the new one may not have
Type: filesandordirs; Name: "{app}\launcher"
Type: filesandordirs; Name: "{app}\eventsong"
Type: filesandordirs; Name: "{app}\clicktrack"
Type: filesandordirs; Name: "{app}\node"

[Files]
Source: "{#AppFolder}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\Songs Hub"; Filename: "{app}\Songs Hub.exe"
Name: "{autoprograms}\{cm:StopHub}"; Filename: "{app}\Songs Hub.exe"; Parameters: "stop"
Name: "{autodesktop}\Songs Hub"; Filename: "{app}\Songs Hub.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Songs Hub.exe"; Description: "{cm:LaunchProgram,Songs Hub}"; Flags: nowait postinstall skipifsilent

[Code]
{ Ends a running Songs Hub, so that its files can be replaced or removed. }
function StopHub: Boolean;
var
  Code: Integer;
  Hub: String;
begin
  Hub := ExpandConstant('{app}\Songs Hub.exe');
  Result := True;
  if FileExists(Hub) then
    Result := Exec(Hub, 'stop', '', SW_HIDE, ewWaitUntilTerminated, Code) and (Code = 0);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  if StopHub then
    Result := ''
  else
    Result := CustomMessage('StillRunning');
end;

function InitializeUninstall: Boolean;
begin
  Result := StopHub;
  if not Result then
    MsgBox(CustomMessage('StillRunning'), mbError, MB_OK);
end;
