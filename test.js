const {build,defaults,lmp,mpi}=require('./engine'),fs=require('fs'),path=require('path'),cp=require('child_process'),assert=require('assert')
const small={...defaults,L:23,W:20,H:12,newton:5,R:5,x:8,y:10,distance:.01,gap:3,depth:.1,relax:2,down:100000,speed:1000,every:2}
assert.throws(()=>build({...defaults,water:1}))
assert.throws(()=>build({...defaults,x:59}))
for(const [i,mod] of [{},{shape:'cone',tip:'SiO2',base:'cylinder'},{tip:'Si',sub:'SiO2',water:3,oxygen:2,peroxide:1,dt:.2,shape:'block'},{shape:'cylinder',sub:'C'},{shape:'rounded',h:10,included:70,span:7,nose:2}].entries()){
 const p={...small,...mod},b=build(p),cwd=fs.mkdtempSync(path.join(require('os').tmpdir(),'studio-'))
 for(let [k,v] of Object.entries({...b.files,'in.scratch':b.script}))fs.writeFileSync(path.join(cwd,k),v)
 fs.copyFileSync(b.source,path.join(cwd,b.name))
 let args=['-in','in.scratch'],r=cp.spawnSync(i===0?mpi:lmp,i===0?['-n','2',lmp,...args]:args,{cwd,encoding:'utf8',timeout:30000})
 console.log(i,cwd,r.status,r.stderr,r.stdout?.split('\n').filter(s=>/WARNING|ERROR|atoms in group|MPI tasks/.test(s)))
 if(r.status||!fs.existsSync(path.join(cwd,'final.data'))){console.log(r.stdout?.slice(-650));process.exitCode=1}
}

