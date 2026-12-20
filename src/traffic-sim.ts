import {distance,move,type Location} from './geo.ts'
import {bearing} from './navigation.ts'
import type {ActorKind,StreetSegment} from './traffic.ts'

type Edge={segment:StreetSegment;dir:1|-1;start:Location;end:Location;heading:number}
type Leg={points:Location[];lengths:number[];length:number;edge:Edge;next?:Edge}
export type TrafficActor={id:number;kind:ActorKind;position:Location;heading:number;speed:number;cruise:number;style:number;phase:number;leg:Leg;along:number;side:number;impact:number;impulse:number;impactHeading:number;offset:Location;dwell:number}
export type Signal={id:string;position:Location;heading:number;green:boolean;amber:boolean}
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
function connector(from:Location,e:Edge,next:Edge,kind:ActorKind,side:number){
 const to=endpoint(next,kind,side,true),d=Math.max(.8,Math.min(8,distance(from,to)*.55))
 const c1=move(from,e.heading,d),c2=move(to,next.heading,-d)
 const points=[from];for(let i=1;i<=12;i++){const t=i/12;points.push(lerp(lerp(lerp(from,c1,t),lerp(c1,c2,t),t),lerp(lerp(c1,c2,t),lerp(c2,to,t),t),t))}
 return leg(points,e,next)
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
 private junctions=new Map<string,Location>()
 private counter=0
 private seed=91823
 private blocked:(p:Location)=>boolean=()=>false
 private origin?:Location
 private time=0
 private spawnTimer=0
 private initialized=false
 private limits:Record<ActorKind,number>={car:24,pedestrian:34,tram:4}
 private random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296}
 receive(segments:StreetSegment[],p:Location,blocked:(p:Location)=>boolean){
  this.blocked=blocked
  if(!segments.length)return
  if(this.origin&&distance(this.origin,p)>650){this.actors=[];this.initialized=false}
  this.origin={...p};this.graph.clear();this.junctions.clear()
  this.edges=segments.flatMap(s=>[directed(s,1),directed(s,-1)])
  for(const e of this.edges){const key=node(e.start),old=this.graph.get(key)||[];old.push(e);this.graph.set(key,old)}
  // Only genuine intersections (three road arms or more) receive simulated signals.
  for(const [key,edges] of this.graph){
   const roads=edges.filter(e=>e.segment.kind==='road'&&e.segment.width>=7)
   if(new Set(roads.map(e=>Math.round(e.heading/24))).size>=3)this.junctions.set(key,roads[0].start)
  }
  if(!this.initialized){this.fill(p,true);this.initialized=this.actors.length>0}
 }
 setDensity(kind:ActorKind,n:number){this.limits[kind]=Math.max(0,Math.round(n))}
 private options(e:Edge,k:ActorKind){
  return adjacent(e.end).flatMap(key=>this.graph.get(key)||[]).filter(n=>allowed(n,k)&&distance(e.end,n.start)<2.3)
 }
 private choose(a:TrafficActor){
  const e=a.leg.edge,opts=this.options(e,a.kind).filter(n=>n.segment.key!==e.segment.key&&Math.abs(delta(n.heading,e.heading))<(a.kind==='tram'?65:140))
  const candidates=opts.filter(n=>{const l=straight(n,a.kind,a.side);return a.kind==='tram'||[0,.5,1].every(t=>!this.blocked(sample(l,l.length*t).point))}).map(n=>({n,score:Math.abs(delta(n.heading,e.heading))*.55+this.random()*48})).sort((x,y)=>x.score-y.score)
  return candidates[0]?.n||this.options(e,a.kind).find(n=>n.segment.key===e.segment.key&&n.dir!==e.dir)
 }
 private signalAt(p:Location,h:number){
  const key=adjacent(p).find(k=>this.junctions.has(k));if(!key)return
  const t=(this.time+hash(key)%43)%42,axis=Math.abs(Math.sin(h*Math.PI/180))>.707,phase=axis?t:(t+21)%42
  return {id:key,position:this.junctions.get(key)!,heading:h,green:phase<17,amber:phase>=17&&phase<20}
 }
 signals(p:Location):Signal[]{
  const out:Signal[]=[]
  for(const [key,pos] of this.junctions){if(distance(pos,p)>290)continue;for(const e of this.graph.get(key)||[]){if(e.segment.kind!=='road'||e.segment.width<7)continue
    const h=(e.heading+180)%360,s=this.signalAt(pos,h);if(s&&!out.some(v=>v.id===key&&Math.abs(delta(v.heading,h))<30))out.push({...s,position:move(move(pos,h,-3.6),h-90,e.segment.width/2+.6)})
  }}return out.slice(0,80)
 }
 nearbySignal(p:Location,h:number){
  let best:Signal|undefined,meters=22
  for(const [key,pos] of this.junctions){const d=distance(p,pos);if(d<meters&&Math.abs(delta(bearing(p,pos),h))<38){const s=this.signalAt(pos,h);if(s){best=s;meters=d}}}
  return best
 }
 private fill(p:Location,initial:boolean){
  for(const k of ['car','pedestrian','tram'] as const){
   let need=this.limits[k]-this.actors.filter(a=>a.kind===k).length
   const pool=this.edges.filter(e=>allowed(e,k)&&e.segment.length>(k==='tram'?9:5)&&distance(p,lerp(e.start,e.end,.5))<(initial?210:530)&&distance(p,lerp(e.start,e.end,.5))>(initial?14:320))
   for(let attempt=0;need>0&&pool.length&&attempt<(initial?210:45);attempt++){
    const e=pool[Math.floor(this.random()*pool.length)],side=this.random()<.5?-1:1,l=straight(e,k,side),along=l.length*(.12+this.random()*.76),s=sample(l,along),dist=distance(p,s.point)
    if(dist<(initial?(k==='tram'?42:25):320)||this.blocked(s.point)||(k!=='tram'&&[0,.5,1].some(t=>this.blocked(sample(l,l.length*t).point)))||this.actors.some(a=>distance(a.position,s.point)<(k==='tram'||a.kind==='tram'?16:k==='car'||a.kind==='car'?6:1.6)))continue
    const cruise=k==='tram'?7.2:k==='car'?7+this.random()*4:1.1+this.random()*.7
    this.actors.push({id:++this.counter,kind:k,position:s.point,heading:s.heading,speed:cruise*.65,cruise,style:Math.floor(this.random()*6),phase:this.random()*6,leg:l,along,side,impact:0,impulse:0,impactHeading:0,offset:{lat:0,lng:0},dwell:0});need--
   }
  }
 }
 step(p:Location,dt:number,player?:Location){
  dt=Math.min(.18,Math.max(0,dt));this.time+=dt
  // Keep every actor in the visible district. Replenishment and retirement occur
  // well outside the playable foreground, never because a tile finished loading.
  this.spawnTimer+=dt
  if(this.spawnTimer>3){this.spawnTimer=0;this.actors=this.actors.filter(a=>distance(a.position,p)<540);this.fill(p,false)}
  for(const a of this.actors){
   const l=a.leg,remaining=l.length-a.along,vehicle=a.kind!=='pedestrian'
   let desired=a.cruise
   if(vehicle){
    const s=!l.next&&remaining<18?this.signalAt(l.edge.end,l.edge.heading):undefined
    if(s&&!s.green)desired=Math.min(desired,Math.sqrt(Math.max(0,remaining-.15)*5.5))
    if(l.next)desired=Math.min(desired,a.kind==='tram'?5:4.2)
    if(!l.next&&remaining<12&&this.actors.some(b=>b!==a&&b.kind!=='pedestrian'&&b.leg.next&&distance(b.position,l.edge.end)<8))desired=Math.min(desired,Math.sqrt(Math.max(0,remaining-.1)*4))
    for(const b of this.actors){
     if(a===b||b.kind==='pedestrian')continue
     const dx=(b.position.lng-a.position.lng)*88000,dz=(b.position.lat-a.position.lat)*111195
     if(Math.abs(dx)>29||Math.abs(dz)>29)continue
     const h=sample(a.leg,a.along).heading*Math.PI/180,long=dx*Math.sin(h)+dz*Math.cos(h),side=Math.abs(dx*Math.cos(h)-dz*Math.sin(h))
     const gap=(a.kind==='tram'?6:2)+(b.kind==='tram'?6:2)+2
     if(long>0&&long<gap+12&&side<2.3)desired=Math.min(desired,Math.max(0,Math.min(b.speed, (long-gap)*1.15)))
    }
    if(player){const d=distance(a.position,player),ang=Math.abs(delta(bearing(a.position,player),sample(a.leg,a.along).heading));if(ang<30&&d<13)desired=Math.min(desired,Math.max(0,(d-(a.kind==='tram'?9:5))*1.2))}
   }
   if(a.dwell>0){a.dwell-=dt;desired=0}
   if(a.impact>0){a.impact-=dt;desired=0}
   a.speed=approach(a.speed,desired,dt*(desired<a.speed?4.8:vehicle?1.9:3.5))
   let travel=a.speed*dt
   // Consume distance across each sampled connector; carry surplus into the next
   // leg instead of resetting coordinates or jumping to a segment midpoint.
   for(let n=0;n<5&&travel>0;n++){
    const left=a.leg.length-a.along,step=Math.min(travel,Math.max(0,left));a.along+=step;travel-=step
    if(a.along<a.leg.length-.0001)break
    if(a.leg.next){a.leg=straight(a.leg.next,a.kind,a.side);a.along=0;continue}
    const next=this.choose(a);if(!next){a.speed=0;a.dwell=1;break}
    const signal=vehicle?this.signalAt(a.leg.edge.end,a.leg.edge.heading):undefined
    if(signal&&!signal.green){a.speed=0;break}
    const end=a.leg.points[a.leg.points.length-1],transition=connector(end,a.leg.edge,next,a.kind,a.side)
    if(a.kind!=='tram'&&transition.points.some(x=>this.blocked(x))){a.speed=0;a.dwell=2;break}
    a.leg=transition;a.along=0
   }
   const s=sample(a.leg,a.along)
   const yaw=a.kind==='tram'&&Math.abs(delta(s.heading,a.heading))>90?(s.heading+180)%360:s.heading;a.heading=(a.heading+delta(yaw,a.heading)*(1-Math.exp(-dt*(a.kind==='tram'?5:9)))+360)%360
   if(a.impulse>.015){const shifted=move({lat:s.point.lat+a.offset.lat,lng:s.point.lng+a.offset.lng},a.impactHeading,a.impulse*dt);if(!this.blocked(shifted)){a.offset={lat:shifted.lat-s.point.lat,lng:shifted.lng-s.point.lng}}a.impulse*=Math.exp(-dt*3)}
   if(a.impact<=0){const decay=Math.exp(-dt*.48);a.offset.lat*=decay;a.offset.lng*=decay}
   a.position={lat:s.point.lat+a.offset.lat,lng:s.point.lng+a.offset.lng};a.phase+=a.speed*dt*5
  }
 }
 impact(previous:Location,next:Location,h:number,speed:number):TrafficImpact|undefined{
  let hit:TrafficImpact|undefined
  for(const a of this.actors){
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
