let assistantAnalysis
let auditController,exportController,requestNo=0,playing=false,playTimer,playEpoch=0,debounce,exportEpoch=0
function stopPlaying(){
 playing=false;playEpoch++;clearTimeout(playTimer)
 if($('play'))$('play').textContent='▶ 播放'
}
function leaveResults(){
 assistantAnalysis=null
 auditController?.abort()
 requestNo++;exportController?.abort();exportEpoch++;clearTimeout(debounce);stopPlaying();resultMode=false;resultFrame=null
 display={color:'element',size:1,visible:'all'}
 document.querySelector('.switch').hidden=false
 $('plot')?.remove();$('moduleBar')?.remove();$('transport')?.remove();$('metrics')?.remove()
}
function currentOptions(){
 if($('module').value!=='removal')return researchOptions()
 const val=k=>$(k).value,check=k=>$(k).checked
 return {height:check('heightOn'),ref:val('ref'),min:unitValue($('low'))??0,max:unitValue($('high')),
  element:val('species'),graph:check('graphOn'),category:val('category'),method:val('method'),
  scale:+val('scale'),cutoff:unitValue($('cutoff'))??0,bo:+val('bo'),bridge:check('bridge'),exclude:check('exclude')}
}
async function results(){
 resultMode=true;document.querySelector('.switch').hidden=true
 const token=++requestNo
 $('fields').innerHTML=unitPanel()+'<div class="row"><select id="history" aria-label="计算任务"></select><button id="openResult">目录 ↗</button></div>'+
 '<p id="frameInfo">正在查找轨迹…</p><div id="sourceWarn"></div><p hidden class="notice" id="lossReport"></p>'+
 '<div id="filters"><label class="row">基底元素<select id="species"><option value="all">全部元素</option></select></label>'+
 '<div id="research" hidden></div><div id="removal"><div class="filterGroup"><label class="toggle"><input type="checkbox" id="heightOn">高度筛选</label>'+
 '<div id="heightFields"><label class="row">参考面<select id="ref"><option value="model">原始基底上表面</option><option value="initial">初始最高基底原子</option><option value="zero">绝对 Z 坐标</option></select></label>'+
 '<div class="interval"><input id="low" type="number" aria-label="高度下限" step="any" value="0"><span>＜ ΔZ ≤</span><input id="high" type="number" aria-label="高度上限" step="any" placeholder="不限"><span id="heightUnit">Å</span></div><p id="refInfo"></p></div></div>'+
 '<div class="filterGroup"><label class="toggle"><input type="checkbox" id="graphOn">脱落与磨粒连接</label>'+
 '<div id="graphFields" hidden><label class="row">显示对象<select id="category"><option value="detached">全部脱落原子</option><option value="attached">脱落 · 与磨粒相连</option><option value="loose">脱落 · 未连磨粒</option><option value="bulk">仍与基底相连</option></select></label>'+
 '<label class="row">连通判据<select id="method"><option value="distance">原子间距离</option><option value="bond">ReaxFF 键级</option></select></label>'+
 '<div id="distanceFields"><label class="row">配对阈值倍率<input type="number" step=".05" min=".5" max="2" id="scale" value="1"></label><label class="row">统一距离 / Å<input type="number" step=".05" id="cutoff" min="0" max="10" placeholder="按元素对"></label><p id="distanceHelp"></p></div>'+
 '<div id="bondFields" hidden><label class="row">最小键级<input type="number" min=".3" step=".05" id="bo" value=".30"></label></div>'+
 '<label class="toggle minor"><input type="checkbox" id="bridge">允许经过环境原子连接</label></div></div>'+
 '</div><label class="toggle minor"><input type="checkbox" id="exclude" checked>排除初始孤立基底原子</label>'+
 '<div class="row"><label class="toggle minor"><input type="checkbox" id="solo">仅显示选中项</label><label class="toggle minor" id="highlightGroup">高亮色 <input type="color" id="highlight" value="#e33149"></label></div></div>'+
 publicationPanel()+'<details id="settings"><summary>视图与原子样式</summary><label class="row">着色方式<select id="color"><option value="element">元素</option><option value="layer">初始分层</option><option value="force">力幅值</option></select></label><label class="row">显示区域<select id="visible"><option value="all">全部</option>'+layerNames.map((t,i)=>'<option value="'+i+'">'+t+'</option>').join('')+'</select></label><label class="row">原子大小<input id="size" type="range" min=".2" max="2" step=".05" value="1"></label></details>'+
 '<button class="secondary" id="audit">核验各帧原子 ID</button><p hidden id="auditNote" role="status"></p>'+
 '<button class="secondary" id="csv">导出逐帧统计 CSV</button><button class="secondary" id="atomCSV">导出当前帧基底原子 CSV</button><p id="csvNote"></p>'
 document.querySelector('section .toolbar').insertAdjacentHTML('afterend',pickMode())
 $('module').disabled=true
 $('summary').insertAdjacentHTML('beforebegin','<div id="transport"><div class="row"><button id="prev" title="上一帧">◀</button><button id="play">▶ 播放</button><button id="after" title="下一帧">▶</button><input type="range" min="0" max="0" id="timeline" aria-label="时间轴"><label>回放 <input id="seconds" type="number" min="1" max="600" step="1" value="20"> 秒</label></div><div id="clock"></div></div>')
 $('tree').insertAdjacentHTML('afterend','<div id="metrics"><h4 id="metricTitle">当前帧统计 · 原子</h4><div id="numbers"></div><p id="meaning"></p></div>')
 $('summary').innerHTML=''
 const list=$('history'),range=$('timeline')
 let shownOptions
 connectUnits(()=>{
  if(!list.value)return
  halt()
  // Reuse already evaluated atoms, including those from legacy trajectories.
  if(resultFrame&&list.value===resultFrame.id&&resultFrame.index===+range.value){
   try{
    const opt=currentOptions()
    if(shownOptions===JSON.stringify(opt)&&!(opt.height&&$('low').value===''))return show(resultFrame,opt)
   }catch{ /* loadFrame reports validation errors */ }
  }
  loadFrame(+range.value)
 })
 const ids=await api('history')
 if(token!==requestNo)return
 for(const id of ids){
  const time=new Date(id.slice(0,11)+id.slice(11,19).replaceAll('-',':')+'.'+id.slice(20,23)+'Z')
  list.add(new Option(time.toLocaleString('zh-CN',{hour12:false})+' · '+id.slice(20,23),id))
 }
 if(ids.includes(preferred))list.value=preferred
 else if(ids.length){list.prepend(new Option('选择历史计算任务…','',true,true));list.options[0].disabled=true;list.value=''}

 if(!ids.length){
  list.add(new Option('暂无历史计算任务',''))
  $('filters').hidden=true
  $('frameInfo').textContent='暂无计算结果，请先到计算页运行仿真。'
  document.querySelectorAll('#fields input,#fields button:not(#unitMore),#fields select:not(#unitPreset),#transport input,#transport button').forEach(b=>b.disabled=true)
  return
 }
 function panels(){
  $('heightFields').hidden=!$('heightOn').checked
  $('graphFields').hidden=!$('graphOn').checked
  $('distanceFields').hidden=$('method').value==='bond'
  $('bondFields').hidden=!$('distanceFields').hidden
  $('scale').disabled=+$('cutoff').value>0
 }
 function reset(){
  $('module').value='removal';$('module').disabled=true;$('moduleUnit').textContent=''
  $('research').innerHTML='';$('research').hidden=true;$('removal').hidden=false;$('highlightGroup').hidden=false
  $('heightOn').checked=$('graphOn').checked=$('solo').checked=$('bridge').checked=false
  $('species').length=1;$('method').value='distance';$('ref').value='model'
  $('exclude').checked=true;$('low').value=0;$('high').value=$('cutoff').value='';$('scale').value=1;$('bo').value=.3
  display.visible=$('visible').value='all';display.active=false
  bindUnitFields();panels()
 }
 function show(d,opt){
  shownOptions=JSON.stringify(opt)
  resultFrame=d;d.analysisMode=opt.mode||'removal';d.analysisField=opt.field
  preferred=d.id
  if(!linkedId&&sameModel(p,d.model))linkedId=d.id
  const scientific=!!opt.mode, s=d.stats,active=d.hasLayer&&(scientific||opt.height||opt.graph||opt.element!=='all')
  display.scientific=scientific;display.vectors=opt.vectors;display.gain=opt.gain||1
  $('module').disabled=!d.hasLayer
  display.active=active;display.highlight=$('highlight').value;display.solo=$('solo').checked
  range.max=d.frames-1;range.value=d.index
  $('frameInfo').textContent='第 '+(d.index+1)+' / '+d.frames+' 帧　·　步 '+d.step+(d.final?'　末态':'')+(d.complete?'':'　·　未完成')
  $('lossReport').hidden=!d.loss
  $('lossReport').textContent=d.lossDetail?d.loss.replace(d.lossDetail.original,qty('length',d.lossDetail.distance,6)):d.loss||''
  $('sourceWarn').textContent=!d.hasLayer?'该旧轨迹没有初始分层标记，仅能查看原子。':!d.hasBonds?'该帧无键级，仅支持距离连通。':'已匹配同一步的 ReaxFF 键级。'
  if(scientific)$('sourceWarn').textContent=s.framesource==='reconstructed'?'历史帧 · 已从坐标重算':!d.full?'旧轨迹 · 不含速度与动能':''
  $('filters').hidden=!d.hasLayer;$('csv').disabled=$('atomCSV').disabled=!d.hasLayer
  if($('species').length===1)for(const e of s.elements)$('species').add(new Option(e,e))
  $('method').options[1].disabled=!d.hasBonds
  if(!d.hasLayer)display.visible=$('visible').value='all'
  $('visible').disabled=!d.hasLayer||active
  $('color').options[1].disabled=!d.hasLayer;$('color').options[2].disabled=!d.hasForce
  if($('color').selectedOptions[0].disabled)display.color=$('color').value='element'
  $('refInfo').textContent=d.model.base==='wedge'&&opt.ref==='model'?'ΔZ 相对于当前 X 处的原始局部表面。':'ΔZ = 当前 Z − '+qty('length',s.reference??d.model.H)+'。上方原子也可能是堆积。'
  const num=(t,v)=>'<div><span>'+t+'</span><b>'+v.toLocaleString()+'</b></div>'
  $('numbers').innerHTML=d.hasLayer?num('基底总数',s.substrate)+num('磨粒总数',s.grain)+(opt.height?num('高度范围内',s.above):'')+(opt.graph?num('脱落合计',s.detached)+num('与磨粒相连',s.attached)+num('未连磨粒',s.loose):'')+(active?num('选中',s.selected):''):''
  $('meaning').textContent=d.hasLayer?((opt.exclude?'已排除 '+s.isolated+' 个初始孤立原子。':'')+(opt.graph?'按固定层连通性识别脱落，按碎片整体判断与磨粒的连接。':'')+(opt.graph&&opt.height?'统计为两个条件的交集。':'')):''
  $('metricTitle').textContent='当前帧统计 · 原子'
  if(opt.height){
   const l=unitName('length')
   $('numbers').innerHTML+=num('高度下限',qty('length',opt.min))+(opt.max==null?'':num('高度上限',qty('length',opt.max)))
   $('moduleUnit').textContent='高度 · '+l
  }else if(opt.graph&&opt.method==='distance'&&opt.cutoff){
   $('numbers').innerHTML+=num('统一距离',qty('length',opt.cutoff))
   $('moduleUnit').textContent='距离 · '+unitName('length')
  }else $('moduleUnit').textContent=''
  const ps=t=>units.fmt('time',t*d.model.dt/1000,7)
  $('clock').textContent='模拟时间　'+ps(d.step)+' / '+ps(d.steps.at(-1))+' '+units.label('time')
  const pairs=[['模拟时间',ps(d.step)+' '+units.label('time')],['原子总数',d.count],['基底原子',d.hasLayer?s.substrate:'—'],[active?'筛选命中':'磨粒原子',active?s.selected:d.hasLayer?s.grain:'—']]
  $('summary').innerHTML=pairs.map(([t,v])=>'<div><small>'+t+'</small><b>'+v.toLocaleString()+'</b></div>').join('')
  updatePaint()
  if(scientific)researchStats(d,opt)
  $('plot')?.paint()
  warn('');draw()
 }
 async function loadFrame(index){
  const ticket=++requestNo
  try{
   const opt=currentOptions()
   if(opt.height&&$('low').value==='')throw Error('请填写高度下限')
   const d=await api('frame',{id:list.value,index,opt})
   if(ticket!==requestNo)return false
   show(d,opt);return true
  }catch(e){
   if(ticket===requestNo){warn(e);stopPlaying();$('moduleUnit').textContent='';$('numbers').innerHTML='';$('summary').innerHTML='';$('meaning').textContent='';resultFrame=null;draw()}
   return false
  }
 }
 let sourceModel,sourceFrames
 function setModule(field,state){
  halt()
  if(resultFrame){sourceModel=resultFrame.model;sourceFrames=resultFrame.frames}
  const mode=$('module').value,advanced=mode!=='removal'
  $('removal').hidden=advanced;$('research').hidden=!advanced
  $('highlightGroup').hidden=advanced
  $('moduleUnit').textContent='';$('sourceWarn').textContent=''
  $('research').innerHTML=advanced?researchFields(mode,field||(mode==='thermal'&&sourceModel.output!=='full'?'pe':Object.keys(modules[mode][1])[0]),sourceModel,sourceFrames):''
  if(advanced){
   if(mode==='thermal'&&resultFrame&&!resultFrame.full)for(const entry of $('field').options)if(entry.value!=='pe')entry.disabled=true
   $('research').oninput=e=>{
    if(e.target.id==='field'){setModule(e.target.value);return}
    halt();debounce=setTimeout(()=>loadFrame(+range.value),e.target.type==='number'?200:0)
   }
  }
  $('csvNote').textContent='';$('fields').scrollTop=0
  bindUnitFields()
  if(state){
   if(state.command)for(const k of Object.keys(state.values)){
    const el=$(k)
    if(!el||!el.closest('#fields')||advanced&&el.closest('#removal'))throw Error('此分析项不支持 / Unsupported filter · '+k)
   }
   applyView(state);panels()
  }
  unitLabels()
  return loadFrame(state?Math.min(state.index,sourceFrames-1):+range.value)
 }
 assistantAnalysis=async c=>{
  if(!resultFrame||!resultFrame.hasLayer)throw Error('请选中带分层的轨迹 / Select a layered trajectory')
  halt()
  const frame=c.frame===-1?resultFrame.frames:c.frame??resultFrame.index+1
  if(frame>resultFrame.frames||(c.filters?.reference||1)>resultFrame.frames)throw Error('帧号超出范围 / Frame out of range')
  const index=frame-1
  if(c.action==='analyze'){
   const f=c.filters||{}
   if(f.species&&![...$('species').options].some(o=>o.value===f.species))throw Error('基底没有此元素 / Element absent')
   if(f.method==='bond'&&!resultFrame.hasBonds&&index===resultFrame.index)throw Error('无键级 / No bond orders')
   const values={species:'all',exclude:true,...(c.mode==='removal'?{heightOn:false,graphOn:false,low:0,high:'',ref:'model',category:'detached',method:'distance',bo:.3,cutoff:'',bridge:false,scale:1}:{}),...f}
   captureView()
   $('module').value=c.mode
   if(!await setModule(c.field,{command:true,index,values}))throw Error($('msg').textContent||'Frame unavailable')
  }else if(index!==resultFrame.index&&!await loadFrame(index))throw Error($('msg').textContent||'Frame unavailable')
  const style=c.style||{}
  if(style.units){$('unitPreset').value=style.units;$('unitPreset').onchange()}
  for(const [k,v] of Object.entries(style)){
   if(k==='units')continue
   const el=$(k)
   if(el.type==='checkbox')el.checked=v
   else el.value=v
   el.oninput()
  }
  captureView()
  return {frame:resultFrame.index+1,selected:resultFrame.stats.selected,atoms:resultFrame.count}
 }
 $('module').onchange=()=>{
  captureView()
  const state=views[list.value]?.modes?.[$('module').value]
  setModule(state?.field,state)
 }
 $('exportView').onclick=()=>exportPanel(halt,loadFrame)
 function halt(){clearTimeout(debounce);stopPlaying();requestNo++}
 loadChart(index=>{halt();loadFrame(index)})
 const audit=$('audit'),note=$('auditNote')
 audit.onclick=async()=>{
  if(auditController&&!auditController.signal.aborted){auditController.abort();return}
  const controller=auditController=new AbortController()
  note.hidden=false;note.className='note'
  note.textContent='正在核对每帧的全部原子，不受当前筛选影响。'
  audit.textContent='取消核验'
  try{
   const response=await fetch('/audit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:list.value}),signal:controller.signal})
   const d=await response.json()
   if(controller.signal.aborted)return
   if(!response.ok)throw Error(d.error)
   note.className=d.complete?'note':'notice'
   note.textContent=(d.complete?'已完成。':d.loss||'任务未完成。')+'已保存的 '+d.checked+' 个完整帧（至第 '+d.last+' 步）均与第 '+d.reference+' 步的 '+d.count+' 个原子 ID 一致。'
  }catch(e){
   if(controller!==auditController)return
   note.className='notice';note.textContent=controller.signal.aborted?'已取消核验。':e.message
  }finally{
   if(controller===auditController){audit.textContent='核验各帧原子 ID';auditController=null}
  }
 }
 list.onchange=async()=>{if(!resultFrame)for(const el of document.querySelectorAll('#fields button,#fields input,#transport input,#transport button'))el.disabled=false;captureView();paints={};$('classes').dataset.signature='';auditController?.abort();auditController=null;note.hidden=true;audit.textContent='核验各帧原子 ID';$('lossReport').hidden=true;$('plot').hidden=true;halt();exportController?.abort();exportEpoch++;$('csv').dataset.exporting='';$('csv').textContent='导出逐帧统计 CSV';$('csvNote').textContent='';reset();resultFrame=null;draw();await restoreTask()}
 $('openResult').onclick=()=>api('directory',{id:list.value}).catch(warn)
 range.oninput=()=>{halt();debounce=setTimeout(()=>loadFrame(+range.value),45)}
 $('prev').onclick=()=>{halt();loadFrame(Math.max(0,+range.value-1))}
 $('after').onclick=()=>{halt();loadFrame(Math.min(+range.max,+range.value+1))}
 $('play').onclick=async()=>{
  if(playing){halt();return}
  const duration=+$('seconds').value*1000
  if(!Number.isFinite(duration)||duration<1000||duration>600000){warn('回放时长可设为 1 至 600 秒');return}
  halt();const epoch=playEpoch;playing=true;$('play').textContent='暂停'
  if(!resultFrame||range.value===range.max){if(!await loadFrame(0)||epoch!==playEpoch)return}
  const {steps,index}=resultFrame,start=performance.now(),total=steps.at(-1)-steps[0]
  if(!total){stopPlaying();return}
  async function advance(){
   if(epoch!==playEpoch)return
   const elapsed=performance.now()-start
   let next=+range.value+1
   if(next>=steps.length){stopPlaying();return}
   const when=i=>(steps[i]-steps[index])*duration/total
   while(next+1<steps.length&&when(next+1)<=elapsed)next++
   if(when(next)>elapsed+1){playTimer=setTimeout(advance,when(next)-elapsed);return}
   if(await loadFrame(next))advance()
  }
  advance()
 }
 $('seconds').oninput=halt
 for(const k of ['color','visible','size','highlight','solo'])$(k).oninput=()=>{
  if(k==='highlight'){getPaint().hit=$(k).value;$('hit').value=$(k).value}
  display[k]=k==='size'?+$(k).value:k==='solo'?$(k).checked:$(k).value;draw()
 }
 for(const el of $('filters').querySelectorAll('input,select')){
  if(['solo','highlight'].includes(el.id))continue
  el.oninput=()=>{halt();panels();debounce=setTimeout(()=>loadFrame(+range.value),el.type==='number'?200:0)}
 }
 $('atomCSV').onclick=async()=>{
  if(!resultFrame)return
  halt()
  try{
   const d=await api('atomCSV',{id:resultFrame.id,index:resultFrame.index,units:units.spec,opt:currentOptions()})
   if($('csvNote'))$('csvNote').textContent='已保存到任务目录 · '+d.filename
  }catch(e){warn(e)}
 }
 $('csv').onclick=async()=>{
  if(exportController&&$('csv').dataset.exporting==='yes'){exportController?.abort();return}
  if(!resultFrame)return
  halt();exportController=new AbortController()
  const epoch=++exportEpoch
  try{
   $('csv').dataset.exporting='yes';$('csv').textContent='取消导出';$('csvNote').textContent='正在统计全部完整帧…'
   const r=await fetch('/csv',{method:'POST',headers:{'Content-Type':'application/json'},signal:exportController.signal,body:JSON.stringify({id:list.value,units:units.spec,opt:currentOptions()})})
   const d=await r.json()
   if(epoch!==exportEpoch)return
   if(!r.ok)throw Error(d.error)
   $('csvNote').textContent='已保存 '+d.frames+' 帧到任务目录 · '+d.filename
  }catch(e){if(epoch===exportEpoch)$('csvNote').textContent=e.name==='AbortError'?'已取消导出':e.message}
  finally{if(epoch===exportEpoch){$('csv').dataset.exporting='';$('csv').textContent='导出逐帧统计 CSV'}}
 }
 async function restoreTask(){
 const state=restoreView||views[list.value]?.modes?.[views[list.value]?.last];restoreView=null
 if(await loadFrame()&&state&&Object.hasOwn(modules,state.mode)){
  $('module').value=state.mode
  await setModule(state.field,state)
 }
 }
 reset();paints={}
 if(list.value)await restoreTask()
 else{
  $('frameInfo').textContent='当前工程未关联结果，可手动选择历史计算任务。'
  $('filters').hidden=true
  for(const el of document.querySelectorAll('#fields button:not(#unitMore),#fields input,#transport input,#transport button'))el.disabled=true
 }
}
