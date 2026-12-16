# Windows x64 developer shell with CMake, MSVC and Node. Use a clean checkout.
param([Parameter(Mandatory=$true)][string]$SourceRoot, [string]$NodeHome)
$ErrorActionPreference='Stop'
$source=(Resolve-Path -LiteralPath $SourceRoot).Path
$work=Join-Path ([IO.Path]::GetTempPath()) ('studio-serial-'+[guid]::NewGuid().ToString('N'))
$bin=Join-Path $work 'staging/bin'
New-Item -ItemType Directory -Path $bin -Force|Out-Null
if(!(Test-Path (Join-Path $source 'cmake/CMakeLists.txt'))){throw 'Pass a clean LAMMPS source tree'}
cmake -S (Join-Path $source 'cmake') -B (Join-Path $work 'build') -A x64 -D BUILD_SHARED_LIBS=OFF -D BUILD_MPI=OFF -D BUILD_OMP=OFF -D PKG_MANYBODY=ON -D PKG_REAXFF=ON -D PKG_QEQ=ON -D PKG_PTM=ON -D PKG_MOLECULE=ON -D PKG_EXTRA-PAIR=ON
if($LASTEXITCODE){throw 'CMake configuration failed'}
cmake --build (Join-Path $work 'build') --target lmp --config Release --parallel 4
if($LASTEXITCODE){throw 'LAMMPS build failed'}
$built=Get-ChildItem -LiteralPath (Join-Path $work 'build') -Filter lmp.exe -Recurse -File |Select-Object -First 1
if(!$built){throw 'lmp.exe missing'}
Copy-Item -LiteralPath $built.FullName -Destination $bin
foreach($n in @('LICENSE','README')){
 $item=Get-ChildItem -LiteralPath $source -File|Where-Object {$_.BaseName -eq $n}|Select-Object -First 1
 if(!$item){throw "Missing $n"}
 Copy-Item -LiteralPath $item.FullName -Destination (Join-Path $work "staging/$n.txt")
}
node (Join-Path $PSScriptRoot 'bundle.js') (Join-Path $work 'staging')
if($LASTEXITCODE){throw 'Runtime import failed'}
& (Join-Path $PSScriptRoot 'windows.ps1') -LauncherOnly
node (Join-Path $PSScriptRoot '../hybrid-test.js')
if($LASTEXITCODE){throw 'Solver check failed'}
& (Join-Path $PSScriptRoot 'package.ps1') -Bundled -NodeHome $NodeHome
Write-Output 'Keep the exact LAMMPS sources, license notices and build scripts with the release.'

