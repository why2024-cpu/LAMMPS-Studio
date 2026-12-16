const popup=$('studioDialog')
let linkedId=null,preparedId=null,preferred=null,views={},restoreView=null
function resetWorkspace(){
 linkedId=preparedId=preferred=restoreView=null;views={}
}
function sameModel(a,b){
 return b&&Object.keys(info.defaults).every(k=>k==='lengthUnit'||(a[k]??info.defaults[k])===(b[k]??info.defaults[k]))
}
function pop(title,html){
 popup.innerHTML='<div class="modalTop"><strong></strong><button id="dismiss" aria-label="关闭">×</button></div><div class="modalBody">'+html+'<p id="feedback" role="status"></p></div>'
 popup.querySelector('strong').textContent=title
 $('dismiss').onclick=()=>popup.close()
 if(!popup.open)popup.showModal()
}
function feedback(s){if(popup.open)$('feedback').textContent=s}
async function submitDialog(fn){
 const btns=[...popup.querySelectorAll('button')]
 btns.forEach(b=>b.disabled=true)
 popup.oncancel=e=>e.preventDefault()
 try{await fn()}catch(e){feedback(e.message)}
 finally{btns.forEach(b=>b.disabled=false);popup.oncancel=null}
}
function captureView(){
 if(!resultMode||!resultFrame||!$('module'))return
 const values={}
 for(const el of document.querySelectorAll('#fields input,#fields select,#seconds')){
  if(!el.id||el.id==='history')continue
  if(el.id==='unitPreset')continue
  values[el.id]=el.type==='checkbox'?el.checked:el.dataset.dimension?(unitValue(el)??''):el.value
 }
 const mode=resultFrame.analysisMode||$('module').value,field=resultFrame.analysisField
 const state={values,mode,field,index:resultFrame.index,camera:{angle,elev,zoom,panX,panY,showBox},paints:structuredClone(paints)}
 const data=views[resultFrame.id]??={modes:{}}
 data.modes[mode]=state;data.last=mode;data.units=units.spec
}
function applyView(state){
 for(const [id,v] of Object.entries(state.values||{})){
  const el=$(id)
  if(!el||!el.matches('#fields input,#fields select,#seconds')||['history','field','unitPreset'].includes(id))continue
  if(el.type==='checkbox')el.checked=v===true
  else if(el.tagName==='SELECT'&&![...el.options].some(o=>o.value===v)){
   if(id==='pick'&&v!==''&&Number.isFinite(+v))el.add(new Option(v,v));else continue
  }
  if(el.dataset.dimension)bindValue(el,el.dataset.dimension,v)
  else if(el.type!=='checkbox')el.value=v
 }
 const c=state.camera
 if(c&&[c.angle,c.elev,c.zoom,c.panX,c.panY].every(Number.isFinite)){
  angle=c.angle;elev=c.elev;zoom=c.zoom;panX=c.panX;panY=c.panY;showBox=!!c.showBox
  $('boxView').classList.toggle('on',showBox);$('boxView').setAttribute('aria-pressed',String(showBox))
 }
 display.color=$('color').value;display.size=+$('size').value;display.visible=$('visible').value
 if(state.paints)paints={...safePaints(state.paints),...paints}
 $('classes').dataset.signature=''
}
async function clearOne(id,restore=false){
 await api('clear',{id,confirm:id,restore})
 if(!restore){
  if(id===job.id)job={state:'idle',step:0,log:''}
  if(linkedId===id)linkedId=null
  if(preferred===id)preferred=null
  if(preparedId===id)preparedId=null
  delete views[id]
 }
}
function allowEdit(retry){
 if(!linkedId){preparedId=null;return true}
 if(busy){warn('请先停止当前计算，或等计算结束。');return false}
 const id=linkedId
 pop('修改模型','<p>修改后当前模型与原结果将不再对应。要清除原仿真结果并继续修改吗？</p><code id="editId"></code><p>清除后可在计算页恢复。已保存的独立工程不受影响。</p><button id="editKeep" class="primary">保留历史结果并修改</button><button id="editClear" class="secondary danger">清除结果并修改</button><button id="cancelEdit" class="secondary">取消修改</button>')
 $('editId').textContent=id
 const apply=()=>{linkedId=preferred=preparedId=null;popup.close();retry?.()}
 $('editKeep').onclick=apply
 $('editClear').onclick=()=>submitDialog(async()=>{await clearOne(id);apply()})
 $('cancelEdit').onclick=()=>popup.close()
 return false
}
async function clearPanel(){
 try{
  const [ids,d]=await Promise.all([api('history'),api('projectList')])
  pop('计算结果管理','<p>只清除选中的任务，移入可恢复状态。不会释放磁盘空间。</p><select id="clearChoice"></select><button class="secondary danger" id="clearAsk">清除所选结果</button><h3>已清除</h3><select id="recoverChoice"></select><button class="secondary" id="recover">恢复结果</button><button class="secondary danger" id="purge">彻底删除所选任务输出</button>')
  for(const id of ids)$('clearChoice').add(new Option(id,id))
  if(ids.includes(linkedId))$('clearChoice').value=linkedId
  for(const id of d.cleared)$('recoverChoice').add(new Option(id,id))
  $('clearAsk').disabled=!ids.length;$('recover').disabled=$('purge').disabled=!d.cleared.length
  $('purge').onclick=()=>{
   const id=$('recoverChoice').value
   pop('永久删除输出文件','<p>仅删除该任务的轨迹、初末态、日志及软件导出的图表数据与视频。保留建模参数和输入脚本。此操作无法撤销。</p><code id="purgeId"></code><p>请输入“删除”确认</p><input id="purgeConfirm"><button id="purgeNow" class="secondary danger" disabled>永久删除</button>')
   $('purgeId').textContent=id
   $('purgeConfirm').oninput=()=>$('purgeNow').disabled=$('purgeConfirm').value!==uiText('删除')
   $('purgeNow').onclick=()=>submitDialog(async()=>{await api('clear',{id,confirm:id,purge:'DELETE-'+id});popup.close();warn('已删除所选任务输出。')})
  }
  $('clearAsk').onclick=()=>{
   const id=$('clearChoice').value
   pop('确认清除仿真结果','<p>确认清除下列计算任务及其分析文件？之后可在计算页恢复。</p><code id="removeId"></code><button class="secondary danger" id="clearYes">确认清除</button><button class="secondary" id="clearNo">取消</button>')
   $('removeId').textContent=id;$('clearNo').onclick=()=>popup.close()
   $('clearYes').onclick=()=>submitDialog(async()=>{await clearOne(id);popup.close();render(4);warn('已移出结果列表，可随时恢复。')})
  }
  $('recover').onclick=()=>submitDialog(async()=>{await clearOne($('recoverChoice').value,true);popup.close();warn('已恢复至结果列表。')})
 }catch(e){warn(e)}
}
async function saveWorkspace(){
 try{
  stopPlaying();captureView()
  const ids=await api('history')
  pop('保存工程','<label>工程名称<input id="projectName" maxlength="56" value="划擦研究"></label><p>每次生成独立工程文件夹，包含工程参数、输入文件，以及所选任务已有的轨迹、日志、导出文件与分析设置。</p><label>保存内容<select id="saveChoice"></select></label><p id="saveHint" class="note"></p><button id="writeProject" class="primary">保存工程文件夹</button><button id="saveJson" class="secondary">仅下载当前建模参数 JSON</button>')
  $('projectName').value=currentName||'未命名工程'
  const sel=$('saveChoice')
  sel.add(new Option('当前建模参数与输入文件',''))
  if(preparedId)sel.add(new Option('当前填充或求解输入 · '+preparedId,preparedId))
  for(const id of ids)sel.add(new Option(id,id))
  sel.value=[resultFrame?.id,linkedId,preferred,preparedId].find(id=>id&&(ids.includes(id)||id===preparedId))||''
  sel.onchange=()=>{$('saveHint').textContent=sel.value?'保存所选任务实际使用的模型与文件，当前未运行的修改不并入旧任务。':'保存当前模型，不含历史结果。'}
  sel.onchange()
  $('saveJson').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));a.download='scratch.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
  $('writeProject').onclick=()=>submitDialog(async()=>{
   feedback('正在复制文件，请等待…')
   const id=sel.value
   const d=await api('projectSave',{name:$('projectName').value,id,model:p,analysis:{...(id?views[id]:{}),units:units.spec}})
   enterProject($('projectName').value.trim())
   pop('已保存工程','<p>工程文件夹</p><code id="projectPath"></code><button id="projectFolder" class="primary">打开所在文件夹</button>')
   $('projectPath').textContent=d.folder
   $('projectFolder').onclick=()=>api('projectDir',{name:d.name}).catch(e=>feedback(e.message))
  })
 }catch(e){warn(e)}
}
async function openWorkspace(selected){
 try{
  if(busy)return warn('计算期间请等待当前任务结束')
  const {names}=await api('projectList')
  pop('打开工程','<p>从 projects 选择文件夹。含结果的工程会复制一份到工作区，保留原工程。跨电脑使用时请先将整个文件夹放入新程序的 projects 目录。</p><select id="projects"></select><button id="readProject" class="primary">载入工程</button><button id="readJson" class="secondary">选择参数 JSON 文件</button>')
  for(const n of names)$('projects').add(new Option(n,n))
  if(selected&&names.includes(selected))$('projects').value=selected
  $('readProject').disabled=!names.length
  $('readJson').onclick=()=>{popup.close();$('file').click()}
  $('readProject').onclick=()=>submitDialog(async()=>{
   feedback('正在载入…')
   const d=await api('projectOpen',{name:$('projects').value})
   const model=Object.fromEntries(Object.keys(info.defaults).map(k=>[k,d.model[k]??info.defaults[k]]))
   model.cpu=Math.min(model.cpu,info.cores)
   if(!info.catalog.potentials.some(t=>t.file===model.potential))model.potential='auto'
   await api('validate',model)
   resetEditor(projectCaption($('projects').value));p=model;units=MDUnits.create(d.analysis?.units);mode(false);popup.close()
   if(d.results){
    preferred=linkedId=d.id
    views[d.id]=d.analysis?.modes?d.analysis:{modes:{}}
    units=MDUnits.create(d.analysis?.units)
    restoreView=d.analysis?.modes?.[d.analysis.last]
    render(5)
   }else{
    preparedId=d.id
    render(0);$('fit').click()
    if(d.id?.endsWith('_fill')){cloud=await api('savedAtoms',{id:d.id});render(1);mode(true);paint()}
   }
  })
 }catch(e){warn(e)}
}
