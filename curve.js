function loadChart(jump){
 const bar=$('moduleBar'),panel=document.createElement('div')
 bar.insertAdjacentHTML('beforeend','<button id="loadPlot">载荷曲线</button>')
 panel.id='plot';panel.hidden=true
 $('transport').before(panel)
 panel.innerHTML='<div class="row"><select id="axes"><option value="1">时间 / ps</option><option value="2">压入深度 / Å</option><option value="3">划擦距离 / Å</option></select><small><span id="forceGroup"></span>● Fz　<b style="color:#d45b13">● −Fx</b>　<span id="yUnit"></span></small><button id="loadCSV">保存 CSV</button></div><canvas id="chart"></canvas><small id="forceReadout"></small>'
 let cached,points,coords=[]
 function paint(){
  const labels=['时间','压入深度','划擦距离']
  for(const [i,o] of [...$('axes').options].entries())o.textContent=labels[i]+' / '+units.label(i?'length':'time')
  $('yUnit').textContent=units.label('force')
  if(panel.hidden||!points||!resultFrame||resultFrame.id!==cached)return
  const el=$('chart'),g=el.getContext('2d'),W=el.clientWidth,H=el.clientHeight
  el.width=W*devicePixelRatio;el.height=H*devicePixelRatio;g.scale(devicePixelRatio,devicePixelRatio)
  const axis=+$('axes').value,rows=axis===3?points.filter(p=>p[7]==='划擦'):points
  coords=[]
  if(!rows.length){$('forceReadout').textContent='没有该阶段的记录';return}
  let xmin=Infinity,xmax=-Infinity,ymin=0,ymax=0,nearest=rows[0]
  for(const r of rows){
   xmin=Math.min(xmin,r[axis]);xmax=Math.max(xmax,r[axis]);ymin=Math.min(ymin,r[4],r[5]);ymax=Math.max(ymax,r[4],r[5])
   if(Math.abs(r[0]-resultFrame.step)<Math.abs(nearest[0]-resultFrame.step))nearest=r
  }
  const X=x=>71+(x-xmin)/(xmax-xmin||1)*(W-108),Y=y=>9+(ymax-y)/(ymax-ymin||1)*(H-30)
  g.font='11px Segoe UI';g.fillStyle='#435973';g.textAlign='right'
  for(let i=0;i<3;i++){
   const v=ymin+(ymax-ymin)*i/2
   g.fillText(units.fmt('force',v,3),66,Y(v)+4);g.fillStyle='#e0e9f1';g.fillRect(71,Y(v),W-108,1);g.fillStyle='#435973'
  }
  g.textAlign='center'
  for(let i=0;i<=4;i++){const v=xmin+(xmax-xmin)*i/4;g.fillText(units.fmt(axis===1?'time':'length',v,3),X(v),H-3)}
  for(const k of [4,5]){
   g.strokeStyle=k===4?'#1f63cf':'#db721c';g.lineWidth=1.4;g.beginPath()
   for(const r of rows){g.lineTo(X(r[axis]),Y(r[k]));coords.push([X(r[axis]),Y(r[k]),r[0]])}
   g.stroke();g.fillStyle=g.strokeStyle;g.beginPath();g.arc(X(nearest[axis]),Y(nearest[k]),4,0,Math.PI*2);g.fill()
  }
  $('forceReadout').textContent=nearest[7]+' · 步 '+nearest[0]+'　Fz '+qty('force',nearest[4])+'　−Fx '+qty('force',nearest[5])+'　点击曲线跳转至最近帧'
 }
 $('chart').onclick=e=>{
  if(!coords.length||!resultFrame)return
  const dist=a=>(a[0]-e.offsetX)**2+(a[1]-e.offsetY)**2
  const t=coords.reduce((a,b)=>dist(a)<dist(b)?a:b)[2],steps=resultFrame.steps
  jump(steps.reduce((k,v,j)=>Math.abs(v-t)<Math.abs(steps[k]-t)?j:k,0))
 }
 $('axes').onchange=paint
 $('loadPlot').onclick=async()=>{
  if(!panel.hidden){panel.hidden=true;return}
  if(!resultFrame)return
  const id=resultFrame.id
  try{
   const d=await api('loads',{id})
   if(resultFrame?.id!==id||!panel.isConnected)return
   points=d.points;cached=id;panel.hidden=false
   $('forceGroup').textContent=d.beam?'氩离子合力　':'磨粒合力　'
   $('axes').value=d.indent?'2':'1';$('axes').options[1].disabled=!!d.beam;$('axes').options[2].disabled=d.indent||d.beam;paint()
  }catch(e){warn(e)}
 }
 $('loadCSV').onclick=()=>api('loads',{id:cached,save:true,units:units.spec}).then(r=>{$('forceReadout').textContent='已保存到任务目录 · '+r.filename}).catch(warn)
 panel.paint=paint
}
