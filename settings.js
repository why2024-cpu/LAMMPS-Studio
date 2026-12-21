// Settings are application preferences, independent from the model and the project archive.
function applyPreferences(v){
 document.body.dataset.style=v.style
 document.body.dataset.grid=v.grid?'on':'off'
 const fill={studio:'',white:'#ffffff',slate:'#142239',custom:v.color}[v.background]
 $('stage').style.background=fill
 const rgb=fill?fill.slice(1).match(/../g).map(n=>parseInt(n,16)):[255,255,255]
 $('stage').classList.toggle('dim',rgb[0]*.299+rgb[1]*.587+rgb[2]*.114<145)
 setLanguage(v.language)
 draw()
}
function solverName(){
 return info.mode==='local'?'本机配置':'内置 LAMMPS'
}
function refreshSolver(){
 for(const [id,mode] of [['bundledChoice','bundled'],['localChoice','local']]){
  $(id).setAttribute('aria-pressed',String(info.ready&&mode===info.mode))
  $(id).disabled=!!startupJob||busy||(mode==='bundled'&&!info.bundled)
 }
 $('solverSummary').textContent=info.ready?'● '+info.version+'  ·  '+(info.mpi?'MS-MPI':'单进程')+'  ·  '+info.cores+' 个可用进程':info.error||'可打开已有结果或配置求解器'
 $('solverSummary').classList.toggle('failed',!info.ready)
 $('engine').textContent=(info.ready?'● '+solverName()+'\n'+info.version+'\n'+info.cores+' 个可用进程':'○ 求解器未连接')
 $('engine').title=info.lmp||info.error||''
}
async function useSolver(mode,id){
 if(busy||startupJob)throw Error('有任务正在运行，无法切换求解器')
 const updated=await api('solver',{mode,id})
 Object.assign(info,updated)
 refreshSolver()
 if(p){
  if(!resultMode)await update()
  paint()
  if(p.cpu>info.cores)warn('当前求解器不支持所选 MPI 进程数')
 }
}
function setupEnvironment(){
 applyPreferences(info.preferences)
 refreshSolver()
 $('bundledChoice').onclick=async()=>{
  $('bundledChoice').disabled=true
  try{await useSolver('bundled')}
  catch(e){refreshSolver();$('solverSummary').textContent=e.message}
 }
 $('localChoice').onclick=()=>settingsWindow('solver','local')
 $('solverDetails').onclick=()=>settingsWindow('solver')
}
function solverSection(requested){
 const html='<div class="solverModes"><button id="useBundled">内置 LAMMPS</button><button id="useLocal">本机配置</button></div>'+
 '<div id="installed"><div class="row"><b>检测到的本机环境</b><button id="rescan">重新检索</button></div><div id="candidateList"></div>'+
 '<div class="row"><input type="text" id="solverPath" placeholder="安装目录或 lmp.exe 的完整路径"><button id="addPath">添加路径</button></div>'+
 '<p>检索环境变量、PATH 及常用安装目录。仅检测你信任的 LAMMPS 程序。</p></div>'+
 '<p id="packNote">内置求解器来自程序目录，启动时检查文件完整性。检测到 Microsoft MPI 后自动使用内置并行版，否则使用单进程。 <a href="https://learn.microsoft.com/message-passing-interface/microsoft-mpi" target="_blank" rel="noopener noreferrer">Microsoft MPI ↗</a></p>'+
 '<div class="diagnostics"><b id="activeSolver"></b><code id="binaryPath" translate="no"></code><p id="capList"></p><code translate="no" id="mpiPath"></code></div>'+
 '<button class="primary" id="probeSolver">检测并使用</button><p id="probeNote" role="status"></p>'
 $('prefContent').innerHTML=html
 let mode=requested||(info.bundled?info.mode:'local'),seq=0
 const container=$('candidateList'),notice=$('probeNote'),probe=$('probeSolver')
 const describe=()=>{
  $('activeSolver').textContent=info.ready?'当前使用 · '+solverName()+' · '+info.version:'求解器未连接'
  $('binaryPath').textContent=info.lmp
  $('capList').textContent=info.ready?Object.entries(info.features).map(([k,v])=>(v?'✓ ':'× ')+k).join('   '):info.error
  $('mpiPath').textContent=info.mpi||info.mpiError||''
 }
 const check=()=>{probe.disabled=!!(busy||startupJob||(mode==='local'?!container.querySelector(':checked'):!info.bundled))}
 const scan=async path=>{
  const n=++seq
  notice.textContent='正在检索…'
  try{
   const data=await api('solvers',{path})
   if(!container.isConnected||n!==seq)return
   container.replaceChildren()
   for(const x of data.items){
    const row=document.createElement('label'),input=document.createElement('input'),name=document.createElement('span')
    row.className='solverRow';input.type='radio';input.name='localSolver';input.value=x.id;input.onchange=check
    name.textContent=x.path;name.translate=false
    row.append(input,name);container.append(row)
    input.checked=data.selected?x.id===data.selected:info.mode==='local'&&info.lmp===x.path
   }
   if(!data.items.length)container.textContent='未检索到本机安装，请手动添加路径'
   notice.textContent='';check()
  }catch(e){notice.textContent=e.message}
 }
 const show=next=>{
  mode=next
  $('useBundled').setAttribute('aria-pressed',String(mode==='bundled'))
  $('useLocal').setAttribute('aria-pressed',String(mode==='local'))
  $('installed').hidden=mode!=='local';$('packNote').hidden=mode==='local'
  notice.textContent=busy||startupJob?'有任务正在运行，无法切换求解器':mode==='bundled'&&!info.bundled?'未安装内置求解器，请选择本机配置':''
  if(mode==='local'&&!container.childElementCount)scan()
  check()
 }
 $('rescan').onclick=()=>scan()
 $('addPath').onclick=()=>scan($('solverPath').value)
 $('useBundled').onclick=()=>show('bundled')
 $('useLocal').onclick=()=>show('local')
 probe.onclick=()=>submitDialog(async()=>{
  const chosen=container.querySelector(':checked')?.value
  notice.textContent='正在检查求解器…';notice.classList.remove('verified')
  try{
   await useSolver(mode,chosen)
   describe();notice.classList.add('verified');notice.textContent='已切换求解器，配置已保存。'
  }catch(e){notice.textContent=e.message}
 })
 describe();show(mode)
}
function appearanceSection(){
 const v=info.preferences
 $('prefContent').innerHTML='<label class="row">语言 / Language<select id="langPref"><option value="zh" translate="no">简体中文</option><option value="en">English</option></select></label>'+
 '<label class="row">窗口风格<select id="stylePref"><option value="light">浅色</option><option value="dark">深色</option></select></label>'+
 '<label class="row">视图背景<select id="bgPref"><option value="studio">默认渐变</option><option value="white">纯白</option><option value="slate">深蓝</option><option value="custom">自定义</option></select></label>'+
 '<label class="row" id="customRow">背景颜色<input id="bgColor" type="color"></label>'+
 '<label class="toggle"><input type="checkbox" id="gridPref">显示视图网格</label>'+
 '<div class="row"><label for="portPref">本机服务端口</label><input type="number" id="portPref" min="1024" max="65535"></div>'+
 '<p id="portHelp"></p><button class="primary" id="applyPref">保存设置</button>'
 $('langPref').value=v.language;$('stylePref').value=v.style;$('bgPref').value=v.background
 $('bgColor').value=v.color;$('gridPref').checked=v.grid
 $('bgPref').onchange=()=>$('customRow').hidden=$('bgPref').value!=='custom'
 $('bgPref').onchange()
 $('portPref').value=v.port;$('portPref').disabled=info.portOverride
 $('portHelp').textContent='127.0.0.1:'+info.port+' · '+(info.portOverride?'STUDIO_PORT 已覆盖此项':'仅限本机。端口为 1024–65535，重启服务生效。')
 $('applyPref').onclick=()=>submitDialog(async()=>{
  info.preferences=await api('preferences',{language:$('langPref').value,style:$('stylePref').value,background:$('bgPref').value,color:$('bgColor').value,grid:$('gridPref').checked,port:+$('portPref').value})
  applyPreferences(info.preferences);popup.close()
 })
}
function aboutSection(){
 $('prefContent').innerHTML='<div class="aboutBox"><img src="/assets/studio.webp" alt="" style="float:right;width:30%;border-radius:6px"><b>LAMMPS Studio</b><p id="aboutVersion"></p><p>开发者</p><strong translate="no" id="credits"></strong></div>'+
 '<p>面向纳米划擦与压痕的分子动力学工作台</p><p>界面与工作台代码采用 MIT 许可。LAMMPS 由其开发团队维护，采用 GPLv2 许可。势文件与第三方组件保留原许可。</p>'+
 '<p id="githubSlot"></p><small>修改 studio.config.json 中的 releaseUrl 可关联项目发布页。</small>'
 $('aboutVersion').textContent='v'+info.versionStudio
 $('credits').textContent=info.developers.join('  &  ')
 if(info.releaseUrl){
  const a=document.createElement('a');a.target='_blank';a.rel='noopener noreferrer';a.href=info.releaseUrl;a.textContent='GitHub Releases ↗';$('githubSlot').append(a)
 }else $('githubSlot').textContent='GitHub Releases · 尚未配置'
}
function settingsWindow(section='appearance',requested){
 if(!info)return
 pop('设置','<div class="prefTabs"><button id="appearanceTab">界面 / UI</button><button id="solverTab">求解器</button><button id="deepseekTab" translate="no">DeepSeek</button><button id="aboutTab">关于</button></div><div id="prefContent"></div>')
 const tabs={deepseek:studioAssistant.settings,appearance:appearanceSection,solver:()=>solverSection(requested),about:aboutSection}
 const pick=key=>{
  feedback('')
  for(const k of Object.keys(tabs))$(k+'Tab').classList.toggle('on',k===key)
  tabs[key]()
 }
 for(const k of Object.keys(tabs))$(k+'Tab').onclick=()=>pick(k)
 pick(section)
}
$('startSettings').onclick=$('settingsButton').onclick=()=>settingsWindow()
$('startAbout').onclick=()=>settingsWindow('about')

