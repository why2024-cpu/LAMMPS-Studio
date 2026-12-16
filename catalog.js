const fs=require('fs'),path=require('path')
const folder=path.join(__dirname,'potentials')
function readCatalog(){
 const data=JSON.parse(fs.readFileSync(path.join(folder,'catalog.json'),'utf8').replace(/^\uFEFF/,''))
 const element=e=>/^[A-Z][a-z]?$/.test(e)&&Number.isFinite(data.mass[e])&&data.mass[e]>0
 for(const [k,d] of Object.entries(data.solids)){
  if(!/^[A-Za-z][A-Za-z0-9_]*$/.test(k)||!element(d.element)||d.second!=null&&!element(d.second)||!['fcc','bcc','sc','diamond','silica','zincblende'].includes(d.lattice)||!Number.isFinite(d.a)||d.a<1||d.a>100||typeof d.label!=='string'||/[<>&"]/.test(d.label))throw Error('请检查晶体定义 '+k)
 }
 for(const d of data.potentials){
  if(!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(d.file)||['project.json','in.scratch','log.lammps','screen.txt','water.mol','oxygen.mol','peroxide.mol','initial.dump','final.dump','initial.data','final.data','scratch.lammpstrj','bonds.reaxff','final.reaxff'].includes(d.file.toLowerCase())||!['tersoff','reaxff'].includes(d.style)||!d.elements.every(element))throw Error('势函数目录配置无效')
  d.available=fs.existsSync(path.join(folder,d.file))
 }
 return data
}
function match(catalog,types,wet,file){
 const list=catalog.potentials.filter(d=>(!wet||d.style==='reaxff')&&types.every(e=>d.elements.includes(e)))
 return file==='auto'?list.find(d=>!d.manual&&d.available)||list.find(d=>!d.manual):list.find(d=>d.file===file)
}
module.exports={folder,readCatalog,match}
