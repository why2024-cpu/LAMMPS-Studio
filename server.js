const http=require('http'),fs=require('fs'),path=require('path'),{spawn}=require('child_process')
const {build,defaults}=require('./engine'),runtime=require('./runtime')
const {history,frame,parseFrame,exportStats,auditIds}=require('./results')
const {readCatalog,folder}=require('./catalog')
const home=process.env.STUDIO_TEST_RUNS||path.join(__dirname,'runs'),host='127.0.0.1:'+runtime.port,options={windowsHide:true}
fs.mkdirSync(home,{recursive:true})
const storage=require('./storage'),locked=new Set()
let job={state:'idle',log:'',step:0},child
function launch(p,mode){
 if(child)throw Error('已有任务在运行')
 const preview=mode==='fill',b=build(p,preview)
 const solver=mode==='export'?runtime.current():runtime.requireSolver(runtime.capabilities(b.script),p.cpu)
 const {lmp,mpi}=solver
 if(!preview&&!fs.existsSync(b.source))throw Error('找不到 '+b.source)
 const id=new Date().toISOString().replace(/[:.]/g,'-')+'_'+mode,cwd=path.join(home,id)
 fs.mkdirSync(cwd)
 for(let [k,v] of Object.entries({...b.files,'in.scratch':b.script,'project.json':JSON.stringify(p,null,2)}))fs.writeFileSync(path.join(cwd,k),v)
 if(mode!=='export')fs.writeFileSync(path.join(cwd,'solver.json'),JSON.stringify({studio:runtime.publicInfo().versionStudio,mode:solver.mode,version:solver.version,features:solver.features,exeSHA256:solver.sha256,mpiProcesses:p.cpu},null,2))
 if(!preview)fs.copyFileSync(b.source,path.join(cwd,b.name))
 job={id,cwd,model:p,cpu:p.cpu,relax:p.relax,nz:b.nz,state:mode==='export'?'exported':'running',mode,total:b.total,types:b.types,stage:'初始化',step:0,log:'',start:Date.now()}
 if(mode==='export'){job.end=job.start;return}
 const args=['-nonbuf','-in','in.scratch']
 child=spawn(p.cpu===1?lmp:mpi,p.cpu===1?args:['-n',String(p.cpu),lmp,...args],{...options,cwd,env:runtime.environment(solver)})
 let rest='',out=fs.createWriteStream(path.join(cwd,'screen.txt'))
 function read(chunk){
  out.write(chunk);job.log=(job.log+chunk).slice(-4500)
  const rows=(rest+chunk).split('\n');rest=rows.pop()
  for(const line of rows){
   if(line.includes('ERROR')&&!job.error)job.error=({ERROR_IONS:'氩离子插入不足，请扩大束斑或减少离子数',ERROR_EMPTY_TOOL:'磨粒内没有原子，请调整尺寸和位置',ERROR_EMPTY_LAYER:'分层内原子不足，请增大层厚或调整分层边界',ERROR_INSERT:'分子插入数量不足，请降低分子数或增加空间'})[line.trim()]||line.trim()
   if(line.startsWith('LAYERS '))job.layers=line.trim().split(/\s+/).slice(1).map(Number)
   if(line.trim()==='STAGE RELAX'){
    const file=path.join(cwd,'initial.dump')
    if(fs.existsSync(file)&&fs.statSync(file).size<=32*1024*1024){
     try{
      const s=parseFrame(fs.readFileSync(file,'utf8'),b.types).stats
      job.initialCount=s.grain+s.substrate+s.counts[0]
      job.isolated=s.isolated
      job.isolateIds=s.isolateIds
     }catch{job.isolated=null}
    }
   }
   if(line.startsWith('STAGE '))job.stage=({BEAM:'离子轰击',RELAX:'弛豫',INDENT:'下压',SCRATCH:'划擦',HOLD:'保深',UNLOAD:'卸载'})[line.trim().split(' ')[1]]
   const row=line.trim().split(/\s+/).map(Number)
   if(row.length===7&&row.every(Number.isFinite)){
    job.step=row[0];job.temp=row[1];job.bathTemp=row[6]
   }
   }
 }
 child.stdout.on('data',read);child.stderr.on('data',read);child.on('error',e=>read(e.message))
 child.on('close',async code=>{
  out.end();job.end=Date.now()
  const state=job.stopping?'stopped':code===0&&fs.existsSync(path.join(cwd,preview?'initial.data':'final.data'))?'done':'error'
  if(state==='done'&&!preview)job.step=b.total
  if(state==='error')job.error=job.error||({2:'分子插入数量不足，请减少数量或增大空间',3:'磨粒内没有原子，请调整尺寸',4:'分层内原子不足，请增大层厚'})[code]||'求解器异常退出，请检查日志'
  if(job.error?.includes('Lost atoms')){
   job.stage='检查最近完整帧'
   job.diagnosing=true
   job.error+=' · '+(p.boundaryMode==='fixed'?'固定边界可能发生越界，请检查最近轨迹或改用自动外扩。':'请检查飞散速度、初始重叠、势参数、时间步长与并行通信。')
   try{
    const {step,nearest}=await frame(home,{id,diagnose:true})
    if(nearest)job.error+=' 最近完整帧（步 '+step+'）中，原子 '+nearest.atom+(nearest.distance<0?' 超出 ':' 距 ')+nearest.face+' 面 '+Math.abs(nearest.distance).toFixed(3)+' Å。该原子仅供排查。'
   }catch{}
   job.diagnosing=false
  }
  child=null
  job.state=state
  if(job.state==='error')job.log+='\n退出码 '+code+' · 请检查上方报错和任务目录中的 log.lammps。'
 })
}
let planning=false
const server=http.createServer(async(req,res)=>{
 function send(data,status=200,type='application/json'){res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(type==='application/json'?JSON.stringify(data):data)}
 try{
  if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host)throw Error('Local only')
  let url=req.url
  if(url==='/assets/studio.webp'||url==='/assets/studio.ico'){
   const bytes=fs.readFileSync(path.join(__dirname,url))
   res.writeHead(200,{'Content-Type':url.endsWith('.ico')?'image/x-icon':'image/webp','Content-Length':bytes.length})
   return res.end(bytes)
  }
  if(url==='/health'&&req.method==='GET')return send({service:'LAMMPS Studio',version:runtime.publicInfo().versionStudio})
  if(['/','/ui.js','/view.js','/style.css','/geometry.js','/model-tools.js','/workspace.js','/publication.js','/crystal.js','/domain.js','/analysis.js','/research.js','/units.js','/unit-panel.js','/start.js','/settings.js','/language.js','/settings.css','/curve.js','/assistant.js','/assistant.css'].includes(url))return send(fs.readFileSync(path.join(__dirname,url==='/'?'index.html':url)),200,url==='/'?'text/html':url.endsWith('js')?'text/javascript':'text/css')
  if(req.method==='POST'&&req.headers['content-type']==='application/octet-stream'&&url.startsWith('/media/')){
   const [,,id,kind]=url.split('/')
   if(locked.has(id))throw Error('此任务正在保存')
   locked.add(id)
   try{return send(await storage.media(home,id,kind,req))}finally{locked.delete(id)}
  }
  if(req.method!=='POST'||req.headers['content-type']!=='application/json')throw Error('Invalid request')
  if(req instanceof http.IncomingMessage)req.setEncoding('utf8')
  let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>262144)throw Error('参数过长')}
  let p=JSON.parse(raw)
  if(url==='/deepseek'){
   if(req.headers.origin!=='http://'+host||req.headers['x-studio-client']!=='assistant')throw Error('Studio origin required')
   if(planning)throw Error('DeepSeek 正在处理请求 / Already processing')
   const controller=new AbortController()
   res.once('close',()=>controller.abort())
   planning=true
   try{
    await runtime.initialize()
    const reply=await require('./deepseek').request(p,runtime.publicInfo(),job,controller.signal)
    if(!res.destroyed)return send(reply)
    return
   }finally{planning=false}
  }
  if(url==='/preferences')return send(runtime.configure(p))
  if(url==='/solvers')return send(runtime.discover(p.path))
  if(url==='/solver')return send(await runtime.select(p,()=>!!child))
  if(url==='/info'){
   await runtime.initialize()
   return send({hasDeepSeekKey:!!process.env.DEEPSEEK_API_KEY,catalog:readCatalog(),defaults,...runtime.publicInfo()})
  }
  if(url==='/savedAtoms'){
   if(!/^[0-9TZ-]+_fill$/.test(p.id))throw Error('填充项目无效')
   const dir=path.join(home,p.id)
   const b=build(JSON.parse(fs.readFileSync(path.join(dir,'project.json'),'utf8')),true)
   return send(parseFrame(fs.readFileSync(path.join(dir,'initial.dump'),'utf8'),b.types))
  }
  if(url==='/projectList')return send({names:storage.list(home),cleared:storage.recoverable(home)})
  if(url==='/projectDir'){
   spawn('explorer.exe',[storage.project(home,p.name)],options).on('error',()=>{})
   return send({})
  }
  if(url==='/projectOpen')return send(await storage.openProject(home,p.name))
  if(url==='/projectSave'||url==='/clear'){
   if(p.id&&(locked.has(p.id)||child&&job.id===p.id))throw Error('该任务仍在使用，稍后再试')
   locked.add(p.id)
   try{
    if(url==='/projectSave')return send(await storage.storeProject(home,p))
    const d=storage.clear(home,p)
    if(!p.restore&&job.id===p.id)job={state:'idle',log:'',step:0}
    return send(d)
   }finally{locked.delete(p.id)}
  }
  if(url==='/history')return send(history(home))
  if(url==='/loads')return send(await require('./loads').readLoads(home,p))
  if(url==='/atomCSV')return send(await frame(home,p,true))
  if(url==='/csv')return send(await exportStats(home,p,()=>res.destroyed))
  if(url==='/audit')return send(await auditIds(home,p,()=>res.destroyed))
  if(url==='/frame')return send(await frame(home,p))
  if(url==='/directory'){
   if(!history(home).includes(p.id))throw Error('任务不存在')
   spawn('explorer.exe',[path.join(home,p.id)],options).on('error',()=>{});return send({})
  }
  if(url==='/catalog')spawn('explorer.exe',[folder],options).on('error',()=>{})

  if(url==='/validate'){build(p,true);return send({ok:true})}
  if(url==='/script'){let {script,name,total,nx,nz,source}=build(p);return send({script,name,total,nx,nz,available:fs.existsSync(source)})}
  if(['/fill','/run','/export'].includes(url)){
   if(url!=='/export'){
    await runtime.initialize()
    const key=req.headers['x-studio-solver']
    if(key&&key!==runtime.current().mode+':'+runtime.current().sha256)throw Error('求解器配置已变更，请重新选择')
   }
   launch(p,url.slice(1))
  }
  if(url==='/stop'&&child&&!job.stopping&&!job.diagnosing){job.stopping=true;spawn('taskkill.exe',['/PID',String(child.pid),'/T','/F'],options).on('error',()=>child?.kill())}
  if(url==='/open'||url==='/all')spawn('explorer.exe',[url==='/all'?home:job.cwd||home],options).on('error',()=>{})
  if(url==='/atoms'){
   return send(parseFrame(fs.readFileSync(path.join(job.cwd,'initial.dump'),'utf8'),job.types))
  }
  send(job)
 }catch(e){send({error:e.message},400)}
})
function openWindow(){
 if(!process.argv.includes('--app'))return
 const exe=['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(x=>fs.existsSync(x))
 if(exe)spawn(exe,['--app=http://'+host,'--window-size=1440,900'],{detached:true,stdio:'ignore'}).unref()
 else spawn('explorer.exe',['http://'+host],options)
}
server.on('error',async e=>{
 if(e.code!=='EADDRINUSE')throw e
 try{
  const r=await fetch('http://'+host+'/health',{redirect:'error',signal:AbortSignal.timeout(1500)})
  const data=await r.json()
  if(data.service==='LAMMPS Studio'&&data.version===runtime.publicInfo().versionStudio){openWindow();return}
 }catch{}
 console.error('Port in use. Stop the previous server after your run completes, or set STUDIO_PORT to another local port.')
 process.exitCode=1
})
module.exports=server;if(require.main===module)server.listen(runtime.port,'127.0.0.1',()=>{
 console.log('http://'+host)
 if(process.argv.includes('--desktop')){
  const stop=()=>{
   if(child||locked.size){console.log('BUSY');return}
   process.stdin.pause()
   server.close(()=>process.exit(0))
  }
  process.stdin.on('data',s=>{if(s.toString().trim()==='quit')stop()})
  process.stdin.on('end',()=>{if(!child)stop()})
 }
 openWindow()
})



