// Studio's numerical analysis layer returns Å, ps, GPa, K, eV/atom, nN, degrees and strain ratios.
// Only affine presentation transforms belong here. Raw LAMMPS data is never rewritten.
const MDUnits=(()=>{
 const presets={
  md:['分子动力学','Å','ps','GPa','K','eV','nN','°','1'],
  nano:['纳米尺度','nm','ps','GPa','℃','eV','nN','°','%'],
  si:['国际单位制 SI','m','s','Pa','K','J','N','rad','1'],
  cn:['国内常用工程单位','mm','s','MPa','℃','mJ','N','°','%']
 }
 const scales={
  length:{'Å':1,pm:100,nm:.1,'μm':1e-4,mm:1e-7,m:1e-10},
  time:{fs:1e3,ps:1,ns:1e-3,'μs':1e-6,ms:1e-9,s:1e-12},
  stress:{GPa:1,MPa:1e3,kPa:1e6,Pa:1e9},
  temperature:{K:1,'℃':1},
  energy:{eV:1,meV:1000,J:1.602176634e-19,mJ:1.602176634e-16,aJ:.1602176634,'kJ/mol':96.48533212331002},
  force:{nN:1,pN:1e3,'μN':1e-3,mN:1e-6,N:1e-9},
  angle:{'°':1,rad:Math.PI/180},
  strain:{'1':1,'%':100,'με':1e6}
 }
 const keys=Object.keys(scales)
 const names=['长度','模拟时间','应力 / 压力','温度','原子能量','力','角度','应变']
 function normalize(source){
  const preset=typeof source==='string'&&Object.hasOwn(presets,source)?source:'md'
  return Object.fromEntries(keys.map((k,i)=>{
   const unit=typeof source?.[k]==='string'?source[k]:''
   return [k,Object.hasOwn(scales[k],unit)?unit:presets[preset][i+1]]
  }))
 }
 function dimension(mode,field){
  if(['length','dx','dy','dz','lateral','rise'].includes(field))return 'length'
  if(['d2','local'].includes(field))return 'area'
  if(['a100','a110','a111'].includes(field))return 'angle'
  if(field==='temperature')return 'temperature'
  if(mode==='thermal')return 'energy'
  if(mode==='stress')return 'stress'
  if(mode==='strain'||field==='shear')return 'strain'
  if(field==='rmsd')return 'ratio'
  if(['cn','deltaCN','coordDamage'].includes(field))return 'count'
  return 'category'
 }
 function create(source){
  const spec=normalize(source)
  const preset=Object.keys(presets).find(id=>keys.every((k,i)=>spec[k]===presets[id][i+1]))||'custom'
  const factors=Object.fromEntries(keys.map(k=>[k,scales[k][spec[k]]]))
  factors.area=factors.length**2;factors.volume=factors.length**3
  const labels={...spec,area:spec.length+'²',volume:spec.length+'³',ratio:'1',count:'个',category:''}
  const label=k=>labels[k]||''
  const offset=k=>k==='temperature'&&spec.temperature==='℃'?273.15:0
  function out(k,n){return n==null||n===''?n:(n-offset(k))*(factors[k]??1)}
  function back(k,n){return n==null||n===''?n:n/(factors[k]??1)+offset(k)}
  const fmt=(k,n,digits=5)=>{
   const v=out(k,n)
   if(!Number.isFinite(v))return '—'
   if(v===0)return '0'
   const abs=Math.abs(v)
   return abs<1e-4||abs>=1e6?v.toExponential(digits-1).replace(/\.?0+e/,'e'):Number(v.toPrecision(digits)).toString()
  }
  function text(k,n,digits){
   const s=fmt(k,n,digits)
   return s==='—'||!label(k)?s:s+' '+(label(k)==='1'?'（无量纲）':label(k))
  }
  return {spec,preset,label,out,back,fmt,text}
 }
 function forceNn(f,real){return f*1.602176634/(real?23.06054783:1)}
 return {keys,names,presets,scales,normalize,create,dimension,forceNn}
})()
if(typeof module!=='undefined')module.exports=MDUnits
