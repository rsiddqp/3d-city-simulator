import {alignWesternCrossings,stationLanding,type Crossing} from './western-crossings.ts'
import {halfWidth} from './evan-walker.ts'
import {laneIndex} from './driving.ts'
import type {Location} from './geo.ts'
import type {StreetSegment} from './traffic.ts'

// OpenMapTiles layer is an ordering, not a height. Estimate one clearance
// per layer and limit the approach grade on short spans.
export type Profile={crossing?:Crossing;start:number;end:number;limit:number;crest:number;shared?:boolean;scale?:number;capA?:number;capB?:number;flush?:[number,number][]}
type Node={cost:number;cap:number;crest?:number;edges:{to:Node;length:number}[]}
export function gradeBridges(segments:StreetSegment[]){
 const nodes=new Map<string,Node>()
 // A change of layer along a ramp is not an abutment. Only a shared
 // endpoint joins levels. Lines merely crossing in plan stay independent.
 const key=(s:StreetSegment,p:Location)=>[s.kind,p.lng.toFixed(6),p.lat.toFixed(6)].join('/')
 function node(s:StreetSegment,p:Location){
  const id=key(s,p)
  let n=nodes.get(id)
  if(!n){n={cost:Infinity,cap:Infinity,edges:[]};nodes.set(id,n)}
  return n
 }
 const spans=segments.filter(s=>s.bridge)
 for(const s of spans){
  const a=node(s,s.a),b=node(s,s.b)
  if(s.kind==="path"){if(stationLanding(s.a))a.cost=0;if(stationLanding(s.b))b.cost=0}
  a.edges.push({to:b,length:s.length})
  b.edges.push({to:a,length:s.length})
 }
 if(!spans.length)return
 const ends=new Set(spans.flatMap(s=>[s.a.lng,s.b.lng]))
 for(const s of segments)if(!s.bridge){
  for(const p of [s.a,s.b]){
   if(!ends.has(p.lng))continue
   const n=nodes.get(key(s,p))
   if(n)n.cost=0
  }
 }
 // Propagate distances from abutments through internal vertices. Cycles
 // with no abutment stay at their layer height.
 const queue=[...nodes.values()].filter(n=>n.cost===0||n.edges.every(e=>e.to===n.edges[0].to))
 for(const n of queue)n.cost=0
 for(let i=0;i<queue.length;i++){
  const n=queue[i]
  for(const {to,length} of n.edges){
   const cost=n.cost+length
   if(cost<to.cost&&cost<220){to.cost=cost;queue.push(to)}
  }
 }
 // Use a shared crest across a connected span, so splitting an edge
 // at a tile vertex cannot introduce an artificial dip in the surface.
 for(const n of nodes.values()){
  if(n.crest!==undefined)continue
  const group=[n];n.crest=0
  let crest=0
  for(let i=0;i<group.length;i++){
   const u=group[i]
   for(const {to,length} of u.edges){
    crest=Math.max(crest,(u.cost+length+to.cost)/2)
    if(to.crest===undefined){group.push(to);to.crest=0}
   }
  }
  for(const u of group)u.crest=crest
 }
 for(const s of spans){
  const a=node(s,s.a),b=node(s,s.b),start=a.cost,end=b.cost
  s.profile={start,end,crest:node(s,s.a).crest!,limit:5.6*Math.max(1,Math.min(4,s.layer||1))}
  a.cap=Math.min(a.cap,deckHeight(s,0))
  b.cap=Math.min(b.cap,deckHeight(s,s.length))
 }
 // A short pedestrian span may be tagged as a bridge even across an
 // at-grade road. Pin low crossing intervals to the pavement, then propagate
 // the slope limit through the same node graph as the rest of the deck.
 const lanes=laneIndex(segments.filter(s=>!s.bridge))
 for(const s of spans){
  if(s.kind!=='path')continue
  const steps=Math.ceil(s.length),step=s.length/steps
  const flush:[number,number][]=[]
  for(let i=0;i<=steps;i++){
   const t=i/steps,d=i*step
   if(deckHeight(s,d)>3.3)continue
   const p={lng:s.a.lng+(s.b.lng-s.a.lng)*t,lat:s.a.lat+(s.b.lat-s.a.lat)*t}
   if(!lanes(p,r=>Math.abs(Math.sin((r.heading-s.heading)*Math.PI/180))>.3))continue
   const lo=Math.max(0,d-s.width/2-1),hi=Math.min(s.length,d+s.width/2+1)
   const last=flush.at(-1)
   if(last&&lo<=last[1])last[1]=hi
   else flush.push([lo,hi])
  }
  if(!flush.length)continue
  s.profile!.flush=flush
  const a=node(s,s.a),b=node(s,s.b)
  a.cap=Math.min(a.cap,deckHeight(s,0))
  b.cap=Math.min(b.cap,deckHeight(s,s.length))
 }
 // Weld diverging ramps to a common elevation, propagating constraints
 // through short edges so neither side can create a vertical step.
 const pending=[...nodes.values()]
 for(let i=0;i<pending.length;i++){
  const n=pending[i]
  for(const {to,length} of n.edges){
   const cap=n.cap+length*.11
   if(cap<to.cap){to.cap=cap;pending.push(to)}
  }
 }
 for(const s of spans){
  s.profile!.capA=node(s,s.a).cap
  s.profile!.capB=node(s,s.b).cap
 }
 shareCrossSections(spans)
 alignWesternCrossings(spans)
}

// Tiles describe separate lanes of a single viaduct as independent ways.
// Match straight, unbranched chains with common abutments. Use the overlap
// of their runs so every approach still meets the ground at its own end.
function shareCrossSections(spans:StreetSegment[]){
 const eligible=spans.filter(s=>!s.walker)
 const links=new Map<string,StreetSegment[]>()
 const key=(s:StreetSegment,p:Location)=>[s.kind,s.layer,p.lng.toFixed(6),p.lat.toFixed(6)].join('/')
 for(const s of eligible)for(const p of [s.a,s.b]){
  const k=key(s,p),list=links.get(k)??[]
  list.push(s);links.set(k,list)
 }
 const seen=new Set<StreetSegment>()
 const chains=[]
 for(const first of eligible){
  if(seen.has(first))continue
  const parts=[first],ends:Location[]=[]
  seen.add(first)
  let straight=true
  for(const s of parts){
   if(Math.abs(Math.cos((first.heading-s.heading)*Math.PI/180))<.995)straight=false
   for(const p of [s.a,s.b]){
    const neighbours=links.get(key(s,p))!
    if(neighbours.length===1)ends.push(p)
    if(neighbours.length>2)straight=false
    for(const n of neighbours)if(!seen.has(n)){parts.push(n);seen.add(n)}
   }
  }
  if(!straight||ends.length!==2||parts.some(s=>s.profile!.limit!==first.profile!.limit))continue
  const length=parts.reduce((a,s)=>a+s.length,0)
  if(length>=40)chains.push({parts,ends,length,first})
 }
 chains.sort((a,b)=>Number(b.first.kind==='road')-Number(a.first.kind==='road')||b.length-a.length)
 const used=new Set<StreetSegment>()
 for(const ref of chains){
  if(ref.first.kind!=='road'||used.has(ref.first))continue
  const [a,b]=ref.ends,scale=111195*Math.cos(a.lat*Math.PI/180)
  const dx=(b.lng-a.lng)*scale,dy=(b.lat-a.lat)*111195,len=Math.hypot(dx,dy)
  const project=(p:Location)=>((p.lng-a.lng)*scale*dx+(p.lat-a.lat)*111195*dy)/len
  const offset=(p:Location)=>((p.lng-a.lng)*scale*dy-(p.lat-a.lat)*111195*dx)/len
  const group=[ref]
  let start=0,end=len
  for(const other of chains){
   const s=other.first
   if(s===ref.first||used.has(s)||s.layer!==ref.first.layer||Math.abs(other.length-len)>20)continue
   const [l,r]=other.ends.map(project).sort((x,y)=>x-y)
   const [u,v]=other.ends.map(offset)
   if(Math.abs(l)>15||Math.abs(r-len)>15||Math.abs(u-v)>4)continue
   if(!group.some(c=>{
    if(c.first.kind!=='road')return false
    const centre=(offset(c.ends[0])+offset(c.ends[1]))/2
    return Math.max(Math.abs(u-centre),Math.abs(v-centre))<=(s.width+c.first.width)/2+6
   }))continue
   group.push(other);start=Math.max(start,l);end=Math.min(end,r)
  }
  if(group.length===1)continue
  for(const chain of group){
   used.add(chain.first)
   for(const s of chain.parts){
    const x=project(s.a),y=project(s.b)
    s.profile={start:x<y?x-start:end-x,end:x<y?end-y:y-start,limit:ref.first.profile!.limit,
     crest:(end-start)/2,shared:true,scale:Math.abs(y-x)/s.length}
   }
  }
 }
}
export function deckHeight(s:StreetSegment,along:number){
 const g=s.profile
 if(!g)return 0
 const scale=g.scale??1
 const from=g.start+along*scale,to=g.end+(s.length-along)*scale
 // Round the crest when the two approaches meet before the full rise.
 const gap=Number.isFinite(g.crest)?2*(g.crest-Math.min(from,to)):Infinity
 const run=Math.min(from,to)-Math.max(0,12-gap)**2/48
 const t=Math.min(1,Math.max(0,run/(g.limit*14)))
 let ceiling=g.limit
 if(g.flush)for(const [a,b] of g.flush)ceiling=Math.min(ceiling,.10*Math.max(0,a-along,along-b))
 return Math.min(ceiling,g.limit*t*t*(3-2*t),(g.capA??Infinity)+along*.11,(g.capB??Infinity)+(s.length-along)*.11)
}
export function projectSegment(s:StreetSegment,p:Location){
 const scale=111195*Math.cos(p.lat*Math.PI/180)
 const x=(p.lng-s.a.lng)*scale,z=(p.lat-s.a.lat)*111195
 const dx=(s.b.lng-s.a.lng)*scale,dz=(s.b.lat-s.a.lat)*111195
 const t=Math.max(0,Math.min(1,(x*dx+z*dz)/(dx*dx+dz*dz||1)))
 return {along:t*s.length,d:Math.hypot(x-t*dx,z-t*dz)}
}
export function heightOn(s:StreetSegment,p:Location){
 return s.profile?deckHeight(s,projectSegment(s,p).along):0
}
export type Surface={height:number;grade:number;deck?:StreetSegment}
export const ground:Surface={height:0,grade:0}
export function sampleSurface(decks:StreetSegment[],p:Location,previous:number,vehicle:boolean,heading:number,spawn=false,tolerance=.35,margin=0):Surface|undefined{
 let best=Infinity,result:Surface|undefined
 for(const s of decks){
  if(!s.profile||s.kind==='rail'||vehicle&&s.kind!=='road')continue
  const half=s.width/2+margin+(s.kind==='road'&&!vehicle?1.8:0)
  const pad=(s.walker?6:half)/87000
  if(p.lng<Math.min(s.a.lng,s.b.lng)-pad||p.lng>Math.max(s.a.lng,s.b.lng)+pad||p.lat<Math.min(s.a.lat,s.b.lat)-pad||p.lat>Math.max(s.a.lat,s.b.lat)+pad)continue
  const {along,d}=projectSegment(s,p)
  if(d>(s.walker?halfWidth(along/s.length)+margin:half))continue
  const height=deckHeight(s,along),diff=Math.abs(height-previous)
  if(!spawn&&diff>tolerance)continue
  const score=d+(spawn?0:diff*3)
  if(score>=best)continue
  const a=Math.max(0,along-1),b=Math.min(s.length,along+1)
  const grade=(deckHeight(s,b)-deckHeight(s,a))/(b-a)*Math.cos((heading-s.heading)*Math.PI/180)
  result={height,grade,deck:s};best=score
 }
 // Leave the deck only at an approach. Passing below a high span
 // preserves the ground route, including paths without a mapped centreline.
 return result??(previous<=.35||spawn?ground:undefined)
}

export function overhead(decks:StreetSegment[],p:Location,floor:number){
 let ceiling=Infinity
 for(const s of decks){
  if(s.kind==='rail'||!s.profile)continue
  const half=s.width/2+(s.kind==='road'?1.8:0)
  const pad=(s.walker?6:half)/87000
  if(p.lng<Math.min(s.a.lng,s.b.lng)-pad||p.lng>Math.max(s.a.lng,s.b.lng)+pad||p.lat<Math.min(s.a.lat,s.b.lat)-pad||p.lat>Math.max(s.a.lat,s.b.lat)+pad)continue
  const q=projectSegment(s,p)
  if(q.d<=(s.walker?halfWidth(q.along/s.length):half)){
   const y=deckHeight(s,q.along)
   if(y>floor+2.55)ceiling=Math.min(ceiling,y)
  }
 }
 return ceiling
}

// Check the whole rail section, not just its centre. A true overpass can
// still carry a parapet above a lower street or tram line.
export function railConflict(span:StreetSegment,a:Location,b:Location,ha:number,hb:number,lanes:ReturnType<typeof laneIndex>){
 const steps=Math.max(1,Math.ceil(Math.hypot((a.lng-b.lng)*88000,(a.lat-b.lat)*111195)/.75))
 for(let i=0;i<=steps;i++){
  const t=i/steps,p={lng:a.lng+(b.lng-a.lng)*t,lat:a.lat+(b.lat-a.lat)*t}
  const h=ha+(hb-ha)*t
  if(lanes(p,other=>{
   if(other===span)return false
   const gap=Math.abs(heightOn(other,p)-h)
   // At deck forks and bends, never cut a rail across another walkable lane.
   if(other.kind==='path')return gap<.45&&projectSegment(other,p).d<other.width/2-.15
   return gap<3.3
  }))return true
 }
 return false
}
