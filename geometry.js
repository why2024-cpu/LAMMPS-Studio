// Shared XZ profile, measured from the physical bottom of the fillet.
function profile(p){
 const r=p.nose,A=p.included*Math.PI/360,s=Math.sin(A),c=Math.cos(A)
 const low=r-r/s,mid=(p.h+low)/2,half=(p.h-low)*Math.tan(A)/2
 const tangent=r*(1-s),valid=p.included>=20&&p.included<=150&&r>0&&r<(p.h-low)*s/2&&p.span>=3
 const arc=Array.from({length:49},(_,i)=>{
  const t=(i/24-1)*(Math.PI/2-A)
  return [r*Math.sin(t),r*(1-Math.cos(t))]
 })
 return {low,mid,half,tangent,valid,s,c,points:[...arc,[half,mid],[0,p.h],[-half,mid]]}
}
function cutterRegions(p){
 const {x,y,H,gap,h,nose,span}=p,z=H+gap
 const {low,tangent,s,c}=profile(p),y0=y-span/2,y1=y+span/2
 const lines=[
  ['clip','block','INF','INF',y0,y1,z+tangent,z+h],
  ['roundTip','cylinder','y',x,z+nose,nose,y0,y1]
 ]
 for(const sign of [-1,1]){
  lines.push(['bottom'+(sign+1),'plane',x,y,z+low,sign*c,0,s])
  lines.push(['upper'+(sign+1),'plane',x,y,z+h,sign*c,0,-s])
 }
 lines.push(['facet','intersect',5,'clip','bottom0','bottom2','upper0','upper2'],['cutter','union',2,'facet','roundTip'])
 return lines.map(t=>'region '+t.join(' ')+' units box').join('\n')
}
if(typeof module!=='undefined')module.exports={profile,cutterRegions}
