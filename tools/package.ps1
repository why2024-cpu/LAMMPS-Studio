# Run from a clean checkout. Never walk projects, runs or local preferences.
param([switch]$Bundled, [string]$NodeHome)
$ErrorActionPreference='Stop'
$base=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$version=(Get-Content -LiteralPath (Join-Path $base 'studio.config.json') -Encoding utf8 -Raw |ConvertFrom-Json).version
if($version -notmatch '^[\d.a-z-]+$'){throw 'Unexpected version'}
$dest=Join-Path $base 'dist'
New-Item -ItemType Directory -Force -Path $dest |Out-Null
$kind=if($Bundled){'Portable-x64'}else{'source'}
$prefix="LAMMPS-Studio-$version-$kind"
$file=Join-Path $dest "$prefix.zip"
$paths=@(
'assistant.js','assistant.css','deepseek.js','deepseek-test.js','deepseek-ui-test.js','model-110-ui-test.js','model-110-test.js','analysis-test.js','analysis.js','catalog.js','connectivity.js','crystal.js','curve.js','domain-test.js','domain.js','engine.js','geometry.js','hybrid-test.js','language.js','legacy.js','loads.js','mechanics.js','model-tools.js','motion-test.js','profile-test.js','publication.js','registry-test.js','research.js','results.js','runtime.js','science-test.js','science.js','server.js','settings-ui-test.js','settings.js','smoke.js','start.js','storage.js','test.js','ui.js','unit-panel.js','units-test.js','units-ui-test.js','units.js','upgrade-test.js','upgrade-ui-test.js','view.js','workspace.js',
'studio.config.json','package.json','Start-Studio.cmd','index.html','settings.css','style.css','README.md','分析说明.md','CONTRIBUTING.md','LICENSE','THIRD-PARTY.md','.gitignore','example.json','wedge-Si.json','rounded.json','SiC-indent.json',
'assets/studio.ico','assets/studio.webp','tools/Launcher.cs','tools/Studio.iss','tools/windows.ps1','.github/workflows/mpi.yml','.github/workflows/solver.yml','.github/workflows/release.yml','tools/bundle.js','tools/package.ps1','tools/build-serial.ps1','.github/workflows/check.yml',
'potentials/LICENSE.txt','potentials/README.txt','potentials/扩展说明.md','potentials/catalog.json','potentials/BNC.tersoff','potentials/ffield.reax.cho','potentials/Si.tersoff','potentials/SiC.tersoff','potentials/SiO.tersoff','potentials/SiC_1989.tersoff','potentials/SiC_1990.tersoff','potentials/SiC_1994.tersoff','potentials/SiC_Erhart-Albe.tersoff'
)
if($Bundled){
 $paths+='LAMMPS-Studio.exe'
 foreach($engine in @('runtime/lammps','runtime/lammps-mpi')){
 if($engine -eq 'runtime/lammps-mpi' -and !(Test-Path -LiteralPath (Join-Path $base $engine))){continue}
 $manifest=Get-Content -LiteralPath (Join-Path $base "$engine/manifest.json") -Raw -Encoding utf8|ConvertFrom-Json
 $paths+=@("$engine/LICENSE.txt","$engine/README.txt","$engine/manifest.json")
 foreach($prop in $manifest.files.PSObject.Properties){
  if($prop.Name -notmatch '^(lmp\.exe|[\w.+-]+\.dll)$'){throw 'Invalid file in solver manifest'}
  $relative="$engine/bin/"+$prop.Name
  if((Get-FileHash -LiteralPath (Join-Path $base $relative) -Algorithm SHA256).Hash -ne $prop.Value){throw $relative}
  $paths+=$relative
 }
 }
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$stream=[IO.File]::Open($file,[IO.FileMode]::Create)
$zip=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create)
try{
 foreach($name in $paths){
  $target=Join-Path $base $name
  if((Get-Item -LiteralPath $target -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw "Refusing link $name"}
  [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$target,$name,[IO.Compression.CompressionLevel]::Optimal)|Out-Null
 }
 if($NodeHome){
  if(!$Bundled){throw 'NodeHome is only supported for bundled builds'}
  foreach($name in @('node.exe','LICENSE','README.md')){
   [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Join-Path $NodeHome $name),"runtime/node/$name",[IO.Compression.CompressionLevel]::Optimal)|Out-Null
  }
 }
}finally{$zip.Dispose();$stream.Dispose()}
$hash=(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLower()
Set-Content -LiteralPath "$file.sha256" -Encoding ascii -Value "$hash  $prefix.zip"
Write-Output "$file $hash"
