const fs=require('fs'),path=require('path')
const MDUnits=require('./units')
const {analyze,sample,initialIsolates}=require('./connectivity')
const {measure}=require('./science')
const cache=new Map()
function history(home){
 return fs.readdirSync(home,{withFileTypes:true}).filter(d=>d.isDirectory()&&!d.isSymbolicLink()&&!fs.existsSync(path.join(home,d.name,'.studio-cleared'))&&/^[0-9TZ-]+_run$/.test(d.name)&&['final.dump','scratch.lammpstrj'].some(f=>fs.existsSync(path.join(home,d.name,f)))).map(d=>d.name).sort().reverse()
}
function slice(file,start,end){
 if(end-start>256*1024*1024)throw Error('单帧超过 256 MB')
 const buf=Buffer.alloc(end-start),fd=fs.openSync(file,'r')
 try{fs.readSync(fd,buf,0,buf.length,start);return buf.toString()}finally{fs.closeSync(fd)}
}
async function indexFile(file,bond=false){
 if(!fs.existsSync(file))return []
 const stat=fs.statSync(file),key=file+':'+stat.size+':'+stat.mtimeMs
 if(cache.has(key))return cache.get(key)
 const entries=[],mark=Buffer.from(bond?'# Timestep ':'ITEM: TIMESTEP')
 let carry=Buffer.alloc(0),pos=0
 for await(const chunk of fs.createReadStream(file)){
  const buf=Buffer.concat([carry,chunk])
  for(let i=buf.indexOf(mark);i>=0;i=buf.indexOf(mark,i+mark.length)){
   const start=pos-carry.length+i
   if(entries.length)entries.at(-1).end=start
   entries.push({file,start,step:parseInt(buf.subarray(i+mark.length,i+mark.length+24).toString())})
  }
  carry=buf.subarray(1-mark.length);pos+=chunk.length
 }
 if(entries.length)entries.at(-1).end=pos
 for(const e of entries){
  if(e.start%65536>65490||!Number.isFinite(e.step))e.step=parseInt(slice(file,e.start+mark.length,Math.min(e.end,e.start+mark.length+24)))
 }
 if(!bond&&entries.length){
  const last=entries.at(-1),lines=slice(file,last.start,last.end).trim().split('\n')
  if(!+lines[3]||lines.length!==+lines[3]+9||lines.at(-1).trim().split(/\s+/).length!==lines[8].trim().split(/\s+/).length-2)entries.pop()
 }
 if(cache.size>=10)cache.delete(cache.keys().next().value)
 cache.set(key,entries)
 return entries
}
function parseFrame(text,types,full=false){
 const rows=text.trim().split(/\r?\n/),count=+rows[3],cols=rows[8]?.trim().split(/\s+/).slice(2)||[]
 if(!count||rows.length!==count+9||!['id','type','x','y','z'].every(k=>cols.includes(k)))throw Error('该帧尚未写完或缺少坐标，请切换到前一帧')
 const props=['vx','vy','vz','c_Ep','c_Ek',...Array.from({length:6},(_,i)=>'c_Sv['+(i+1)+']'),...Array.from({length:7},(_,i)=>'c_Ptm['+(i+1)+']')].map(k=>cols.indexOf(k)),enriched=props.every(i=>i>=0)
 const atoms=[],idx=['x','y','z','type','element','v_layer','fx','fy','fz','id'].map(k=>cols.indexOf(k))
 for(let i=9;i<count+9;i++){
  const values=rows[i].trim().split(/\s+/)
  let [x,y,z,t,e,l,fx,fy,fz,id]=idx.map(j=>values[j])
  if(values.length!==cols.length||![+x,+y,+z,+id].every(Number.isFinite)||l!=null&&!(+l>=0&&+l<=4))throw Error('原子记录不完整')
  e=e||types[t-1]||'X'
  const a=[+x,+y,+z,/^[A-Z][a-z]?$/.test(e)?e:'X',l==null?-1:+l,Math.hypot(+fx||0,+fy||0,+fz||0),+id,0]
  if(enriched)a.fields=props.map(k=>+values[k])
  atoms.push(a)
 }
 const bounds=rows.slice(5,8).map(row=>row.trim().split(/\s+/).slice(0,2).map(Number))
 const flags=rows[4].trim().split(/\s+/).slice(-3).join(' ')
 const boundary=flags==='mm mm mm'?'自动外扩':flags==='ff ff ff'?'固定范围':flags
 const data={boundary,bounds,atoms,types,full:enriched,count,step:+rows[1],hasLayer:cols.includes('v_layer'),hasForce:cols.includes('fx')}
 if(!full){
  data.stats=analyze(data)
  if(data.hasLayer)try{const ids=initialIsolates(atoms,{});data.stats.isolated=ids.size;data.stats.isolateIds=Array.from(ids).slice(0,10);for(const a of atoms)if(ids.has(a[6]))a[7]=1}catch{data.stats.isolated=null}
  data.atoms=sample(atoms)
 }
 return data
}
function lossReport(file,data){
 if(!fs.existsSync(file))return ''
 const size=fs.statSync(file).size
 const m=slice(file,Math.max(0,size-16384),size).match(/Lost atoms:\s*original\s+(\d+)\s+current\s+(\d+)/i)
 if(!m)return ''
 const nearest=require('./domain').nearestFace(data)
 let report='任务因原子丢失而停止（'+m[1]+' → '+m[2]+'）。'
 if(nearest){
  const distance=Math.abs(nearest.distance),original=distance.toFixed(3)+' Å'
  data.lossDetail={distance,original}
  report+='最后完整帧中，原子 '+nearest.atom+(nearest.distance<0?' 超出 ':' 距 ')+nearest.face+' 面 '+original+'。该原子仅供排查。'
 }
 return report
}
// Compare the complete ID sets, independent of atom order, filters, and display sampling.
async function auditIds(home,{id},cancelled=()=>false){
 if(!history(home).includes(id))throw Error('任务不存在')
 const file=f=>path.join(home,id,f)
 const parts=[...await indexFile(file('scratch.lammpstrj'))]
 const final=(await indexFile(file('final.dump')))[0]
 if(final){
  if(parts.at(-1)?.step===final.step)parts.pop()
  parts.push(final)
 }
 if(!parts.length)throw Error('暂无完整轨迹帧')
 function ids(entry){
  const rows=slice(entry.file,entry.start,entry.end).trim().split('\n')
  const n=+rows[3],seen=new Set()
  if(!n||rows.length!==n+9||!/^ITEM: ATOMS id\s/.test(rows[8]))throw Error('步 '+entry.step+' 的记录不完整或首列不是原子 ID')
  for(let i=9;i<rows.length;i++){
   const key=parseInt(rows[i],10)
   if(!Number.isSafeInteger(key)||key<1||seen.has(key))throw Error('步 '+entry.step+' 发现无效或重复的原子 ID '+key)
   seen.add(key)
  }
  return seen
 }
 const base=(await indexFile(file('initial.dump')))[0]||parts[0]
 const reference=ids(base)
 let checked=0
 for(const part of parts){
  if(cancelled())throw Error('核验已取消')
  const current=ids(part)
  let missing,extra
  for(const key of reference)if(!current.has(key)){missing=key;break}
  if(missing||current.size!==reference.size){
   for(const key of current)if(!reference.has(key)){extra=key;break}
   throw Error('步 '+part.step+' 与参考帧不一致。原子数 '+reference.size+' → '+current.size+'。'+(missing?'缺少 ID '+missing+'。':'')+(extra?'新增 ID '+extra+'。':''))
  }
  checked++
  await new Promise(done=>setImmediate(done))
 }
 const log=final?'':lossReport(file('screen.txt'),{})||lossReport(file('log.lammps'),{})
 return {checked,reference:base.step,count:reference.size,last:parts.at(-1).step,complete:!!final,loss:log}
}
let initial={}
async function frame(home,{id,index,opt={},units:displayUnits,statsOnly=false,diagnose=false},saveAtoms=false){
 if(!history(home).includes(id))throw Error('任务不存在')
 const dir=path.join(home,id),file=f=>path.join(dir,f)
 const model=JSON.parse(fs.readFileSync(file('project.json'),'utf8'))
 const source=fs.readFileSync(file('in.scratch'),'utf8')
 const types=source.match(/dump_modify traj sort id element ([^\r\n]+)/)?.[1].split(' ')||[]
 const entries=await indexFile(file('scratch.lammpstrj'))
 const final=(await indexFile(file('final.dump')))[0]
 const length=entries.length-Number(!!final&&entries.at(-1)?.step===final.step)
 const frames=length+Number(!!final)
 if(!frames)throw Error('暂无完整轨迹帧')
 if(index==null)index=frames-1
 if(!Number.isInteger(index)||index<0||index>=frames)throw Error('帧号无效')
 const part=index===length?final:entries[index]
 const read=e=>slice(e.file,e.start,e.end)
 const data=parseFrame(read(part),types,true)
 data.real=/^units real/m.test(source)
 if(diagnose)return {step:data.step,nearest:require('./domain').nearestFace(data)}
 if(data.step!==part.step)throw Error('帧时间步不匹配')
 if(initial.dir!==dir){
  const text=fs.existsSync(file('initial.dump'))?fs.readFileSync(file('initial.dump'),'utf8'):read(entries[0]||final)
  const d=parseFrame(text,types,true)
  initial={dir,source:d,top:d.hasLayer&&d.step===0?analyze(d).surface:null}
 }
 const local=initial
 model.initialTop=local.top
 const info=await indexFile(file('bonds.reaxff'),true)
 const last=await indexFile(file('final.reaxff'),true)
 const bond=last.find(e=>e.step===data.step)||info.find(e=>e.step===data.step)
 const key=JSON.stringify([opt.graph?opt.method:'distance',opt.scale,opt.cutoff,opt.bo,opt.bridge])
 if(data.hasLayer&&opt.exclude&&local.key!==key){
  if(local.source.step!==0||!local.source.hasLayer)throw Error('没有带分层标记的初始帧')
  const baseBond=info.find(e=>e.step===0)
  local.isolated=initialIsolates(local.source.atoms,opt.graph?opt:{...opt,method:'distance'},opt.graph&&opt.method==='bond'&&baseBond?read(baseBond):null)
  local.key=key
 }
 const isolated=opt.exclude?local.isolated:undefined
 if(opt.exclude&&local.isolated)data.isolateIds=Array.from(local.isolated).slice(0,10)
 const science=opt.mode&&opt.mode!=='removal'
 let stats
 if(science){
  const ri=opt.reference??0
  if(!Number.isInteger(ri)||ri<0||ri>=frames)throw Error('参考帧超出范围')
  const refEntry=ri===length?final:entries[ri]
  if(local.refEntry!==refEntry){
   local.ref=parseFrame(read(refEntry),types,true)
   local.refEntry=refEntry
  }
  stats=await measure(data,local.ref,model,opt,source,dir,isolated||new Set())
 }else stats=analyze(data,model,opt,opt.graph&&opt.method==='bond'&&bond?read(bond):null,isolated)
 if(saveAtoms){
  if(!data.hasLayer)throw Error('无分层数据')
  const filename='atoms-step'+data.step+'-'+Date.now()+'.csv'
  const u=MDUnits.create(displayUnits),k=MDUnits.dimension(opt.mode,opt.field),l=u.label('length')
  const quantity=(science?String(opt.field).replace(/[^a-z0-9_]/gi,''):'连通类别')+'_'+(u.label(k)||'类别码')
  const lines=[['ID','元素','初始层','X_'+l,'Y_'+l,'Z_'+l,'选中',quantity,'位移X_'+l,'位移Y_'+l,'位移Z_'+l,'力幅值_'+u.label('force')].join(',')]
  const convertLength=v=>u.out('length',v)
  for(const a of data.atoms)if(a[4]>0&&a[4]<4)lines.push([a[6],a[3],a[4],...a.slice(0,3).map(convertLength),a[7],u.out(k,a[8]),...(a[9]||['','','']).map(convertLength),data.hasForce?u.out('force',MDUnits.forceNn(a[5],data.real)):''].join(','))
  fs.writeFileSync(path.join(dir,filename),'\uFEFF'+lines.join('\r\n'),{flag:'wx'})
  fs.writeFileSync(path.join(dir,filename+'.json'),JSON.stringify({...opt,displayUnits:u.spec},null,2),{flag:'wx'})
  return {filename}
 }
 if(statsOnly)return {step:data.step,stats,frames}
 if(!final&&index===frames-1)data.loss=lossReport(file('screen.txt'),data)||lossReport(file('log.lammps'),data)
 data.atoms=sample(data.atoms)
 return {...data,complete:!!final,model,frames,index,final:index===length,id,stats,hasBonds:!!bond,steps:entries.slice(0,length).map(e=>e.step).concat(final?[final.step]:[])}
}
async function exportStats(home,{id,opt,units:displayUnits},closed){
 const u=MDUnits.create(displayUnits),k=MDUnits.dimension(opt.mode,opt.field),l=u.label('length'),t=u.label('time'),unit=u.label(k)||'类别码'
 const length=v=>u.out('length',v),value=v=>u.out(k,v)
 const rows=['步数,时间_ps,基底原子,磨粒原子,已排除初始孤立,高度范围,脱落,连磨粒,未连磨粒,选中,参考面_A,下限_A,上限_A,元素,判据,倍率,统一距离_A,最小键级,允许环境桥接,筛选类别']
 rows[0]=rows[0].replace('时间_ps','时间_'+t).replaceAll('_A','_'+l)
 const first=await frame(home,{id,index:0,opt})
 const scientific=opt.mode&&opt.mode!=='removal'
 if(scientific)rows[0]=['步数','时间_'+t,'分析模式','物理量','命中数','无效数','最小_'+unit,'最大_'+unit,'均值_'+unit,'损伤深度P95_'+l,'最大深度_'+l,'类别及数量','深度_'+l+'及总数及损伤数'].join(',')
 if(!first.hasLayer)throw Error('本任务没有初始分层')
 for(let index=0;index<first.frames;index++){
  if(closed())return {}
  const {step,stats:s}=index?await frame(home,{id,index,opt,statsOnly:true}):first
  if(scientific){
   const safe=x=>String(x).replace(/[^a-zA-Z0-9_]/g,'')
   rows.push([step,u.out('time',step*first.model.dt/1000),safe(opt.mode),safe(opt.field),s.selected,s.invalid,value(s.min),value(s.max),value(s.average),length(s.p95),length(s.maxDepth),Object.entries(s.bins).map(v=>v.join(':')).join('|'),s.profile?.map(([z,n,m])=>[length(z),n,m].join(':')).join('|')].join(','))
   continue
  }
  const row=[step,u.out('time',step*first.model.dt/1000),s.substrate,s.grain,s.isolated,opt.height?s.above:'',...(opt.graph?[s.detached,s.attached,s.loose]:['','','']),opt.graph||opt.height||opt.element!=='all'?s.selected:'',length(s.reference),opt.height?length(opt.min):'',opt.height?length(opt.max):'',opt.element,opt.graph?opt.method:'',opt.scale,length(opt.cutoff),opt.bo,opt.bridge,opt.graph?opt.category:'']
  rows.push(row.map(v=>typeof v==='number'||/^[a-zA-Z]+$/.test(String(v??''))?v:'').join(','))
 }
 const filename=(scientific?'analysis-':'removal-')+Date.now()+'.csv'
 fs.writeFileSync(path.join(home,id,filename),'\uFEFF'+rows.join('\r\n'),{flag:'wx'})
 fs.writeFileSync(path.join(home,id,filename+'.json'),JSON.stringify({...opt,displayUnits:u.spec},null,2),{flag:'wx'})
 return {filename,frames:first.frames}
}
module.exports={history,frame,parseFrame,exportStats,auditIds}
