// Reconstruct only quantities determined by positions. No execution of past input scripts.
const fs=require('fs'),os=require('os'),path=require('path'),{execFile}=require('child_process')
const {promisify}=require('util'),runtime=require('./runtime')
async function reconstruct(data,source,dir,needVirial){
 await runtime.initialize()
 const solver=runtime.requireSolver(needVirial?['tersoff','stress/atom']:['zero','ptm/atom'])
 const file=source.match(/^pair_coeff \* \* (SiC\.tersoff|SiO\.tersoff) ([A-Za-z ]+)\r?$/m)
 if(needVirial&&!file)throw Error('该历史任务缺少逐原子物理量，需用完整分析模式重新计算')
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'studio-ptm-'))
 const kinds=[...new Set(data.atoms.map(t=>t[3]))]
 const bounds=[0,1,2].map(i=>{
  let lo=Infinity,hi=-Infinity
  for(const a of data.atoms){lo=Math.min(lo,a[i]);hi=Math.max(hi,a[i])}
  return (lo-12)+' '+(hi+12)+' '+'xyz'[i]+'lo '+'xyz'[i]+'hi'
 })
 const input=['Snapshot','',data.count+' atoms',kinds.length+' atom types','',...bounds,'','Atoms # atomic','',...data.atoms.map(a=>[a[6],kinds.indexOf(a[3])+1,...a.slice(0,3)].join(' '))]
 const script=['units metal','atom_style atomic','boundary f f f','read_data snapshot.data','mass * 1.0']
 const byId=new Map(data.atoms.map(a=>[a[6],a]))
 try{
  if(needVirial){
   fs.copyFileSync(path.join(dir,file[1]),path.join(cwd,'field.tersoff'))
   script.push('pair_style tersoff','pair_coeff * * field.tersoff '+kinds.join(' '),'compute Ep all pe/atom','compute Sv all stress/atom NULL virial')
  }else script.push('pair_style zero 6.0','pair_coeff * *')
  // Use a separate substrate-only PTM reconstruction to avoid including the grain.
  if(!needVirial){
   const sub=data.atoms.filter(a=>a[4]>0&&a[4]<4)
   input[2]=sub.length+' atoms'
   input.length=11
   input.push(...sub.map(a=>[a[6],kinds.indexOf(a[3])+1,...a.slice(0,3)].join(' ')))
   script.push('compute Ptm all ptm/atom dcub-dhex-fcc-hcp-bcc-sc 0.15 all')
  }
  script.push('dump out all custom 1 values.dump id '+(needVirial?'c_Ep c_Sv[*]':'c_Ptm[*]'),'dump_modify out format float %.10g','run 0')
  fs.writeFileSync(path.join(cwd,'snapshot.data'),input.join('\n')+'\n')
  fs.writeFileSync(path.join(cwd,'in.eval'),script.join('\n')+'\n')
  await promisify(execFile)(solver.lmp,['-in','in.eval'],{cwd,env:runtime.environment(solver),windowsHide:true,timeout:60000})
  const lines=fs.readFileSync(path.join(cwd,'values.dump'),'utf8').trim().split(/\r?\n/).slice(9)
  for(const line of lines){
   const [id,...values]=line.trim().split(/\s+/).map(Number)
   const a=byId.get(id)
   if(!a.fields)a.fields=Array(18).fill(NaN)
   if(needVirial){a.fields[3]=values[0];a.fields.splice(5,6,...values.slice(1))}
   else a.fields.splice(11,7,...values)
  }
  if(needVirial)data.recoveredStress=true
  else data.recoveredPTM=true
 }catch(e){throw Error('历史帧重算失败 · '+(e.stdout?.match(/ERROR:.*/)?.[0]||e.message))}
 finally{for(const f of ['snapshot.data','in.eval','values.dump','field.tersoff','log.lammps'])fs.rmSync(path.join(cwd,f),{force:true})
 fs.rmdirSync(cwd)}
}
module.exports={reconstruct}
