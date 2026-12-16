// World-space bounds (Å). The motion validators keep the swept footprint inside the substrate.
function domainFor(p){
 const mode=p.boundaryMode??'expand'
 const pads=[p.padX??30,p.padY??30,p.padZ??30]
 if(!['expand','fixed'].includes(mode))throw Error('计算域边界类型无效')
 if(!pads.every(v=>Number.isFinite(v)&&v>=5&&v<=300))throw Error('各轴单侧余量应在 5–300 Å 内')
 const [dx,dy,dz]=pads
 const lift=p.operation!=='indent'&&p.vz&&p.speed?p.distance*p.vz/p.speed-p.depth:0
 const top=p.H+(p.argon>0?p.gap+1:Math.max(Math.max(p.gap,lift)+(p.shape==='sphere'?2*p.R:p.h),p.water+p.oxygen+p.peroxide?Math.max(8,p.gap)+2:0))
 const bounds=[[-dx,p.L+dx],[-dy,p.W+dy],[-dz,top+dz]]
 const lengths=bounds.map(([lo,hi])=>hi-lo)
 return {bounds,lengths,mode,flags:mode==='expand'?'m m m':'f f f'}
}
function nearestFace({atoms,bounds}){
 let best=null
 if(!bounds)return null
 for(const a of atoms)for(let k=0;k<3;k++)for(let edge=0;edge<2;edge++){
  const distance=edge?bounds[k][1]-a[k]:a[k]-bounds[k][0]
  if(!best||distance<best.distance)best={atom:a[6],distance,face:(edge?'+':'−')+'XYZ'[k]}
 }
 return best
}
if(typeof module!=='undefined')module.exports={domainFor,nearestFace}
