// Import a trusted, unmodified Windows x64 LAMMPS build into a clean runtime.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {execFileSync}=require('node:child_process')
const root=path.resolve(__dirname,'..')
const source=process.argv[2],out=path.join(root,process.argv.includes('--mpi')?'runtime/lammps-mpi':'runtime/lammps')
if(!source||!path.isAbsolute(source))throw Error('Usage: node tools/bundle.js "C:\\path\\to\\LAMMPS"')
const src=path.join(source,'bin'),dst=path.join(out,'bin')
if(fs.existsSync(out))throw Error('runtime/lammps already exists. Archive it before importing another build.')
const names=fs.readdirSync(src).filter(n=>/^lmp\.exe$|\.dll$/i.test(n)).sort()
if(!names.includes('lmp.exe'))throw Error('Missing bin/lmp.exe')
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const files={}
fs.mkdirSync(dst,{recursive:true})
for(const name of names){
 const file=path.join(dst,name)
 fs.copyFileSync(path.join(src,name),file,fs.constants.COPYFILE_EXCL)
 files[name]=hash(file)
}
for(const n of ['LICENSE.txt','README.txt'])fs.copyFileSync(path.join(source,n),path.join(out,n))
const env={...process.env,PATH:dst+';'+process.env.SystemRoot+'\\System32',OMP_NUM_THREADS:'1'}
for(const k in env)if(/^LAMMPS|^PYTHON|^PATH$/i.test(k)&&k!=='PATH')delete env[k]
const help=execFileSync(path.join(dst,'lmp.exe'),['-help'],{env,cwd:dst,windowsHide:true,timeout:20000,encoding:'utf8'})
const version=help.match(/Simulator - (.+)/)?.[1]
if(!version||!help.includes('tersoff')||!help.includes('ptm/atom'))throw Error('Expected Tersoff and PTM support')
const manifest={version,platform:'win32-x64',requiresMSMPI:/Microsoft MPI/i.test(help),files}
if(process.argv.includes('--mpi')&&!manifest.requiresMSMPI)throw Error('Expected MS-MPI')
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')
console.log(version,'MS-MPI:',manifest.requiresMSMPI,'runtime files:',names.length)
