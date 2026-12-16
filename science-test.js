const {build,mpi,lmp}=require('./engine')
const {frame,exportStats}=require('./results')
const {fit,mechanical,temperature,axisAngle}=require('./mechanics')
const fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os'),assert=require('assert/strict')
const close=(x,y,eps=1e-7)=>assert(Math.abs(x-y)<eps,x+' vs '+y)
const near=[[1,0,0],[0,1,0],[0,0,1],[-1,-1,-1]].map((v,i)=>[...v,'Si',3,0,i+1])
const now=new Map(near.map(v=>[v[6],[1.1*v[0]+1,v[1],v[2]]]))
const local=fit([1,0,0],[0,0,0],near,now)
close(local.exx,.105);close(local.d2,0);close(local.eyy,0)
const fields=Array(18).fill(0)
fields[5]=100000
close(mechanical({fields},'mises',false,10),1)
close(mechanical({fields},'pressure',false,10),-1/3)
close(axisAngle([1,0,0,0],'a100',2),0)
for(const t of near)t.fields=[10,15,-12]
close(temperature(near[0],near.slice(1),false,{Si:28}),0)
async function test(){
 const p=require('./SiC-indent.json')
 if(!process.argv.includes('--long'))Object.assign(p,{L:26,W:24,H:16,newton:9,x:12,y:12,gap:4,depth:.05,down:5000,hold:5,unload:5000,relax:5,every:25})
 const b=build(p),id='2026-12-14T00-00-00-001Z_run',home=fs.mkdtempSync(path.join(os.tmpdir(),'SiC-')),dir=path.join(home,id)
 fs.mkdirSync(dir);fs.copyFileSync(b.source,path.join(dir,b.name))
 fs.writeFileSync(path.join(dir,'in.scratch'),b.script)
 fs.writeFileSync(path.join(dir,'project.json'),JSON.stringify(p))
 const r=cp.spawnSync(mpi,['-n','2',lmp,'-in','in.scratch'],{cwd:dir,windowsHide:true,encoding:'utf8',timeout:240000})
 if(r.status!==0)throw Error(r.stdout.slice(-600))
 console.log(dir,b.total)
 const base={id,index:0,opt:{mode:'coord',field:'cn',radius:2.2,element:'all',neighborType:'unlike'}}
 const first=await frame(home,base),end=await frame(home,{id})
 assert(first.full&&end.full&&end.complete&&end.step===b.total)
 assert(first.stats.bins['4']>100)
 const last=new Map(end.atoms.map(t=>[t[6],t]))
 for(const a of first.atoms)if(a[4]===1||a[4]===4)for(let k=0;k<3;k++)close(a[k],last.get(a[6])[k],1e-6)
 for(const [mode,field] of [['coord','cn'],['structure','phase'],['structure','transition'],['structure','a100'],['strain','local'],['damage','shear'],['thermal','temperature'],['stress','mises'],['thermal','pe'],['displacement','length']]){
  const opt={mode,field,radius:mode==='coord'?2.2:4,element:'all',axis:2,rmsd:.12,bin:2,skip:1,margin:2,damageLimit:.15,onlyNewton:true}
  const d=await frame(home,{id,opt})
  console.log(mode,field,d.stats.selected,d.stats.bins,d.stats.average)
  if(mode!=='damage')assert(d.stats.selected>0)
  if(field==='phase')assert(d.stats.bins[6]>0)
  if(field==='mises')assert(d.stats.min>=0)
  if(field==='local'){const zero=await frame(home,{id,opt,index:0});close(zero.stats.max,0)}
  if(field==='temperature')assert(d.stats.average>0)
 }
 console.log('SiC indentation check passed')
}
test().catch(e=>{console.error(e);process.exitCode=1})
