// Periodic value noise. Wrapping the height field before taking its gradient
// keeps both normal and material properties continuous at UV boundaries.
export function surfaceMaps(size:number,water=false){
 let seed=water?371:739
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const field=new Float32Array(size*size)
 const ease=(x:number)=>x*x*(3-2*x)
 for(let n=4;n<=size;n*=2){
  const grid=Float32Array.from({length:n*n},random)
  const sample=(x:number,y:number)=>grid[(y%n)*n+x%n]
  const weight=water?4/n:Math.sqrt(4/n)
  for(let i=0;i<field.length;i++){
   const x=(i%size)*n/size,y=Math.floor(i/size)*n/size,l=Math.floor(x),t=Math.floor(y)
   const a=ease(x-l),b=ease(y-t)
   const row=(j:number)=>sample(l,j)*(1-a)+sample(l+1,j)*a
   field[i]+=weight*(row(t)*(1-b)+row(t+1)*b-.5)
  }
 }
 const normal=new Uint8Array(size*size*4),mask=new Uint8Array(normal.length)
 const at=(x:number,y:number)=>field[((y+size)%size)*size+(x+size)%size]
 for(let i=0;i<field.length;i++){
  const x=i%size,y=Math.floor(i/size)
  const dx=at(x-1,y)-at(x+1,y),dy=at(x,y-1)-at(x,y+1)
  const scale=127/Math.hypot(dx,dy,1)
  const value=Math.max(0,Math.min(1,.5+field[i]*.65))
  normal[i*4]=128+dx*scale;normal[i*4+1]=128+dy*scale;normal[i*4+2]=128+scale;normal[i*4+3]=255
  mask[i*4]=182+73*value;mask[i*4+1]=151+104*value;mask[i*4+3]=255
 }
 return {normal,mask}
}
