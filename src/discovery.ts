import {distance,type Location} from './geo.ts'
import type {Place} from './places.ts'
export type Pin={place:Place;x:number;y:number;meters:number;priority:number}
export type Rect={left:number;top:number;right:number;bottom:number}
export function overlaps(a:Rect,b:Rect,gap=0){return a.left<b.right+gap&&a.right>b.left-gap&&a.top<b.bottom+gap&&a.bottom>b.top-gap}
/** Choose world-space pins by screen collision, not simply the nearest N coordinates.
 * Fixed label bounds intentionally leave space between pointers. */
export function choosePins(candidates:Pin[],width:number,height:number,obstacles:Rect[],limit:number,retained:Set<string>,targetId?:string){
 const mobile=width<650,w=mobile?136:184,h=mobile?39:47
 const priority=(p:Pin)=>(p.place.id===targetId?-1000:0)+p.priority+p.meters-(retained.has(p.place.id)?16:0)
 const selected:Pin[]=[],rects=[...obstacles]
 for(const p of [...candidates].sort((a,b)=>priority(a)-priority(b)||a.place.id.localeCompare(b.place.id))){
  const r={left:p.x-w/2,right:p.x+w/2,top:p.y-h-10,bottom:p.y}
  if(r.left<6||r.right>width-6||r.top<5||r.bottom>height-5||rects.some(q=>overlaps(r,q,5)))continue
  selected.push(p);rects.push(r);if(selected.length>=limit)break
 }
 return selected
}
export function discoveryCandidates(places:Place[],position:Location,radius:number,category:string,query:string,targetId?:string){
 const q=query.trim().toLowerCase(),pad=radius/88000
 return places.filter(p=>p.id===targetId||((category==='all'||p.category===category)&&(!q||(p.title+' '+p.kind+' '+(p.address||'')).toLowerCase().includes(q))&&Math.abs(p.location.lng-position.lng)<pad&&Math.abs(p.location.lat-position.lat)<pad)).map(place=>({place,meters:distance(position,place.location)})).filter(p=>p.meters<=(p.place.id===targetId?Math.max(radius,260):radius)).sort((a,b)=>{
  const weight=(x:typeof a)=>x.meters+(x.place.id===targetId?-1000:x.place.category==='events'?-24:x.place.category==='culture'?-10:0)
  return weight(a)-weight(b)
 }).slice(0,85)
}
