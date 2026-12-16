[Setup]
AppId=org.xjtuwhy.LAMMPSStudio
AppName=LAMMPS Studio
AppPublisher=xjtuwhy & GPT6.3
AppVersion=1.1.0
VersionInfoVersion=1.1.0.0
AppPublisherURL=https://github.com/why2024-cpu/LAMMPS-Studio
AppUpdatesURL=https://github.com/why2024-cpu/LAMMPS-Studio/releases
DefaultDirName={localappdata}\Programs\LAMMPS Studio
DefaultGroupName=LAMMPS Studio
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
UninstallDisplayIcon={app}\LAMMPS-Studio.exe
SetupIconFile=..\assets\studio.ico
WizardStyle=modern
OutputDir=..\dist
OutputBaseFilename=LAMMPS-Studio-1.1.0-Setup-x64
Compression=lzma2/fast
SolidCompression=yes
DisableProgramGroupPage=yes
CloseApplications=no
[Tasks]
#ifdef MPISHA
Name: "parallel"; Description: "Download and install Microsoft MPI Runtime for parallel runs (requires Internet and admin consent)"; GroupDescription: "Optional parallel computing"; Flags: unchecked; Check: not FileExists(ExpandConstant('{sys}\msmpi.dll'))
#endif
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
[Files]
Source: "..\build\portable\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
[Icons]
Name: "{group}\LAMMPS Studio"; Filename: "{app}\LAMMPS-Studio.exe"; WorkingDir: "{app}"; IconFilename: "{app}\assets\studio.ico"
Name: "{userdesktop}\LAMMPS Studio"; Filename: "{app}\LAMMPS-Studio.exe"; WorkingDir: "{app}"; IconFilename: "{app}\assets\studio.ico"; Tasks: desktopicon
[Run]
#ifdef MPISHA
Filename: "{tmp}\msmpisetup.exe"; Tasks: parallel; Flags: shellexec waituntilterminated skipifsilent; Check: RuntimeReady
#endif
Filename: "{app}\LAMMPS-Studio.exe"; Description: "{cm:LaunchProgram,LAMMPS Studio}"; Flags: nowait postinstall skipifsilent

#ifdef MPISHA
[Code]
var
  VerifiedMPI: Boolean;
function RuntimeReady: Boolean;
begin
  Result := VerifiedMPI;
end;
function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  VerifiedMPI := False;
  Result := '';
  if WizardIsTaskSelected('parallel') and (not WizardSilent) then
  begin
    try
      WizardForm.StatusLabel.Caption := 'Verifying Microsoft MPI Runtime...';
      DownloadTemporaryFile('https://download.microsoft.com/download/7/2/7/72731ebb-b63c-4170-ade7-836966263a8f/msmpisetup.exe', 'msmpisetup.exe', '{#MPISHA}', nil);
      VerifiedMPI := True;
    except
      DeleteFile(ExpandConstant('{tmp}\msmpisetup.exe'));
      MsgBox('Microsoft MPI Runtime could not be verified. Studio will continue in serial mode. You can install the runtime later from Settings.', mbInformation, MB_OK);
    end;
  end;
end;
#endif
