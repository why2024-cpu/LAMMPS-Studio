// Physical project values are always in Å, independent of the editor display.
function lengthFactor(key){
 if(p.lengthUnit!=='planes')return 1
 const isTool=['R','topRadius','bottomRadius','h','nose','span'].includes(key)
 if(!isTool&&!['L','topL','W','H','newton','fixed','bath'].includes(key))return 1
 const axis=['L','topL','R','topRadius','bottomRadius','nose'].includes(key)?0:['W','span'].includes(key)?1:2
 return layerSpacing(info.catalog.solids[isTool?p.tip:p.sub],cuts[isTool?'001':p.orient][axis])
}
function shown(key){return +(p[key]/lengthFactor(key)).toFixed(8)}
const direction=v=>'['+v.join(' ')+']'
function orientLabels(){
 return Object.fromEntries(Object.entries(cuts).map(([k,[x,y,z]])=>[k,'('+z.join('')+') · X '+direction(x)]))
}
function unitsPanel(){
 return group('尺寸单位')+field('lengthUnit','长度单位',{angstrom:'埃 · Å',planes:'原子层数 · 平均间距'})+
 (p.lengthUnit==='planes'?'<p class="note">基底 X / Y / Z 每层 '+['L','W','H'].map(k=>+lengthFactor(k).toFixed(4)).join(' / ')+' Å。磨粒按自身晶格换算。层数为等效长度，截断后的实际个数请以填充为准。</p>':'')
}
function countPanel(){
 return '<details id="byCount"><summary>按基底原子总数估算尺寸</summary><p id="estimateN"></p><label class="row">目标原子数<input type="number" id="targetN" min="1" step="1" placeholder="输入正整数"></label><button class="secondary" id="scaleN">等比例调整基底</button><p>按晶体体密度估算，层厚和上底同步缩放。磨粒及其位置不变，请重新核对轨迹。水等按实际分子个数设置。</p></details>'
}
function materialFinder(){
 return '<details id="materialFinder"><summary>检索并添加材料</summary><input type="search" class="searchInput" id="findMat" placeholder="材料名、化学式或元素"><select id="chooseMat" class="searchInput"></select><label class="row" id="targetRole">填充至<select class="searchInput" id="chooseRole"><option value="sub">基底</option><option value="tip">磨粒</option></select></label><label class="row" id="targetMolecules">分子总数<input type="number" min="0" step="1" class="searchInput" id="molN" value="1"></label><button class="secondary" id="useMat">应用所选材料</button><p>固体材料指定磨粒或基底。分子数设置为 0 可移除该环境组分。</p></details>'
}
function setupFinder(){
 const liq={argon:'氩离子 · Ar⁺ · Argon',water:'水 · H₂O',peroxide:'过氧化氢 · H₂O₂',oxygen:'氧气 · O₂'}
 const list=$('chooseMat')
 list.onchange=()=>{
  const wet=Object.hasOwn(liq,list.value)
  $('targetRole').hidden=wet;$('targetMolecules').hidden=!wet
  $('useMat').disabled=!list.value
  if(wet)$('molN').value=p[list.value]||1
 }
 const clean=s=>s.toLowerCase().replaceAll('₂','2')
 $('findMat').oninput=()=>{
  list.replaceChildren()
  for(const [k,t] of Object.entries({...mats,...liq})){
   if(clean(t+' '+translateText(t)+' '+k).includes(clean($('findMat').value)))list.add(new Option(t,k))
  }
  list.onchange()
 }
 $('findMat').oninput()
 $('useMat').onclick=()=>{
  const wet=Object.hasOwn(liq,list.value)
  if(!wet&&p.argon>0&&$('chooseRole').value==='tip')return warn('请先将氩离子数设为 0')
  const el=$(wet?list.value:$('chooseRole').value)
  if(wet&&(!Number.isInteger($('molN').valueAsNumber)||$('molN').valueAsNumber<0))return warn('分子总数需为非负整数')
  el.value=wet?$('molN').value:list.value
  el.dispatchEvent(new Event('input'))
  ;($(el.id)||el).scrollIntoView({block:'center'})
 }
}
function modelTools(){
 if($('findMat'))setupFinder()
 if($('scaleN'))$('scaleN').onclick=()=>{
  const n=+$('targetN').value
  if(!Number.isSafeInteger(n)||n<=0)return warn('请输入正整数原子个数')
  const scale=Math.cbrt(n/atomEstimate(p,info.catalog.solids[p.sub]))
  if(!Number.isFinite(scale)||scale<=0)return warn('请先检查基底尺寸')
  if(!allowEdit(()=>$('scaleN').click()))return
  for(const k of ['L','topL','W','H','fixed','bath'])p[k]=+(p[k]*scale).toFixed(7)
  p.newton=+(p.H-p.fixed-p.bath).toFixed(7)
  cloud=null;mode(false);render(0);$('byCount').open=true
 }
 if($('potentialQuery'))$('potentialQuery').oninput=refreshCatalog
}
function refreshCatalog(){
 const d=info.catalog
 if($('estimateN')){
  $('estimateN').textContent=d.solids[p.sub].label+' · 预计 '+Math.round(atomEstimate(p,d.solids[p.sub])).toLocaleString()+' 个原子'
  if($('incline'))$('incline').textContent=p.topL<p.L?'斜面与底面夹角 '+(Math.atan2(p.H,p.L-p.topL)*180/Math.PI).toFixed(2)+'° · 沿 Y 拉伸':'上底应小于下底'
 }
 if(!$('potentialQuery'))return
 const query=$('potentialQuery').value.trim().toLowerCase().replaceAll('₂','2')
 const wet=p.water+p.oxygen+p.peroxide>0
 const elements=[...new Set([...atomsOf(d.solids[p.sub]),...(p.argon>0?[]:atomsOf(d.solids[p.tip])),...(wet?['O']:[]),...(p.water+p.peroxide?['H']:[])])]
 const all=d.potentials.filter(t=>[t.file,t.style,t.note,translateText(t.note||''),t.elements.join(' '),t.elements.includes('H')?'水 water H2O H2O2 过氧化氢 hydrogen peroxide 氧气 oxygen O2':'',t.file==='BNC.tersoff'?'cBN 立方氮化硼':''].join(' ').toLowerCase().replaceAll('₂','2').includes(query))
 const sel=$('potential')
 sel.replaceChildren(new Option('自动匹配','auto'))
 const ok=t=>(!p.argon||t.style==='tersoff')&&t.available&&(!wet||t.style==='reaxff')&&elements.every(e=>t.elements.includes(e))
 for(const t of d.potentials)if(all.includes(t)||p.potential===t.file){
  const opt=new Option(t.file+(ok(t)?t.manual?' · 试算':'':' · 不匹配'),t.file)
  opt.disabled=!ok(t);opt.title=t.note||t.elements.join('/');sel.add(opt)
 }
 sel.value=p.potential
 const list=$('potentialList');list.replaceChildren()
 for(const t of all){
  const row=document.createElement('button')
  row.type='button';row.className='potRow';row.disabled=!ok(t)
  row.textContent=t.file+' · '+(t.note||t.elements.join(' / '))+(ok(t)?'':t.available?'（不匹配）':'（缺文件）')
  row.onclick=()=>{sel.value=t.file;sel.dispatchEvent(new Event('input'))}
  list.append(row)
 }
 if(!all.length)list.textContent='无检索结果'
 $('potSummary').textContent='当前元素 '+elements.join(' / ')+(p.argon?' + Ar⁺ (ZBL)':'')+' · '+all.filter(ok).length+' 个检索结果覆盖当前体系'
 $('axes').textContent=cuts[p.orient].map((v,i)=>'XYZ'[i]+' '+direction(v)).join('　')+'。Z 为顶面法向，X 为划擦方向。'
}
function pathNote(){
 if(p.operation==='indent')return '沿 −Z 下压，保持指定深度后沿 +Z 返回初始位置。'
 if(!(p.speed>0))return 'X 速度须大于零'
 const f=v=>+v.toFixed(4),end=p.x+p.distance,dz=rise(p)
 return '下压行程 '+f(p.gap+p.depth)+' Å，X 行程 '+p.distance+' Å，Z 位移 '+f(dz)+' Å。倾角 '+f(Math.atan2(p.vz,p.speed)*180/Math.PI)+'°。终点 X = '+f(end)+' Å，名义深度 '+f(p.depth-dz)+' Å。'+(p.base==='wedge'?'斜面下按磨粒底端中心估计，起止局部深度 '+f(localTop(p,p.x)-p.H+p.depth)+' / '+f(localTop(p,end)-p.H+p.depth-dz)+' Å。':'')+'负深度表示抬离表面。'
}
