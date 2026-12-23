; Instalador de Windows (Inno Setup). Para un solo usuario: no pide permisos de administrador
#ifndef Version
  #define Version "0"
#endif
[Setup]
AppId={{6B0B4B0E-6C1D-4C39-9B53-8E5C1F6B7A21}
AppName=Agenda
AppVersion={#Version}
AppPublisher=pepeeilloo
AppPublisherURL=https://github.com/pepeeilloo/agenda-obsidian
DefaultDirName={localappdata}\Programs\AgendaObsidian
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\dist
OutputBaseFilename=Agenda-Windows
SetupIconFile=..\web\icon.ico
UninstallDisplayIcon={app}\Agenda.exe
CloseApplications=force
RestartApplications=no
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"
Name: "en"; MessagesFile: "compiler:Default.isl"

[InstallDelete]
Type: filesandordirs; Name: "{app}\_internal"

[Files]
Source: "..\dist\Agenda\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\Agenda"; Filename: "{app}\Agenda.exe"
Name: "{autodesktop}\Agenda"; Filename: "{app}\Agenda.exe"

[Run]
Filename: "{app}\Agenda.exe"; Description: "Abrir la Agenda"; Flags: nowait postinstall skipifsilent
Filename: "{app}\Agenda.exe"; Parameters: "--sin-ventana"; Flags: nowait; Check: WizardSilent and not ConVentana
Filename: "{app}\Agenda.exe"; Flags: nowait; Check: WizardSilent and ConVentana

[UninstallRun]
; Si está abierta, se cierra: Windows no deja borrar un programa en marcha
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -Command ""Get-Process Agenda -ErrorAction SilentlyContinue | Where-Object Path -eq '{app}\Agenda.exe' | Stop-Process -Force; Start-Sleep 1"""; Flags: runhidden waituntilterminated; RunOnceId: "CerrarAgenda"

[Code]
{ Al actualizarse desde su ventana propia, se vuelve a abrir con ella }
function ConVentana: Boolean;
begin
  Result := ExpandConstant('{param:VENTANA|0}') = '1';
end;
