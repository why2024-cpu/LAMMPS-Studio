// Axes are directions in the cubic crystal basis. X cross Y points along Z.
const cuts={
 '001':[[1,0,0],[0,1,0],[0,0,1]],
 '100':[[0,1,0],[0,0,1],[1,0,0]],
 '001d':[[1,1,0],[-1,1,0],[0,0,1]],
 '110':[[1,-1,0],[0,0,-1],[1,1,0]],
 '111':[[1,-1,0],[1,1,-2],[1,1,1]],
 '111d':[[1,1,-2],[-1,1,0],[1,1,1]]
}
function atomsOf(d){
 return d.lattice==='zincblende'?[d.element,d.second||'C']:d.lattice==='silica'?[d.element,'O']:[d.element]
}
function unitBasis(d){
 const base=[[0,0,0],[0,4,4],[4,0,4],[4,4,0]]
 if(d.lattice==='sc')return [base[0]]
 if(d.lattice==='bcc')return [base[0],[4,4,4]]
 if(d.lattice==='fcc')return base
 const diamond=[...base,...base.map(v=>v.map(t=>t+2))]
 if(d.lattice!=='silica')return diamond
 return [...diamond,...base.flatMap(v=>[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]].map(w=>w.map((t,i)=>t+v[i])))]
}
// Number of distinct occupied planes per interplanar period. Some plane gaps alternate.
function layerSpacing(d,axis){
 const levels=new Set(unitBasis(d).map(row=>((row.reduce((s,c,i)=>s+c*axis[i],0)%8)+8)%8))
 return d.a/Math.hypot(...axis)/levels.size
}
function atomEstimate(p,d){
 const area=p.base==='cylinder'?Math.PI*(Math.min(p.L,p.W)/2)**2:p.W*(p.base==='wedge'?(p.L+p.topL)/2:p.L)
 return area*p.H*unitBasis(d).length/d.a**3
}
function rise(p){return p.operation==='indent'||!p.vz?0:p.distance*p.vz/p.speed}
function localTop(p,x){
 if(p.base!=='wedge')return p.H
 return p.H*Math.min(1,Math.max(0,(p.bevel==='left'?x:p.L-x)/(p.L-p.topL)))
}
if(typeof module!=='undefined')module.exports={cuts,atomsOf,rise,localTop,layerSpacing,atomEstimate}
