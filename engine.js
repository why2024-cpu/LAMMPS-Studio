const path=require('path'),runtime=require('./runtime')
const {profile,cutterRegions}=require('./geometry')
const {readCatalog,match,folder}=require('./catalog')
const {domainFor}=require('./domain')
const cores=runtime.logical
const {cuts,atomsOf,rise}=require('./crystal')
const defaults={topRadius:9,bottomRadius:4,argon:0,beamRadius:5,ionEnergy:100,ionSteps:3000,topL:48,bevel:'right',orient:'001',lengthUnit:'angstrom',vz:0,boundaryMode:'expand',padX:30,padY:30,padZ:30,originX:0,originY:0,originZ:0,operation:'scratch',hold:0,unload:100,output:'full',fixed:3,bath:4,newton:15,included:80,nose:3,span:12,potential:'auto',shape:'sphere',base:'block',L:60,W:36,H:22,R:9,h:16,x:17,y:18,gap:4,depth:3,speed:100,down:100,distance:25,sub:'Si',tip:'C',water:0,oxygen:0,peroxide:0,temp:300,dt:0.5,relax:500,every:200,cpu:1}
const molecules={
 water:[[2,0,0,0],[3,.9572,0,0],[3,-.239,.927,0]],
 oxygen:[[2,-.605,0,0],[2,.605,0,0]],
 peroxide:[[2,0,0,0],[2,1.47,0,0],[3,-.08,.965,0],[3,1.55,-.38,.887]]
}
function template(rows,types){
 return '# Initial molecule\n\n'+rows.length+' atoms\n\nCoords\n\n'+rows.map(([t,...r],i)=>[i+1,...r].join(' ')).join('\n')+'\n\nTypes\n\n'+rows.map(([t],i)=>[i+1,types.indexOf(t===2?'O':'H')+1].join(' ')).join('\n')+'\n'
}
const diamond=[[0,0,0],[0,.5,.5],[.5,0,.5],[.5,.5,0]]
const basis=[...diamond,...diamond.map(a=>a.map(v=>v+.25)),...diamond.flatMap(a=>[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]].map(d=>a.map((v,i)=>(v+d[i]/8+1)%1)))]
function lattice(d,region,group,types){
 if(d.lattice==='zincblende'){
  const basisMap=[5,6,7,8].map(i=>' basis '+i+' '+(types.indexOf(d.second||'C')+1)).join('')
  return 'lattice diamond '+d.a+'\ncreate_atoms '+(types.indexOf(d.element)+1)+' region '+region+basisMap+' group '+group+' units box'
 }
 let silica=d.lattice==='silica'
 let lat=silica?'custom '+d.a+' a1 1 0 0 a2 0 1 0 a3 0 0 1 '+basis.map(a=>'basis '+a.join(' ')).join(' '):d.lattice+' '+d.a
 let oxygen=silica?basis.slice(8).map((_,i)=>' basis '+(i+9)+' '+(types.indexOf('O')+1)).join(''):''
 return 'lattice '+lat+'\ncreate_atoms '+(types.indexOf(d.element)+1)+' region '+region+oxygen+' group '+group+' units box'
}
function normalize(input){
 const p={...defaults,...input}
 if(input.fixed==null&&input.bath==null){p.fixed=+(p.H*.15).toFixed(6);p.bath=+(p.H*.2).toFixed(6)}
 if(input.newton==null)p.newton=+(p.H-p.fixed-p.bath).toFixed(6)
 return p
}
function build(input,preview=false){
 const p=normalize(input),catalog=readCatalog(),solids=catalog.solids
 const check=(ok,msg)=>{if(!ok)throw Error(msg)}
 for(let [k,v] of Object.entries(defaults))if(typeof v==='number')check(Number.isFinite(p[k])&&(k==='vz'?p[k]>=-1e8:p[k]>=0)&&p[k]<=1e8,'参数超出范围 · '+k)
 check(['scratch','indent'].includes(p.operation)&&['full','light'].includes(p.output)&&Number.isInteger(p.hold),'请检查工况、输出模式和保载步数')
 const indent=p.operation==='indent',full=p.output==='full'
 if(indent&&p.argon===0){p.distance=0;check(p.unload>0,'卸载速度必须大于零')}
 const {shape,base,L,W,H,R,h,x,y,gap,depth,speed,down,distance,sub,tip,temp,dt,relax,every,cpu}=p
 check(['block','cylinder','wedge'].includes(base)&&['sphere','cone','frustum','cylinder','block','rounded'].includes(shape)&&[sub,tip].every(m=>typeof m==='string'&&Object.hasOwn(solids,m)),'模型类型无效')
 check([cpu,relax,every,p.water,p.oxygen,p.peroxide].every(Number.isInteger)&&cpu>=1&&cpu<=cores&&every>=1,'检查进程数、步数和分子数，需为整数')
 const rounded=shape==='rounded',frustum=shape==='frustum',beam=p.argon>0,g=profile(p)
 check(beam||!rounded||g.valid,'夹角范围 20–150°，宽度至少 3 Å，圆角半径须小于截面内切圆半径')
 const radius=frustum?Math.max(p.topRadius,p.bottomRadius):R
 const rx=rounded?g.half:radius,ry=rounded?p.span/2:radius
 check(Math.min(L,W,H)>=10&&Math.max(L,W,H)<=2000,'基底各边应在 10–2000 Å 之间')
 if(!beam){
  if(frustum)check(Math.min(p.topRadius,p.bottomRadius)>0&&radius<=2000,'圆台上、下半径必须大于 0 且不超过 2000 Å')
  else if(!rounded)check(R>=3&&R<=2000,'磨粒半径或半边长应在 3–2000 Å 之间')
  if(shape!=='sphere')check(h>=4&&h<=2000,'磨粒高度应在 4–2000 Å 之间')
 }
 check(Math.min(p.fixed,p.bath,p.newton)>0&&Math.abs(p.fixed+p.bath+p.newton-H)<1e-5,'各层高度须为正且合计等于基底厚度')
 check(Object.hasOwn(cuts,p.orient)&&['angstrom','planes'].includes(p.lengthUnit),'请检查晶向或长度单位')
 check(base!=='wedge'||(p.topL>0&&p.topL<L&&['left','right'].includes(p.bevel)),'梯形上底须大于 0 且短于下底')
 const dz=beam?0:rise(p)
 if(!beam){
 check(depth-dz<p.newton&&dz<=2000,'划擦终点穿过牛顿层或抬升超过 2000 Å，请调整 Z 速度')
 check(depth<p.newton,'压入深度须小于牛顿层厚度')
 const farX=Math.max(Math.abs(x-L/2),Math.abs(x+distance-L/2)),farY=Math.abs(y-W/2)
 check(base!=='cylinder'?x>=rx&&x+distance+rx<=L&&y>=ry&&y+ry<=W:(rounded||shape==='block'?Math.hypot(farX+rx,farY+ry):Math.hypot(farX,farY)+radius)<=Math.min(L,W)/2,'磨粒或轨迹超出基底，请调整尺寸、位置或距离')
 check(gap>=2&&gap<=1000&&depth<H*.75&&Math.min(indent?1:speed,down,indent?1:distance,dt,temp)>0&&dt<=1,'间隙至少 2 Å，深度小于厚度的 75%，温度、速度、距离和步长需大于零，步长 ≤ 1 fs')
 }else{
  check(Number.isSafeInteger(p.argon)&&Number.isSafeInteger(p.ionSteps)&&p.ionSteps>0,'氩离子数和轰击步数必须为正整数')
  check(p.water+p.oxygen+p.peroxide===0,'氩离子束采用真空环境，请先将环境分子数置零')
  check(gap>=4&&gap<=1000&&dt>0&&temp>0&&p.ionEnergy>0,'离子间隙至少 4 Å，能量、温度和时间步长应为正')
  const r=p.argon===1?0:p.beamRadius
  const left=base==='wedge'&&p.bevel==='left'?L-p.topL:0,right=base==='wedge'&&p.bevel==='right'?p.topL:L
  check((p.argon===1||r>0)&&(base==='cylinder'?Math.hypot(x-L/2,y-W/2)+r<=Math.min(L,W)/2:x-r>=left&&x+r<=right&&y-r>=0&&y+r<=W),'离子束超出基底顶面，请调整束心或束斑半径')
 }
 const wet=p.water+p.oxygen+p.peroxide>0
 check(p.water+p.oxygen+p.peroxide<=5000,'当前最多插入 5000 个分子')
 const types=[...new Set([...(beam?[sub]:[sub,tip]).flatMap(k=>atomsOf(solids[k])),...(wet?['O']:[]),...(p.water||p.peroxide?['H']:[])])]
 const pot=match(beam?{...catalog,potentials:catalog.potentials.filter(d=>d.style==='tersoff')}:catalog,types,wet,p.potential)
 const nuclearZ={B:5,C:6,N:7,O:8,Si:14,Ar:18}
 const ionSpeed=beam?Math.sqrt(2*p.ionEnergy*1.602176634e-19/(catalog.mass.Ar*1.66053906660e-27))*.01:0 // Å/ps
 if(beam){
  check(types.every(e=>nuclearZ[e]&&e!=='Ar'),'当前束流模板不支持该元素')
  check(preview||dt<=0.1&&dt*ionSpeed/1000<=.04,'离子束步长不得超过 0.1 fs，且每步入射位移不得超过 0.04 Å')
  types.push('Ar')
 }
 check(preview||pot,'没有覆盖 '+types.join('/')+' 的匹配势，请更换或添加势文件。仍可预览结构。')
 const reactive=wet||pot?.style==='reaxff'
 check(preview||!reactive||dt<=.25,'反应体系步长需 ≤ 0.25 fs')
 const name=pot?.file||'',source=path.join(folder,name)
 const z=H+gap,top=z+(shape==='sphere'?2*R:h)
 const block=(a,b,c,d,e,f)=>'block '+[a,b,c,d,e,f].join(' ')
 const surface=base==='cylinder'?['cylinder z',L/2,W/2,Math.min(L,W)/2,0,H].join(' '):block(0,L,0,W,0,H)
 const region=base==='wedge'?['region stock '+surface+' units box','region incline plane '+(p.bevel==='left'?0:L)+' 0 0 '+(p.bevel==='left'?H:-H)+' 0 '+(p.topL-L)+' units box','region sample intersect 2 stock incline units box'].join('\n'):'region sample '+surface+' units box'
 const tool={frustum:p.bottomRadius===p.topRadius?['cylinder z',x,y,p.topRadius,z,top]:['cone z',x,y,p.bottomRadius,p.topRadius,z,top],sphere:['sphere',x,y,z+R,R],cylinder:['cylinder z',x,y,R,z,top],cone:['cone z',x,y,0,R,z,top],block:[block(x-R,x+R,y-R,y+R,z,top)]}[shape]?.join(' ')
 const nz=beam?0:Math.ceil((gap+depth)*1e5/(down*dt)),nx=beam?p.ionSteps:indent?Math.ceil((gap+depth)*1e5/(p.unload*dt)):Math.ceil(distance*1e5/(speed*dt)),total=relax+nz+nx+(indent&&!beam?p.hold:0)
 check(total<=2e9,'总步数过大，请检查速度与步长')
 let files={},fluid='',expected=0
 for(let [i,k] of Object.keys(molecules).entries())if(p[k]){
  files[k+'.mol']=template(molecules[k],types);expected+=molecules[k].length*p[k]
  fluid+='molecule '+k+' '+k+'.mol\ncreate_atoms 0 random '+p[k]+' '+(18371+i)+' film mol '+k+' '+(42435+i)+' overlap 2.1 maxtry 200 units box\n'
 }
 if(wet)fluid='region film '+block(2,L-2,2,W-2,H+3,H+Math.max(8,gap))+' units box\n'+fluid+'group liquid subtract all substrate grain\nif "$(count(liquid)) != '+expected+'" then "print ERROR_INSERT" "quit 2"\n'
 const domain=domainFor(p)
 const shift=[p.originX,p.originY,p.originZ]
 check(shift.every(v=>v>=0&&v<1),'晶格原点采用晶胞分数，各轴须在 [0,1) 范围内')
 const crystal=lattice(solids[sub],'sample','substrate',types)
 const rot=p.orient==='001'?'':cuts[p.orient].map((v,i)=>' orient '+'xyz'[i]+' '+v.join(' ')).join('')
 const aligned=crystal.replace('\ncreate_atoms',rot+'\ncreate_atoms')
 const sample=shift.some(Boolean)?aligned.replace('\ncreate_atoms',' origin '+shift.join(' ')+'\ncreate_atoms'):aligned
 const scale=reactive?1:0.001
 const fields='id type element x y z fx fy fz v_layer'+(reactive||beam?' q':'')+(full?' vx vy vz c_Ep c_Ek c_Sv[*] c_Ptm[*]':'')
 const dump=(tag,interval,file)=>'dump '+tag+' all custom '+interval+' '+file+' '+(tag==='last'?fields.replace(' element',''):fields)+'\ndump_modify '+tag+' sort id element '+types.join(' ')+' format float %.10g'
 const ionSource=beam?[
  'group grain empty',
  ...(p.argon===1?['create_atoms '+types.length+' single '+[x,y,z].join(' ')+' units box']:[
   'region beam cylinder z '+[x,y,p.beamRadius,z,z+1].join(' ')+' units box',
   'create_atoms '+types.length+' random '+p.argon+' 67353 beam overlap 3.2 maxtry 200 units box'
  ]),
  'group ions type '+types.length,'set group ions charge 1.0',
  'if "$(count(ions)) != '+p.argon+'" then "print ERROR_IONS" "quit 5"'
 ]:[rounded?cutterRegions(p):'region cutter '+tool+' units box',lattice(solids[tip],'cutter','grain',types),fluid,
  'if "$(count(grain)) < 1" then "print ERROR_EMPTY_TOOL" "quit 3"']
 const lines=[
 '# LAMMPS Studio | nominal dimensions in Angstrom',
 'units '+(reactive?'real':'metal'),'atom_style '+(reactive||beam?'charge':'atomic'),'boundary '+domain.flags,
 'region domain '+block(...domain.bounds.flat())+' units box','create_box '+types.length+' domain',
 ...types.map((e,i)=>'mass '+(i+1)+' '+catalog.mass[e]),
 region,sample,...ionSource,
 'variable fmask atom "z < '+p.fixed+'"','variable bmask atom "z >= '+p.fixed+' && z < '+(p.fixed+p.bath)+'"',
 'group fraw variable fmask','group braw variable bmask',
 'group fixed intersect substrate fraw','group bath intersect substrate braw','group newton subtract substrate fixed bath',
 'group mobile subtract all fixed grain'+(beam?' ions':''),'group freeAtoms subtract mobile bath',
 'variable layer atom "gmask(fixed)+2*gmask(bath)+3*gmask(newton)+4*gmask(grain)"',
 'print "LAYERS $(count(fixed)) $(count(bath)) $(count(newton))"',
 'if "$(count(fixed)) < 1 || $(count(bath)) < 2 || $(count(newton)) < 1" then "print ERROR_EMPTY_LAYER" "quit 4"',
 'pair_style zero 3.0','pair_coeff * *','fix init all nve','run 0','unfix init',
 'write_dump all custom initial.dump id type x y z v_layer modify sort id format float %.9g',
 'write_data initial.data nocoeff']
 if(!preview)lines.push(
 ...(beam?[
  '# Ar+ ballistic approximation: fixed q label only, no electron loss or charge exchange',
  'pair_style hybrid tersoff zbl 2.0 3.0',
  'pair_coeff * * tersoff '+name+' '+types.slice(0,-1).join(' ')+' NULL',
  ...types.map((e,i)=>'pair_coeff '+(i+1)+' '+types.length+' zbl '+nuclearZ[e]+' 18')
 ]:['pair_style '+(reactive?'reaxff NULL safezone 2.0 mincap 100':'tersoff'),'pair_coeff * * '+name+' '+types.join(' ')]),
 reactive?'fix charge all qeq/reaxff 1 0.0 10.0 1e-6 reaxff':'',
 'neighbor 2.0 bin','neigh_modify every 1 delay 0 check yes',
 'velocity fixed set 0 0 0','fix lock fixed setforce 0 0 0',
 'compute Tm mobile temp','compute Tb bath temp','compute load '+(beam?'ions':'grain')+' reduce sum fx fy fz',
 'timestep '+dt*scale,'velocity mobile create '+temp+' 84217 mom yes rot no dist gaussian',
 'fix integrate freeAtoms nve','fix heat bath nvt temp '+temp+' '+temp+' '+(100*dt*scale),
 'thermo '+Math.min(100,every),'thermo_style custom step c_Tm pe c_load[1] c_load[2] c_load[3] c_Tb','thermo_modify flush yes lost error',
 full?'compute Ep all pe/atom\ncompute Ek all ke/atom\ncompute Sv all stress/atom NULL virial\ncompute Ptm substrate ptm/atom dcub-dhex-fcc-hcp-bcc-sc 0.15 substrate':'',
 dump('traj',every,'scratch.lammpstrj'),
 reactive?'fix bo all reaxff/bonds '+every+' bonds.reaxff':'',
 'print "STAGE RELAX"','run '+relax,
 ...(beam?['print "STAGE BEAM"','velocity ions set 0 0 -'+ionSpeed+' units box','fix impact ions nve']:[
 'print "STAGE INDENT"','fix press grain move linear 0 0 '+(-(gap+depth)/(nz*dt*scale))+' units box','run '+nz,'unfix press',
 indent?'velocity grain set 0 0 0\nprint "STAGE HOLD"\nrun '+p.hold+'\nprint "STAGE UNLOAD"\nfix retract grain move linear 0 0 '+((gap+depth)/(nx*dt*scale))+' units box':'print "STAGE SCRATCH"\nfix slide grain move linear '+distance/(nx*dt*scale)+' 0 '+dz/(nx*dt*scale)+' units box']),
 'run '+nx,'undump traj',reactive?'unfix bo':'',
 'write_data final.data nocoeff',dump('last',1,'final.dump'),
 reactive&&total%every?'fix boEnd all reaxff/bonds 1 final.reaxff':'','run 0')
 return {files,script:lines.join('\n')+'\n',types,name,source,nz,nx,total}
}
module.exports={build,normalize,defaults,get cores(){return runtime.cli().cores},get lmp(){return runtime.cli().lmp},get mpi(){return runtime.cli().mpi}}


