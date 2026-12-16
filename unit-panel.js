let units=MDUnits.create('md')
const boundValues=new WeakMap()
const qty=(kind,n,digits)=>units.text(kind,n,digits)
const unitName=kind=>units.label(kind)==='1'?'无量纲':units.label(kind)
function unitValue(el){
 if(el.value==='')return null
 const info=boundValues.get(el)
 if(!info)return +el.value
 if(info.shown!==el.value){
  info.base=units.back(info.kind,+el.value)
  info.shown=el.value
 }
 return info.base
}
function bindValue(el,kind,base){
 if(!el)return
 const prev=boundValues.get(el)
 const a=prev||{min:el.getAttribute('min'),max:el.getAttribute('max')}
 a.kind=kind
 a.base=base==null||base===''?null:+base
 el.value=a.base==null?'':String(+units.out(kind,a.base).toPrecision(14))
 a.shown=el.value
 for(const k of ['min','max'])if(a[k]!=null&&a[k]!=='')el[k]=String(+units.out(kind,+a[k]).toPrecision(14))
 el.step='any'
 el.dataset.dimension=kind
 boundValues.set(el,a)
}
function bindUnitFields(){
 const field=$('field')?.value
 const main=MDUnits.dimension($('module').value,field)
 const types={low:'length',high:'length',cutoff:'length',radius:'length',motion:'length',rise:'length',band:'length',skip:'length',margin:'length',bin:'length',volume:'volume',width:'length',center:'length',from:main,to:main,lockMin:main,lockMax:main,damageLimit:main,rmsd:'ratio'}
 for(const [id,kind] of Object.entries(types)){
  const el=$(id)
  if(!el||!el.closest('#fields')||boundValues.has(el))continue
  bindValue(el,kind,el.value)
  if(['low','high','from','to'].includes(id))continue
  const row=el.closest('label')
  const title=row.firstChild
  const span=document.createElement('span')
  span.dataset.unitField=id
  span.dataset.name=title.textContent.split(' / ')[0]
  title.replaceWith(span)
 }
 unitLabels()
}
function unitLabels(){
 const main=MDUnits.dimension($('module')?.value,$('field')?.value)
 for(const el of document.querySelectorAll('[data-unit-field]')){
  const kind=$(el.dataset.unitField).dataset.dimension
  el.textContent=el.dataset.name+' / '+unitName(kind)
 }
 if($('rangeTitle'))$('rangeTitle').textContent='范围 / '+unitName(main)
 if($('heightUnit'))$('heightUnit').textContent=units.label('length')
 if($('distanceHelp'))$('distanceHelp').textContent='试算阈值 '+[['Si–Si',2.85],['Si–C',2.2],['Si–O',2.05],['C–C',1.9]].map(([t,n])=>t+' '+units.fmt('length',n)).join('、')+' '+units.label('length')+'。统一距离优先，近邻不代表化学键。'
 if($('field')){
  const mode=$('module').value
  for(const o of $('field').options){
   const u=unitName(MDUnits.dimension(mode,o.value))
   o.textContent=modules[mode][1][o.value]+(u?' · '+u:'')
  }
 }
 if($('unitPreset')){
  $('unitPreset').value=units.preset
  $('unitHint').textContent=['length','time','stress','temperature','energy','force'].map(units.label).join('  ·  ')
 }
 $('footerUnits').textContent=resultMode?'结果单位　'+['length','time','stress','temperature','energy','force'].map(units.label).join(' / '):'Å　/　fs　/　m·s⁻¹'
}
function unitPanel(){
 return '<div id="unitPanel"><div class="row"><label for="unitPreset">显示单位</label><select id="unitPreset">'+Object.entries(MDUnits.presets).map(([k,v])=>'<option value="'+k+'">'+v[0]+'</option>').join('')+'<option value="custom">自定义</option></select><button id="unitMore" title="自定义各物理量单位">设置</button></div><small id="unitHint"></small></div>'
}
function connectUnits(refresh){
 function change(spec){
  const controls=[...document.querySelectorAll('#fields input[data-dimension]')]
  if(controls.some(el=>el.validity.badInput)){
   unitLabels();warn('请先补全数值，再切换单位。');return false
  }
  const before=controls.map(unitValue)
  units=MDUnits.create(spec)
  controls.forEach((el,i)=>bindValue(el,el.dataset.dimension,before[i]))
  unitLabels()
  refresh()
  return true
 }
 function customize(){
  unitLabels()
  const items=MDUnits.keys.map((k,i)=>'<label class="row">'+MDUnits.names[i]+'<select id="u_'+k+'">'+Object.keys(MDUnits.scales[k]).map(u=>'<option value="'+u+'">'+(u==='1'?'1 · 无量纲':u)+'</option>').join('')+'</select></label>').join('')
  pop('结果显示单位','<p>切换时同步换算筛选范围、色标和导出数据。长度单位也用于面积和体积。</p>'+items+'<button id="applyUnits" class="primary">应用单位</button>')
  for(const k of MDUnits.keys)$('u_'+k).value=units.spec[k]
  $('applyUnits').onclick=()=>{if(change(Object.fromEntries(MDUnits.keys.map(k=>[k,$('u_'+k).value]))))popup.close()}
 }
 $('unitMore').onclick=customize
 $('unitPreset').onchange=()=>{if($('unitPreset').value==='custom')customize();else change($('unitPreset').value)}
 unitLabels()
}
