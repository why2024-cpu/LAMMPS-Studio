// Isolated local integration test. Never writes to existing runs or projects.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const home=process.env.STUDIO_TEST_RUNS=fs.mkdtempSync(path.join(os.tmpdir(),'studio-hybrid-'))
const runtime=require('./runtime'),server=require('./server')
const host='127.0.0.1:'+runtime.port
async function call(name,p={},fail=false){
 const data=Buffer.from(JSON.stringify(p)),req=require('node:stream').Readable.from([data])
 Object.assign(req,{url:'/'+name,method:'POST',headers:{host,'content-type':'application/json'}})
 return new Promise((resolve,reject)=>{
  let status
  server.emit('request',req,{writeHead(s){status=s},end(body){
   const value=JSON.parse(body)
   if((status===200)===fail)reject(Error(name+' '+JSON.stringify(value).slice(0,400)))
   else resolve(value)
  }})
 })
}
async function main(){
 const info=await call('info')
 console.log('Solver',info.mode,info.version,info.features)
 assert(info.ready,info.error)
 assert.equal(info.mode,'bundled')
 const registered=await call('solvers')
 await call('solver',{mode:'local',id:'unknown'},true)
 await call('solvers',{path:'not a solver'},true)
 await call('preferences',{...info.preferences,port:80},true)
 assert.equal(runtime.parseHelp('Simulator - sample\nMPI STUBS\ntersoff').cores,1)
 const model={...info.defaults,L:28,W:20,H:14,newton:7,R:5,x:9,y:10,distance:1,gap:3,depth:.5,relax:2,down:100000,speed:10000,every:2,base:'wedge',topL:21}
 const run=async (which,what='run',cpu=1)=>{
  let job=await call(what,{...model,cpu})
  if(job.state==='running')await call('solver',{mode:'bundled'},true)
  for(let n=0;job.state==='running'&&n<400;n++){
   await new Promise(r=>setTimeout(r,100));job=await call('status')
  }
  assert.equal(job.state,'done',job.log.slice(-500))
  const record=JSON.parse(fs.readFileSync(path.join(home,job.id,'solver.json')))
  assert.equal(record.mode,which);assert.equal(record.mpiProcesses,cpu)
  if(what==='run'){
   const audit=await call('audit',{id:job.id})
   assert(audit.complete)
   console.log(which,what,cpu,job.step,'steps',audit.count,'atoms',audit.checked,'frames')
   return audit.count
  }
  console.log(which,what,cpu,(await call('atoms')).count,'atoms')
 }
 await run('bundled','fill')
 const count=await run('bundled')
 if(process.argv.includes('--mpi')){
  assert(info.mpi&&info.cores>=2,'MS-MPI with at least two ranks required')
  assert.equal(await run('bundled','run',2),count)
 }
 if(process.argv.includes('--local')){
  const wanted=process.env.STUDIO_LMP
  const local=registered.items.find(r=>wanted&&r.path.toLowerCase()===path.resolve(wanted).toLowerCase())
  assert(local,'Set STUDIO_LMP to an explicitly trusted executable')
  const next=await call('solver',{mode:'local',id:local.id})
  assert.equal(next.mode,'local');assert.notEqual(next.lmp,info.lmp)
  console.log('Local',next.version)
  assert.equal(await run('local'),count)
  assert.equal((await call('solver',{mode:'bundled'})).mode,'bundled')
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
