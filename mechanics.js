// Local kinematics with a reference-neighbor least-squares fit.
const diff=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const transpose=m=>m[0].map((_,j)=>m.map(row=>row[j]))
const dev=([x,y,z,xy,xz,yz])=>Math.sqrt(((x-y)**2+(y-z)**2+(z-x)**2)/6+xy**2+xz**2+yz**2)
const sym=['xx','yy','zz','xy','xz','yz']
function fit(a,b,near,now){
 if(near.length<4)return null
 const old=near.map(t=>diff(t,b)),cur=near.map(t=>diff(now.get(t[6]),a))
 const x=transpose(old),y=transpose(cur),v=x.map(r=>x.map(t=>dotAll(r,t)))
 const adj=[cross(v[1],v[2]),cross(v[2],v[0]),cross(v[0],v[1])],det=dot(v[0],adj[0])
 if(det<=1e-9*(v[0][0]+v[1][1]+v[2][2])**3)return null
 const F=y.map(row=>{
  const product=x.map(r=>dotAll(row,r))
  return adj.map(col=>dot(product,col)/det)
 })
 let d2=0
 for(let i=0;i<old.length;i++)for(let k=0;k<3;k++)d2+=(dot(F[k],old[i])-cur[i][k])**2
 const [u,w,z]=transpose(F),E=[dot(u,u)-1,dot(w,w)-1,dot(z,z)-1,dot(u,w),dot(u,z),dot(w,z)].map(t=>t*.5)
 return {d2,local:d2/near.length,shear:dev(E),vol:(E[0]+E[1]+E[2])/3,...Object.fromEntries(sym.map((k,i)=>['e'+k,E[i]]))}
}
function dotAll(a,b){let sum=0;for(let i=0;i<a.length;i++)sum+=a[i]*b[i];return sum}
function neighbors(atoms,r){
 if(!Number.isFinite(r)||r<.5||r>12)throw Error('邻域半径应为 0.5–12 Å')
 const bins=new Map()
 function cell(t){return [Math.floor(t[0]/r),Math.floor(t[1]/r),Math.floor(t[2]/r)]}
 for(const a of atoms){
  const key=cell(a).join(',')
  if(!bins.has(key))bins.set(key,[])
  bins.get(key).push(a)
 }
 return a=>{
  const [x,y,z]=cell(a),near=[]
  for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++)for(let k=z-1;k<=z+1;k++){
   const arr=bins.get(i+','+j+','+k)
   if(arr)for(const b of arr)if(a[6]!==b[6]&&(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2<=r*r)near.push(b)
  }
  return near
 }
}
function axisAngle(q,direction,axis){
 const [w,x,y,z]=q
 const R=[[1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y)],[2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x)],[2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)]]
 const [a,b,c]=R[axis].map(Math.abs).sort((u,v)=>v-u)
 const cos=direction==='a100'?a:direction==='a110'?(a+b)/Math.SQRT2:(a+b+c)/Math.sqrt(3)
 return Math.acos(Math.min(1,cos))*180/Math.PI
}
function temperature(a,near,real,mass){
 if(a[4]===1)return null
 const atoms=[a,...near.filter(t=>t[4]!==1)]
 if(atoms.length<4)return null
 let M=0,momentum=[0,0,0]
 for(const t of atoms){
  const m=mass[t[3]]
  if(!m||!t.fields)return null
  M+=m
  for(let k=0;k<3;k++)momentum[k]+=m*t.fields[k]
 }
 const com=momentum.map(x=>x/M)
 let sum=0
 for(const t of atoms){
  const v=diff(t.fields,com)
  sum+=mass[t[3]]*dot(v,v)
 }
 return sum*1.036426965e-4*(real?1e6:1)/(3*(atoms.length-1)*8.617333262e-5)
}
function mechanical(a,field,real,volume){
 const f=a.fields,energy=real?1/23.06054783:1
 if(field==='pe')return f[3]*energy
 if(field==='ke')return f[4]*energy
 if(field==='total')return (f[3]+f[4])*energy
 if(!volume||volume<=0)throw Error('请输入每原子参考体积 Å³')
 const s=f.slice(5,11).map(t=>t*(real?.000101325:.0001)/volume)
 return field==='mises'?Math.sqrt(3)*dev(s):field==='pressure'?-(s[0]+s[1]+s[2])/3:s[sym.indexOf(field)]
}
module.exports={fit,neighbors,axisAngle,temperature,mechanical,diff}
