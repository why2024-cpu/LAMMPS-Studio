const {build,defaults,lmp}=require('./engine'),fs=require('fs'),path=require('path'),cp=require('child_process'),assert=require('assert/strict')
const {cuts,localTop,layerSpacing}=require('./crystal'),{parseFrame}=require('./results')
const small={...defaults,L:28,W:20,H:14,newton:7,R:5,x:9,y:10,distance:1,gap:3,depth:.5,relax:2,down:100000,speed:10000,every:2,base:'wedge',topL:21}
const run=(mod={},preview=false)=>{
 const p={...small,...mod},b=build(p,preview),cwd=fs.mkdtempSync(path.join(require('os').tmpdir(),'studio04-'))
 for(const [k,v] of Object.entries({...b.files,'in.scratch':b.script,'project.json':JSON.stringify(p)}))fs.writeFileSync(path.join(cwd,k),v)
 if(!preview)fs.copyFileSync(b.source,path.join(cwd,b.name))
 const r=cp.spawnSync(lmp,['-in','in.scratch'],{cwd,encoding:'utf8',windowsHide:true,timeout:30000})
 assert.equal(r.status,0,r.stderr+r.stdout?.slice(-600))
 const load=f=>parseFrame(fs.readFileSync(path.join(cwd,f),'utf8'),b.types,true)
 const initial=load('initial.dump')
 const sub=initial.atoms.filter(t=>t[4]>0&&t[4]<4)
 assert(sub.length>0&&sub.every(a=>a[2]<=localTop(p,a[0])+1e-5))
 if(!preview){
  const last=load('final.dump')
  assert.equal(last.count,initial.count)
  for(const a of initial.atoms.filter(a=>a[4]===4)){
   const dst=last.atoms.find(t=>t[6]===a[6])
   assert(Math.abs(dst[0]-a[0]-p.distance)<1e-4)
   assert(Math.abs(dst[2]-a[2]+p.gap+p.depth-p.distance*p.vz/p.speed)<1e-4)
  }
 }
 console.log(p.orient,p.bevel,b.name,p.vz,sub.length)
 return sub
}
assert.throws(()=>build({...small,vz:-70000}))
assert.throws(()=>build({...small,topL:29}))
assert.throws(()=>build({...small,sub:'cBN'}))
for(const [i,orient] of Object.keys(cuts).entries()){
 const sub=run({orient,bevel:i%2?'left':'right',vz:i%2?2000:-2000})
 const levels=[...new Set(sub.map(a=>+a[2].toFixed(5)))].sort((a,b)=>a-b)
 assert(Math.abs(levels.at(-1)/(levels.length-1)-layerSpacing(require('./potentials/catalog.json').solids.Si,cuts[orient][2]))<.25)
}
for(const t of require('./potentials/catalog.json').potentials){
 if(t.file==='reaxff.si_o_h'&&!fs.existsSync(path.join(__dirname,'potentials',t.file))){console.log('SKIP: optional user Si/O/H potential');continue}
 const potential=t.file,wet=t.style==='reaxff'
 const sub=t.elements.includes('B')?'cBN':t.elements.includes('Si')?'Si':'C',tip=t.elements.includes('C')?'C':'Si'
 const rows=run({potential,tip,sub,...(wet?{water:1,peroxide:1,dt:.2}:{})})
 if(sub==='cBN')assert.deepEqual(new Set(rows.map(a=>a[3])),new Set(['B','N']))
}
console.log('Geometry, crystal and potential smoke tests passed')
