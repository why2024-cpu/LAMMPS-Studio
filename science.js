const {classify}=require('./connectivity')
const {fit,neighbors,axisAngle,temperature,mechanical,diff}=require('./mechanics')
const {reconstruct}=require('./legacy')
const substrate=a=>a[4]>=1&&a[4]<=3
const {localTop}=require('./crystal')
const defaults={cBN:3.615**3/8,Si:5.431**3/8,SiC:4.3596**3/8,C:3.567**3/8,SiO2:7.16**3/24}
function type(a,limit){
 if(!a.fields||!(a.fields[12]<=limit))return 0
 return Math.max(0,a.fields[11]||0)
}
async function measure(data,reference,model,opt,source,dir,isolated){
 if(!data.hasLayer||!reference.hasLayer)throw Error('缺少初始分层标记，请使用新版工程轨迹')
 const {mode,field}=opt,has=mode==='structure',thermal=mode==='thermal',stress=mode==='stress'
 const dynamic=['ke','total','temperature'].includes(field)
 if(thermal&&dynamic&&!data.full)throw Error('旧轨迹未输出速度或动能，请以完整分析模式重算')
 if((stress||thermal)&&!data.full&&!data.recoveredStress)await reconstruct(data,source,dir,true)
 if(has){
  if(!data.full&&!data.recoveredPTM)await reconstruct(data,source,dir,false)
  if(field==='transition'&&!reference.full&&!reference.recoveredPTM)await reconstruct(reference,source,dir,false)
 }
 const real=/^units real/m.test(source),mass={}
 for(const m of source.matchAll(/^mass (\d+) ([\d.]+)/gm))mass[data.types[+m[1]-1]]=+m[2]
 const sub=data.atoms.filter(substrate),base=reference.atoms.filter(substrate)
 const now=new Map(sub.map(a=>[a[6],a])),old=new Map(base.map(a=>[a[6],a]))
 if(sub.length!==base.length||base.some(a=>!now.has(a[6])))throw Error('参考帧原子 ID 不匹配')
 const r=opt.radius,vol=opt.volume||defaults[model.sub]
 const damage=mode==='damage',kinematics=mode==='strain'||damage&&field!=='coordDamage'
 const neighborhood=mode==='coord'||damage||field==='temperature'?neighbors(opt.allNeighbors&&mode==='coord'?data.atoms:sub,r):null
 const original=kinematics||damage||field==='deltaCN'?neighbors(field==='deltaCN'&&opt.allNeighbors?reference.atoms:base,r):null
 const state=mode==='pile'?classify(data.atoms,opt,null):null
 const stats={counts:[0,0,0,0,0],elements:[...new Set(sub.map(a=>a[3]))],isolated:isolated.size,substrate:sub.length,grain:0,selected:0,invalid:0,bins:{},min:null,max:null,average:null,volume:vol,framesource:data.full?'native':(has||stress||thermal?'reconstructed':'trajectory')}
 const depths=[],bins=new Map(),values=[]
 let sum=0
 const cn=(a,list)=>list.filter(t=>opt.neighborType==='unlike'?t[3]!==a[3]:opt.neighborType==='same'?t[3]===a[3]:true).length
 const categorical=['cn','deltaCN','phase','transition','flow','pile','coordDamage'].includes(field)
 const lo=opt.from??-Infinity,hi=opt.to??Infinity
 if(hi<lo)throw Error('上限必须不小于下限')
 for(let i=0;i<data.atoms.length;i++){
  const a=data.atoms[i],l=a[4]
  a[7]=0;a[8]=null;a[9]=null
  stats.counts[l]++
  if(!substrate(a)||opt.element!=='all'&&opt.element!==a[3]||opt.exclude&&isolated.has(a[6])||opt.onlyNewton&&l!==3)continue
  const b=old.get(a[6]),d=diff(a,b),length=Math.hypot(...d)
  const [x,y,z]=a
  if(opt.slice&&Math.abs(a[opt.sliceAxis]-opt.center)>opt.width/2)continue
  let v=null,pass=true
  if(mode==='displacement'||mode==='pile'){
   a[9]=d
   if(field==='flow'){
    const leading=d.map(Math.abs).indexOf(Math.max(...d.map(Math.abs)))
    v=length<opt.motion?0:1+2*leading+Number(d[leading]<0)
   }else if(field==='pile'){
    if(state(i)!=='bulk'||z-localTop(model,a[0])<=opt.rise||d[2]<=0)continue
    v=Math.abs(y-model.y)<=opt.band?0:y>model.y?1:2
   }else v=({length,dx:d[0],dy:d[1],dz:d[2],lateral:Math.hypot(d[0],d[1]),rise:z-localTop(model,a[0])})[field]
  }else if(mode==='coord'){
   const count=cn(a,neighborhood(a))
   v=field==='deltaCN'?count-cn(b,original(b)):count
  }else if(has){
   const t=type(a,opt.rmsd)
   if(field==='phase')v=t
   else if(field==='transition')v=10*type(b,opt.rmsd)+t
   else if(field==='rmsd')v=a.fields?.[12]
   else if(t===6)v=axisAngle(a.fields.slice(14,18),field,opt.axis)
  }else if(mode==='strain')v=fit(a,b,original(b),now)?.[field]
  else if(damage){
   const depth=localTop(model,b[0])-b[2],margin=opt.margin
   const edge=model.base==='cylinder'?Math.min(model.L,model.W)/2-Math.hypot(b[0]-model.L/2,b[1]-model.W/2):Math.min(b[0],b[1],model.L-b[0],model.W-b[1])
   if(l!==3||edge<margin||depth<opt.skip||z>localTop(model,a[0]))continue
   const near=original(b)
   if(field==='coordDamage'){
    if(near.length!==4)continue
    v=neighborhood(a).length
    pass=v!==4
   }else{
    v=fit(a,b,near,now)?.[field]
    pass=v>=opt.damageLimit
   }
   if(Number.isFinite(v)){
    const k=Math.floor(depth/opt.bin)
    if(!bins.has(k))bins.set(k,[0,0])
    const bin=bins.get(k);bin[0]++
    if(pass&&v>=lo&&v<=hi){bin[1]++;depths.push(depth)}
   }
  }else if(field==='temperature')v=temperature(a,neighborhood(a),real,mass)
  else if(stress||thermal)v=mechanical(a,field,real,vol)
  if(!Number.isFinite(v)){stats.invalid++;continue}
  if(categorical&&pass)stats.bins[v]=(stats.bins[v]||0)+1
  if(!pass||v<lo||v>hi||opt.pick!=null&&categorical&&v!==opt.pick)continue
  a[7]=1;a[8]=v;values.push(v);sum+=v;stats.selected++
  stats.min=Math.min(stats.min??v,v);stats.max=Math.max(stats.max??v,v)
 }
 stats.grain=stats.counts[4]
 if(values.length&&!categorical)stats.average=sum/values.length
 if(damage){
  depths.sort((a,b)=>a-b)
  stats.maxDepth=depths.at(-1)??null;stats.p95=depths[Math.ceil(depths.length*.95)-1]??null
  stats.profile=[...bins].sort((a,b)=>a[0]-b[0]).map(([k,[n,m]])=>[k*opt.bin,n,m])
 }
 stats.categorical=categorical
 stats.range=opt.lockMin!=null&&opt.lockMax>opt.lockMin?[opt.lockMin,opt.lockMax]:[stats.min,stats.max]
 return stats
}
module.exports={measure}
