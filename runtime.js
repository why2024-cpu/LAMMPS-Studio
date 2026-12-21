// Local solver registry. Project files can neither supply executables nor change this registry.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {createHash}=require('node:crypto')
const execFile=require('node:util').promisify(require('node:child_process').execFile)
const config=require('./studio.config.json')
const dir=path.join(process.env.STUDIO_TEST_RUNS||__dirname,'.studio')
const bundled=path.join(__dirname,'runtime/lammps/bin/lmp.exe')
const json=file=>{try{return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))}catch{return {}}}
const prefs=path.join(dir,'settings.json')
const validPort=v=>Number.isInteger(v)&&v>=1024&&v<=65535
const settings=json(prefs)
const port=Number(process.env.STUDIO_PORT||settings.port||config.port)
if(!validPort(port))throw Error('STUDIO_PORT must be 1024–65535')
const releaseUrl=/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases(?:\/latest)?\/?$/.test(config.releaseUrl)?config.releaseUrl:''
function save(delta){
 fs.mkdirSync(dir,{recursive:true})
 const tmp=prefs+'.'+process.pid+'.tmp'
 const next={...settings,...delta}
 fs.writeFileSync(tmp,JSON.stringify(next,null,2))
 try{fs.renameSync(tmp,prefs)}catch(e){
  if(!['EPERM','EACCES','EXDEV'].includes(e.code))throw e
  // Some Windows folders allow writes but prohibit replacement by rename.
  fs.copyFileSync(tmp,prefs)
  try{fs.unlinkSync(tmp)}catch{}
 }
 Object.assign(settings,next)
}
function preferences(){
 return {language:settings.language==='en'?'en':'zh',style:['light','dark'].includes(settings.style)?settings.style:'light',
 background:['studio','white','slate','custom'].includes(settings.background)?settings.background:'studio',
 color:/^#[\da-f]{6}$/i.test(settings.color)?settings.color:'#eaf2fc',grid:settings.grid!==false,port:settings.port||config.port}
}
function configure(data){
 if(!validPort(data.port)||!['zh','en'].includes(data.language)||!['light','dark'].includes(data.style)||
 !['studio','white','slate','custom'].includes(data.background)||!/^#[\da-f]{6}$/i.test(data.color)||typeof data.grid!=='boolean')throw Error('请检查界面设置与端口范围')
 const {language,style,background,color,grid,port}=data
 save({language,style,background,color,grid,port})
 return preferences()
}
const logical=os.availableParallelism()
const isFile=f=>{try{return fs.statSync(f).isFile()}catch{return false}}
const canonical=f=>{try{return fs.realpathSync.native(f)}catch{return ''}}
const sha=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const folders=(process.env.PATH||'').split(path.delimiter).map(s=>s.replaceAll('"','')).filter(d=>/^[A-Za-z]:[\\/]/.test(d))
const msmpi=[process.env.STUDIO_MPI,process.env.MSMPI_BIN&&path.join(process.env.MSMPI_BIN,'mpiexec.exe'),
 path.join(process.env.ProgramFiles||'C:/Program Files','Microsoft MPI/Bin/mpiexec.exe'),...folders.map(d=>path.join(d,'mpiexec.exe'))].find(f=>f&&path.isAbsolute(f)&&/^mpiexec\.exe$/i.test(path.basename(f))&&isFile(f)&&(f===process.env.STUDIO_MPI||isFile(path.join(path.dirname(f),'msmpilaunchsvc.exe'))))||''
const candidates=new Map()
function register(file){
 const real=canonical(file)
 if(!real||!isFile(real)||!/^([A-Za-z]:[\\/])/.test(real)||!/^lmp(?:[_-][\w.-]+)?\.exe$/i.test(path.basename(real)))return
 if([bundled,parallel].some(f=>real.toLowerCase()===f.toLowerCase()))return
 const id=createHash('sha256').update(real.toLowerCase()).digest('hex').slice(0,24)
 candidates.set(id,{id,path:real})
 return id
}
function discover(manual=''){
 let selected
 if(manual){
  if(typeof manual!=='string'||manual.length>800)throw Error('无效的路径')
  const value=manual.trim().replace(/^"|"$/g,'')
  if(!/^[a-z]:[\\/]/i.test(value))throw Error('请输入本机 LAMMPS 绝对路径')
  selected=register(value)||register(path.join(value,'lmp.exe'))||register(path.join(value,'bin/lmp.exe'))
  if(!selected)throw Error('未找到 lmp.exe，请选择 LAMMPS 安装目录或程序文件')
 }else{
  candidates.clear()
  const scan=d=>{
   if(!d||!/^[a-z]:[\\/]/i.test(d))return
   try{
    for(const f of fs.readdirSync(d,{withFileTypes:true}))if(f.isFile()&&/^lmp(?:[_-][\w.-]+)?\.exe$/i.test(f.name))register(path.join(d,f.name))
   }catch{}
  }
  const home=d=>{if(d){scan(d);scan(path.join(d,'bin'))}}
  const e=process.env
  if(settings.local)register(settings.local)
  if(e.STUDIO_LMP)register(e.STUDIO_LMP)
  home(e.LAMMPS_HOME);home(e.LAMMPSHOME)
  if(e.LAMMPS_POTENTIALS)home(path.dirname(e.LAMMPS_POTENTIALS))
  for(const d of folders)scan(d)
  const roots=[e.ProgramFiles,e['ProgramFiles(x86)'],e.LOCALAPPDATA,e.USERPROFILE,path.join(e.LOCALAPPDATA||'','Programs')]
  for(const drive of 'CDEFGHIJKLMNOPQRSTUVWXYZ')roots.push(drive+':/lammps')
  for(const d of roots.filter(Boolean)){
   if(/\/lammps$/i.test(d))home(d)
   try{
    for(const f of fs.readdirSync(d,{withFileTypes:true}))if(f.isDirectory()&&/^lammps/i.test(f.name))home(path.join(d,f.name))
   }catch{}
  }
 }
 return {items:[...candidates.values()],selected}
}
const parallel=path.join(__dirname,'runtime/lammps-mpi/bin/lmp.exe')
function checkBundle(file){
 const bundleRoot=path.dirname(path.dirname(file))
 const manifest=json(path.join(bundleRoot,'manifest.json'))
 if(!manifest.files?.['lmp.exe']||!isFile(file))throw Error('未安装内置求解器，请选择本机配置')
 if(manifest.requiresMSMPI&&!isFile(path.join(process.env.SystemRoot||'C:/Windows','System32/msmpi.dll')))throw Error('内置版本需要 Microsoft MPI 运行库')
 const bin=path.dirname(file)
 for(const [name,hash] of Object.entries(manifest.files)){
  if(!/^(lmp\.exe|[\w.+-]+\.dll)$/i.test(name)||!isFile(path.join(bin,name))||sha(path.join(bin,name))!==hash)throw Error('内置求解器文件缺失或校验失败 · '+name)
 }
 return manifest
}
function environment(s){
 const env={...process.env,OMP_NUM_THREADS:'1',LAMMPS_POTENTIALS:path.join(__dirname,'potentials')}
 for(const k of Object.keys(env))if(/^(PATH|PYTHONHOME|PYTHONPATH|LAMMPS_PLUGIN_PATH|LAMMPSHOME|LAMMPS_HOME)$/i.test(k))delete env[k]
 const base=process.env.SystemRoot||'C:\\Windows'
 env.PATH=[path.dirname(s.lmp),...(s.mpi?[path.dirname(s.mpi)]:[]),path.join(base,'System32'),base,...(s.mode==='local'?folders:[])].join(path.delimiter)
 delete env.DEEPSEEK_API_KEY
 return env
}
function parseHelp(help){
 const version=help.match(/Simulator - ([^\r\n]+)/)?.[1]
 if(!version)throw Error('程序未返回可识别的 LAMMPS 版本')
 const tokens=new Set(help.split(/\s+/))
 const features=Object.fromEntries(['zbl','tersoff','ptm/atom','reaxff','qeq/reaxff','reaxff/bonds','stress/atom','zero'].map(n=>[n,tokens.has(n)]))
 const mpi=/Microsoft MPI/i.test(help)?msmpi:''
 return {version,features,mpi,cores:mpi?logical:1}
}
let active={mode:'none',lmp:'',mpi:'',cores:1,ready:false},pending,initialized=false
function current(){return active}
function publicInfo(){
 return {...active,logical,bundled:isFile(bundled),port,portOverride:!!process.env.STUDIO_PORT,releaseUrl,
 versionStudio:config.version,developers:config.developers,preferences:preferences()}
}
async function probe(mode,file){
 if(mode==='bundled'&&file===bundled&&isFile(parallel)&&msmpi&&process.env.STUDIO_SERIAL!=='1'){
  try{
   const mpiEngine=await probe('bundled',parallel)
   if(mpiEngine.mpi)return mpiEngine
  }catch(error){
   const serial=await probe('serialFallback',bundled)
   return {...serial,mode:'bundled',mpiError:error.message}
  }
 }
 if(mode!=='local')checkBundle(file)
 const s={mode,lmp:file,mpi:msmpi}
 let help
 try{
  const out=await execFile(file,['-help'],{cwd:path.dirname(file),env:environment(s),windowsHide:true,timeout:14000,maxBuffer:2**21})
  help=out.stdout+'\n'+out.stderr
 }catch(e){throw Error('LAMMPS 检测失败，请检查运行库、位数与权限 · '+String(e.code||''))}
 return {...s,...parseHelp(help),sha256:sha(file),ready:true}
}
async function initialize(){
 if(initialized)return
 if(!pending)pending=(async()=>{
  try{
   if(settings.mode==='local'){
    if(!register(settings.local)||sha(settings.local)!==settings.sha256)throw Error('本机求解器已变更，请重新检测')
    active=await probe('local',settings.local)
   }else active=await probe('bundled',bundled)
  }catch(e){active={...active,mode:settings.mode||'bundled',error:e.message}}
  initialized=true
 })()
 await pending
}
let switching=false
async function select(input,busy){
 await initialize()
 if(switching||busy())throw Error('有任务正在运行，无法切换求解器')
 const {mode,id}=input
 const file=mode==='bundled'?bundled:mode==='local'?candidates.get(id)?.path:null
 if(!file)throw Error('请选择已检索的本机程序')
 switching=true
 try{
  const next=await probe(mode,file)
  if(busy())throw Error('有任务正在运行，无法切换求解器')
  save(mode==='local'?{mode,local:file,sha256:next.sha256}:{mode})
  active=next
  return publicInfo()
 }finally{switching=false}
}
function requireSolver(names=[],cpu=1){
 const s=current()
 if(switching)throw Error('正在检查求解器…')
 if(!s.ready)throw Error(s.error||'请先选择可用的求解器')
 if(cpu>s.cores)throw Error('当前求解器不支持所选 MPI 进程数')
 const missing=names.filter(n=>!s.features[n])
 if(missing.length)throw Error('当前求解器缺少所需功能 · '+missing.join(', '))
 if(!isFile(s.lmp)||sha(s.lmp)!==s.sha256)throw Error('求解器已变更，请重新检测')
 return s
}
function capabilities(script){
 const tokens=new Set(script.split(/\s+/))
 return ['zero','zbl','tersoff','ptm/atom','reaxff','qeq/reaxff','reaxff/bonds','stress/atom'].filter(n=>tokens.has(n))
}
function cli(){
 if(active.ready)return active
 const useParallel=msmpi&&isFile(parallel)&&process.env.STUDIO_SERIAL!=='1'
 const file=useParallel?parallel:isFile(bundled)?bundled:process.env.STUDIO_LMP||''
 const mpi=useParallel||file!==bundled?msmpi:''
 return {lmp:file,mpi,cores:mpi?logical:1}
}
module.exports={port,configure,initialize,discover,select,publicInfo,current,requireSolver,environment,capabilities,parseHelp,cli,logical}

