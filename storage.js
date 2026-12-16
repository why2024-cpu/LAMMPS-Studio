const fs=require('node:fs'),path=require('node:path'),fsp=fs.promises
const {history}=require('./results')
const {build,normalize}=require('./engine')
const stamp=()=>new Date().toISOString().replace(/[:.]/g,'-')
const validId=id=>typeof id==='string'&&/^[0-9TZ-]+_(run|fill|export)$/.test(id)
const checkDir=dir=>{
 const s=fs.lstatSync(dir)
 if(!s.isDirectory()||s.isSymbolicLink())throw Error('路径不是普通文件夹')
 return dir
}
function root(home){
 const dir=process.env.STUDIO_TEST_RUNS?path.join(home,'projects'):path.join(__dirname,'projects')
 fs.mkdirSync(dir,{recursive:true})
 return checkDir(dir)
}
function list(home){
 return fs.readdirSync(root(home),{withFileTypes:true}).filter(t=>t.isDirectory()&&!t.isSymbolicLink()&&fs.existsSync(path.join(root(home),t.name,'studio.json'))).map(t=>t.name).sort().reverse()
}
function project(home,name){
 if(!list(home).includes(name))throw Error('找不到工程')
 return checkDir(path.join(root(home),name))
}
function runDir(home,id){
 if(!validId(id))throw Error('任务编号无效')
 return checkDir(path.join(home,id))
}
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))
const write=(f,v)=>fsp.writeFile(f,JSON.stringify(v,null,2),{flag:'wx'})
async function copyRun(src,dest){
 await fsp.mkdir(dest)
 for(const f of await fsp.readdir(checkDir(src),{withFileTypes:true})){
  if(f.isFile()&&!f.isSymbolicLink())await fsp.copyFile(path.join(src,f.name),path.join(dest,f.name),fs.constants.COPYFILE_EXCL)
 }
}
async function storeProject(home,{name,id,model,analysis}){
 if(typeof name!=='string'||!name.trim()||name.length>56||/[<>:"/\\|?*\x00-\x1f]/.test(name))throw Error('工程名称无效或过长')
 const src=id?runDir(home,id):null
 if(src&&fs.existsSync(path.join(src,'.studio-cleared')))throw Error('任务已清除，请先恢复')
 const snapshot=src?read(path.join(src,'project.json')):model
 if(!snapshot||typeof snapshot!=='object')throw Error('缺少工程参数')
 const d=await fsp.mkdtemp(path.join(root(home),stamp()+'_'+name.trim()+'-'))
 await write(path.join(d,'project.json'),snapshot)
 const dest=path.join(d,'results')
 if(src)await copyRun(src,dest)
 else{
  const b=build(snapshot,true)
  let run
  try{run=build(snapshot)}catch{}
  await fsp.mkdir(dest)
  for(const [k,v] of Object.entries({...b.files,'in.fill':b.script}))await fsp.writeFile(path.join(dest,k),v)
  if(run){
   await fsp.writeFile(path.join(dest,'in.scratch'),run.script)
   if(fs.existsSync(run.source))await fsp.copyFile(run.source,path.join(dest,run.name))
  }
 }
 await write(path.join(d,'analysis.json'),analysis||{})
 const kind=id?id.split('_')[1]:'model'
 await write(path.join(d,'studio.json'),{version:require('./studio.config.json').version,kind,source:id||null,saved:new Date().toISOString()})
 return {folder:d,name:path.basename(d),kind}
}
async function openProject(home,name){
 const dir=project(home,name),meta=read(path.join(dir,'studio.json')),model=normalize(read(path.join(dir,'project.json')))
 const analysis=read(path.join(dir,'analysis.json'))
 let id=null
 if(['run','fill','export'].includes(meta.kind)){
  id=stamp()+'_'+meta.kind
  await copyRun(path.join(dir,'results'),path.join(home,id))
  if(!fs.existsSync(path.join(home,id,'project.json')))await write(path.join(home,id,'project.json'),model)
 }
 return {model,analysis,id,results:!!id&&history(home).includes(id)}
}
const marker='.studio-cleared'
function recoverable(home){
 return fs.readdirSync(home,{withFileTypes:true}).filter(f=>f.isDirectory()&&!f.isSymbolicLink()&&validId(f.name)&&fs.existsSync(path.join(home,f.name,marker))).map(f=>f.name).sort().reverse()
}
function clear(home,{id,restore,confirm,purge}){
 if(!validId(id)||confirm!==id)throw Error('请确认所选任务')
 const dir=runDir(home,id),file=path.join(dir,marker)
 if(!fs.existsSync(path.join(dir,'project.json')))throw Error('任务目录已变更')
 if(purge){
  if(purge!=='DELETE-'+id||!fs.existsSync(file))throw Error('请先清除并再次确认')
  const outputs=/^(?:(?:initial|final)\.(?:data|dump)|scratch\.lammpstrj|(?:final|bonds)\.reaxff|log\.lammps|screen\.txt|(?:atoms-step|loads-|analysis-|removal-|stats-|view-)[\w.-]+\.(?:csv(?:\.json)?|webm|tif))$/
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
   if(entry.isFile()&&!entry.isSymbolicLink()&&outputs.test(entry.name))fs.unlinkSync(path.join(dir,entry.name))
  }
  fs.unlinkSync(file)
 }else if(restore)fs.unlinkSync(file)
 else fs.writeFileSync(file,stamp(),{flag:'wx'})
 return {id}
}
async function media(home,id,kind,req){
 if(!history(home).includes(id)||!['tif','webm'].includes(kind))throw Error('导出目标无效')
 const len=Number(req.headers['content-length'])
 if(!(len>8&&len<=512*1024*1024))throw Error('导出文件须在 512 MiB 以内')
 const dir=runDir(home,id),filename='view-'+stamp()+'.'+kind
 const dest=path.join(dir,filename)
 const file=await fsp.open(dest,'wx')
 try{
  let total=0
  for await(const chunk of req){
   if(!total&&chunk.subarray(0,4).toString('hex')!==(kind==='tif'?'49492a00':'1a45dfa3'))throw Error('图像或视频格式错误')
   total+=chunk.length
   if(total>len)throw Error('文件长度错误')
   await file.writeFile(chunk)
  }
  if(total!==len)throw Error('传输中断')
 }catch(e){await file.close();await fsp.unlink(dest);throw e}
 await file.close()
 return {filename,folder:dir}
}
module.exports={list,project,clear,recoverable,openProject,storeProject,media}
