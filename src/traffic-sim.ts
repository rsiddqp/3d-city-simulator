import {heightOn} from './elevation.ts'
import {carFootprint,laneIndex,roadDistance} from './driving.ts'
import {distance,move,type Location} from './geo.ts'
import {bearing} from './navigation.ts'
import type {ActorKind,StreetSegment} from './traffic.ts'

type Junction={position:Location;kind:'INT'|'POS';approaches:Edge[];axis:number}
type Edge={segment:StreetSegment;dir:1|-1;start:Location;end:Location;heading:number}
type Leg={points:Location[];lengths:number[];length:number;edge:Edge;next?:Edge;following?:Leg}
export type TrafficActor={id:number;kind:ActorKind;position:Location;heading:number;speed:number;cruise:number;style:number;phase:number;leg:Leg;along:number;side:number;impact:number;impulse:number;impactHeading:number;offset:Location;dwell:number;deferred?:number;stalled?:number;visited?:string[];journey?:Location;retiring?:boolean;cyclist?:boolean}
export type Signal={id:string;position:Location;heading:number;green:boolean;amber:boolean}
export type TrafficEnvironment={lanes?:ReturnType<typeof laneIndex>;signals?:{id:string;position:Location;kind:'INT'|'POS'}[];covers?:(p:Location)=>boolean;sidewalk?:(p:Location)=>boolean;road?:(p:Location)=>boolean}
export type ActivitySample={position:Location;count:number}
export type TrafficImpact={kind:ActorKind;strength:number;heading:number}
const delta=(a:number,b:number)=>(a-b+540)%360-180
const approach=(a:number,b:number,d:number)=>a<b?Math.min(a+d,b):Math.max(a-d,b)
const lerp=(a:Location,b:Location,t:number)=>({lat:a.lat+(b.lat-a.lat)*t,lng:a.lng+(b.lng-a.lng)*t})
const hash=(s:string)=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0}
const node=(p:Location)=>Math.round(p.lng*65000)+','+Math.round(p.lat*65000)
const adjacent=(p:Location)=>{const x=Math.round(p.lng*65000),y=Math.round(p.lat*65000);return Array.from({length:9},(_,i)=>(x+i%3-1)+','+(y+Math.floor(i/3)-1))}
const directed=(s:StreetSegment,d:1|-1):Edge=>({segment:s,dir:d,start:d===1?s.a:s.b,end:d===1?s.b:s.a,heading:(s.heading+(d===-1?180:0))%360})
function lane(e:Edge,kind:ActorKind,side:number){return kind==='tram'?0:kind==='car'?-Math.min(e.segment.width*.25,3):e.segment.kind==='path'?.35*side:(e.segment.width/2+.9)*side}
function endpoint(e:Edge,kind:ActorKind,side:number,start:boolean){
 const inset=Math.min(kind==='tram'?1:kind==='car'?2.6:1.1,e.segment.length*.18)
 return move(move(start?e.start:e.end,e.heading,start?inset:-inset),e.heading+90,lane(e,kind,side))
}
function leg(points:Location[],edge:Edge,next?:Edge):Leg{
 const lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+distance(points[i-1],points[i]))
 return {points,lengths,length:lengths[lengths.length-1],edge,next}
}
function straight(e:Edge,kind:ActorKind,side:number){return leg([endpoint(e,kind,side,true),endpoint(e,kind,side,false)],e)}
function connector(from:Location,e:Edge,next:Edge,kind:ActorKind,side:number,following?:Leg){
 const to=following?.points[0]||endpoint(next,kind,side,true),d=Math.max(.8,Math.min(8,distance(from,to)*.55))
 const c1=move(from,e.heading,d),c2=move(to,next.heading,-d)
 const points=[from];for(let i=1;i<=12;i++){const t=i/12;points.push(lerp(lerp(lerp(from,c1,t),lerp(c1,c2,t),t),lerp(lerp(c1,c2,t),lerp(c2,to,t),t),t))}
 return {...leg(points,e,next),following}
}
function sample(l:Leg,along:number){
 let i=1;while(i<l.lengths.length-1&&l.lengths[i]<along)i++
 return {point:lerp(l.points[i-1],l.points[i],Math.max(0,Math.min(1,(along-l.lengths[i-1])/(l.lengths[i]-l.lengths[i-1]||1)))),heading:bearing(l.points[i-1],l.points[i])}
}
const allowed=(e:Edge,k:ActorKind)=>k==='tram'?e.segment.kind==='rail':k==='car'?e.segment.kind==='road'&&e.segment.width>=5&&(!e.segment.oneway||e.dir===1):e.segment.kind==='road'||e.segment.kind==='path'
export class TrafficSimulation{
 actors:TrafficActor[]=[]
 private graph=new Map<string,Edge[]>()
 private edges:Edge[]=[]
 private junctions=new Map<string,Junction>()
 private environment:TrafficEnvironment={}
 private routes=new Map<string,Leg|null>()
 private focusHeading=0
 playerHeight=0
 transit:import('./transit.ts').Unit[]=[]
 private previousPlayer?:Location
 private vx=0
 private vy=0
 height(a:TrafficActor){
  const l=a.leg
  if(!l.next)return heightOn(l.edge.segment,a.position)
  const t=Math.min(1,a.along/(l.length||1))
  return heightOn(l.edge.segment,l.points[0])*(1-t)+heightOn(l.next.segment,l.points[l.points.length-1])*t
 }
 private playerCar?:Location
 private counter=0
 private seed=91823
 private blocked:(p:Location)=>boolean=()=>false
 private origin?:Location
 private time=0
 private spawnTimer=0
 private maintenanceKind=0
 private inLane=laneIndex([])
 private signalsReady=false
 private signalPosts:{id:string;position:Location;heading:number}[]=[]
 private optionCache=new Map<string,Edge[]>()
 private spawnPools:Partial<Record<ActorKind,{e:Edge;d:number;weight:number}[]>>={}
 private poolAt?:Location
 private initialized=false
 private rain=0
 private activity:{car:ActivitySample[];pedestrian:ActivitySample[]}={car:[],pedestrian:[]}
 private limits:Record<ActorKind,number>={car:36,pedestrian:56,tram:5}
 private random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296}
 receive(segments:StreetSegment[],p:Location,blocked:(p:Location)=>boolean,environment:TrafficEnvironment={},heading=0,playerCar?:Location){
  for(const _ of this.streamNetwork(segments,p,blocked,environment,heading,playerCar)){}
 }
 *streamNetwork(segments:StreetSegment[],p:Location,blocked:(p:Location)=>boolean,environment:TrafficEnvironment={},heading=0,playerCar?:Location){
  // Stage the replacement locally so rendering and cancellation always see a complete graph.
  const graph=new Map<string,Edge[]>(),junctions=new Map<string,Junction>()
  const edges:Edge[]=[],keys=new Set<string>()
  let count=0
  for(const segment of segments){
   if(++count%96===0)yield
   keys.add(segment.key)
   for(const dir of [1,-1] as const){
    const edge=directed(segment,dir),key=node(edge.start),list=graph.get(key)??[]
    edges.push(edge);list.push(edge);graph.set(key,list)
   }
  }
  // Authoritative site inventory: merge split/parallel carriageways into one
  // physical junction and never make a signal simply because a road bends.
  // Limit signal matching to nearby approach endpoints, including tile seams.
  const approachesByCell=new Map<number,Edge[]>()
  const grid=(v:number)=>Math.floor(v*3000)
  for(const e of edges){
   if(++count%256===0)yield
   if(e.segment.kind!=='road'||e.segment.width<5||e.segment.length<=3)continue
   const key=grid(e.end.lng)*1000000+grid(e.end.lat)
   const cell=approachesByCell.get(key)??[]
   cell.push(e);approachesByCell.set(key,cell)
  }
  const sites=environment.signals??[]
  for(const site of sites){
   if(++count%16===0)yield
   if(distance(site.position,p)>650)continue
   const approaches:Edge[]=[]
   const local:Edge[]=[]
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const bucket=approachesByCell.get((grid(site.position.lng)+i)*1000000+grid(site.position.lat)+j)
    if(bucket)local.push(...bucket)
   }
   const candidates=local.filter(e=>e.segment.kind==='road'&&e.segment.width>=5&&heightOn(e.segment,e.end)<.5&&Math.abs(e.end.lng-site.position.lng)<.00028&&Math.abs(e.end.lat-site.position.lat)<.00023&&distance(e.end,site.position)<24&&e.segment.length>3)
   for(const e of candidates.sort((a,b)=>distance(a.end,site.position)-distance(b.end,site.position))){
    if(approaches.some(x=>Math.abs(delta(x.heading,e.heading))<38))continue
    approaches.push(e);if(approaches.length>=4)break
   }
   if(approaches.length)junctions.set(site.id,{position:site.position,kind:site.kind,approaches,axis:approaches[0].heading})
  }
  // Conservative offline fallback only when no official inventory was loaded.
  if(environment.signals===undefined)for(const [key,edges] of graph){
   if(++count%64===0)yield
   const roads=edges.filter(e=>e.segment.kind==='road'&&e.segment.width>=8&&heightOn(e.segment,e.start)<.5)
   const unique=roads.filter((e,i)=>!roads.slice(0,i).some(x=>Math.abs(delta(x.heading,e.heading))<38))
   if(unique.length!==4||[...junctions.values()].some(j=>distance(j.position,roads[0].start)<45))continue
   junctions.set(key,{position:roads[0].start,kind:'INT',approaches:unique.map(e=>directed(e.segment,e.dir===1?-1:1)),axis:roads[0].heading})
  }
  yield
  if(this.environment.road===undefined&&environment.road){
   this.routes.clear()
   this.actors=this.actors.filter(a=>a.kind!=='car'||a.leg.edge.segment.bridge||!environment.sidewalk?.(a.position)||environment.road?.(a.position))
  }
  const unchanged=this.environment.signals===environment.signals&&this.environment.road===environment.road
  this.blocked=blocked;this.environment=environment;this.focusHeading=heading;this.playerCar=playerCar
  if(unchanged&&this.origin&&distance(this.origin,p)<25&&this.edges.length===segments.length*2&&segments.every((s,i)=>s===this.edges[2*i].segment))return
  if(!segments.length)return
  if(this.origin&&distance(this.origin,p)>650){this.actors=[];this.initialized=false}
  this.origin={...p};this.graph=graph;this.junctions=junctions;this.edges=edges;this.optionCache.clear();this.spawnPools={};this.poolAt=undefined
  for(const key of this.routes.keys())if(!keys.has(key.split('|')[0]))this.routes.delete(key)
  this.inLane=environment.lanes??laneIndex(segments,true);this.signalPosts=[];this.signalsReady=false
  if(!this.initialized){this.fill(p,true);this.initialized=this.actors.length>0}
 }
 setActivitySamples(car:ActivitySample[],pedestrian:ActivitySample[]){this.activity={car,pedestrian}
  // Reweight existing paths without rescanning the street graph.
  for(const kind of ['pedestrian','car'] as const)for(const row of this.spawnPools[kind]||[])
   row.weight=this.sampleWeight(lerp(row.e.start,row.e.end,.5),kind)}
 private sampleWeight(p:Location,k:ActorKind){
  if(k==='tram')return 1
  const samples=this.activity[k]
  if(!samples.length)return 1
  let best:ActivitySample|undefined,d=k==='car'?95:65
  for(const s of samples){const metres=distance(p,s.position);if(metres<d){d=metres;best=s}}
  if(!best)return .8
  return Math.max(.25,Math.min(1,.35+Math.sqrt(Math.max(0,best.count)/(k==='car'?520:1600))))
 }
 setWeather(rain:number){this.rain=Math.max(0,Math.min(1,rain))}
 setDensity(kind:ActorKind,n:number){this.limits[kind]=Math.max(0,Math.round(n))}
 private laneClear(p:Location,e:Edge,next?:Edge){
  const env=this.environment
  const fits=(s:StreetSegment)=>roadDistance(p,s)<=s.width/2-.86
  if(!fits(e.segment)&&!(next&&fits(next.segment)))return false
  if(e.segment.bridge||next?.segment.bridge)return true
  if(env.road?.(p))return true
  return !env.sidewalk?.(p)&&!(env.road&&env.covers?.(p))
 }
 private fitsCar(p:Location,h:number,e:Edge,next?:Edge){
  if(!this.laneClear(p,e,next)||this.blocked(p))return false
  const env=this.environment
  if(!env.road&&!env.sidewalk)return true
  return carFootprint(p,h,q=>{
   if(e.segment.bridge&&roadDistance(q,e.segment)<=e.segment.width/2||
      next?.segment.bridge&&roadDistance(q,next.segment)<=next.segment.width/2)return true
   return !!env.road?.(q)||(!env.sidewalk?.(q)&&!(env.road&&env.covers?.(q)))
  })
 }
 private route(e:Edge,k:ActorKind,side:number):Leg|undefined{
  const key=e.segment.key+'|'+e.dir+':'+k+':'+(k==='pedestrian'&&e.segment.kind==='road'?side:0)
  if(this.routes.has(key))return this.routes.get(key)||undefined
  const l=straight(e,k,side)
  if(k==='tram'){this.routes.set(key,l);return l}
  const inset=Math.min(k==='car'?2.6:1.2,e.segment.length*.18),len=e.segment.length-2*inset
  const points:Location[]=[]
  // Find an actual usable lane/footway for each sample instead of dropping
  // the entire street when the guessed sidewalk is inside a building.
  const n=Math.max(1,Math.ceil(len/(k==='car'?4:7))),env=this.environment
  let previousOffset:number|undefined
  for(let i=0;i<=n;i++){
   const center=move(e.start,e.heading,inset+len*i/n)
   const nominal=k==='car'?lane(e,k,side):e.segment.kind==='path'?-.38:side*(e.segment.width/2+1.35)-.47
   let offsets=k==='car'?[nominal,nominal+.65,nominal-.65,-.55,0,-1.4,-2.1,.75]:e.segment.kind==='path'?[nominal,0,.5,-.5,1,-1,2,-2]:Array.from({length:35},(_,j)=>side*(1.5+j*.6))
   if(e.segment.bridge)offsets=[nominal]
   else if(k!=='car'&&!env.covers?.(center))offsets=[nominal,...offsets]
   const candidates=offsets.map(o=>({o,p:move(center,e.heading+90,o)})).filter(x=>!this.blocked(x.p)&&(k==='car'?this.laneClear(x.p,e):!env.road?.(x.p)||e.segment.kind==='path'&&e.segment.length<14))
   const actual=candidates.filter(x=>k==='car'?env.road?.(x.p):env.sidewalk?.(x.p))
   // An OSM footpath is already a valid pedestrian corridor. For roads prefer
   // the measured footway, and only infer an unobstructed edge if it is absent.
   const usable=actual.length?actual:candidates.filter(x=>Math.abs(x.o-nominal)<(k==='car'?2.5:e.segment.kind==='path'?2.1:4.0))
   usable.sort((a,b)=>(Math.abs(a.o-nominal)*.48+Math.abs(a.o-(previousOffset??nominal))*1.4)-(Math.abs(b.o-nominal)*.48+Math.abs(b.o-(previousOffset??nominal))*1.4))
   const best=usable.find(x=>(k!=='car'||this.fitsCar(x.p,e.heading,e))&&(!points.length||[.25,.5,.75].every(t=>{
    const q=lerp(points[points.length-1],x.p,t)
    return !this.blocked(q)&&(k!=='car'||this.fitsCar(q,e.heading,e))
   })))
   if(!best){this.routes.set(key,null);return undefined}
   points.push(best.p);previousOffset=best.o
  }
  const result=leg(points,e);this.routes.set(key,result);return result
 }
 private options(e:Edge,k:ActorKind){
  const key=e.segment.key+'|'+e.dir+'|'+k;const cached=this.optionCache.get(key);if(cached)return cached
  const level=(n:Edge)=>Math.abs(heightOn(e.segment,e.end)-heightOn(n.segment,n.start))<.6
  const connected=adjacent(e.end).flatMap(key=>this.graph.get(key)||[]).filter(n=>allowed(n,k)&&level(n)&&distance(e.end,n.start)<2.8)
  if(connected.some(n=>n.segment.key!==e.segment.key)||k==='tram'){this.optionCache.set(key,connected);return connected}
  const x=Math.round(e.end.lng*65000),y=Math.round(e.end.lat*65000),near:Edge[]=[]
  for(let i=-7;i<=7;i++)for(let j=-7;j<=7;j++)near.push(...this.graph.get((x+i)+','+(y+j))||[])
  const nearby=near.filter(n=>allowed(n,k)&&level(n)&&n.segment.key!==e.segment.key&&distance(e.end,n.start)<(k==='car'?7:5)&&Math.abs(delta(n.heading,e.heading))<70);const result=[...connected,...nearby];this.optionCache.set(key,result);return result
 }
 private choose(a:TrafficActor){
  const e=a.leg.edge,end=a.leg.points[a.leg.points.length-1]
  let opts=this.options(e,a.kind).filter(n=>n.segment.key!==e.segment.key&&Math.abs(delta(n.heading,e.heading))<(a.kind==='tram'?65:130))
  if(a.kind==='car'){
   // Never keep circling a block or U-turning along a clipped edge. History
   // persists across tile updates. An isolated graph ends the journey instead.
   const visited=a.visited??=[e.segment.key]
   opts=opts.filter(n=>!visited.includes(n.segment.key))
  }
  const ranked=opts.map(n=>{
   const turn=Math.abs(delta(n.heading,e.heading)),onward=this.options(n,a.kind).some(q=>q.segment.key!==n.segment.key&&q.segment.key!==e.segment.key&&!(a.visited||[]).includes(q.segment.key))
   const progress=a.journey?Math.min(25,distance(a.journey,n.end)*.055):0
   return {n,score:turn*.48+this.random()*42+(onward?0:85)-progress}
  }).sort((x,y)=>x.score-y.score)
  const reverse=this.options(e,a.kind).find(n=>n.segment.key===e.segment.key&&n.dir!==e.dir)
  if(reverse&&a.kind!=='car')ranked.push({n:reverse,score:1000})
  for(const {n} of ranked){
   const sides=a.kind==='pedestrian'?(n.segment.key===e.segment.key?[-a.side,a.side]:[a.side,-a.side]):[a.side]
   for(const side of sides){
    const following=this.route(n,a.kind,side);if(!following)continue
    const transition=connector(end,e,n,a.kind,side,following)
    if(a.kind!=='tram'&&transition.points.some((x,i)=>this.blocked(x)||a.kind==='car'&&!this.fitsCar(x,sample(transition,transition.lengths[i]).heading,e,n)))continue
    a.side=side;if(a.kind==='car'){(a.visited??=[e.segment.key]).push(n.segment.key);if(a.visited.length>24)a.visited.shift()}return transition
   }
  }
  // Walkers on a disconnected sidewalk simply turn around on the same
  // safe path rather than standing permanently at a clipped tile endpoint.
  if(a.kind==='pedestrian'){
   const rev=directed(e.segment,e.dir===1?-1:1)
   a.side=-a.side
   return leg([...a.leg.points].reverse(),rev)
  }
 }
 private signalAt(p:Location,h:number){
  let nearest:{id:string;j:Junction}|undefined,meters=18
  for(const [id,j] of this.junctions){const d=distance(p,j.position);if(d<meters&&j.approaches.some(e=>Math.abs(delta(e.heading,h))<40)){nearest={id,j};meters=d}}
  if(!nearest)return
  const {id,j}=nearest,t=(this.time+hash(id)%43)%44
  const axis=Math.abs(Math.cos(delta(h,j.axis)*Math.PI/180))>.707,phase=j.kind==='POS'?t:(t+(axis?0:22))%44
  return {id,position:j.position,heading:h,green:phase<(j.kind==='POS'?35:18),amber:phase>=(j.kind==='POS'?35:18)&&phase<(j.kind==='POS'?38:21)}
 }
 signals(p:Location):Signal[]{
  const out:Signal[]=[]
  // Static signal geometry is computed only when the graph changes.
  if(!this.signalsReady){
   this.signalsReady=true
   for(const [id,j] of this.junctions){
    if(distance(j.position,p)>500)continue
    for(const e of j.approaches){
     const h=e.heading
     const offsets=Array.from({length:14},(_,i)=>Math.max(3,e.segment.width/2-.8)+i*.85)
     const points=[Math.max(7,e.segment.width*.65),11,15].flatMap(d=>offsets.map(o=>move(move(j.position,h,-d),h-90,o))).filter(q=>!this.inLane(q)&&!this.blocked(q)&&!this.environment.road?.(q))
     const point=points.find(q=>this.environment.sidewalk?.(q))||(!this.environment.covers?.(j.position)?points[0]:undefined)
     if(!point||this.signalPosts.some(v=>distance(v.position,point)<4))continue
     this.signalPosts.push({id,position:point,heading:h})
    }
   }
  }
  for(const post of this.signalPosts){
   if(distance(post.position,p)>230)continue
   const j=this.junctions.get(post.id);if(!j)continue
   const t=(this.time+hash(post.id)%43)%44,axis=Math.abs(Math.cos(delta(post.heading,j.axis)*Math.PI/180))>.707,phase=j.kind==='POS'?t:(t+(axis?0:22))%44
   out.push({...post,green:phase<(j.kind==='POS'?35:18),amber:phase>=(j.kind==='POS'?35:18)&&phase<(j.kind==='POS'?38:21)})
  }
  return out
 }
 nearbySignal(p:Location,h:number){
  let best:Signal|undefined,meters=30
  for(const j of this.junctions.values()){const d=distance(p,j.position);if(d<meters&&Math.abs(delta(bearing(p,j.position),h))<45){const s=this.signalAt(j.position,h);if(s){best=s;meters=d}}}
  return best
 }
 private speaker?:number
 pedestrianNear(p:Location,talk=false){
  let nearest:TrafficActor|undefined,range=6
  for(const a of this.actors){
   if(a.kind!=='pedestrian'||a.cyclist||a.impact>0)continue
   const d=distance(p,a.position)
   if(d>range||Math.abs(this.height(a)-this.playerHeight)>1.1)continue
   const h=bearing(p,a.position)
   if([.25,.5,.75].some(t=>this.blocked(move(p,h,t*d))))continue
   nearest=a;range=d
  }
  if(talk&&nearest){
   this.speaker=nearest.id
   nearest.dwell=7
  }
  return nearest?.id
 }
 private hiddenSpawn(p:Location,q:Location,k:ActorKind){
  const d=distance(p,q),angle=Math.abs(delta(bearing(p,q),this.focusHeading))
  if(d>(k==='tram'?170:145))return true
  if(d>(k==='pedestrian'?22:36)&&angle>112)return true
  if(d<(k==='pedestrian'?18:30))return false
  // Around a corner or behind a building, the actor is not visible.
  for(let i=9;i<d-6;i+=8)if(this.blocked(move(p,bearing(p,q),i)))return true
  return false
 }
 private fill(p:Location,initial:boolean,only?:ActorKind){
  if(!this.poolAt||distance(this.poolAt,p)>70){this.spawnPools={};this.poolAt={...p}}
  for(const k of ['pedestrian','car','tram'] as const){
   if(only&&k!==only)continue
   const range=k==='pedestrian'?115:k==='car'?180:250
   const localTarget=k==='pedestrian'?this.limits[k]:k==='car'?Math.round(this.limits[k]*.59):Math.min(4,this.limits[k])
   const count=this.actors.filter(a=>a.kind===k&&!a.retiring&&(a.stalled||0)<12&&distance(a.position,p)<range).length
   let need=Math.min(localTarget-count,Math.max(0,this.limits[k]*2-this.actors.filter(a=>a.kind===k).length))
   if(need<=0)continue
   const pool=this.spawnPools[k]??(this.spawnPools[k]=this.edges.filter(e=>allowed(e,k)&&e.segment.length>(k==='tram'?6:3)&&distance(p,lerp(e.start,e.end,.5))<range+e.segment.length/2)
    .map(e=>{const mid=lerp(e.start,e.end,.5);return {e,d:distance(p,mid),weight:this.sampleWeight(mid,k)}}).sort((a,b)=>a.d-b.d))
   // Bias initial spawn toward the nearest sidewalks, not random streets
   // hundreds of metres away. Seed each category independently.
   for(let attempt=0;need>0&&pool.length&&attempt<(initial?740:k==='pedestrian'?12:4);attempt++){
    const i=Math.floor(Math.pow(this.random(),initial?1.9:1.25)*pool.length),e=pool[i].e
    if(pool[i].weight<1&&this.random()>pool[i].weight)continue
    if(k==='car'&&!this.options(e,k).some(n=>n.segment.key!==e.segment.key&&Math.abs(delta(n.heading,e.heading))<130))continue
    const side=k==='pedestrian'&&e.segment.kind==='path'?-1:this.random()<.5?-1:1,l=this.route(e,k,side)
    if(!l||l.length<1)continue
    const along=l.length*(.08+this.random()*.84),s=sample(l,along),dist=distance(p,s.point)
    if(dist>range||dist<(k==='pedestrian'?7:k==='tram'?25:13)||!initial&&!this.hiddenSpawn(p,s.point,k))continue
    if(k==='car'&&!this.fitsCar(s.point,s.heading,e))continue
    if(this.blocked(s.point)||(this.playerCar&&distance(this.playerCar,s.point)<(k==='pedestrian'?2:8))||this.actors.some(a=>distance(a.position,s.point)<(k==='pedestrian'?(a.kind==='pedestrian'?1.5:1.4):a.kind==='pedestrian'?1.4:k==='tram'&&a.kind==='tram'?32:k==='tram'||a.kind==='tram'?8:7)))continue
    const cyclist=k==='pedestrian'&&this.counter%10===3&&l.length>5
    const cruise=cyclist?3.8:k==='tram'?6.5:k==='car'?6+this.random()*4.5:1.0+this.random()*.75
    this.actors.push({id:++this.counter,kind:k,cyclist,position:s.point,heading:s.heading,speed:cruise*.65,cruise,style:Math.floor(this.random()*6),phase:this.random()*6,leg:l,along,side,impact:0,impulse:0,impactHeading:0,offset:{lat:0,lng:0},dwell:0,visited:[e.segment.key],journey:s.point});need--
   }
  }
 }
 private phase=0
 step(p:Location,dt:number,player?:Location,heading=this.focusHeading,stagger=false){
  this.focusHeading=heading;this.playerCar=player
  dt=Math.min(.18,Math.max(0,dt));this.time+=dt
  // Keep every actor in the visible district. Replenishment and retirement occur
  // well outside the playable foreground, never because a tile finished loading.
  this.spawnTimer+=dt
  if(this.spawnTimer>.15){this.spawnTimer=0;const kind=(['pedestrian','car','tram'] as const)[this.maintenanceKind++%3];this.actors=this.actors.filter(a=>distance(a.position,p)<(a.kind==='pedestrian'?235:520)&&(!((a.retiring||(a.stalled||0)>36)&&a.kind!=='pedestrian')||!this.hiddenSpawn(p,a.position,a.kind)));// If activity falls, retire only a small number of excess off-screen
   // actors per maintenance cycle; never pop an actor in front of the player.
   for(const k of [kind]){
    const range=k==='pedestrian'?115:k==='car'?180:250
    const target=k==='pedestrian'?this.limits[k]:k==='car'?Math.round(this.limits[k]*.59):Math.min(4,this.limits[k])
    const near=this.actors.filter(a=>a.kind===k&&!a.retiring&&(a.stalled||0)<12&&distance(a.position,p)<range)
    let excess=Math.max(0,near.length-target)
    if(excess){const gone=new Set(near.filter(a=>this.hiddenSpawn(p,a.position,k)).sort((a,b)=>distance(b.position,p)-distance(a.position,p)).slice(0,Math.min(excess,2)).map(a=>a.id));this.actors=this.actors.filter(a=>!gone.has(a.id))}
   }
   this.fill(p,false,kind)}
  // Estimate actual player motion, including reverse driving and coasting.
  const old=this.previousPlayer
  if(old&&dt>.001){
   const f=1-Math.exp(-dt*9),x=(p.lng-old.lng)*87837/dt,y=(p.lat-old.lat)*111195/dt
   if(Math.hypot(x,y)>60){this.vx=0;this.vy=0}
   else{this.vx+=(x-this.vx)*f;this.vy+=(y-this.vy)*f}
  }
  this.previousPlayer={...p}
  // Order walkers on each directed footway once per tick. Keep a walking
  // gap behind slower companions and anyone who has stopped to chat.
  const leaders=new Map<number,TrafficActor>()
  const walkers=this.actors.filter(a=>a.kind==='pedestrian'&&!a.leg.next).sort((a,b)=>b.along-a.along)
  const last=new Map<Leg,TrafficActor>()
  for(const walker of walkers){
   const ahead=last.get(walker.leg)
   if(ahead)leaders.set(walker.id,ahead)
   last.set(walker.leg,walker)
  }
  const vehicles=this.actors.filter(a=>a.kind!=='pedestrian')
  const motion=new Map(vehicles.map(a=>[a.id,sample(a.leg,a.along).heading]))
  const elapsed=dt,phase=this.phase++%2
  for(const a of this.actors){
   // Stagger distant pedestrians only. Nearby actors retain collision cadence.
   if(stagger&&elapsed<.05&&a.kind==='pedestrian'&&a.id%2===phase&&distance(a.position,p)>38){
    a.deferred=elapsed;continue
   }
   const dt=elapsed+(a.deferred??0)
   a.deferred=0
   // A newly streamed junction can reconnect a previously clipped road.
   if(a.retiring&&a.stalled&&a.stalled>2&&a.dwell<=0){
    const retry=this.choose(a)
    if(retry){a.leg=retry;a.along=0;a.retiring=false;a.stalled=0}
    else a.dwell=3
   }
   const priorHeading=a.heading,priorAlong=a.along
   const l=a.leg,remaining=l.length-a.along,vehicle=a.kind!=='pedestrian'
   let desired=a.retiring?0:a.cruise*(vehicle?1-this.rain*.19:1-this.rain*.08)
   if(vehicle){
    const s=!l.next&&remaining<18&&heightOn(l.edge.segment,l.edge.end)<.5?this.signalAt(l.edge.end,l.edge.heading):undefined
    if(s&&!s.green)desired=Math.min(desired,Math.sqrt(Math.max(0,remaining-.15)*5.5))
    if(l.next)desired=Math.min(desired,a.kind==='tram'?5:4.2)
    if(s&&!l.next&&remaining<12&&vehicles.some(b=>b!==a&&b.leg.next&&distance(b.position,l.edge.end)<8))desired=Math.min(desired,Math.sqrt(Math.max(0,remaining-.1)*4))
    for(const b of vehicles){
     if(a===b||b.kind==='pedestrian')continue
     const dx=(b.position.lng-a.position.lng)*88000,dz=(b.position.lat-a.position.lat)*111195
     if(Math.abs(dx)>29||Math.abs(dz)>29||Math.abs(this.height(a)-this.height(b))>2.4)continue
     const moveHeading=motion.get(a.id)!,h=moveHeading*Math.PI/180,long=dx*Math.sin(h)+dz*Math.cos(h),side=Math.abs(dx*Math.cos(h)-dz*Math.sin(h))
     const gap=(a.kind==='tram'?6:2)+(b.kind==='tram'?6:2)+1.2+this.rain*Math.min(4,a.speed*.35)
     const same=Math.abs(delta(motion.get(b.id)!,moveHeading))<50
     if(same&&long>0&&long<gap+12&&side<1.75)desired=Math.min(desired,Math.max(0,Math.min(b.speed+Math.max(0,(long-gap)*.65),(long-gap)*1.6)))
     // Once in the junction, finish crossing. Other approaches yield instead
     // of both actors waiting forever at perpendicular headings.
     else if(!same&&long>0&&long<gap&&side<1.35&&(!l.next&&b.leg.next||!!l.next===!!b.leg.next&&a.id>b.id))desired=Math.min(desired,Math.max(1.1,(long-gap*.55)*1.4))
    }
    if(player&&Math.abs(this.height(a)-this.playerHeight)<2.4){const d=distance(a.position,player),ang=Math.abs(delta(bearing(a.position,player),sample(a.leg,a.along).heading))*Math.PI/180;if(Math.cos(ang)>0&&Math.abs(d*Math.sin(ang))<1.7&&d<13)desired=Math.min(desired,Math.max(0,(d-(a.kind==='tram'?8:4.5))*1.3))}
   }
   const lift=this.height(a)
   const dx=(p.lng-a.position.lng)*87837,dy=(p.lat-a.position.lat)*111195
   const theta=a.heading*Math.PI/180,sn=Math.sin(theta),cs=Math.cos(theta)
   if(Math.abs(dx)<40&&Math.abs(dy)<40&&Math.abs(lift-this.playerHeight)<1.9){
    const rx=this.vx-sn*a.speed,ry=this.vy-cs*a.speed
    const seconds=Math.max(0,Math.min(2.2,-(dx*rx+dy*ry)/(rx*rx+ry*ry+.001)))
    const miss=Math.hypot(dx+rx*seconds,dy+ry*seconds)
    const ahead=dx*sn+dy*cs
    if(vehicle&&ahead>0&&((miss<2.5&&seconds>0)||Math.abs(dx*cs-dy*sn)<1.85)){
     desired=Math.min(desired,Math.sqrt(7*Math.max(0,ahead-5)))
    }else if(!vehicle&&miss<2.25&&(seconds>0||ahead>0)&&a.impact<=0){
     desired=0
     const speed=Math.hypot(this.vx,this.vy)
     if(speed>1&&seconds<1.55){
      const side=dx*this.vy-dy*this.vx>0?-1:1
      const next=move(a.position,Math.atan2(this.vx,this.vy)*180/Math.PI+90*side,dt*2.2)
      if(!this.blocked(next)&&!this.environment.road?.(next)&&Math.hypot(a.offset.lat*111195,a.offset.lng*87837)<1.65){
       a.offset.lat+=next.lat-a.position.lat;a.offset.lng+=next.lng-a.position.lng
      }
     }
    }
   }
   for(const u of this.transit){
    const x=(u.lng-a.position.lng)*87837,y=(u.lat-a.position.lat)*111195
    if(Math.abs(x)>32||Math.abs(y)>32||Math.abs(lift-u.lift)>2)continue
    const ahead=x*sn+y*cs
    if(ahead>0&&Math.abs(x*cs-y*sn)<(vehicle?2.4:1.65))
     desired=Math.min(desired,Math.sqrt(6*Math.max(0,ahead-(u.service.bus?9:13))))
   }
   const leader=leaders.get(a.id)
   if(leader)desired=Math.min(desired,Math.max(0,leader.speed+(leader.along-a.along-1.05)*1.5))
   if(a.dwell>0){a.dwell-=dt;desired=0}
   if(a.impact>0){a.impact-=dt;desired=0}
   a.speed=approach(a.speed,desired,dt*(desired<a.speed?4.8:vehicle?1.9:3.5))
   let travel=a.speed*dt
   // Consume distance across each sampled connector; carry surplus into the next
   // leg instead of resetting coordinates or jumping to a segment midpoint.
   for(let n=0;n<5&&travel>0;n++){
    const left=a.leg.length-a.along,step=Math.min(travel,Math.max(0,left));a.along+=step;travel-=step
    if(a.along<a.leg.length-.0001)break
    if(a.leg.next){a.leg=a.leg.following||straight(a.leg.next,a.kind,a.side);a.along=0;continue}
    if(a.retiring){a.speed=0;break}
    const signal=vehicle?this.signalAt(a.leg.edge.end,a.leg.edge.heading):undefined
    if(signal&&!signal.green){a.speed=0;break}
    const transition=this.choose(a);if(!transition){a.speed=0;a.dwell=1;if(a.kind==='car')a.retiring=true;break}
    if(a.kind==='pedestrian'&&transition.next&&transition.points.some(q=>this.environment.road?.(q)&&!this.environment.sidewalk?.(q))){const crossing=this.signalAt(a.leg.edge.end,a.leg.edge.heading);if(crossing?.green){a.speed=0;a.dwell=.8;break}}
    a.leg=transition;a.along=0
   }
   const s=sample(a.leg,a.along)
   const yaw=a.id===this.speaker&&a.dwell>0?bearing(a.position,p):a.kind==='tram'&&Math.abs(delta(s.heading,a.heading))>90?(s.heading+180)%360:s.heading;a.heading=(a.heading+delta(yaw,a.heading)*(1-Math.exp(-dt*(a.kind==='tram'?5:9)))+360)%360
   if(a.impulse>.015){const shifted=move({lat:s.point.lat+a.offset.lat,lng:s.point.lng+a.offset.lng},a.impactHeading,a.impulse*dt);if(!this.blocked(shifted)&&(a.kind!=='car'||this.laneClear(shifted,l.edge,l.next))){a.offset={lat:shifted.lat-s.point.lat,lng:shifted.lng-s.point.lng}}a.impulse*=Math.exp(-dt*3)}
   if(a.impact<=0){const decay=Math.exp(-dt*.48);a.offset.lat*=decay;a.offset.lng*=decay}
   if(a.kind==='car'&&(a.offset.lat||a.offset.lng)){
    const shifted={lat:s.point.lat+a.offset.lat,lng:s.point.lng+a.offset.lng}
    if(!this.laneClear(shifted,a.leg.edge,a.leg.next)||this.blocked(shifted))a.offset={lat:0,lng:0}
   }
   let candidate={lat:s.point.lat+a.offset.lat,lng:s.point.lng+a.offset.lng}
   if(a.kind==='car'&&!this.fitsCar(candidate,a.heading,a.leg.edge,a.leg.next)){
    // Impacts and yaw lag must respect the same tyres as the planned path.
    a.offset={lat:0,lng:0};a.impulse=0
    if(this.fitsCar(s.point,s.heading,a.leg.edge,a.leg.next)){
     candidate=s.point;a.heading=s.heading
    }else{
     a.leg=l;a.along=priorAlong;a.heading=priorHeading;a.speed=0
     a.stalled=(a.stalled||0)+dt
     continue
    }
   }
   a.position=candidate;a.phase+=a.speed*dt*5;a.stalled=a.speed<.25?(a.stalled||0)+dt:0
  }
 }
 impact(previous:Location,next:Location,h:number,speed:number):TrafficImpact|undefined{
  let hit:TrafficImpact|undefined
  for(const u of this.transit){
   if(Math.abs(u.lift-this.playerHeight)>2.4)continue
   const x=(next.lng-u.lng)*87837,y=(next.lat-u.lat)*111195,r=u.heading*Math.PI/180
   if(Math.abs(x*Math.sin(r)+y*Math.cos(r))>(u.service.bus?7.5:11.5)||Math.abs(x*Math.cos(r)-y*Math.sin(r))>2.2)continue
   if(distance(previous,u)+.001<distance(next,u))continue
   return {kind:u.service.bus?'car':'tram',strength:Math.min(1,Math.abs(speed)/11+.2),heading:bearing(u,next)}
  }
  for(const a of this.actors){
   if(Math.abs(this.height(a)-this.playerHeight)>2.4)continue
   const d=distance(next,a.position),angle=delta(bearing(next,a.position),h)*Math.PI/180
   const long=Math.abs(d*Math.cos(angle)),side=Math.abs(d*Math.sin(angle))
   const threshold=a.kind==='pedestrian'?2.2:a.kind==='tram'?8:3.6
   if(long>threshold||side>(a.kind==='pedestrian'?1.2:a.kind==='tram'?2.3:1.85)||d>distance(previous,a.position)+.01)continue
   const strength=Math.min(1,Math.abs(speed-a.speed*Math.cos(delta(h,sample(a.leg,a.along).heading)*Math.PI/180))/12+.12)
   if(a.impact<=0){a.impact=a.kind==='pedestrian'?3.5:1.1;a.impulse=Math.min(a.kind==='tram'?0:a.kind==='pedestrian'?4:5,Math.abs(speed)*.45);a.impactHeading=bearing(previous,a.position);a.speed*=.45}
   if(!hit||a.kind!=='pedestrian')hit={kind:a.kind,strength,heading:bearing(a.position,next)}
  }
  return hit
 }
}
