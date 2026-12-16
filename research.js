const modules={
 removal:['材料去除',{}],
 pile:['堆积与流动',{pile:'隆起堆积区域',flow:'主流动方向',rise:'表面相对高度'}],
 displacement:['原子位移',{length:'总位移',dx:'X 分量',dy:'Y 分量',dz:'Z 分量',lateral:'面内位移'}],
 coord:['配位数',{cn:'当前配位数',deltaCN:'配位数变化'}],
 structure:['晶体结构与取向',{phase:'PTM 局部结构',transition:'结构转变',rmsd:'模板 RMSD',a100:'〈100〉取向夹角',a110:'〈110〉取向夹角',a111:'〈111〉取向夹角'}],
 damage:['亚表面损伤',{coordDamage:'四配位偏离',local:'非仿射残差均值',shear:'局部剪切应变'}],
 strain:['应变与非仿射变形',{shear:'剪切应变',vol:'平均正应变',d2:'D²min',local:'D²min / 邻居数',exx:'Eₓₓ',eyy:'Eᵧᵧ',ezz:'Ezz',exy:'Eₓᵧ',exz:'Eₓz',eyz:'Eᵧz'}],
 stress:['原子应力',{mises:'von Mises 应力',pressure:'静水压力（压正）',xx:'σₓₓ',yy:'σᵧᵧ',zz:'σzz',xy:'σₓᵧ',xz:'σₓz',yz:'σᵧz'}],
 thermal:['温度与能量',{temperature:'邻域温度',pe:'原子势能',ke:'原子动能',total:'动能 + 势能'}]
}
const phases=['未匹配','FCC','HCP','BCC','ICO','SC','立方金刚石型','六方金刚石型','石墨烯']
const palette=['#8492a8','#3b93c7','#eda339','#dd505e','#0a9c88','#9057ca','#2561d5','#cc5c98','#b89a39','#76524a','#2ca1b4','#a65ad4']
function catText(field,k){
 if(field==='phase')return phases[k]||'未匹配'
 if(field==='transition')return phases[Math.floor(k/10)]+' → '+phases[k%10]
 if(field==='flow')return ['低于阈值','+X','−X','+Y','−Y','+Z','−Z'][k]
 if(field==='pile')return ['轨迹带内','+Y 侧','−Y 侧'][k]
 return (field==='deltaCN'?'ΔCN ':'CN ')+k
}
function valueColor(v,stats){
 if(v==null)return '#93a5b8'
 if(stats.categorical)return palette[((v%palette.length)+palette.length)%palette.length]
 const [lo,hi]=stats.range,t=hi===lo?.5:Math.min(1,Math.max(0,(v-lo)/(hi-lo)))
 return 'hsl('+(222-222*t)+',78%,48%)'
}
function pickMode(){
 return '<div id="moduleBar"><span>分析工具</span><select id="module">'+[['材料去向与运动','removal','pile','displacement'],['微观结构与损伤','coord','structure','damage'],['力学与热学','strain','stress','thermal']].map(([name,...keys])=>'<optgroup label="'+name+'">'+keys.map(k=>'<option value="'+k+'">'+modules[k][0]+'</option>').join('')+'</optgroup>').join('')+'</select><small id="moduleUnit"></small></div>'
}
function researchFields(mode,field,model,frames){
 const select=(k,t,items)=>'<label class="row">'+t+'<select id="'+k+'">'+Object.entries(items).map(([v,n])=>'<option value="'+v+'" '+(v===field||k==='sliceAxis'&&v==='1'||k==='axis'&&v==='2'?'selected':'')+'>'+n+'</option>').join('')+'</select></label>'
 const num=(k,t,v='',step='any',min='')=>'<label class="row">'+t+'<input id="'+k+'" type="number" value="'+v+'" step="'+step+'" min="'+min+'" placeholder="不限"></label>'
 const toggle=(k,t,checked=false)=>'<label class="toggle minor"><input type="checkbox" id="'+k+'" '+(checked?'checked':'')+'>'+t+'</label>'
 const isCN=mode==='coord'||field==='coordDamage',dam=mode==='damage',ref=['strain','damage','displacement','pile'].includes(mode)||['deltaCN','transition'].includes(field)
 const si=model.sub==='SiC',radius=model.sub==='cBN'?1.97:si?2.2:model.sub==='C'?1.9:2.85
 let html=select('field','物理量',modules[mode][1])
 if(ref)html+=num('reference','参考帧（1–'+frames+'）',1,1,1)
 if(isCN)html+=num('radius','近邻半径 / Å',radius,.05,.5)
 if(mode==='coord')html+=select('neighborType','配位种类',{all:'所有近邻',unlike:'异种原子',same:'同种原子'})+toggle('allNeighbors','包括磨粒与环境近邻')
 if(field==='flow')html+=num('motion','最小位移 / Å',.5,.1,0)
 if(field==='pile')html+=num('rise','最小隆起 / Å',0,.1,0)+num('band','轨迹带半宽 / Å',model.shape==='rounded'?model.span/2:model.shape==='frustum'?model.bottomRadius:model.R,.5,0)
 if(mode==='pile'||mode==='displacement')html+=toggle('vectors','显示位移箭头',field==='flow')+num('gain','箭头倍率',1,.5,.1)
 if(mode==='structure'){
  html+=num('rmsd','匹配上限 RMSD',.12,.01,.01)
  if(field.startsWith('a'))html+=select('axis','试样方向',{0:'X · 划擦',1:'Y · 横向',2:'Z · 法向'})
 }
 if(mode==='strain'||dam&&!isCN||field==='temperature')html+=num('radius','邻域半径 / Å',field==='temperature'?5:si?3.5:4.2,.1,.5)
 if(dam){
  if(!isCN)html+=num('damageLimit',field==='shear'?'应变阈值':'残差阈值 / Å²',field==='shear'?.15:.25,.01,0)
  html+=num('skip','排除顶层 / Å',2,.5,0)+num('margin','排除侧缘 / Å',3,.5,0)+num('bin','深度分箱 / Å',2,.5,.1)
 }
 if(mode==='stress')html+=num('volume','原子体积 / Å³',({cBN:3.615**3/8,Si:20.023935,SiC:10.357381,C:5.673,SiO2:15.294237})[model.sub]||'',.01,.001)
 const category=['phase','transition','cn','deltaCN','flow','pile','coordDamage'].includes(field)
 if(category)html+='<label class="row">筛选类别<select id="pick"><option value="">全部</option></select></label>'
 if(!category||mode==='coord'){
  html+='<div class="row rangeRow"><span id="rangeTitle">范围</span><input type="number" id="from" step="any" placeholder="下限"><span>至</span><input type="number" id="to" step="any" placeholder="上限"></div>'
 }
 if(!dam)html+=toggle('onlyNewton','仅分析初始牛顿层',mode==='thermal'||mode==='strain'||mode==='stress')
 html+='<details><summary>剖切与色标</summary>'+toggle('slice','启用剖切')+select('sliceAxis','法线方向',{1:'Y · XZ 截面',0:'X · YZ 截面',2:'Z · XY 截面'})+num('center','中心坐标 / Å',model.y)+num('width','切片厚度 / Å',5,.5,.1)
 if(!category)html+=num('lockMin','固定色标下限')+num('lockMax','固定色标上限')
 html+='</details>'
 const note={pile:field==='pile'?'筛选与基底相连、向上移动且高于原表面的原子。按与轨迹中心线的 Y 距离区分两侧。':'按位移绝对值最大的分量判断主流向。箭头从参考位置指向当前原子。',displacement:'按原子 ID 对齐参考帧。正负分量保留方向，未扣除整体漂移。',coord:'球形近邻计数。SiC 建议同时比较异种与同种近邻。半径请按径向分布第一谷校准。',structure:'PTM 只匹配局部几何模板。未匹配包含表面和畸变，不能直接判定非晶或高压相。取向角仅对立方金刚石型计算，取等价晶向的最小夹角。',damage:'只统计原牛顿层内、当前低于原表面的原子。按参考深度分箱。P95 为候选原子的深度分位数，不等同于连续损伤层厚度。',strain:'参考邻域最小二乘拟合形变梯度，输出 Green–Lagrange 应变及非仿射残差。邻居不足或矩阵奇异时排除。',stress:'位形维里应力除以参考原子体积，拉伸为正。表面和相变区体积仅作近似。',thermal:field==='temperature'?'剔除固定原子，扣除局部质心速度，至少 4 个基底原子。显示邻域瞬时动温，建议多帧平均。':'按单原子能量统计。多体势能为求解器的原子分摊值。'}
 return html+'<p class="note">'+note[mode]+'</p>'
}
function researchOptions(){
 const opt={mode:$('module').value,element:$('species').value,exclude:$('exclude').checked}
 for(const el of $('research').querySelectorAll('input,select')){
  if(el.type==='checkbox')opt[el.id]=el.checked
  else if(el.type==='number'||['pick','axis','sliceAxis'].includes(el.id)){
   if(el.id==='radius'&&(unitValue(el)<.5||unitValue(el)>12))throw Error('邻域半径应为 '+units.fmt('length',.5)+'–'+qty('length',12))
   if(el.validity.badInput||el.validity.rangeUnderflow||el.validity.rangeOverflow)throw Error('请检查输入范围 · '+el.id)
   opt[el.id]=unitValue(el)
  }else opt[el.id]=el.value
 }
 if('reference'in opt)opt.reference--
 if(opt.radius===null||opt.motion===null||opt.damageLimit===null||opt.margin===null||opt.skip===null||opt.bin===null||opt.width===null||opt.radius===null||opt.rmsd===null||opt.rmsd>.15)throw Error('检查半径、分箱和取向参数，RMSD 上限为 0.15')
 if((opt.lockMin!=null||opt.lockMax!=null)&&!(opt.lockMin!=null&&opt.lockMax>opt.lockMin))throw Error('请填写递增的两个色标值')
 return opt
}
function researchStats(d,opt){
 const s=d.stats,kind=MDUnits.dimension(opt.mode,opt.field),fmt=x=>qty(kind,x),unit=unitName(kind)
 const row=(t,v)=>'<div><span>'+t+'</span><b>'+v+'</b></div>'
 $('moduleUnit').textContent=modules[opt.mode][1][opt.field]+(unit?' · '+unit:'')
 $('metricTitle').textContent=modules[opt.mode][1][opt.field]+(unit?' · '+unit:'')
 let lines=row('选中',s.selected+' 个')+row('无效邻域',s.invalid+' 个')
 if(s.categorical){
  const pick=$('pick'),prev=pick.value,keys=Object.keys(s.bins).map(Number).sort((a,b)=>a-b)
  if(prev!==''&&!keys.includes(+prev))keys.push(+prev)
  pick.length=1
  for(const k of keys){
   const t=catText(opt.field,k)
   pick.add(new Option(t,String(k)))
   lines+=row('<i style="color:'+painted(k,s)+'">●</i> '+t,(s.bins[k]||0)+' 个')
  }
  pick.value=prev
 }else lines+=row('最小值',fmt(s.min))+row('平均值',fmt(s.average))+row('最大值',fmt(s.max))+'<div class="scaleBar"></div>'+'<div class="unitRange"><span>'+fmt(s.range[0])+'</span><span>'+fmt(s.range[1])+'</span></div>'
 if(s.profile){
  lines+=row('深度 P95',qty('length',s.p95))+row('最大深度',qty('length',s.maxDepth))+'<small>深度分箱 · 候选占比</small>'
  for(const [z,n,m] of s.profile)lines+='<div class="depthBar" style="--pct:'+m*100/n+'%"><span>'+qty('length',z)+'</span><b>'+m+' / '+n+' · '+units.fmt('ratio',100*m/n,3)+'%</b></div>'
 }
 $('numbers').innerHTML=lines
 const bar=$('numbers').querySelector('.scaleBar'),paint=display.paint
 if(bar&&paint?.mode==='gradient')bar.style.background='linear-gradient(90deg,'+paint.low+','+paint.high+')'
 if(bar&&paint?.mode==='flat')bar.hidden=true
 $('meaning').textContent=s.framesource==='reconstructed'?'基于保存坐标重算。':s.categorical?'各类别数量为类别筛选前统计。':'色标可在“剖切与色标”中固定。'
 $('summary').innerHTML=[['模拟时间',qty('time',d.step*d.model.dt/1000,7)],['基底原子',s.substrate],['选中原子',s.selected],[s.profile?'深度 P95':s.categorical?'类别数':'平均值',s.profile?qty('length',s.p95):s.categorical?Object.keys(s.bins).length:fmt(s.average)]].map(([t,v])=>'<div><small>'+t+'</small><b>'+v+'</b></div>').join('')
}
