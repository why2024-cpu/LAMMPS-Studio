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
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"
[Files]
Source: "..\build\portable\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
[Icons]
Name: "{group}\LAMMPS Studio"; Filename: "{app}\LAMMPS-Studio.exe"; WorkingDir: "{app}"; IconFilename: "{app}\assets\studio.ico"
Name: "{userdesktop}\LAMMPS Studio"; Filename: "{app}\LAMMPS-Studio.exe"; WorkingDir: "{app}"; IconFilename: "{app}\assets\studio.ico"; Tasks: desktopicon
[Run]
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -File ""{app}\tools\setup-mpi.ps1"""; Description: "Download and install Microsoft MPI Runtime for parallel runs (optional, requires Internet and admin consent)"; Flags: postinstall skipifsilent runhidden unchecked; Check: not FileExists(ExpandConstant('{sys}\msmpi.dll'))
Filename: "{app}\LAMMPS-Studio.exe"; Description: "{cm:LaunchProgram,LAMMPS Studio}"; Flags: nowait postinstall skipifsilent
