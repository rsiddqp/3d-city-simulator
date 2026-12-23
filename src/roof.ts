type Point={x:number;y:number}
// Use a local ridge along the longest edge. Reject concave outlines so a
// roof fan can never close a courtyard or extend over a neighbouring road.
export function ridge(points:Point[],type:number,height:number){
 if(!type||points.length<3||points.length>18||height<1)return
 let sign=0,len=0,ux=0,uy=0
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],c=points[(i+2)%points.length]
  const dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)
  const cross=dx*(c.y-b.y)-dy*(c.x-b.x)
  if(Math.abs(cross)>.001){
   if(sign&&sign!==Math.sign(cross))return
   sign=Math.sign(cross)
  }
  if(l>len){len=l;ux=dx/l;uy=dy/l}
 }
 if(!sign)return
 const u=points.map(p=>p.x*ux+p.y*uy),v=points.map(p=>p.y*ux-p.x*uy)
 const low=Math.min(...v),high=Math.max(...v),mid=(low+high)/2
 if(high-low<1.8)return
 const hits:number[]=[]
 for(let i=0;i<u.length;i++){
  const j=(i+1)%u.length
  if((v[i]>mid)!==(v[j]>mid))hits.push(u[i]+(u[j]-u[i])*(mid-v[i])/(v[j]-v[i]))
 }
 if(hits.length!==2)return
 const center=(hits[0]+hits[1])/2
 const run=Math.max(0,Math.abs(hits[1]-hits[0])/2-(type===1?0:(high-low)*.46))
 const rise=Math.min(5,height*.37,(high-low)*.24)
 return {rise,points:u.map((val,i)=>{
  const x=type===3?center:Math.max(center-run,Math.min(center+run,val))
  return type===4?{...points[i],lift:rise*(v[i]-low)/(high-low)}:{x:x*ux-mid*uy,y:x*uy+mid*ux,lift:rise}
 })}
}
