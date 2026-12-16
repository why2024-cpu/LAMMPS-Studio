const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process')
const {build,defaults,lmp,mpi}=require('./engine')
const {domainFor,nearestFace}=require('./domain')
const {parseFrame,auditIds}=require('./results')
const original={...defaults}
for(const k of ['boundaryMode','padX','padY','padZ','originX','originY','originZ'])delete original[k]
assert.deepEqual(domainFor(original).bounds,[[-30,90],[-30,66],[-30,74]])
assert.deepEqual(domainFor({...original,padX:10,padY:20,padZ:40}).lengths,[80,76,124])
assert.equal(domainFor({...original,water:1,gap:1,R:2}).bounds[2][1],62)
const script=build(original).script
assert.match(script,/boundary m m m/)
assert.match(script,/thermo_modify flush yes lost error/)
assert.equal(script.replace('boundary m m m','boundary f f f'),build({...original,boundaryMode:'fixed'}).script)
for(const mod of [{padX:4},{padY:301},{padZ:NaN},{boundaryMode:'periodic'},{originX:1},{originY:-.01}])assert.throws(()=>build({...original,...mod}))
function run(input,n=1,loss=false){
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'studio-box-'))
 fs.writeFileSync(path.join(cwd,'in.box'),input)
 const args=['-in','in.box']
 const r=cp.spawnSync(n===1?lmp:mpi,n===1?args:['-n',String(n),lmp,...args],{cwd,encoding:'utf8',windowsHide:true,env:{...process.env,OMP_NUM_THREADS:'1'},timeout:30000})
 if(r.error)throw r.error
 if(loss){
  assert.notEqual(r.status,0)
  assert.match(r.stdout+r.stderr,/Lost atoms: original 2 current 1/)
 }else assert.equal(r.status,0,r.stderr+r.stdout.slice(-700))
 return file=>fs.readFileSync(path.join(cwd,file),'utf8')
}
for(const [originX,substrate,isolated] of [[0,2593,1],[.25,2582,0]]){
 const b=build({...original,originX},true)
 const d=parseFrame(run(b.script)('initial.dump'),b.types)
 assert.equal(d.stats.grain,537)
 assert.equal(d.stats.substrate,substrate)
 assert.equal(d.stats.isolated,isolated)
 if(isolated){
  assert.deepEqual(d.stats.isolateIds,[2433])
  assert.equal(d.atoms.find(a=>a[6]===2433)[7],1)
 }
 console.log('originX',originX,'substrate',substrate,'isolated',isolated)
}
for(const [boundaryMode,n] of [['fixed',1],['expand',1],['expand',2]]){
 const d=domainFor({...original,boundaryMode})
 const input=[
  'units metal','atom_style atomic','boundary '+d.flags,'region box block '+d.bounds.flat().join(' ')+' units box',
  'create_box 1 box','create_atoms 1 single 0 0 21.724 units box','create_atoms 1 single 40 25 10 units box',
  'mass 1 28.0855','pair_style zero 3.0','pair_coeff * *','neighbor 2.0 bin','neigh_modify every 1 delay 0 check yes',
  'group free id 1','velocity free set -2.546510416 -3.428238543 0.5812123936 units box',
  'fix stepper all nve','timestep 0.0005','thermo 100','thermo_modify lost error',
  'run 17400','write_dump all custom before.dump id type x y z modify sort id','run 9710',
  'write_dump all custom after.dump id type x y z modify sort id',''
 ].join('\n')
 const read=run(input,n,boundaryMode==='fixed')
 const before=parseFrame(read('before.dump'),['Si'],true)
 const near=nearestFace(before)
 assert.equal(near.face,'−Y')
 assert.equal(near.atom,1)
 assert.ok(Math.abs(near.distance-.17432)<.001)
 if(boundaryMode==='expand'){
  const after=parseFrame(read('after.dump'),['Si'],true)
  assert.equal(after.count,2)
  assert.ok(after.bounds[0][0]<-33&&after.bounds[1][0]<-45)
  assert.deepEqual(after.bounds.map(pair=>pair[1]),[90,66,74])
  assert.ok(Math.abs(after.atoms[0][1]+3.428238543*13.555)<.001)
 }
 console.log(boundaryMode,n,'MPI rank(s)',boundaryMode==='fixed'?'reproduced loss':'retained both atoms')
}

async function auditTest(){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'studio-audit-'))
 const id='2026-12-14T00-00-00-000Z_run',dir=path.join(home,id)
 fs.mkdirSync(dir)
 const make=(step,ids)=>['ITEM: TIMESTEP',step,'ITEM: NUMBER OF ATOMS',ids.length,'ITEM: BOX BOUNDS mm mm mm','-10 20','-10 20','-10 20','ITEM: ATOMS id type x y z',...ids.map(key=>key+' 1 0 0 0'),''].join('\n')
 const write=(name,text)=>fs.writeFileSync(path.join(dir,name),text)
 write('initial.dump',make(0,[1,2,5]))
 write('scratch.lammpstrj',make(0,[1,2,5])+make(100,[5,2,1]))
 write('screen.txt','ERROR: Lost atoms: original 3 current 2')
 const info=await auditIds(home,{id})
 assert.equal(info.checked,2);assert.equal(info.complete,false);assert.match(info.loss,/3 → 2/)
 write('final.dump',make(200,[1,5,2]))
 assert.equal((await auditIds(home,{id})).checked,3)
 write('final.dump',make(200,[1,6,2]))
 await assert.rejects(auditIds(home,{id}),/缺少 ID 5。新增 ID 6/)
 write('final.dump',make(200,[1,1,2]))
 await assert.rejects(auditIds(home,{id}),/重复/)
 write('final.dump',make(200,[1,2]))
 await assert.rejects(auditIds(home,{id}),/缺少 ID 5/)
 console.log('ID audit passed')
}
auditTest().catch(err=>{console.error(err);process.exitCode=1})

