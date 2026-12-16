param([switch]$LauncherOnly,[string]$NodeHome)
$ErrorActionPreference='Stop'
Set-Location (Resolve-Path (Join-Path $PSScriptRoot '..'))
$csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $csc /nologo /target:winexe /codepage:65001 /platform:x64 /win32icon:assets\studio.ico /out:LAMMPS-Studio.exe tools\Launcher.cs
if($LASTEXITCODE){throw 'Launcher compilation failed'}
if($LauncherOnly){return}
if(!$NodeHome){throw 'Pass -NodeHome pointing to an official Node x64 distribution.'}
if(Test-Path build/portable){throw 'Use a clean build folder.'}
& ./tools/package.ps1
& ./tools/package.ps1 -Bundled -NodeHome $NodeHome
$version=(Get-Content studio.config.json -Raw|ConvertFrom-Json).version
$portable=(Resolve-Path "dist/LAMMPS-Studio-$version-Portable-x64.zip").Path
$target=Join-Path (Get-Location) 'build/portable'
[IO.Compression.ZipFile]::ExtractToDirectory($portable,$target)
$iscc=Join-Path $env:ProgramFiles 'Inno Setup 6\ISCC.exe'
if(!(Test-Path $iscc)){$iscc=Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Inno Setup 6\ISCC.exe'}
if(!(Test-Path $iscc)){$iscc=(Get-Command ISCC.exe -ErrorAction Stop).Source}
$argsISCC=@('/Qp')
if($env:RUNNER_TEMP -and (Test-Path -LiteralPath 'runtime/lammps-mpi/bin/lmp.exe')){
 $runtimeInstaller=Join-Path $env:RUNNER_TEMP 'msmpisetup.exe'
 $sig=Get-AuthenticodeSignature -LiteralPath $runtimeInstaller
 if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '(^|, )O=Microsoft Corporation(,|$)'){throw 'Invalid Microsoft signature'}
 $digest=(Get-FileHash -LiteralPath $runtimeInstaller -Algorithm SHA256).Hash.ToLower()
 Write-Output "Microsoft MPI verified $digest"
 $argsISCC+="/DMPISHA=$digest"
}
& $iscc @argsISCC tools\Studio.iss
if($LASTEXITCODE){throw 'Installer compilation failed'}
if($env:GITHUB_ACTIONS -ne 'true'){return}
function Test-StudioPackage([string]$location){
 $exe=Join-Path $location 'LAMMPS-Studio.exe'
 $test=Start-Process -FilePath $exe -WorkingDirectory $location -ArgumentList '--self-test' -PassThru -WindowStyle Hidden
 if(!$test.WaitForExit(120000) -or $test.ExitCode -ne 0){throw 'Launcher simulation failed'}
}
Test-StudioPackage $target
$setup=(Resolve-Path "dist/LAMMPS-Studio-$version-Setup-x64.exe").Path
$staged=Join-Path $env:TEMP ('Studio Install '+[Guid]::NewGuid().ToString('N'))
$install=Start-Process -FilePath $setup -ArgumentList "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /DIR=""$staged""" -Wait -PassThru -WindowStyle Hidden
if($install.ExitCode){throw 'Installer failed'}
Test-StudioPackage $staged
$shortcut=Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'LAMMPS Studio.lnk'
if(!(Test-Path -LiteralPath $shortcut)){throw 'Desktop shortcut missing'}
$uninstall=Start-Process -FilePath (Join-Path $staged 'unins000.exe') -ArgumentList '/VERYSILENT /NORESTART /SUPPRESSMSGBOXES' -PassThru -Wait -WindowStyle Hidden
if($uninstall.ExitCode -or (Test-Path (Join-Path $staged 'LAMMPS-Studio.exe'))){throw 'Uninstall check failed'}
Write-Output 'PASS portable and installed launcher, solver, desktop shortcut and uninstall'
