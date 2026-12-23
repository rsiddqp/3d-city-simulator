// Stacked parts often describe the very same facade in opposite directions.
// Register only exposed height intervals, preserving the taller part above it.
type Band=[number,number]
export class WallCoverage{
 private edges=new Map<string,Band[]>()
 claim(a:{x:number;y:number},b:{x:number;y:number},bottom:number,top:number){
  const p=Math.round(a.x*1000)+','+Math.round(a.y*1000)
  const q=Math.round(b.x*1000)+','+Math.round(b.y*1000)
  const key=p<q?p+'|'+q:q+'|'+p
  const used=this.edges.get(key)
  if(!used){this.edges.set(key,[[bottom,top]]);return [[bottom,top]] as Band[]}
  let free:Band[]=[[bottom,top]]
  for(const [lo,hi] of used){
   const next:Band[]=[]
   for(const [a,b] of free){
    if(b<=lo||a>=hi)next.push([a,b])
    else{
     if(a<lo)next.push([a,lo])
     if(b>hi)next.push([hi,b])
    }
   }
   free=next
   if(!free.length)break
  }
  used.push(...free)
  return free
 }
}
