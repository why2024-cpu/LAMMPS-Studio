// The provider key lives only in this page's memory or in the local service environment.
const studioAssistant=(()=>{
 let key='',model='deepseek-flash',history=[],pending,controller,epoch=0
 const tr=(zh,en)=>locale==='en'?en:zh
 const pages=['geometry','materials','motion','solver','compute','results']
 const panel=document.createElement('div')
 panel.id='assistantPanel';panel.hidden=true;panel.setAttribute('translate','no')
 document.body.append(panel)
 function config(){
  return '<option value="deepseek-flash">DeepSeek Flash</option><option value="deepseek-v4-pro">DeepSeek V4 Pro</option>'
 }
 async function query(data,signal){
  const response=await fetch('/deepseek',{method:'POST',headers:{'Content-Type':'application/json','X-Studio-Client':'assistant'},signal,body:JSON.stringify({key,model,...data})})
  const d=await response.json()
  if(!response.ok)throw Error(d.error)
  return d
 }
 function settings(){
  $('prefContent').innerHTML='<div id="dsConfig" translate="no"><h3>DeepSeek API</h3><label>'+tr('模型','Model')+'<select id="dsModel">'+config()+'</select></label><label>API Key<input type="password" autocomplete="off" spellcheck="false" id="dsSecret" maxlength="256"></label><p id="dsState"></p><p>'+tr('密钥仅本窗口有效，刷新即清除。也可在启动前设置 DEEPSEEK_API_KEY 环境变量。','Keys entered here expire on refresh. Alternatively, set DEEPSEEK_API_KEY before startup.')+'</p><p>'+tr('仅点击发送时向 DeepSeek 提交指令、近期对话、模型参数、势文件名、求解状态与当前帧统计。不发送轨迹、工程文件或路径。测试连接将发送一条简短请求，可能计费。','Sending shares the prompt, recent turns, model parameters, potential names, job status and current frame statistics with DeepSeek. Files, paths and raw trajectories stay local. Connection tests use a small billable request.')+'</p><div class="dsActions"><button class="primary" id="dsApply">'+tr('应用配置','Apply')+'</button><button id="dsTest">'+tr('测试连接','Test')+'</button><button id="dsForget">'+tr('清除临时密钥','Forget key')+'</button></div><p id="dsTestState" role="status"></p></div>'
  const input=$('dsSecret'),state=$('dsState'),note=$('dsTestState')
  $('dsModel').value=model
  const refresh=()=>{state.textContent=key?tr('已设置临时密钥','Session key set'):info.hasDeepSeekKey?tr('使用环境变量','Using environment key'):tr('尚未配置密钥','No key configured')}
  refresh()
  const save=()=>{
   const next=input.value.trim()
   if(next&&!/^[-._A-Za-z0-9]{8,256}$/.test(next)){note.textContent=tr('密钥格式有误','Check key format');return false}
   if(next&&key!==next){key=next;reset()}
   model=$('dsModel').value;input.value='';refresh();return true
  }
  $('dsApply').onclick=()=>{if(save()){popup.close();if(p)open()}}
  $('dsForget').onclick=()=>{key='';input.value='';note.textContent='';reset();refresh()}
  $('dsTest').onclick=async e=>{
   if(!save())return
   const btn=e.currentTarget;btn.disabled=true;note.textContent=tr('连接中…','Connecting…')
   try{await query({test:true});note.textContent=tr('已连接 · ','Connected · ')+model}
   catch(e){note.textContent=e.message}finally{btn.disabled=false}
  }
 }
 function reset(){
  epoch++;controller?.abort();controller=null;history=[];pending=null;panel.hidden=true;panel.replaceChildren()
  $('openAssistant').setAttribute('aria-expanded','false')
 }
 function snapshot(){
  return JSON.stringify([currentName,revision,page,p,linkedId,preparedId,preferred,info.sha256,job.id,job.state,resultFrame?.id,resultFrame?.index,resultFrame?.analysisMode,resultFrame?.analysisField,resultFrame?[...document.querySelectorAll('#fields input,#fields select,#timeline')].map(el=>[el.id,el.type==='checkbox'?el.checked:el.value]):null])
 }
 function context(){
  const f=resultFrame
  return {question:$('dsPrompt').value.trim(),language:locale,history,current:p,page,atomCount:cloud?.count,plannedSteps:plan?.total,
   result:f?{...Object.fromEntries(['selected','substrate','grain','detached','attached','loose','above','average','min','max','p95','maxDepth'].map(k=>[k,f.stats[k]])),mode:f.analysisMode,field:f.analysisField,index:f.index+1,step:f.step,frames:f.frames,count:f.count}:null}
 }
 const names={edit:['修改模型参数','Edit parameters'],go:['切换页面','Navigate'],run:['开始仿真','Start simulation'],fill:['生成原子','Fill atoms'],export:['导出求解文件','Export solver files'],analyze:['分析并筛选','Analyze and filter'],style:['调整视图','Change view'],save:['打开保存窗口','Open save dialog'],plot:['载荷曲线','Load curve'],atomCSV:['导出当前帧 CSV','Export frame CSV'],statsCSV:['导出全部帧统计 CSV','Export statistics CSV'],publication:['打开图像与动画导出','Open media export']}
 const labels={L:'基底长 Å',W:'基底宽 Å',H:'基底高 Å',R:'磨粒半径 / 半边长 Å',h:'磨粒高度 Å',topRadius:'上底半径 Å',bottomRadius:'下底半径 Å',fixed:'固定层 Å',bath:'恒温层 Å',newton:'牛顿层 Å',shape:'磨粒形状',base:'基底形状',sub:'基底',tip:'磨粒',orient:'晶向',potential:'势函数',operation:'工况',speed:'X 速度 m/s',vz:'Z 速度 m/s',down:'下压速度 m/s',distance:'划擦距离 Å',depth:'压入深度 Å',gap:'间隙 Å',cpu:'MPI 进程',every:'轨迹间隔 / 步',relax:'预弛豫 / 步',temp:'温度 K',dt:'步长 fs',output:'轨迹内容',low:'高度下限 Å',high:'高度上限 Å',size:'原子大小',baseAlpha:'基底不透明度 %',hit:'高亮色',baseColor:'基底色',from:'下限',to:'上限',heightOn:'高度筛选',graphOn:'连通筛选',category:'类别',radius:'近邻半径 Å',species:'元素',onlyNewton:'仅牛顿层',solo:'仅选中',units:'单位组'}
 function summary(c){
  const lines=[tr(...names[c.action])]
  if(c.page)lines.push(uiText(steps[pages.indexOf(c.page)]))
  if(c.mode)lines.push([modules[c.mode][0],modules[c.mode][1][c.field]].filter(Boolean).map(uiText).join(' · '))
  if(c.filters&&Object.keys(c.filters).length)lines.push(tr('筛选值用 Å、GPa、K、eV 等内部单位','Filters use Å, GPa, K, eV and internal units'))
  if(c.frame)lines.push(c.frame===-1?tr('末帧','Last frame'):tr('第 ','Frame ')+c.frame)
  for(const [k,v] of Object.entries(c.patch||{}))lines.push(tr(labels[k]||k,k)+'   '+p[k]+' → '+v)
  for(const [k,v] of Object.entries({...c.filters,...c.style}))lines.push(tr(labels[k]||k,k)+'   '+v)
  if(c.steps&&['run','export'].includes(c.action))lines.push(c.steps.toLocaleString()+tr(' 步',' steps'))
  if(c.action==='run'){
   const n=Object.keys(c.patch).every(k=>['cpu','relax','every','dt','output','distance','speed','depth','down','vz','temp'].includes(k))?cloud?.count:null
   const frames=Math.floor(c.steps/(c.patch.every??p.every))+1
   lines.push(tr('预计轨迹帧数 ','Estimated trajectory frames ')+frames)
   if(n){
    const mb=n*((c.patch.output??p.output)==='full'?261:79)/1048576
    lines.push(tr('粗估轨迹大小 ','Approximate trajectory size ')+(frames*mb/1024).toFixed(2)+' GiB')
    if(mb>256)lines.push(tr('单帧可能超过 256 MiB 读取上限。','Frames may exceed the 256 MiB reader limit.'))
   }
  }
  if(c.action==='run')lines.push(tr('将在本机启动计算并写入轨迹，请先核对磁盘空间。','Starts a local calculation and writes trajectories. Check free disk space.'))
  if(linkedId&&Object.keys(c.patch||{}).length)lines.push(tr('保留历史结果，解除与当前模型的关联。','Existing results will be retained and unlinked.'))
  return lines.join('\n')
 }
 function entry(role,content){
  history.push({role,content});if(history.length>16)history.shift()
  const el=document.createElement('div');el.className='dsMessage '+role;el.textContent=content
  $('dsLog').append(el);$('dsLog').scrollTop=$('dsLog').scrollHeight
 }
 function finish(){
  pending=null
  if($('dsPlan')){$('dsPlan').hidden=true;$('dsSend').disabled=false}
 }
 function preview(c,stamp){
  pending={c,stamp}
  $('dsChanges').textContent=summary(c);$('dsPlan').hidden=false;$('dsLog').scrollTop=$('dsLog').scrollHeight
  $('dsConfirm').textContent=c.action==='run'?tr('确认启动计算','Confirm run'):tr('确认执行','Apply')
 }
 async function send(){
  if(pending||controller)return
  if(!key&&!info.hasDeepSeekKey){settingsWindow('deepseek');return}
  const data=context(),stamp=snapshot(),ticket=epoch
  if(!data.question)return
  if((key&&data.question.includes(key))||/\bsk-[a-zA-Z0-9_-]{18,}/.test(data.question)){$('dsNotice').textContent=tr('密钥请填在配置中','Use Settings for API keys');return}
  data.history=history.slice(-6)
  entry('user',data.question)
  $('dsPrompt').value='';$('dsSend').disabled=true;$('dsCancel').hidden=false
  $('dsNotice').textContent=tr('正在请求 DeepSeek…','Waiting for DeepSeek…')
  controller=new AbortController()
  try{
   const d=await query(data,controller.signal)
   if(ticket!==epoch)return
   $('dsNotice').textContent=''
   if(d.command){
    if(snapshot()!==stamp)throw Error(tr('工作台已变化，请重新发送。','Workspace changed. Please resend.'))
    preview(d.command,stamp)
   }else entry('assistant',d.answer)
  }catch(e){if(ticket===epoch)$('dsNotice').textContent=e.name==='AbortError'?tr('已取消','Cancelled'):e.message}
  finally{if(ticket===epoch){controller=null;$('dsCancel').hidden=true;$('dsSend').disabled=!!pending}}
 }
 async function execute({c,stamp}){
  if(snapshot()!==stamp)throw Error(tr('工作台已变化，请重新发送。','Workspace changed. Please resend.'))
  const a=c.action
  if(a==='go'){await render(pages.indexOf(c.page));return}
  if(a==='save'){await saveWorkspace();return}
  if(['run','fill','export','edit'].includes(a)){
   if(busy||job.state==='running')throw Error(tr('计算中，请等待任务完成。','Wait for the running job.'))
   if(['run','fill'].includes(a)&&!info.ready)throw Error(tr('请先配置求解器','Configure the solver first'))
   if(Object.keys(c.patch).length){
    captureView()
    linkedId=preferred=preparedId=restoreView=null
    cloud=null;p={...p,...c.patch};mode(false)
   }
   const target=a==='fill'?1:a==='export'?3:a==='run'?4:c.page?pages.indexOf(c.page):Math.min(page,3)
   await render(target)
   if(a!=='edit'){
    const j=await launch(a,true)
    return tr('任务状态 · ','Job · ')+uiText(states[j.state]||j.state)
   }
   return
  }
  if(!resultFrame&&!resultMode&&(linkedId||preferred)&&!busy){
   preferred=preferred||linkedId
   await render(5)
  }
  if(!resultFrame||!assistantAnalysis)throw Error(tr('请在结果分析中选中已加载的轨迹，再发送指令。','Load a trajectory in Results, then resend.'))
  if(a==='style'||a==='analyze'){
   const r=await assistantAnalysis(c)
   return tr('第 '+r.frame+' 帧 · 选中 '+(r.selected??0)+' / '+r.atoms+' 个原子','Frame '+r.frame+' · selected '+(r.selected??0)+' / '+r.atoms)
  }
  const button=$(({atomCSV:'atomCSV',statsCSV:'csv',plot:'loadPlot',publication:'exportView'})[a])
  if(!button||button.disabled||button.dataset.exporting==='yes')throw Error(tr('操作暂不可用','Action unavailable'))
  if(a==='plot'&&!$('plot').hidden)return
  await button.onclick()
  return a.endsWith('CSV')?$('csvNote').textContent:tr('已请求打开面板','Panel requested')
 }
 async function apply(){
  if(!pending)return
  const task=pending,description=$('dsChanges').textContent,ticket=epoch
  pending=null;$('dsPlan').hidden=true;$('dsNotice').textContent=tr('正在执行…','Applying…')
  try{
   const outcome=await execute(task)
   if(ticket!==epoch)return
   entry('assistant',description+'\n'+(outcome||tr('已应用','Applied')))
   $('dsNotice').textContent=''
  }catch(e){if(ticket===epoch)$('dsNotice').textContent=e.message}
  finally{if(ticket===epoch)finish()}
 }
 function close(){
  panel.hidden=true;$('openAssistant').setAttribute('aria-expanded','false')
 }
 function open(){
  if(!p||!info)return
  panel.hidden=false;$('openAssistant').setAttribute('aria-expanded','true')
  if(panel.childNodes.length&&panel.dataset.lang===locale){
   $('dsProvider').textContent=model
   if(!controller)$('dsNotice').textContent=key||info.hasDeepSeekKey?'':tr('请先配置 API Key','Configure an API key')
   return
  }
  if(controller){panel.hidden=false;return}
  panel.dataset.lang=locale
  panel.innerHTML='<div class="dsTop"><b>✦ DeepSeek</b><span id="dsProvider"></span><button id="dsSettings">'+tr('配置','Settings')+'</button><button id="dsClose" aria-label="'+tr('收起','Close')+'">×</button></div>'+
   '<div id="dsLog" aria-live="polite"><p>'+tr('可询问参数含义，或直接描述要完成的操作。工作台会先列出变更，确认后执行。','Ask a question or describe a task. Review each proposed action before applying.')+'</p><div id="dsExamples"></div></div>'+
   '<div id="dsPlan" hidden><b>'+tr('待确认 · 尚未执行','Review · not applied')+'</b><div id="dsChanges"></div><div class="dsActions"><button id="dsConfirm" class="primary"></button><button id="dsReject">'+tr('放弃','Discard')+'</button></div></div>'+
   '<div id="dsNotice" role="status"></div><div class="dsBottom"><textarea id="dsPrompt" rows="3" maxlength="3000" placeholder="'+tr('输入指令，Ctrl + Enter 发送','Enter a request, Ctrl + Enter to send')+'"></textarea>'+
   '<small>'+tr('发送至 DeepSeek · 包含近期对话、参数、势文件名、状态与当前帧统计，按 API 用量计费。','Sends recent turns, settings, potential names, status and frame statistics to DeepSeek. API charges may apply.')+'</small>'+
   '<div class="dsActions"><button id="dsReset">'+tr('清空对话','Clear')+'</button><div class="grow"></div><button hidden id="dsCancel">'+tr('取消','Cancel')+'</button><button class="primary" id="dsSend">'+tr('发送','Send')+'</button></div></div>'
  $('dsProvider').textContent=model
  if(!key&&!info.hasDeepSeekKey)$('dsNotice').textContent=tr('请先配置 API Key','Configure an API key')
  for(const example of [tr('把预弛豫设为 20000 步，轨迹间隔改为 10000 步','Set 20000 relaxation steps and output every 10000 steps'),tr('筛选末帧高于原始表面 2 Å 的基底原子，标为红色','Show substrate atoms over 2 Å above the original surface in red on the last frame'),tr('解释当前势函数是否适合这个材料组合','Explain potential compatibility for this model')]){
   const btn=document.createElement('button')
   btn.textContent=example;btn.onclick=()=>{$('dsPrompt').value=example;$('dsPrompt').focus()}
   $('dsExamples').append(btn)
  }
  const saved=history;history=[];for(const item of saved)entry(item.role,item.content)
  if(pending){preview(pending.c,pending.stamp);$('dsSend').disabled=true}
  $('dsClose').onclick=close
  $('dsSettings').onclick=()=>settingsWindow('deepseek')
  $('dsSend').onclick=send
  $('dsReset').onclick=()=>{reset();open()}
  $('dsConfirm').onclick=apply
  $('dsReject').onclick=()=>{entry('assistant',tr('方案已放弃，未执行。','Proposal discarded.'));finish()}
  $('dsCancel').onclick=()=>controller?.abort()
  $('dsPrompt').onkeydown=e=>{if(e.key==='Enter'&&e.ctrlKey&&!e.isComposing)send()}
  $('dsPrompt').focus()
 }
 $('openAssistant').onclick=()=>panel.hidden?open():close()
 return {settings,reset}
})()
