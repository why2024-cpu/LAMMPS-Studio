const assert=require('node:assert/strict')
const MDUnits=require('./units')
const close=(a,b)=>assert.ok(Math.abs(a-b)<=Math.max(1e-40,Math.abs(b)*1e-12),a+' vs '+b)
const nano=MDUnits.create('nano'),si=MDUnits.create('si'),cn=MDUnits.create('cn')
close(nano.out('temperature',300),26.85)
close(nano.back('temperature',-273.15),0)
close(nano.out('temperature',0),-273.15)
close(nano.out('area',25),.25)
close(nano.out('volume',20),.02)
close(nano.out('strain',.15),15)
close(cn.out('stress',1),1000)
close(cn.out('energy',1),1.602176634e-16)
close(si.out('stress',-1.5),-1.5e9)
close(si.out('time',32.25),3.225e-11)
close(si.out('length',5.43),5.43e-10)
close(si.out('force',1),1e-9)
close(si.out('angle',180),Math.PI)
close(si.out('energy',1),1.602176634e-19)
close(MDUnits.forceNn(1,false),1.602176634)
close(MDUnits.forceNn(23.06054783,true),1.602176634)
assert.equal(si.fmt('energy',1),'1.6022e-19')
assert.equal(nano.out('temperature',null),null)
assert.equal(nano.out('temperature',''),'')
assert.equal(nano.text('temperature',null),'—')
assert.equal(MDUnits.create({temperature:'invalid'}).preset,'md')
for(const [mode,field,kind] of [
 ['pile','rise','length'],['displacement','dx','length'],['coord','cn','count'],
 ['structure','phase','category'],['structure','a111','angle'],['structure','rmsd','ratio'],
 ['damage','local','area'],['damage','shear','strain'],['strain','d2','area'],['strain','exy','strain'],
 ['stress','pressure','stress'],['thermal','temperature','temperature'],['thermal','total','energy']
])assert.equal(MDUnits.dimension(mode,field),kind)
for(const k of MDUnits.keys)for(const unit of Object.keys(MDUnits.scales[k])){
 const u=MDUnits.create({[k]:unit})
 assert.equal(u.label(k),unit)
 for(const dim of (k==='length'?[k,'area','volume']:[k]))
  for(const x of [0,-57,1,0.285,1e4])close(u.back(dim,u.out(dim,x)),x)
}
console.log('All unit presets, dimensions, affine offsets and round trips passed.')
