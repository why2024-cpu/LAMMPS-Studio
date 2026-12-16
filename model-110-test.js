const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {build,defaults}=require('./engine'),{parseFrame}=require('./results')
const folder=fs.mkdtempSync(path.join(os.tmpdir(),'studio-110-'))
const lmp=path.resolve('runtime/lammps/bin/lmp.exe')
assert.doesNotThrow(()=>build({L:500,W:300,H:200}))
assert.throws(()=>build({L:2001}),/2000/)
assert.throws(()=>build({shape:'frustum',topRadius:0}),/半径/)
assert.throws(()=>build({shape:'frustum',bottomRadius:18}),/轨迹/)
assert.throws(()=>build({argon:1,water:1}),/真空/)
assert.throws(()=>build({argon:1,dt:.5}),/步长/)
assert.throws(()=>build({argon:5,beamRadius:40}),/束心/)
for(const item of [{topRadius:5,bottomRadius:3},{topRadius:3,bottomRadius:5},{topRadius:4,bottomRadius:4},{argon:1},{argon:3,sub:'SiC'}]){
 const p={...defaults,shape:'frustum',L:28,W:22,H:14,newton:7,x:9,y:11,h:8,dt:.1,distance:1,down:100000,speed:100000,depth:.2,every:100,relax:2,ionSteps:330,...item}
 const b=build(p),cwd=fs.mkdtempSync(path.join(folder,'job-'))
 fs.copyFileSync(b.source,path.join(cwd,b.name))
 fs.writeFileSync(path.join(cwd,'in.scratch'),b.script)
 try{execFileSync(lmp,['-in','in.scratch'],{cwd,windowsHide:true,timeout:60000})}
 catch(e){console.error(e.stdout?.toString().slice(-900),e.stderr?.toString().slice(-300));process.exit(1)}
 const initial=parseFrame(fs.readFileSync(path.join(cwd,'initial.dump'),'utf8'),b.types)
 const last=parseFrame(fs.readFileSync(path.join(cwd,'final.dump'),'utf8'),b.types)
 assert.equal(last.count,initial.count);assert.equal(last.step,b.total)
 if(p.argon){
  assert.equal(last.stats.grain,0)
  assert.equal(initial.atoms.filter(a=>a[3]==='Ar').length,p.argon)
  assert(last.atoms.some(a=>a[3]==='Ar'&&a[2]<p.H+p.gap))
  const block=fs.readFileSync(path.join(cwd,'initial.data'),'utf8').split('Atoms # charge')[1].split('Velocities')[0]
  assert.equal(block.trim().split('\n').filter(r=>Number(r.trim().split(/\s+/)[2])===1).length,p.argon)
 }else{
  const tip=initial.atoms.filter(a=>a[4]===4)
  assert(tip.length>0)
  for(let [x,y,z] of tip)assert(Math.hypot(x-p.x,y-p.y)<=p.bottomRadius+(z-p.H-p.gap)*(p.topRadius-p.bottomRadius)/p.h+1e-5)
 }
 console.log('PASS',item,last.count,'atoms',last.step,'steps')
}
