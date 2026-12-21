// Do not instantiate any project until the user chooses one.
let currentName='',startupJob=null
function projectCaption(name){
 return name.replace(/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z_/,'').replace(/-[A-Za-z0-9]{6}$/,'')
}
function projectDate(name){
 const date=new Date(name.slice(0,11)+name.slice(11,19).replaceAll('-',':')+'.'+name.slice(20,24))
 return Number.isNaN(+date)?'':date.toLocaleString('zh-CN',{hour12:false})
}
function enterProject(name){
 document.body.classList.remove('starting')
 currentName=name||'未命名工程'
 $('projectCaption').textContent=currentName
 $('projectCaption').title=currentName
 document.title=currentName+' · LAMMPS Studio'
 $('startPage').hidden=true
 $('newProject').disabled=false
 $('load').disabled=false
}
function resetEditor(name){
 studioAssistant.reset()
 leaveResults()
 resetWorkspace()
 clearTimeout(timer);activeRevision=null;job={state:'idle',log:'',step:0};busy=false
 units=MDUnits.create('md')
 angle=.52;elev=.46;zoom=1;panX=panY=0;showBox=false
 $('boxView').setAttribute('aria-pressed','false');$('boxView').classList.remove('on')
 cloud=null;enterProject(name)
}
function createWorkspace(){
 if(busy)return warn('请在当前计算结束后新建工程')
 pop('新建工程','<label>工程名称<input id="newName" maxlength="56" value="未命名工程"></label><label>仿真类型<select id="newOperation"><option value="scratch">划擦</option><option value="indent">压痕 · 保深卸载</option></select></label><p>从几何建模开始。初始参数可编辑，结果留空。'+(p?'当前未保存的编辑将关闭。':'')+'</p><button id="createProject" class="primary">创建工程</button>')
 if(info.preferences.language==='en')$('newName').value='Untitled project'
 const create=()=>{
  const name=$('newName').value.trim()
  if(!name||/[<>:"/\\|?*]/.test(name))return feedback('请填写可用的工程名称')
  const operation=$('newOperation').value
  popup.close();resetEditor(name)
  p={...info.defaults,operation};mode(false);render(0);$('fit').click()
 }
 $('createProject').onclick=create
 $('newName').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)create()}
 $('newName').select()
}
function startMessage(e){$('startNote').textContent=e.message||e}
function allowStart(){
 refreshSolver()
 $('startNew').disabled=$('startOpen').disabled=false
 for(const b of document.querySelectorAll('.recentProject'))b.disabled=false
 startMessage('v'+info.versionStudio+'　·　xjtuwhy & GPT6.3')
}
async function waitForStartupJob(){
 if(!$('startPage').hidden&&startupJob){
  try{
   const j=await api('status')
   if(j.state!=='running'){
    startupJob=null
    $('resume').textContent='查看上次计算'
    allowStart()
    return
   }
  }catch(e){startMessage(e)}
  setTimeout(waitForStartupJob,2000)
 }
}
async function startStudio(){
 try{
  info=await api('info')
  setupEnvironment()
  const last=await api('status')
  if(last.state==='running'){
   startupJob=last;refreshSolver()
   $('resume').hidden=false
   $('resume').onclick=async()=>{
    const j=await api('status')
    resetEditor(j.state==='running'?'进行中的任务':'上次计算')
    p={...info.defaults,...(j.model||last.model)}
    activeRevision=JSON.stringify(p)
    if(j.mode==='run')linkedId=preferred=j.id
    mode(false);render(4);await track(j)
   }
   startMessage('当前有求解任务正在运行，可返回查看进度。')
   setTimeout(waitForStartupJob,2000)
  }else allowStart()
  const {names}=await api('projectList')
  $('recent').replaceChildren()
  if(!names.length)$('recent').textContent='保存工程后，可在这里重新打开。'
  for(const n of names.slice(0,5)){
   const btn=document.createElement('button')
   btn.className='recentProject'
   const title=document.createElement('b'),time=document.createElement('small')
   title.textContent=projectCaption(n);time.textContent=projectDate(n);btn.title=n
   btn.append(title,time)
   btn.onclick=()=>openWorkspace(n)
   btn.disabled=!!startupJob
   $('recent').append(btn)
  }
 }catch(e){startMessage('未能读取工作区。'+e.message)}
}
$('startNew').onclick=$('newProject').onclick=createWorkspace
$('startOpen').onclick=()=>openWorkspace()
startStudio()
