const {build,lmp}=require('./engine'),fs=require('fs'),path=require('path'),cp=require('child_process'),assert=require('assert')
const {profile}=require('./geometry')
const demo=require('./rounded.json')
for(const included of [50,80,110]){
 const p={...demo,included},g=profile(p),b=build(p,true),cwd=fs.mkdtempSync(path.join(require('os').tmpdir(),'profile-'))
 fs.writeFileSync(path.join(cwd,'in.fill'),b.script)
 cp.execFileSync(lmp,['-in','in.fill'],{cwd,windowsHide:true})
 const rows=fs.readFileSync(path.join(cwd,'initial.dump'),'utf8').trim().split('\n').slice(9).map(v=>v.split(/\s+/).map(Number))
 const actual=new Set(),expected=new Set(),a=3.567
 for(const [,t,x,y,z,l] of rows){
  if(t===1)assert.equal(l,z<p.fixed?1:z<p.fixed+p.bath?2:3)
  else{assert.equal(l,4);actual.add([x,y,z].map(q=>Math.round(q*4/a)).join(','))}
 }
 // Diamond lattice in quarter-cell coordinates, independent of region operations.
 for(let i=0;i<=4*p.L/a;i++)for(let j=0;j<=4*p.W/a;j++)for(let k=0;k<=4*(p.H+p.gap+p.h)/a;k++){
  if(i%2!==j%2||i%2!==k%2||(i+j+k)%4!==3*(i%2))continue
  const z=k*a/4-p.H-p.gap
  if(Math.abs(j*a/4-p.y)>p.span/2||z<0||z>p.h)continue
  const half=z<g.tangent?Math.sqrt(p.nose**2-(z-p.nose)**2):Math.min(z-g.low,p.h-z)*g.s/g.c
  if(Math.abs(i*a/4-p.x)<=half)expected.add([i,j,k].join(','))
 }
 assert.deepStrictEqual(actual,expected)
 console.log('Angle',included,'atoms matched',actual.size)
}
