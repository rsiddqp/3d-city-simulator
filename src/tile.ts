export const half=96
export type Batch={positions:number[];uv:number[];colors:number[]}
export const batch=():Batch=>({positions:[],uv:[],colors:[]})
// Clip only boundary triangles. Preserve interpolated colour and texture coordinates.
export function clip(b:Batch){
 const out=batch(),p=b.positions
 function emit(v:number[]){
  out.positions.push(v[0],v[1],v[2]);out.colors.push(v[3],v[4],v[5]);out.uv.push(v[6],v[7])
 }
 for(let i=0;i<p.length;i+=9){
  const l=Math.min(p[i],p[i+3],p[i+6]),r=Math.max(p[i],p[i+3],p[i+6])
  const t=Math.min(p[i+2],p[i+5],p[i+8]),d=Math.max(p[i+2],p[i+5],p[i+8])
  if(l>=half||r< -half||t>=half||d< -half)continue
  if(l>=-half&&r<=half&&t>=-half&&d<=half){
   for(let j=i;j<i+9;j++){out.positions.push(p[j]);out.colors.push(b.colors[j])}
   for(let j=i/3*2;j<i/3*2+6;j++)out.uv.push(b.uv[j])
   continue
  }
  let ring=[i,i+3,i+6].map(j=>[...p.slice(j,j+3),...b.colors.slice(j,j+3),...b.uv.slice(j/3*2,j/3*2+2)])
  for(const axis of [0,2])for(const sign of [-1,1]){
   const next:number[][]=[]
   let a=ring.at(-1)!
   for(const v of ring){
    const x=sign*a[axis]-half,y=sign*v[axis]-half
    if(x*y<0)next.push(a.map((n,k)=>n+(v[k]-n)*x/(x-y)))
    if(y<=0)next.push(v)
    a=v
   }
   ring=next
  }
  for(let j=2;j<ring.length;j++){emit(ring[0]);emit(ring[j-1]);emit(ring[j])}
 }
 return out
}
