const $=id=>document.getElementById(id),canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d')
let p,cloud,showBox=false,showAtoms=false,angle=.52,elev=.46,zoom=1,panX=0,panY=0,drag
const colors={Ar:'#9a49df',B:'#d38b39',N:'#6f55ae',Si:'#5085cb',C:'#243e58',H:'#b0c4de',O:'#da5946'}
let resultMode=false,resultFrame=null,display={color:'element',size:1,visible:'all'}
const layerNames=['环境','固定层','恒温层','牛顿层','磨粒'],layerColors=['#914bcd','#475976','#d58738','#328f9d','#2162cd']
function draw(output={}){
 const target=output.target
 const ctx=(target||canvas).getContext('2d')
 const model=resultMode&&resultFrame?resultFrame.model:p
 const data=resultMode?resultFrame:showAtoms?cloud:null
 if(!p)return
 const w=canvas.clientWidth,v=canvas.clientHeight,dpr=devicePixelRatio
 if(target){
  target.width=output.w;target.height=output.h
  ctx.fillStyle='#fff';ctx.fillRect(0,0,output.w,output.h);ctx.scale(output.w/w,output.h/v)
 }else{canvas.width=w*dpr;canvas.height=v*dpr;ctx.scale(dpr,dpr)}
 const {L,W,H,x,y,gap,shape,R,h,base,distance,depth}=model,z=H+gap,Z=z+(model.argon>0?1:shape==='sphere'?2*R:h)
 const c=Math.cos(angle),s=Math.sin(angle),a=Math.cos(elev),b=Math.sin(elev)
 let domain
 if(showBox){
  try{
   if(data?.bounds){
    domain={bounds:data.bounds,lengths:data.bounds.map(([lo,hi])=>hi-lo)}
   }else if(!resultMode)domain=domainFor(model)
  }catch{}
 }
 const [lengthX,lengthY,lengthZ]=domain?.lengths||[L,W,Z]
 const [centerX,centerY,centerZ]=domain?domain.bounds.map(([lo,hi])=>(lo+hi)/2):[L/2,W/2,Z/2]
 const k=zoom*Math.min(w*.78/(Math.abs(c)*lengthX+Math.abs(s)*lengthY||1),v*(domain ? .68 : .72)/((Math.abs(s)*lengthX+Math.abs(c)*lengthY)*Math.abs(b)+lengthZ*a||1))
 if(!Number.isFinite(k)||k<=0)return
 const proj=([X,Y,T])=>{
  X-=centerX;Y-=centerY;T-=centerZ
  return [w/2+panX+k*(c*X+s*Y),v*.5+panY+k*((s*X-c*Y)*b-a*T),a*(s*X-c*Y)+b*T]
 }
 function line(P,Q,color,width=1,dash=[]){
  ctx.beginPath();ctx.moveTo(...P.slice(0,2));ctx.lineTo(...Q.slice(0,2));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([])
 }
 function arrow(P,Q,color,txt){
  const t=Math.atan2(Q[1]-P[1],Q[0]-P[0])
  line(P,Q,color,2);for(let r of [-.45,.45])line(Q,[Q[0]-8*Math.cos(t+r),Q[1]-8*Math.sin(t+r)],color,2)
  ctx.fillStyle=color;ctx.font='600 12px Segoe UI';ctx.fillText(uiText(txt),Q[0]+5,Q[1]-5)
 }
 const unit=Math.max(L,W)/10
 if(!target&&document.body.dataset.grid!=='off')for(let i=-22;i<=22;i++){
  let u=L/2+i*unit,t=W/2+i*unit
  line(proj([u,-25*unit,0]),proj([u,25*unit,0]),'#94acc42e')
  line(proj([-25*unit,t,0]),proj([25*unit,t,0]),'#94acc42e')
 }
 $('boxLabel').hidden=!domain
 if(domain){
  const p3=i=>proj(domain.bounds.map((pair,j)=>pair[(i>>j)&1]))
  for(let i=0;i<8;i++)for(let j=0;j<3;j++)if(!(i&(1<<j))){
   const edge=i|(1<<j)
   line(p3(i),p3(edge),'#3569a4a8',1.35,[6,4])
  }
  const fmt=n=>resultMode?units.fmt('length',n):+n.toFixed(2)
  $('boxLabel').textContent=(resultMode?'当前帧 · '+data.boundary:'初始计算域')+' · '+domain.lengths.map(fmt).join(' × ')+' '+(resultMode?units.label('length'):'Å')+'\n'+domain.bounds.map(([l,h],i)=>'XYZ'[i]+'  '+fmt(l)+' … '+fmt(h)).join('　')
 }
 function body(X,Y,l,m,B,T,kind,isTool,hue=190,shift=0){
  let round=kind!=='block'&&kind!=='wedge',N=round?80:4
  function ring(t,r){return Array.from({length:N},(_,i)=>{
   let f=i*2*Math.PI/N
   let u=X+l*r*(round?Math.cos(f):[1,-1,-1,1][i])
   if(kind==='wedge'&&(model.bevel==='left'?u===0:u===L))u+=(model.bevel==='left'?1:-1)*(L-model.topL)*t/H
   return [u,Y+m*r*(round?Math.sin(f):[1,1,-1,-1][i]),t]
  })}
  const ratio=kind==='cone'?0:kind==='frustum'?model.bottomRadius/Math.max(model.topRadius,1e-8):1
  const lo=ring(B,ratio),hi=ring(T,1)
  function face(points,light){
   const points2=points.map(proj)
   ctx.beginPath();points2.forEach(([x,y])=>ctx.lineTo(x,y));ctx.closePath()
   ctx.fillStyle=isTool?'hsl(216,79%,'+light+'%)':'hsl('+hue+',45%,'+(light+shift)+'%)'
   ctx.fill();ctx.strokeStyle=round?ctx.fillStyle:'#234e7577';ctx.lineWidth=round?1.1:1;ctx.stroke()
  }
  for(let i=0;i<N;i++){
   let j=(i+1)%N,dx=hi[j][0]-hi[i][0],dy=hi[j][1]-hi[i][1]
   const normal=(dy*s+dx*c)/Math.hypot(dx,dy)
   if(normal*a>b*(ratio!==1?l*(1-ratio)/(T-B):kind==='wedge'?-Math.abs(hi[i][0]-lo[i][0])*Math.abs(dy)/(Math.hypot(dx,dy)*(T-B)):0))face([lo[i],lo[j],hi[j],hi[i]],(isTool?35:41)+17*(dx*c-dy*s)/Math.hypot(dx,dy)+8*normal)
  }
  if(b>0)face(hi,isTool?67:74)
 }
 function rounded(){
  const g=profile(model)
  if(!g.valid)return
  const side=d=>g.points.map(([u,t])=>[u+x,y+d*model.span/2,t+z])
  const back=side(1),front=side(-1)
  function polygon(points,col){
   ctx.beginPath()
   for(const pt of points){const [u,t]=proj(pt);ctx.lineTo(u,t)}
   ctx.closePath();ctx.fillStyle=col;ctx.fill();ctx.strokeStyle='#153c7955';ctx.lineWidth=.8;ctx.stroke()
  }
  for(let i=0;i<front.length;i++){
   let j=(i+1)%front.length,dx=front[j][0]-front[i][0],dz=front[j][2]-front[i][2]
   if(dz*s*a-dx*b>0)polygon([front[i],front[j],back[j],back[i]],'hsl(217,72%,'+(48-15*(dx+dz*.5)/Math.hypot(dx,dz))+'%)')
  }
  if(Math.abs(c)*a>.0001)polygon(c>0?front:back,'#347af0')
 }
 if(data){
  const atoms=data.atoms.filter(t=>resultMode&&display.active?(t[7]||!display.solo):display.visible==='all'||String(t[4])===display.visible).map(t=>[...proj(t),...t.slice(3)]).sort((u,t)=>u[7]-t[7]||u[2]-t[2])
  let max=1e-12;for(const t of atoms)max=Math.max(max,t[5])
  const paint=resultMode?display.paint:null
  for(const [i,j,,e,l,f,,selected,value] of atoms){
   const substrate=l>0&&l<4
   ctx.globalAlpha=paint?(selected?paint.alpha:l===4?paint.toolAlpha:substrate&&(display.active||paint.custom||paint.baseAlpha!==22)?paint.baseAlpha:display.active?22:100)/100:1
   if(!ctx.globalAlpha)continue
   let r=Math.max(.7,k*display.size*({Si:1.04,C:.69,O:.62,H:.37}[e]||.9))
   ctx.beginPath();ctx.arc(i,j,r,0,7);ctx.fillStyle=selected?(!resultMode?'#de2c3b':display.scientific?painted(value,data.stats):display.split&&value===2?paint.loose:display.highlight):paint?.custom&&substrate?paint.base:paint?.toolCustom&&l===4?paint.tool:(display.color==='layer'?layerColors[l]:display.color==='force'?'hsl('+(220-220*f/max)+',78%,52%)':colors[e])||'#6888ad';ctx.fill();ctx.strokeStyle='#ffffff77';ctx.lineWidth=.55;ctx.stroke()
   if(r>3){ctx.beginPath();ctx.arc(i-r*.3,j-r*.32,r*.25,0,7);ctx.fillStyle='#ffffff70';ctx.fill()}
  }
  ctx.globalAlpha=1
  const marked=resultMode?(showBox?data.isolateIds:null):data.stats?.isolateIds
  if(marked?.length){
   ctx.save()
   ctx.font='600 12px Microsoft YaHei'
   ctx.textAlign='left';ctx.lineJoin='round'
   const ids=new Set(marked)
   for(const [i,j,,e,,,id] of atoms)if(ids.has(id)){
    const r=Math.max(6,k*display.size*({Si:1.04,C:.69,O:.62,H:.37}[e]||.9)+3)
    ctx.beginPath();ctx.arc(i,j,r,0,Math.PI*2)
    ctx.strokeStyle='#fff';ctx.lineWidth=4;ctx.stroke()
    ctx.strokeStyle='#bc273c';ctx.lineWidth=2;ctx.stroke()
    if(id===marked[0]){
     const label='初始孤立 · '+id
     const left=i>w/2?i-r-6-ctx.measureText(label).width:i+r+6
     ctx.lineWidth=4;ctx.strokeStyle='#fff';ctx.strokeText(label,left,j+4)
     ctx.fillStyle='#a41731';ctx.fillText(label,left,j+4)
    }
   }
   ctx.restore()
  }
  if(resultMode&&display.vectors&&paint?.alpha!==0){
   const moves=data.atoms.filter(a=>a[7]&&a[9]&&Math.hypot(...a[9])*k*display.gain>=3)
   for(let n=0;n<moves.length;n+=Math.ceil(moves.length/220)){
    const t=moves[n],q=proj(t),r=proj(t.slice(0,3).map((v,i)=>v-t[9][i]*display.gain))
    if(Math.hypot(q[0]-r[0],q[1]-r[1])>4)arrow(r,q,'#172e55','')
   }
  }
  $('label').textContent=(resultMode?'步 '+data.step+'　':'')+data.count.toLocaleString()+' 原子'+(data.count>data.atoms.length?' · 抽样':'')
  $('legend').innerHTML=resultMode&&display.split?'<span style="color:'+paint.hit+'">● 与磨粒相连</span>　<span style="color:'+paint.loose+'">● 未连磨粒</span>':resultMode&&display.scientific?'选中 '+data.stats.selected+' 个基底原子':resultMode&&display.active?'<span style="color:'+display.highlight+'">●</span> 选中 '+data.stats.selected+' 个基底原子':display.color==='force'?'力幅值　蓝 0 → 红 '+qty('force',MDUnits.forceNn(max,data.real),4):display.color==='layer'?layerNames.map((e,i)=>'<span style="color:'+layerColors[i]+'">● '+e+'</span>').join('　'):[...new Set(data.atoms.map(t=>t[3]))].map(e=>'<span style="color:'+(colors[e]||'#6888ad')+'">● '+e+'</span>').join('　')
 }else if(resultMode){
  $('label').textContent='轨迹视图';$('legend').textContent=''
  ctx.fillStyle='#526881';ctx.textAlign='center';ctx.font='15px Microsoft YaHei';ctx.fillText('选择已计算的任务以查看轨迹',w/2,v/2)
 }else{
  const rad=Math.min(L,W)/2
  const bands=[[0,model.fixed,216,-18],[model.fixed,model.fixed+model.bath,32,6],[model.fixed+model.bath,H,190,0]]
  for(const [bottom,top,hue,shift] of bands)if(top>bottom)body(L/2,W/2,base==='cylinder'?rad:L/2,base==='cylinder'?rad:W/2,bottom,top,base,false,hue,shift)
  if(model.argon>0){
   if(model.argon>1)body(x,y,model.beamRadius,model.beamRadius,z,z+1,'cylinder',true)
   arrow(proj([x,y,z]),proj([x,y,H]),colors.Ar,'Ar⁺ × '+model.argon)
  }else if(shape==='rounded')rounded();else if(shape==='sphere'){
   const [i,j]=proj([x,y,z+R]),r=R*k
   const g=ctx.createRadialGradient(i-r*.38,j-r*.48,0,i,j,r)
   ;['#c2e7ff','#5f9dff','#2365d1','#0c388b','#295ba1'].forEach((col,n)=>g.addColorStop([0,.26,.58,.92,1][n],col))
   ctx.fillStyle=g;ctx.beginPath();ctx.arc(i,j,r,0,7);ctx.fill()
  }else if(shape==='frustum')body(x,y,model.topRadius,model.topRadius,z,Z,shape,true)
  else body(x,y,R,R,z,Z,shape,true)
 }
 if(!resultMode&&!model.argon&&model.operation==='indent')arrow(proj([x,y,z]),proj([x,y,H-depth]),'#d45b13',depth+' Å')
 if(!resultMode&&!model.argon&&model.operation!=='indent'){
 const A=proj([x,y,H-depth]),B=proj([x+distance,y,H-depth+rise(model)])
 line(proj([x,y,z]),proj([x,y,H-depth]),'#e76f29',1.7,[4,3])
 arrow(A,B,'#d45b13',distance+' Å')
 }
 if(target&&output.time&&data){
  ctx.fillStyle='#213550';ctx.font='600 14px Segoe UI, Microsoft YaHei'
  ctx.fillText(uiText(qty('time',data.step*model.dt/1000,7)+'   ·   选中 '+data.stats.selected+' 个'),18,25)
  if(display.scientific&&data.stats.average!=null){
   const kind=MDUnits.dimension(data.analysisMode,data.analysisField)
   ctx.fillText(uiText(modules[data.analysisMode][1][data.analysisField]+' · 均值 '+qty(kind,data.stats.average)),18,47)
  }
 }
 if(target&&!output.axes)return
 const O=[55,v-49]
 ;[[c,s*b,'#da5655','X'],[s,-c*b,'#168775','Y'],[0,-a,'#2564ca','Z']].forEach(([i,j,col,t])=>{if(Math.hypot(i,j)>.1)arrow(O,[O[0]+34*i,O[1]+34*j],col,t)})
 if(!resultMode&&!data){
  $('label').textContent='初始位置　/　正交投影'
  $('legend').innerHTML=[4,3,2,1].map(i=>'<span style="color:'+layerColors[i]+'">● '+layerNames[i]+'</span>').join('　')
 }
}
$('boxView').onclick=()=>{
 showBox=!showBox
 $('boxView').setAttribute('aria-pressed',String(showBox))
 $('boxView').classList.toggle('on',showBox)
 $('fit').click()
}
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e.button+1}
canvas.onlostpointercapture=()=>drag=0
canvas.onpointermove=e=>{if(!drag)return;if(drag===1){angle+=e.movementX*.008;elev=Math.min(Math.PI/2,Math.max(0,elev+e.movementY*.008))}else{panX+=e.movementX;panY+=e.movementY}draw()}
canvas.onwheel=e=>{e.preventDefault();zoom=Math.max(.25,Math.min(12,zoom*Math.exp(-e.deltaY*.001)));draw()}
$('fit').onclick=()=>{zoom=1;panX=panY=0;draw()}
for(const [id,r,t] of [['iso',.52,.46],['front',0,0],['topview',0,Math.PI/2]])$(id).onclick=()=>{angle=r;elev=t;$('fit').click()}
new ResizeObserver(draw).observe(canvas)
