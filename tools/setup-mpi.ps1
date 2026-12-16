# Optional, user-selected installer step. Run in Windows PowerShell 5.1 or later.
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$dir=Join-Path ([IO.Path]::GetTempPath()) ([Guid]::NewGuid().ToString('N'))
$exe=Join-Path $dir 'MSMpiSetup.exe'
try {
 New-Item -ItemType Directory -Path $dir |Out-Null
 $url='https://download.microsoft.com/download/7/2/7/72731ebb-b63c-4170-ade7-836966263a8f/msmpisetup.exe'
 Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $exe
 $sig=Get-AuthenticodeSignature -LiteralPath $exe
 if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '(^|, )O=Microsoft Corporation(,|$)'){throw 'Microsoft signature verification failed.'}
 $process=Start-Process -FilePath $exe -Wait -PassThru
 if($process.ExitCode -notin @(0,3010)){throw 'MPI runtime installation was cancelled or failed.'}
} catch {
 Add-Type -AssemblyName System.Windows.Forms
 [void][Windows.Forms.MessageBox]::Show('Serial mode is available. For parallel mode, install Microsoft MPI Runtime via Settings and restart LAMMPS Studio. '+$_.Exception.Message,'LAMMPS Studio')
 exit 1
} finally {
 if(Test-Path -LiteralPath $exe){Remove-Item -LiteralPath $exe}
 if(Test-Path -LiteralPath $dir){[IO.Directory]::Delete($dir,$false)}
}