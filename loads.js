const fs=require('fs'),path=require('path'),readline=require('readline')
const MDUnits=require('./units')
const {history}=require('./results')
async function readLoads(home,{id,save,units:displayUnits}){
 if(!history(home).includes(id))throw Error('无此任务')
 const file=f=>path.join(home,id,f)
 const p=JSON.parse(fs.readFileSync(file('project.json'),'utf8'))
 const beam=p.argon>0
 const real=/^units real/m.test(fs.readFileSync(file('in.scratch'),'utf8'))
 const units=MDUnits.forceNn(1,real)
 const rows=new Map(),indent=p.operation==='indent',dz=p.gap+p.depth
 const nz=Math.ceil(dz*1e5/(p.down*p.dt)),nx=indent?Math.ceil(dz*1e5/(p.unload*p.dt)):Math.ceil(p.distance*1e5/(p.speed*p.dt))
 const stream=readline.createInterface({input:fs.createReadStream(file(fs.existsSync(file('screen.txt'))?'screen.txt':'log.lammps')),crlfDelay:Infinity})
 let recording=false
 for await(const line of stream){
  if(line.includes('c_load[1]')&&line.includes('Step')){recording=true;continue}
  if(!recording)continue
  if(line.startsWith('Loop time')){recording=false;continue}
  const v=line.trim().split(/\s+/).map(Number)
  if(![6,7].includes(v.length)||!v.every(Number.isFinite))continue
  const [step,,,fx,fy,fz]=v,t=step-p.relax,after=t-nz
  if(beam){rows.set(step,[step,step*p.dt/1000,null,null,fz*units,-fx*units,fy*units,t<0?'弛豫':'离子轰击']);continue}
  const retract=indent?Math.min(1,Math.max(0,(after-p.hold)/nx)):0
  const depth=-p.gap+dz*(Math.min(1,Math.max(0,t/nz))-retract)-(indent?0:(p.vz||0)*p.distance/p.speed*Math.min(1,Math.max(0,after/nx)))
  const distance=indent?0:p.distance*Math.min(1,Math.max(0,after/nx))
  const stage=t<0?'弛豫':after<=0?'下压':indent?(after<=p.hold?'保深':'卸载'):'划擦'
  rows.set(step,[step,step*p.dt/1000,depth,distance,fz*units,-fx*units,fy*units,stage])
 }
 const points=[...rows.values()]
 if(!points.length)throw Error('日志中未找到磨粒合力')
 if(save){
  const filename='loads-'+Date.now()+'.csv'
  const u=MDUnits.create(displayUnits),l=u.label('length'),f=u.label('force')
  const headings=beam?['步数','时间_'+u.label('time'),'离子合力Fz_'+f,'离子合力负Fx_'+f,'离子合力Fy_'+f,'阶段']:['步数','时间_'+u.label('time'),'名义深度_'+l,'划擦距离_'+l,'法向Fz_'+f,'切向阻力负Fx_'+f,'横向Fy_'+f,'阶段']
  const records=points.map(([step,time,z,x,fz,fx,fy,stage])=>[step,u.out('time',time),...(beam?[]:[u.out('length',z),u.out('length',x)]),...[fz,fx,fy].map(n=>u.out('force',n)),stage].join(','))
  fs.writeFileSync(file(filename),'\uFEFF'+[headings.join(','),...records].join('\r\n'),{flag:'wx'})
  return {filename}
 }
 return {points,indent:!beam&&indent,beam}
}
module.exports={readLoads}
