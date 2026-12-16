let paints={}
const initialPaint={mode:'auto',split:false,loose:'#e3a01b',hit:'#d84141',alpha:100,custom:false,base:'#7894af',baseAlpha:22,tool:'#334967',toolAlpha:100,toolCustom:false,low:'#1947ce',high:'#e63424',categories:{}}
const paintKey=()=>($('module')?.value||'removal')+'_'+($('field')?.value||'')
function getPaint(){return paints[paintKey()]??=structuredClone(initialPaint)}
function safePaints(input){
 const out={}
 for(const [key,v] of Object.entries(input||{})){
  if(!/^[A-Za-z]+_[A-Za-z0-9]*$/.test(key)||!v)continue
  const o=out[key]=structuredClone(initialPaint)
  for(const k of ['hit','base','tool','low','high','loose'])if(/^#[\da-f]{6}$/i.test(v[k]))o[k]=v[k]
  for(const k of ['alpha','baseAlpha','toolAlpha'])if(v[k]>=0&&v[k]<=100)o[k]=+v[k]
  o.mode=['auto','flat','gradient'].includes(v.mode)?v.mode:'auto'
  o.split=!!v.split;o.custom=!!v.custom;o.toolCustom=!!v.toolCustom
  for(const [n,c] of Object.entries(v.categories||{}))if(/^-?\d+$/.test(n)&&/^#[\da-f]{6}$/i.test(c))o.categories[n]=c
 }
 return out
}
function publicationPanel(){
 const slider=(title,k)=>'<label class="row">'+title+'<input type="range" min="0" max="100" id="'+k+'"><output></output></label>'
 const color=(title,k)=>'<label class="row">'+title+'<input type="color" id="'+k+'"></label>'
 return '<details id="painting"><summary>论文配色与透明度</summary>'+
 '<label class="row">选中原子<select id="paintMode"><option value="auto">分析色标</option><option value="flat">自定义单色</option><option value="gradient">双色渐变</option></select></label>'+
 color('选中颜色','hit')+'<div id="dualGroup"><label class="toggle minor"><input type="checkbox" id="split">按磨粒连接状态分色</label>'+color('未连磨粒','loose')+'<p>与磨粒相连的原子使用选中颜色。</p></div>'+slider('选中不透明度','alpha')+
 '<div id="endColors">'+color('低值','lowColor')+color('高值','highColor')+'</div><div id="classes"></div>'+
 '<label class="toggle minor"><input type="checkbox" id="custom">自定义未选中基底</label>'+color('基底颜色','baseColor')+slider('基底不透明度','baseAlpha')+
 '<label class="toggle minor"><input type="checkbox" id="toolCustom">自定义磨粒</label>'+color('磨粒颜色','toolColor')+slider('磨粒不透明度','toolAlpha')+
 '<button id="resetPaint" class="secondary">恢复当前分析默认配色</button></details><button class="secondary" id="exportView">导出 TIF / 动画</button>'
}
function painted(v,stats){
 const p=display.paint||getPaint()
 if(p.mode==='flat')return p.hit
 if(stats.categorical)return p.categories[v]||valueColor(v,stats)
 if(p.mode!=='gradient'||v==null)return valueColor(v,stats)
 const [a,b]=stats.range,t=b===a?.5:Math.max(0,Math.min(1,(v-a)/(b-a)))
 return '#'+[1,3,5].map(i=>Math.round((1-t)*parseInt(p.low.slice(i,i+2),16)+t*parseInt(p.high.slice(i,i+2),16)).toString(16).padStart(2,'0')).join('')
}
function updatePaint(){
 if(!resultFrame||!$('painting'))return
 const s=resultFrame.stats,p=getPaint()
 display.paint=p
 const advanced=display.scientific
 $('dualGroup').hidden=advanced||!$('graphOn').checked||$('category').value!=='detached'
 display.split=p.split&&!$('dualGroup').hidden
 $('paintMode').options[2].disabled=!advanced||!!s.categorical
 $('paintMode').disabled=!advanced
 $('endColors').hidden=!advanced||s.categorical||p.mode!=='gradient'
 const redraw=()=>{if(advanced)researchStats(resultFrame,currentOptions());draw()}
 const fields={split:'split',loose:'loose',paintMode:'mode',hit:'hit',alpha:'alpha',baseColor:'base',custom:'custom',baseAlpha:'baseAlpha',toolColor:'tool',toolCustom:'toolCustom',toolAlpha:'toolAlpha',lowColor:'low',highColor:'high'}
 for(const [id,key] of Object.entries(fields)){
  const el=$(id)
  if(el.type==='checkbox')el.checked=p[key]
  else el.value=p[key]
  if(el.type==='range')el.nextElementSibling.textContent=el.value+'%'
  el.oninput=()=>{
   p[key]=el.type==='checkbox'?el.checked:el.type==='range'?+el.value:el.value
   if(id==='hit')p.mode='flat'
   if(id==='baseColor')p.custom=true
   if(id==='toolColor')p.toolCustom=true
   updatePaint();redraw()
  }
 }
 if(!advanced)$('paintMode').value='flat'
 $('highlight').value=display.highlight=p.hit
 const list=$('classes')
 const keys=advanced&&s.categorical&&p.mode!=='flat'?Object.keys(s.bins):[]
 const sig=paintKey()+keys.join('|')
 if(list.dataset.signature!==sig){
  list.dataset.signature=sig;list.replaceChildren()
  for(const k of keys){
   const label=document.createElement('label'),input=document.createElement('input')
   input.type='color';input.value=painted(+k,s);label.className='row';label.textContent=catText($('field').value,+k)
   label.append(input);list.append(label)
   input.oninput=()=>{p.categories[k]=input.value;redraw()}
  }
 }
 $('resetPaint').onclick=()=>{delete paints[paintKey()];list.dataset.signature='';updatePaint();redraw()}
}
// Baseline TIFF: uncompressed chunky RGB, little endian, one strip.
function tiff(canvas,dpi){
 const w=canvas.width,h=canvas.height,rgba=canvas.getContext('2d').getImageData(0,0,w,h).data
 const tags=13,extra=8+2+12*tags+4,start=extra+22
 const rgb=new Uint8Array(start+w*h*3),d=new DataView(rgb.buffer)
 let off=0
 function u16(n){d.setUint16(off,n,true);off+=2}
 function u32(n){d.setUint32(off,n,true);off+=4}
 function tag(id,type,n,val){u16(id);u16(type);u32(n);u32(val)}
 u16(0x4949);u16(42);u32(8);u16(tags)
 tag(256,4,1,w);tag(257,4,1,h);tag(258,3,3,extra);tag(259,3,1,1);tag(262,3,1,2)
 tag(273,4,1,start);tag(277,3,1,3);tag(278,4,1,h);tag(279,4,1,w*h*3)
 tag(282,5,1,extra+6);tag(283,5,1,extra+14);tag(284,3,1,1);tag(296,3,1,2)
 u32(0);u16(8);u16(8);u16(8);u32(dpi);u32(1);u32(dpi);u32(1)
 for(let i=0;i<rgba.length;i+=4){rgb[off++]=rgba[i];rgb[off++]=rgba[i+1];rgb[off++]=rgba[i+2]}
 return new Blob([rgb],{type:'image/tiff'})
}
// Each VP8 sample starts a cluster. Explicit presentation times avoid recording UI delays.
function webm(chunks,width,height,ms){
 const bytes=(n,len=Math.max(1,Math.ceil(Math.log2(n+1)/8)))=>Uint8Array.from({length:len},(_,i)=>Math.floor(n/256**(len-1-i))%256)
 const unit=(tag,...body)=>{
  const payload=new Blob(body.map(v=>typeof v==='number'?bytes(v):v))
  return new Blob([bytes(tag),bytes(2**35+payload.size,5),payload])
 }
 const duration=new DataView(new ArrayBuffer(8));duration.setFloat64(0,ms)
 const head=unit(0x1a45dfa3,unit(0x4286,1),unit(0x42f7,1),unit(0x42f2,4),unit(0x42f3,8),unit(0x4282,'webm'),unit(0x4287,4),unit(0x4285,2))
 const info=unit(0x1549a966,unit(0x2ad7b1,1000000),unit(0x4d80,'Studio'),unit(0x5741,'Studio'),unit(0x4489,duration))
 const video=unit(0xe0,unit(0xb0,width),unit(0xba,height))
 const track=unit(0x1654ae6b,unit(0xae,unit(0xd7,1),unit(0x73c5,1),unit(0x83,1),unit(0x86,'V_VP8'),video))
 const clusters=chunks.map(({time,key,data})=>unit(0x1f43b675,unit(0xe7,time),unit(0xa3,Uint8Array.of(129,0,0,key?128:0),data)))
 return new Blob([head,unit(0x18538067,info,track,...clusters)],{type:'video/webm'})
}
function exportPanel(halt,loadFrame){
 if(!resultFrame)return warn('请先选择有效轨迹')
 halt()
 const frame=resultFrame,index=frame.index
 pop('导出当前视图','<label class="row">文件格式<select id="format"><option value="tif">TIFF · 无损 RGB</option><option value="webm">WebM · VP8 动画</option></select></label>'+
 '<label class="row">画面宽度<select id="resolution"><option>1280</option><option selected>1920</option><option>2560</option><option>3840</option></select></label>'+
 '<label class="row" id="dpiRow">打印分辨率<select id="dpi"><option value="300">300 dpi</option><option value="600">600 dpi</option></select></label>'+
 '<div id="film" hidden><label class="row">起始帧<input id="startFrame" type="number" min="1" value="1"></label><label class="row">结束帧<input id="endFrame" type="number" value="'+frame.frames+'"></label><label class="row">时长 / s<input id="filmTime" type="number" value="'+$('seconds').value+'"></label></div>'+
 '<label class="toggle"><input type="checkbox" id="axisMark" checked>坐标轴</label><label class="toggle"><input type="checkbox" id="timeMark">标注时间、选中数及物理量均值</label><p>白底、无网格，保留当前角度、筛选与配色。导出到任务目录，保存工程时一并复制。'+(frame.count>frame.atoms.length?'当前为抽样显示。':'')+'</p><button id="renderFile" class="primary">开始导出</button><button id="cancelFilm" hidden class="secondary">取消导出</button>')
 $('format').onchange=()=>{$('film').hidden=$('format').value==='tif';$('dpiRow').hidden=!$('film').hidden}
 $('renderFile').onclick=async()=>{
  let encoder,aborted=false,failed=null,changed=false
  const type=$('format').value,w=+$('resolution').value,h=2*Math.round(w*canvas.clientHeight/canvas.clientWidth/2)
  const target=document.createElement('canvas')
  if(w*h>24000000||h<2)return feedback('请缩小分辨率或调整窗口比例')
  const picture=()=>{
   draw({target,w,h,axes:$('axisMark').checked,time:$('timeMark').checked})
   return target
  }
  const controls=[...popup.querySelectorAll('input,button,select')].filter(e=>e.id!=='cancelFilm')
  controls.forEach(e=>e.disabled=true)
  popup.oncancel=e=>{e.preventDefault();aborted=true}
  $('cancelFilm').hidden=false;$('cancelFilm').onclick=()=>{aborted=true}
  try{
   let blob
   if(type==='tif')blob=tiff(picture(),+$('dpi').value)
   else{
    const a=+$('startFrame').value-1,b=+$('endFrame').value-1,ms=1000*+$('filmTime').value
    if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b>=frame.frames||b<=a||ms<1000||ms>600000||b-a>=ms)throw Error('请选择至少两帧，时长 1–600 秒且每帧至少 1 ms')
    if(!window.VideoEncoder)throw Error('当前浏览器缺少视频编码器，请使用新版 Chrome 或 Edge')
    const chunks=[]
    encoder=new VideoEncoder({output:c=>{const data=new Uint8Array(c.byteLength);c.copyTo(data);chunks.push({data,time:Math.round(c.timestamp/1000),key:c.type==='key'})},error:e=>failed=e})
    encoder.configure({codec:'vp8',width:w,height:h,bitrate:Math.min(24000000,w*h*5),framerate:Math.min(120,Math.max(1,(b-a+1)*1000/ms)),latencyMode:'quality'})
    const t=frame.steps,dt=(t[b]-t[a])/(b-a)
    let prev=-1
    for(let i=a;i<=b;i++){
     if(aborted||failed)throw failed||Error('已取消')
     feedback('逐帧渲染　'+(i-a+1)+' / '+(b-a+1))
     changed=true
     if(!await loadFrame(i))throw Error('第 '+(i+1)+' 帧读取失败，请核对筛选参数')
     const time=Math.min(ms-1-(b-i),Math.max(prev+1,Math.round(ms*(t[i]-t[a])/(t[b]-t[a]+dt))))
     prev=time
     const v=new VideoFrame(picture(),{timestamp:time*1000})
     try{encoder.encode(v,{keyFrame:(i-a)%24===0})}finally{v.close()}
     if(encoder.encodeQueueSize>5)await encoder.flush()
    }
    await encoder.flush()
    if(failed||chunks.length!==b-a+1)throw failed||Error('编码帧数异常')
    blob=webm(chunks,w,h,ms)
   }
   if(aborted)throw Error('已取消')
   $('cancelFilm').hidden=true
   feedback('正在保存…')
   const r=await fetch('/media/'+frame.id+'/'+type,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:blob})
   const d=await r.json()
   if(!r.ok)throw Error(d.error)
   feedback('已保存 '+w+' × '+h+' px · '+d.folder+' / '+d.filename)
  }catch(e){feedback(e.message)}
  finally{
   if(encoder&&encoder.state!=='closed')encoder.close()
   if(changed)await loadFrame(index)
   controls.forEach(e=>e.disabled=false);$('cancelFilm').hidden=true;popup.oncancel=null
  }
 }
}
