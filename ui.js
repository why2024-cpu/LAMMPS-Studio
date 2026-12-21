const steps=['几何建模','材料与填充','定位与划擦','求解设置','计算','结果分析']
let mats={}
function catalogOptions(){
 mats=Object.fromEntries(Object.entries(info.catalog.solids).map(([k,d])=>[k,d.label]))
 return Object.fromEntries([['auto','自动匹配'],...info.catalog.potentials.map(d=>[d.file,d.file])])
}
function domainText(){
 try{
  const d=domainFor(p),fmt=v=>+v.toFixed(3)
  return (d.mode==='expand'?'最小计算域':'固定计算域')+'　'+d.lengths.map(fmt).join(' × ')+' Å\n'+d.bounds.map(([lo,hi],i)=>'XYZ'[i]+'　'+fmt(lo)+' 至 '+fmt(hi)+' Å').join('\n')+'\n'+(d.mode==='expand'?'非周期边界随飞散原子外扩，保留原子丢失检查。':'非周期固定边界，原子越界时可能报错终止。')
 }catch(e){return e.message}
}
function geometryPanel(){
 const rounded=p.shape==='rounded'
 return unitsPanel()+(p.argon>0?group('氩离子束')+'<p>当前已暂停磨粒，可在材料与填充中将氩离子数设为 0 恢复。</p>':group('划擦磨粒')+field('shape','几何形状',{sphere:'球体',rounded:'单圆角四边形',cone:'圆锥体',frustum:'圆台',cylinder:'圆柱体',block:'方柱体'})+
 (p.shape==='frustum'?field('topRadius','上底半径')+field('bottomRadius','下底半径')+field('h','圆台高度')+'<p class="note">下底朝向基底，两个半径相等时为圆柱。</p>':rounded?field('included','刃口夹角','°')+field('nose','圆角半径')+field('h','总高 Z')+field('span','拉伸宽 Y')+'<p id="angleInfo" class="note"></p>':field('R',p.shape==='block'?'半边长':'半径')+(p.shape==='sphere'?'':field('h','高度'))))+
 group('基底尺寸')+field('base','几何形状',{block:'长方体',wedge:'直角梯形体',cylinder:'圆柱体'})+field('L',p.base==='wedge'?'下底 X':'长度 X')+(p.base==='wedge'?field('topL','上底 X')+field('bevel','斜面位置',{right:'右侧 · +X',left:'左侧 · −X'})+'<p id="incline"></p>':'')+field('W','宽度 Y')+field('H','总厚度 Z')+countPanel()+
 '<details open><summary>基底分层　·　从底面向上</summary>'+field('fixed','固定层')+field('bath','恒温层')+field('newton','牛顿层')+'<p>修改总厚度时调整牛顿层。修改任一层时重新计算总厚度。</p></details>'+
 '<details open id="domainPanel"><summary>计算域与边界</summary>'+field('boundaryMode','边界方式',{expand:'自动外扩（推荐）',fixed:'固定范围'})+
 field('padX','X 单侧余量')+field('padY','Y 单侧余量')+field('padZ','Z 单侧余量')+
 '<p id="boxSummary" class="note"></p><button type="button" id="toggleBounds" class="secondary">切换计算域视图</button></details>'
}
let info,page=0,job={},timer,revision=0,activeRevision,plan,busy=false
async function api(route,body={}){
 const headers={'Content-Type':'application/json'}
 if(info&&['fill','run'].includes(route))headers['X-Studio-Solver']=info.mode+':'+info.sha256
 const r=await fetch('/'+route,{method:'POST',headers,body:JSON.stringify(body)})
 const data=await r.json();if(!r.ok)throw Error(data.error);return data
}
function warn(e){if(!p&&document.body.classList.contains('starting'))startMessage(e);else $('msg').textContent=e.message||e}
function group(t){return '<h3>'+t+'</h3>'}
function field(k,label,unit='Å'){
 const choice=typeof unit==='object',scale=lengthFactor(k)
 if(unit==='Å'&&p.lengthUnit==='planes'&&['L','topL','W','H','fixed','bath','newton','R','topRadius','bottomRadius','h','span','nose'].includes(k))unit='层'
 return '<label class="row">'+label+(choice?'<select id="'+k+'">'+Object.entries(unit).map(([v,t])=>'<option value="'+v+'" '+(p[k]===v?'selected':'')+'>'+t+'</option>').join('')+'</select>':'<div class="num"><input type="number" '+(k==='vz'?'':'min="0"')+' step="any" id="'+k+'" value="'+(scale===1?p[k]:shown(k))+'"><small>'+unit+'</small></div>')+'</label>'
}
function mode(atoms){
 showAtoms=atoms;$('atom').classList.toggle('on',atoms);$('solid').classList.toggle('on',!atoms);draw()
}
function render(n){
 captureView();leaveResults()
 page=n
 $('footerUnits').textContent='Å　/　fs　/　m·s⁻¹'
 document.querySelector('main').classList.toggle('analysis',n===5)
 document.querySelector('main').classList.toggle('geometry',n===0)
 document.querySelector('main').classList.toggle('compute',n===4)
 const potentials=catalogOptions()
 document.querySelector('nav').innerHTML=steps.map((t,i)=>'<button class="'+(i===n?'on':'')+'"><span>'+(i+1)+'</span>'+t+'</button>').join('')
 document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>render(i))
 $('title').textContent=steps[n]
 let html=''
 if(n===0)html=geometryPanel()
 if(n===1)html=materialFinder()+group('晶格填充')+(p.argon>0?'':field('tip','磨粒',mats))+field('sub','基底',mats)+field('orient','基底晶向',orientLabels())+'<p id="axes" class="note"></p>'+ '<div id="inventory"></div><details id="phasePanel"><summary>基底晶格原点 · 晶胞分数</summary>'+field('originX','沿 X 平移','a')+field('originY','沿 Y 平移','a')+field('originZ','沿 Z 平移','a')+'<p>各轴范围 0 ≤ 值 &lt; 1。调整原点会改变边界截断与原子数。对默认硅基底可试 X = 0.25，重新填充核对。保持 0 可复现原晶格。</p></details>'+group('离子束抛光')+field('argon','氩离子 Ar⁺','个')+'<p class="note">设为正整数启用法向单脉冲，替代磨粒。设为 0 恢复机械加工。</p>'+(p.argon>0?field('ionEnergy','单离子能量','eV')+field('ionSteps','轰击步数','步')+'<p>基底使用 Tersoff，Ar 碰撞使用 ZBL 短程排斥。电荷标记 +1，不模拟电荷交换或电子阻止。仅供试算。</p>':'')+group('环境分子')+field('water','水 H₂O','个')+field('oxygen','氧气 O₂','个')+field('peroxide','过氧化氢 H₂O₂','个')+'<p>分子随机插入基底上方。含分子时要求覆盖全部元素的 ReaxFF，步长上限 0.25 fs。需自行验证反应适用性。</p>'+group('内置势函数')+'<input type="search" placeholder="搜索材料、化学式或势文件" id="potentialQuery"><p id="potSummary"></p>'+field('potential','参数文件',potentials)+'<details><summary>检索列表与适用说明</summary><div id="potentialList"></div></details>'+'<p id="match" class="note"></p><button class="secondary" id="library">打开材料目录 ↗</button><button class="secondary" id="reload">重新载入材料库</button>' +'<button class="secondary" id="fill">生成并查看原子</button>'
 if(n===2)html=p.argon>0?group('氩离子束 · −Z')+field('x','束心 X')+field('y','束心 Y')+field('gap','入射间隙')+(p.argon>1?field('beamRadius','束斑半径'):'')+'<p>单离子从束心出发，多离子在束斑内随机布置。预弛豫结束后同步沿 −Z 入射。</p>':field('operation','工况',{scratch:'划擦',indent:'压痕 · 保深卸载'})+group('磨粒初始位置')+field('x','中心 X')+field('y','中心 Y')+field('gap','底端间隙')+group('垂直下压　−Z')+field('depth','压入深度')+field('down','下压速度','m/s')+(p.operation==='indent'?group('保深与垂直卸载')+field('hold','保深步数','步')+field('unload','卸载速度','m/s'):group('划擦轨迹　X / Z')+field('distance','X 划擦距离')+field('speed','X 速度','m/s')+field('vz','Z 速度','m/s')+'<p>正值抬升，负值下切，0 为水平划擦。</p>')+'<p class="note" id="path"></p>'
 if(n===3)html=group('CPU 并行计算')+field('cpu','MPI 进程','个')+'<p id="rankHint">'+rankSummary()+'</p>'+(info.mode==='bundled'&&!info.mpi?'<p class="note">多进程需要 Microsoft MPI。安装运行库后从托盘退出并重新启动。 <a href="https://learn.microsoft.com/message-passing-interface/microsoft-mpi" target="_blank" rel="noopener noreferrer">Microsoft MPI ↗</a></p>':'')+group('积分与输出')+field('temp','目标温度','K')+field('dt','时间步长','fs')+field('relax','预弛豫','步')+field('every','轨迹间隔','步')+field('output','轨迹内容',{full:'完整分析',light:'精简坐标与力'})+'<p>完整模式输出速度、动能、势能、维里应力及 PTM 晶体结构，文件更大。反应体系同时输出键级。</p>'+'<p class="note" id="estimate"></p><p>固定层静止，恒温层 NVT，牛顿层和环境分子 NVE。磨粒按指定位移刚性运动，三向非周期。当前为试算模板。</p><button class="secondary" id="export">仅导出求解文件</button>'
 if(n===4)html=group('求解计划')+'<p class="note" id="estimate"></p><p id="domainCheck"></p>'+group('运行监控')+'<p id="progress"></p><progress id="bar" max="1"></progress><p id="elapsed"></p><p id="initialWarning"></p><p id="diagnosis"></p><pre id="log"></pre><button id="lastFiles" class="secondary">打开任务目录 ↗</button><button class="secondary" id="toResults">查看结果分析 →</button><button id="clearResult" class="secondary danger">清除 / 恢复计算结果</button>'
 $('fields').innerHTML=html
 $('fields').querySelectorAll('select:not(.searchInput),input:not(#targetN):not(#potentialQuery):not(.searchInput)').forEach(node=>node.oninput=()=>{
  const k=node.id,val=node.tagName==='SELECT'?node.value:node.valueAsNumber*lengthFactor(k)
  if(typeof val==='number'&&(!Number.isFinite(val)||k!=='vz'&&val<0)){node.setCustomValidity(uiText('请输入非负数'));node.reportValidity();$('next').disabled=true;warn('请补全参数');return}
  node.setCustomValidity('');if(p[k]===val)return
  if(k!=='lengthUnit'&&!allowEdit(()=>{node.value=node.tagName==='SELECT'?val:val/lengthFactor(k);node.dispatchEvent(new Event('input'))})){node.value=node.tagName==='SELECT'?p[k]:shown(k);return}
  const wasBeam=p.argon>0
  p[k]=val
  if(k==='argon'&&val>0){p.dt=Math.min(p.dt,.1);p.gap=Math.max(p.gap,4)}
  if(k==='lengthUnit'){render(0);return}
  if(k==='base'&&val==='wedge'&&p.topL>=p.L)p.topL=+(p.L*.8).toFixed(6)
  if(['sub','tip','argon','water','oxygen','peroxide'].includes(k))p.potential='auto'
  if(['water','oxygen','peroxide'].includes(k)&&val>0)p.dt=Math.min(p.dt,.25)
  if(['fixed','bath','newton'].includes(k)){
   p.H=+(p.fixed+p.bath+p.newton).toFixed(6);$('H').value=shown('H')
  }
  if(k==='H'){
   p.newton=+(val-p.fixed-p.bath).toFixed(6);$('newton').value=shown('newton')
  }
  if(k==='potential'&&info.catalog.potentials.find(d=>d.file===val)?.style==='reaxff')p.dt=Math.min(p.dt,.25)
  revision++;cloud=null;mode(false)
  if(wasBeam!==(p.argon>0)){render(n);$('argon').focus()}else if(['shape','base','operation','lengthUnit'].includes(k))render(n);else update()
 })
 modelTools()
 if($('toggleBounds'))$('toggleBounds').onclick=()=>$('boxView').click()
 if($('fill'))$('fill').onclick=()=>launch('fill')
 if($('export'))$('export').onclick=()=>launch('export')
 if($('clearResult'))$('clearResult').onclick=clearPanel
 if($('toResults'))$('toResults').onclick=()=>render(5)
 if($('lastFiles'))$('lastFiles').onclick=()=>api('open')
 if($('library'))$('library').onclick=()=>api('catalog').catch(warn)
 if($('reload'))$('reload').onclick=async()=>{
  try{
   const d=await api('info')
   if(![p.tip,p.sub].every(k=>Object.hasOwn(d.catalog.solids,k)))throw Error('当前工程所用的材料已从目录中删除')
   info=d;if(!d.catalog.potentials.some(t=>t.file===p.potential))p.potential='auto'
   cloud=null;mode(false);render(1)
  }catch(e){warn(e)}
 }
 $('next').onclick=()=>{if(document.querySelector('#fields :invalid')&&page<4){warn('请检查参数');return}
 if(n<4)render(n+1);else if(n===5)render(4);else if(busy)api('stop').then(track).catch(warn);else launch('run')}
 $('fields').scrollTop=0
 let ready
 if(n===5){revision++;warn('');ready=results().catch(warn);draw()}else ready=update()
 paint()
 return ready
}
async function update(){
 const id=++revision
 $('tree').innerHTML='<button><b style="color:#2162cd">●</b> 磨粒 <small>'+p.tip+'</small></button><button><b style="color:#378995">◆</b> 基底 <small>'+p.sub+'</small></button>'
 if(p.argon>0)$('tree').firstElementChild.textContent='● 氩离子束 · Ar⁺ × '+p.argon
 $('tree').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{if(!i&&p.argon>0){render(1);$('argon').focus();return}render(0);$(i?'base':'shape').focus()})
 $('summary').innerHTML=(p.argon>0?[['氩离子 Ar⁺',p.argon],['单离子能量',p.ionEnergy+' eV'],['轰击步数',p.ionSteps],['目标温度',p.temp+' K']]:[['压入深度',p.depth+' Å'],p.operation==='indent'?['卸载速度',p.unload+' m/s']:['划擦速度',p.speed+' m/s'],p.operation==='indent'?['保深步数',p.hold]:['划擦距离',p.distance+' Å'],['目标温度',p.temp+' K']]).map(([t,v])=>'<div><small>'+t+'</small><b>'+v+'</b></div>').join('')
 if($('boxSummary'))$('boxSummary').textContent=domainText()
 if($('domainCheck'))$('domainCheck').textContent=domainText().split('\n')[0]+' · '+(p.boundaryMode==='expand'?'自动外扩':'固定范围，越界可能丢失原子')+(cloud?.stats?.isolated?' · 初始孤立原子 '+cloud.stats.isolated+' 个':'')
 refreshCatalog()
 if($('path'))$('path').textContent=pathNote()
 if($('angleInfo')){
  let g=profile(p)
  $('angleInfo').textContent=g.valid?'对称截面 · 名义前角 −'+p.included/2+'°，X 向全宽 '+(2*g.half).toFixed(2)+' Å。圆弧处局部前角随接触位置变化。':'请检查夹角、圆角半径和宽度'
 }
 warn('');plan=null;draw();paint()
 try{
  let d=await api('script',p);if(id!==revision)return
  plan=d
  if($('match'))$('match').textContent=d.name+(d.available?' · 已找到':' · 文件缺失')+'。'+(info.catalog.potentials.find(t=>t.file===d.name)?.note||'')
  if($('estimate'))$('estimate').textContent=d.name+'　共 '+d.total.toLocaleString()+' 步，预计模拟时长 '+ +(d.total*p.dt/1000).toFixed(5)+' ps。'
  if(!d.available)warn('未找到势函数文件')
 }catch(e){if(id!==revision)return;warn(e);if($('match'))$('match').textContent=e.message;if($('estimate'))$('estimate').textContent='参数待修正'}
 paint()
}
const states={idle:'就绪',running:'计算中',done:'已完成',error:'计算失败',stopped:'已停止',exported:'已导出'}
function rankSummary(){return info.mpi?'MS-MPI · '+info.cores+' 个可用进程 · 1 thread / rank':'单进程 · 1 thread'}
function paint(){
 if($('rankHint')){$('rankHint').textContent=rankSummary()+ (info.mpiError?' · '+info.mpiError:'');$('cpu').max=info.cores;$('cpu').min=1;$('cpu').step=1}
 $('state').textContent='●　'+(states[job.state]||'就绪')
 $('status').textContent=busy?(job.mode==='fill'?'正在填充原子':job.stage+' · '+job.step+' / '+job.total+' 步'):cloud?'已生成 '+cloud.count.toLocaleString()+' 个原子':''
 $('next').textContent=page<4?'下一步　'+steps[page+1]+'　→':page===5?'返回计算':busy?'停止计算':'▶　开始计算'
 $('next').classList.toggle('stop',page===4&&busy)
 $('next').disabled=page===4&&(busy?!!(job.stopping||job.diagnosing):!plan?.available||!info.ready)
 if($('fill')){
  $('fill').disabled=busy||!info.ready
  const s=cloud?.stats
  const trial=s?.isolated&&p.sub==='Si'&&p.base==='block'&&p.L===60&&p.W===36&&p.H===22&&!p.originX&&!p.originY&&!p.originZ
  $('inventory').innerHTML=s?'<div class="quantities"><div>'+(p.argon>0?'氩离子 Ar⁺':'磨粒原子')+'<b>'+(p.argon>0?s.counts[0]:s.grain).toLocaleString()+'</b></div><div>基底原子<b>'+s.substrate.toLocaleString()+'</b></div></div><p>固定 / 恒温 / 牛顿　'+s.counts.slice(1,4).join(' / ')+(p.argon>0?'':'<br>环境分子 '+(p.water+p.oxygen+p.peroxide)+' 个 · 环境原子 '+s.counts[0]+' 个')+'</p>'+(s.isolated?'<p class="notice">距离初筛发现 '+s.isolated+' 个初始孤立基底原子，已标红。ID（最多 10 个）为 '+s.isolateIds.join('、')+'。可调整晶格原点后重新填充。</p>'+(trial?'<button class="secondary" id="tryOrigin">试用 X = 0.25 并重新填充</button>':''):s.isolated===0?'<p class="note">距离初筛未发现初始孤立基底原子。</p>':'<p>未完成初始连通性检查。</p>'):'<p class="note">生成原子后显示磨粒和基底各自的原子数。</p>'
  if($('tryOrigin')){
   $('tryOrigin').disabled=busy
   $('tryOrigin').onclick=()=>{
    $('phasePanel').open=true
    $('originX').value='0.25'
    $('originX').dispatchEvent(new Event('input'))
    launch('fill')
   }
  }
 }
 if($('export'))$('export').disabled=busy||!plan?.available
 if(page!==4)return
 $('progress').textContent=(states[job.state]||'就绪')+'　'+(job.mode==='fill'?'原子填充':job.mode==='export'?'导出':job.stage||'暂无任务')
 if(busy&&(!job.step||job.mode==='fill'))$('bar').removeAttribute('value');else $('bar').value=job.state==='done'||job.state==='exported'?1:job.step/job.total||0
 $('elapsed').textContent=job.start?(((job.end||Date.now())-job.start)/1000).toFixed(1)+' s　·　'+job.cpu+' 进程　'+(job.mode==='run'?job.step+' / '+job.total+' 步':'')+(job.layers?'　固定 / 恒温 / 牛顿　'+job.layers.join(' / '):''):''
 if(job.temp!=null)$('elapsed').textContent+='　可动区 '+job.temp.toFixed(1)+' K · 恒温层 '+job.bathTemp.toFixed(1)+' K'
 $('initialWarning').textContent=job.initialCount?'初始 '+job.initialCount+' 个原子'+(job.isolated?' · '+job.isolated+' 个基底原子与固定层不连通，ID '+job.isolateIds.join('、')+'。它们可能自由飞散，请核对初始晶格。':''):''
 $('initialWarning').className=job.isolated?'notice':''
 $('diagnosis').textContent=job.error||''
 $('log').textContent=job.log||'等待任务提交…';$('log').scrollTop=$('log').scrollHeight

}
async function launch(kind,report=false){
 try{
  if(busy||document.querySelector('#fields :invalid')){if(report)throw Error('请检查任务状态和参数 / Check job and parameters');return}
  activeRevision=JSON.stringify(p)
  const j=await api(kind,p)
  if(kind==='run'){linkedId=j.id;preferred=j.id;preparedId=null}
  if(kind==='fill'||kind==='export')preparedId=j.id
  if(kind!=='fill'&&page!==4)render(4)
  await track(j)
  return j
 }catch(e){if(report)throw e;warn(e)}
}
async function track(j){
 clearTimeout(timer);job=j;busy=j.state==='running';paint()
 if(busy){timer=setTimeout(()=>api('status').then(track).catch(warn),550);return}
 if(page!==5&&job.mode==='fill'&&job.state==='done'&&activeRevision===JSON.stringify(p)){
  const generated=await api('atoms')
  if(activeRevision===JSON.stringify(p)&&page!==5){cloud=generated;mode(true);paint();if(page===1)$('fields').scrollTop=0}
 }else if(job.state==='error'&&page!==4)render(4)
}
$('go').onclick=()=>render(4)
$('solid').onclick=()=>mode(false)
$('atom').onclick=()=>cloud?mode(true):launch('fill')
$('script').onclick=async()=>{try{const d=await api('script',p);$('heading').textContent='in.scratch　·　'+d.name;$('code').textContent=d.script;document.querySelector('dialog').showModal()}catch(e){warn(e)}}
$('close').onclick=()=>document.querySelector('dialog').close()
$('folder').onclick=()=>api('open')
$('save').onclick=saveWorkspace
$('load').onclick=()=>openWorkspace()
$('file').onchange=async e=>{
 try{let data=JSON.parse(await e.target.files[0].text()),model={...info.defaults};for(const k in model)model[k]=data[k]??model[k]
 if(data.fixed==null&&data.bath==null){model.fixed=+(model.H*.15).toFixed(6);model.bath=+(model.H*.2).toFixed(6)}
 if(data.newton==null)model.newton=+(model.H-model.fixed-model.bath).toFixed(6)
 if(!Object.hasOwn(info.catalog.solids,model.sub)||!Object.hasOwn(info.catalog.solids,model.tip))throw Error('请先载入所需材料')
 if(!info.catalog.potentials.some(t=>t.file===model.potential))model.potential='auto'
 await api('validate',model);resetEditor(e.target.files[0].name.replace(/\.json$/i,''));p=model;cloud=null;mode(false);render(0);$('fit').click()}catch(err){warn(err)}finally{e.target.value=''}
}



