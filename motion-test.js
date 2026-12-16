const {build,defaults,lmp,mpi}=require('./engine'),fs=require('fs'),path=require('path'),cp=require('child_process'),assert=require('assert')
const p=require(process.argv[2]==='rounded'?'./rounded.json':'./example.json')
const b=build(p),cwd=fs.mkdtempSync(path.join(require('os').tmpdir(),'scratch-real-'))
fs.writeFileSync(path.join(cwd,'in.scratch'),b.script)
fs.copyFileSync(b.source,path.join(cwd,b.name))
let r=cp.spawnSync(mpi,['-n','2',lmp,'-in','in.scratch'],{cwd,encoding:'utf8',timeout:90000})
console.log(cwd,r.status,r.stdout?.split('\n').filter(s=>/WARNING|ERROR|^\s*4300\s+/.test(s)))
assert.equal(r.status,0)
function positions(file){return fs.readFileSync(path.join(cwd,file),'utf8').trim().split('\n').slice(9).map(s=>s.trim().split(/\s+/).map(Number))}
let start=positions('initial.dump'),end=positions('final.dump')
assert.equal(start.length,end.length)
const fixed=start.filter(t=>t[5]===1)
assert(fixed.length>0)
for(const row of fixed){
 const a=end[row[0]-1]
 for(let k=2;k<5;k++)assert(Math.abs(a[k]-row[k])<1e-4)
}
console.log('Fixed',fixed.length)
let tool=start.filter(a=>a[1]===2)
for(const [i,t,x,y,z] of tool){
 const a=end[i-1]
 assert(Math.abs(a[2]-x-3)<1e-4&&Math.abs(a[3]-y)<1e-4&&Math.abs(a[4]-z+5)<1e-4)
}
console.log(start.length,tool.length,b.total)

