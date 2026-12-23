import type {Location} from './geo.ts'

type Edge={a:Location;b:Location;start:number;end:number}
const cell=(v:number)=>Math.floor(v*8000)

// Index only sections that made it into the active mesh. Each terrain
// rebuild swaps its own index into use together with its geometry.
export class Guardrails{
 private cells=new Map<string,Edge[]>()
 add(a:Location,b:Location,start:number,end:number){
  const edge={a,b,start,end},pad=.5/87000
  for(let x=cell(Math.min(a.lng,b.lng)-pad);x<=cell(Math.max(a.lng,b.lng)+pad);x++)
   for(let z=cell(Math.min(a.lat,b.lat)-pad);z<=cell(Math.max(a.lat,b.lat)+pad);z++){
    const key=x+':'+z,list=this.cells.get(key)??[]
    list.push(edge);this.cells.set(key,list)
   }
 }
 blocks(p:Location,height:number,radius=.32){
  const edges=this.cells.get(cell(p.lng)+':'+cell(p.lat))
  if(!edges)return false
  const scale=111195*Math.cos(p.lat*Math.PI/180)
  for(const {a,b,start,end} of edges){
   const dx=(b.lng-a.lng)*scale,dz=(b.lat-a.lat)*111195
   const x=(p.lng-a.lng)*scale,z=(p.lat-a.lat)*111195
   const t=Math.min(1,Math.max(0,(x*dx+z*dz)/(dx*dx+dz*dz||1)))
   if(Math.abs(height-start-t*(end-start))<1.1&&Math.hypot(x-dx*t,z-dz*t)<radius)return true
  }
  return false
 }
}
