// Atom records: x,y,z,element,initial layer,force magnitude,id,selection.
const limits={BB:1.96,BN:1.97,NN:1.9,BC:2,CN:1.9,BSi:2.45,NSi:2.25,BO:1.9,NO:1.8,BH:1.6,HN:1.45,SiSi:2.85,CSi:2.2,CC:1.9,OSi:2.05,CO:1.8,OO:1.8,HO:1.25,HH:1,CH:1.35,HSi:1.85}
function distanceEdges(atoms,options,edge){
 const scale=options.scale??1,cutoff=options.cutoff??0
 if(!Number.isFinite(scale)||scale<.5||scale>2||!Number.isFinite(cutoff)||cutoff<0||cutoff>10)throw Error('请检查距离阈值或倍率')
 const size=cutoff||Math.max(...Object.values(limits))*scale
 const bins=new Map(),keys=new Map()
 for(const e of new Set(atoms.map(a=>a[3]))){
  const lookup={}
  for(const t of new Set(atoms.map(a=>a[3]))){
   const r=cutoff||limits[[e,t].sort().join('')]*scale
   if(!r)throw Error('材料缺少配对阈值，请指定统一距离')
   lookup[t]=r*r
  }
  keys.set(e,lookup)
 }
 for(let i=0;i<atoms.length;i++){
  const [x,y,z,e,l]=atoms[i]
  if(l===0&&!options.bridge)continue
  const a=Math.floor(x/size),b=Math.floor(y/size),c=Math.floor(z/size),r=keys.get(e)
  for(let u=a-1;u<=a+1;u++)for(let v=b-1;v<=b+1;v++)for(let w=c-1;w<=c+1;w++){
   const bucket=bins.get(u+','+v+','+w)
   if(!bucket)continue
   for(const j of bucket){
    const t=atoms[j]
    if(l===4&&t[4]===4)continue
    if((x-t[0])**2+(y-t[1])**2+(z-t[2])**2<=r[t[3]])edge(i,j)
   }
  }
  const key=a+','+b+','+c
  if(!bins.has(key))bins.set(key,[])
  bins.get(key).push(i)
 }
}
function bondEdges(atoms,text,threshold,edge){
 const floor=Number(text.match(/coarse bond order cutoff\s+([\d.]+)/)?.[1]??.3)
 if(!Number.isFinite(threshold)||threshold<floor)throw Error('键级阈值不得低于文件记录下限 '+floor)
 const ids=new Map(atoms.map((a,i)=>[a[6],i])),seen=new Set()
 for(const line of text.split('\n')){
  if(!line.trim()||line.trimStart().startsWith('#'))continue
  const row=line.trim().split(/\s+/).map(Number),i=ids.get(row[0]),n=row[2]
  if(i==null||seen.has(i)||!Number.isInteger(n)||n<0||row.length<7+2*n)throw Error('键级数据不完整或原子 ID 不符')
  seen.add(i)
  for(let k=0;k<n;k++){
   const j=ids.get(row[3+k]),bo=row[4+n+k]
   if(j==null||!Number.isFinite(bo))throw Error('无法匹配成键原子')
   if(bo>=threshold)edge(i,j)
  }
 }
 if(seen.size!==atoms.length)throw Error('键级记录缺失，请选择完整帧')
}
function classify(atoms,opt,bonds){
 // Build the non-grain graph first. Grain contacts must never reconnect a chip to the bulk.
 const parent=Int32Array.from(atoms,(_,i)=>i),rank=new Uint8Array(atoms.length)
 const contacts=new Set(),roots=new Set(),attached=new Set()
 function find(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i}
 function edge(i,j){
  const a=atoms[i][4],b=atoms[j][4]
  if(!opt.bridge&&(a===0||b===0))return
  if(a===4||b===4){if(a!==b)contacts.add(a===4?j:i);return}
  let x=find(i),y=find(j)
  if(x===y)return
  if(rank[x]<rank[y])[x,y]=[y,x]
  parent[y]=x
  if(rank[x]===rank[y])rank[x]++
 }
 if(opt.method==='bond'){
  if(!bonds)throw Error('该时间步无匹配的 ReaxFF 键级，请改用距离判据')
  bondEdges(atoms,bonds,opt.bo??.3,edge)
 }else distanceEdges(atoms,opt,edge)
 atoms.forEach((a,i)=>{if(a[4]===1)roots.add(find(i))})
 if(!roots.size)throw Error('无固定层原子，无法识别基底主体')
 for(const i of contacts)attached.add(find(i))
 return i=>roots.has(find(i))?'bulk':attached.has(find(i))?'attached':'loose'
}
function analyze(data,model,opt={},bonds,isolated=new Set()){
 const {atoms,hasLayer}=data,counts=[0,0,0,0,0],elements=new Set()
 let surface=-Infinity
 for(const a of atoms){
  if(hasLayer){
   counts[a[4]]++
   if(a[4]>=1&&a[4]<=3){elements.add(a[3]);surface=Math.max(surface,a[2])}
  }
 }
 const substrate=counts[1]+counts[2]+counts[3]
 const stats={isolated:isolated.size,counts,substrate,grain:counts[4],elements:[...elements],surface,selected:0,above:0,detached:0,attached:0,loose:0,bulk:0}
 if(!hasLayer||!model)return stats
 const ref=opt.ref==='zero'?0:opt.ref==='initial'?model.initialTop:model.H
 const lo=opt.min??0,hi=opt.max??Infinity
 if(!Number.isFinite(ref)||!Number.isFinite(lo)||!(hi>lo))throw Error('请检查参考面和高度上下限')
 const graph=!!opt.graph,category=graph?classify(atoms,opt,bonds):null
 stats.reference=ref
 for(let i=0;i<atoms.length;i++){
  const a=atoms[i],layer=a[4]
  a[7]=0
  if(layer<1||layer>3||opt.element&&opt.element!=='all'&&opt.element!==a[3])continue
  if(opt.exclude&&isolated.has(a[6]))continue
  const dz=a[2]-(model.base==='wedge'&&(!opt.ref||opt.ref==='model')?require('./crystal').localTop(model,a[0]):ref),inside=dz>lo&&dz<=hi
  if(inside)stats.above++
  if(opt.height&&!inside)continue
  if(graph){
   const state=category(i)
   a[8]=state==='attached'?1:state==='loose'?2:0
   stats[state]++
   if(state!=='bulk')stats.detached++
   if(opt.category==='detached'?state==='bulk':opt.category!==state)continue
  }
  if(graph||opt.height||opt.element&&opt.element!=='all'){a[7]=1;stats.selected++}
 }
 return stats
}
// Selection takes priority. Count all atoms before limiting only the rendering payload.
function sample(atoms,cap=35000){
 if(atoms.length<=cap)return atoms
 const selected=[],rest=[]
 for(const a of atoms)(a[7]?selected:rest).push(a)
 const take=(arr,n)=>arr.length<=n?arr:Array.from({length:n},(_,i)=>arr[Math.floor(i*arr.length/n)])
 return [...take(selected,cap),...take(rest,Math.max(0,cap-selected.length))]
}
function initialIsolates(atoms,opt,bonds){
 const state=classify(atoms,opt,bonds)
 const set=new Set()
 atoms.forEach((a,i)=>{if(a[4]>=1&&a[4]<=3&&state(i)!=='bulk')set.add(a[6])})
 return set
}
module.exports={classify,analyze,sample,limits,initialIsolates}
