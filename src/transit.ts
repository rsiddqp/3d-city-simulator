import {physicalWays,trackOffset} from './western-crossings.ts'
import {distance,move,type Location} from './geo.ts'
import {heightOn} from './elevation.ts'
import type {StreetSegment} from './traffic.ts'

export type Stop=[number,string,number,number,number,string[]]
export type Feed={first:string,stops:Stop[],lines:[number,string,number[]][],runs:[number,string,number[],number,number[]][]}
export type Service={id:string,bus:boolean,route:string,head:string,path:number[],times:number[],start:number}
const clock=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Melbourne',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
export function serviceTime(first:string,date:Date){
 const f=Object.fromEntries(clock.formatToParts(date).map(v=>[v.type,v.value]))
 const day=Math.round((Date.UTC(+f.year,+f.month-1,+f.day)-Date.parse(first))/86400000)
 return {day,time:+f.hour*3600+ +f.minute*60+ +f.second+date.getMilliseconds()/1000}
}
export function active(feed:Feed,day:number,now:number){
 const result:Service[]=[]
 for(let shift=0;shift<=1;shift++){
  // Reuse the same weekday when offline beyond the supplied calendar.
  let d=day-shift
  while(d>30)d-=7
  while(d<0)d+=7
  const t=now+shift*86400
  for(const [i,head,times,mask,starts] of feed.runs){
   if(!(mask&(1<<d))||starts[0]>t||starts[starts.length-1]+times[times.length-1]+45<t)continue
   const [mode,route,path]=feed.lines[i]
   for(const start of starts){
    if(start>t)break
    if(start+times[times.length-1]+45<t)continue
    result.push({id:[i,start,head,d,times[0]].join('/'),route,bus:mode===4,path,times,head,start:start-shift*86400})
   }
  }
 }
 return result
}
// Flat triples are decimetres along the GTFS shape, arrival and departure seconds.
// Respect explicit dwell. Minute-rounded duplicate times get a minimum travel interval.
export function progress(times:number[],elapsed:number,bus:boolean){
 let departure=0
 for(let j=3;j<times.length;j+=3){
  const delta=times[j]-times[j-3]
  const end=Math.max(times[j+1],departure+Math.max(1,delta/(bus?145:120)))
  if(elapsed<=end){
   const t=Math.max(0,(elapsed-departure)/(end-departure))
   // Constant speed with smooth acceleration and braking at each end.
   const f=t<.15?t*t/.3:t>.85?.85-(1-t)*(1-t)/.3:t-.075
   return times[j-3]+delta*f/.85
  }
  departure=Math.max(end+(bus?7:12),times[j+2])
  if(elapsed<departure)return times[j]
 }
 return times[times.length-3]
}
export function shapePoint(path:number[],along:number){
 let lo=0,hi=path.length/3-1
 if(hi<1||along<path[0]||along>path[hi*3])return
 while(hi-lo>1){const m=(lo+hi)>>1;if(path[m*3]<=along)lo=m;else hi=m}
 const a=lo*3,b=hi*3,span=path[b]-path[a]
 if(span<=0||span>15000)return
 const f=(along-path[a])/span,x=path[b+1]-path[a+1],y=path[b+2]-path[a+2]
 return {lng:144.96+(path[a+1]+x*f)/1e6,lat:-37.81+(path[a+2]+y*f)/1e6,heading:Math.atan2(x*.79,y)*180/Math.PI}
}
export type Pose=Location&{heading:number,lift:number,mapped?:boolean}
// Index once per streamed network instead of scanning every road for
// every bogie each frame. Mirror the paired rails drawn on Collins.
const indexes=new WeakMap<StreetSegment[],Map<number,StreetSegment[]>>()
function nearby(p:Location,roads:StreetSegment[]){
 let cells=indexes.get(roads)
 const cell=(x:number)=>Math.floor(x*2000)
 if(!cells){
  cells=new Map()
  for(const s of physicalWays(roads)){
   if(s.kind==='path')continue
   const pad=.00023
   for(let i=cell(Math.min(s.a.lng,s.b.lng)-pad);i<=cell(Math.max(s.a.lng,s.b.lng)+pad);i++)
    for(let j=cell(Math.min(s.a.lat,s.b.lat)-pad);j<=cell(Math.max(s.a.lat,s.b.lat)+pad);j++){
     const key=i*1000000+j,list=cells.get(key)??[]
     list.push(s);cells.set(key,list)
    }
  }
  indexes.set(roads,cells)
 }
 return cells.get(cell(p.lng)*1000000+cell(p.lat))??[]
}
export function align(p:Location&{heading:number},roads:StreetSegment[],bus:boolean):Pose{
 let score=bus?13:9,point:Pose={...p,lift:0,mapped:false}
 const h=p.heading*Math.PI/180
 for(const s of nearby(p,roads)){
  const collins=!bus&&s.profile?.crossing==='collins'
  if(!collins&&s.kind!==(bus?'road':'rail')||bus&&s.width<4)continue
  const x=(p.lng-s.a.lng)*87837,y=(p.lat-s.a.lat)*111195
  const a=s.heading*Math.PI/180,match=Math.cos(a-h)
  if(Math.abs(match)<(bus?.42:.65)||s.oneway&&match<0)continue
  const t=x*Math.sin(a)+y*Math.cos(a)
  const along=Math.min(s.length,Math.max(0,t))
  if(Math.abs(t-along)>(bus?5:2))continue
  const offset=x*Math.cos(a)-y*Math.sin(a)
  // Some official bus shapes use short service links and station bays.
  // Only accept a narrow link when the timetable follows its centreline.
  const narrow=bus&&s.width<5
  if(narrow&&(Math.abs(offset)>1.9||Math.abs(t-along)>1.5||Math.abs(match)<.8))continue
  const lane=narrow?0:(match>0?-1:1)*(bus?Math.min(s.width*.25,3):1.75)
  const target=bus?lane:collins?trackOffset+lane:0
  const cost=Math.abs(offset-target)+Math.abs(t-along)*2+5*(1-Math.abs(match))+
    (!bus&&!collins&&offset*match<0?1.3:0)
  if(cost>=score)continue
  score=cost
  const q=move(move(s.a,s.heading,along),s.heading+90,target)
  point={...q,heading:s.heading+(match<0?180:0),lift:heightOn(s,q),mapped:true}
 }
 return point
}
// Only bridge short gaps between two mapped approaches of a junction.
// GTFS distances are decimetres. Never infer a tram track this way.
export function busPose(path:number[],along:number,roads:StreetSegment[],survey?:(p:Location)=>boolean){
 const p=shapePoint(path,along)
 if(!p)return
 const here=align(p,roads,true)
 if(here.mapped||!roads.length)return here
 // At wide intersections a clipped vector tile can omit the centreline.
 // Follow the scheduled trace only while the survey confirms the road.
 if(survey?.(p))return {...p,lift:0,mapped:true}
 for(const span of [30,60,90]){
  const a=shapePoint(path,along-span),b=shapePoint(path,along+span)
  if(!a||!b)break
  const from=survey?.(a)?{...a,lift:0,mapped:true}:align(a,roads,true)
  const to=survey?.(b)?{...b,lift:0,mapped:true}:align(b,roads,true)
  if(!from.mapped||!to.mapped||Math.abs(from.lift-to.lift)>1.4||distance(from,to)>span*.2+3)continue
  return {...p,lng:(from.lng+to.lng)/2,lat:(from.lat+to.lat)/2,lift:(from.lift+to.lift)/2,mapped:true}
 }
 return here
}
export function advanceBus(u:Pose,next:Pose,dt:number){
 const amount=Math.min(1,16*dt/Math.max(.001,distance(u,next)))
 u.lng+=(next.lng-u.lng)*amount;u.lat+=(next.lat-u.lat)*amount
 u.lift+=(next.lift-u.lift)*amount
 const angle=(next.heading-u.heading+900)%360-180
 u.heading+=Math.max(-100*dt,Math.min(100*dt,angle))
 u.mapped=next.mapped
}
export type Unit=Pose&{service:Service,along:number,speed:number,shift?:number}
const half=(u:Unit)=>u.service.bus?6:10
const radians=Math.PI/180
// Distances to the near and far edges of the shared track space. Include
// both ends of each vehicle so the rear must clear before traffic resumes.
function conflict(a:Unit,b:Unit){
 if(Math.abs(a.lift-b.lift)>2)return
 const x=(b.lng-a.lng)*87837,y=(b.lat-a.lat)*111195
 if(Math.abs(x)>70||Math.abs(y)>70)return
 const h=a.heading*radians,k=b.heading*radians
 const along=x*Math.sin(h)+y*Math.cos(h),side=x*Math.cos(h)-y*Math.sin(h)
 const sin=Math.sin(k-h),cos=Math.cos(k-h)
 if(Math.abs(sin)<.34){
  if(Math.abs(side)>2.85||cos<0)return
  const gap=half(a)+half(b)+2
  return {parallel:true,first:along-gap,second:-along-gap}
 }
 const v=-side/sin,u=along+v*cos
 const margin=1.55*(1+Math.abs(cos))/Math.abs(sin)+1
 const da=half(a)+margin,db=half(b)+margin
 if(u< -da||v< -db)return
 return {parallel:false,first:u-da,second:v-db}
}

// Some GTFS termini give both directions the same centreline. Keep left
// only where the two directions have insufficient clearance.
function separation(a:Unit,b:Unit){
 if(a.service.bus||b.service.bus||Math.abs(a.lift-b.lift)>2)return 0
 const x=(b.lng-a.lng)*87837,y=(b.lat-a.lat)*111195
 if(x*x+y*y>42*42)return 0
 const h=a.heading*radians,k=b.heading*radians
 if(Math.cos(k-h)>-.92)return 0
 const forward=x*Math.sin(h)+y*Math.cos(h)
 const lateral=x*Math.cos(h)-y*Math.sin(h)
 const centre=lateral-(a.shift??0)-(b.shift??0)
 if(Math.abs(centre)>4.6)return 0
 // A turning end section sweeps wider than a straight one.
 let width=3.15
 for(const delta of [-72,72]){
  const end=shapePoint(a.service.path,a.along+delta)
  if(end)width=Math.max(width,Math.min(4.6,3.15+10*Math.abs(Math.sin(end.heading*radians-h))))
 }
 const blend=Math.min(1,Math.max(0,(42-Math.abs(forward))/19))
 return Math.min(1.65,Math.max(0,(width-centre)/2))*blend
}
export function sectionPose(u:Unit,index:number,roads:StreetSegment[]){
 const pt=shapePoint(u.service.path,u.along+index*49)
 if(!pt)return {...u,...move(u,u.heading,index*4.9)}
 // Orient the car along its wheelbase, rather than a single tiny shape segment.
 const front=shapePoint(u.service.path,u.along+index*49+42)
 const rear=shapePoint(u.service.path,u.along+index*49-42)
 const q=align(pt,roads,false)
 if(!q.mapped&&front&&rear)q.heading=Math.atan2((front.lng-rear.lng)*.79,front.lat-rear.lat)/radians
 if(!q.mapped&&u.mapped)return {...u,...move(u,u.heading,index*4.9)}
 return !q.mapped&&u.shift?{...q,...move(q,q.heading-90,u.shift)}:q
}

// A leader on a bend may already be outside the follower's forward cone.
// Check its position along the upcoming route before treating it as a crossing.
function following(a:Unit,b:Unit){
 const gap=half(a)+half(b)+2
 for(let d=4;d<=40;d+=4){
  const q=shapePoint(a.service.path,a.along+d*10)
  if(!q)break
  const dx=(b.lng-q.lng)*87837,dy=(b.lat-q.lat)*111195
  if(dx*dx+dy*dy>16)continue
  const h=q.heading*radians
  if(Math.cos(h-b.heading*radians)<.7||Math.abs(dx*Math.cos(h)-dy*Math.sin(h))>2.8)continue
  return d+dx*Math.sin(h)+dy*Math.cos(h)-gap
 }
}

function occupied(unit:Unit,others:Iterable<Unit>){
 for(const other of others){
  if(Math.abs(unit.lift-other.lift)<=2&&Math.cos((unit.heading-other.heading)*radians)<-.92){
   const x=(other.lng-unit.lng)*87837,y=(other.lat-unit.lat)*111195,h=unit.heading*radians
   if(Math.abs(x*Math.cos(h)-y*Math.sin(h))<2.85&&Math.abs(x*Math.sin(h)+y*Math.cos(h))<half(unit)+half(other)+2)return true
  }
  const c=conflict(unit,other)
  if(c&&c.first<0&&c.second<0)return true
 }
 return false
}

// Solve all pairs from one frame snapshot. A train already in the crossing
// gets priority. Keep the grant while approaching instead of alternating each tick.
function clearances(units:Unit[],grants:Map<Unit,Set<Unit>>){
 const limits=new Map<Unit,number>()
 const limit=(u:Unit,d:number)=>limits.set(u,Math.min(limits.get(u)??Infinity,Math.max(0,d)))
 const next=new Map<Unit,Set<Unit>>()
 for(let i=0;i<units.length;i++)for(let j=i+1;j<units.length;j++){
  const a=units[i],b=units[j]
  if(Math.abs(a.lift-b.lift)>2)continue
  const dx=(b.lng-a.lng)*87837,dy=(b.lat-a.lat)*111195
  if(dx*dx+dy*dy<42*42&&Math.cos((a.heading-b.heading)*radians)>.45){
   const ahead=dx*Math.sin(a.heading*radians)+dy*Math.cos(a.heading*radians)>0
   const gap=ahead?following(a,b):following(b,a)
   if(gap!==undefined){limit(ahead?a:b,gap);continue}
  }
  const c=conflict(a,b)
  if(!c)continue
  const {first:x,second:y}=c
  if(c.parallel){
   if(x>y)limit(a,x)
   else limit(b,y)
   continue
  }
  if(Math.max(x,y)>36)continue
  const insideA=x<=0,insideB=y<=0
  const aFirst=insideA!==insideB?insideA:
   grants.get(a)?.has(b)?true:grants.get(b)?.has(a)?false:
   x/Math.max(a.speed,2)<=y/Math.max(b.speed,2)
  const first=aFirst?a:b,second=aFirst?b:a
  let waiting=next.get(first)
  if(!waiting)next.set(first,waiting=new Set())
  waiting.add(second)
  limit(second,(aFirst?y:x)-1.5)
 }
 grants.clear()
 for(const [u,set] of next)grants.set(u,set)
 return limits
}
export class Timetable{
 private grants=new Map<Unit,Set<Unit>>()
 private pending=new Map<string,number>()
 units=new Map<string,Unit>()
 private services:Service[]=[]
 representative=false
 private tick=-Infinity
 private now=0
 private refresh=-Infinity
 surveyedRoad?:(p:Location)=>boolean
 readonly feed:Feed
 constructor(feed:Feed){this.feed=feed}
 update(p:Location,roads:StreetSegment[],dt:number,playerHeight:number,obstacles:{p:Location,lift:number,car:boolean}[]=[]){
  const ms=Date.now()
  if(ms-this.tick>=2500||ms<this.tick){
   const {day,time}=serviceTime(this.feed.first,new Date(ms))
   if(this.now>86000&&time<4000)for(const unit of this.units.values())unit.service.start-=86400
   if(ms-this.tick>30000)this.units.clear()
   this.representative=day>30||day<0
   this.services=active(this.feed,day,time)
   if(this.pending.size){
    const activeIds=new Set(this.services.map(s=>s.id))
    for(const id of this.pending.keys())if(!activeIds.has(id))this.pending.delete(id)
   }
   this.now=time;this.tick=ms
  }
  const time=this.now+(ms-this.tick)/1000
  if(ms-this.refresh>650||ms<this.refresh){
   this.refresh=ms
   for(const s of this.services){
    if(this.units.has(s.id))continue
    // Trips can share the same minute and platform. Queue a new service
    // behind the occupied space on its own shape, never on top of a tram.
    const planned=this.pending.get(s.id)??progress(s.times,time-s.start,s.bus)
    const entry=shapePoint(s.path,planned)
    if(!entry||distance(entry,p)>360)continue
    for(let along=planned;along>=Math.max(s.times[0],planned-850);along-=30){
     const pt=shapePoint(s.path,along)
     if(!pt)break
     const pose=s.bus?busPose(s.path,along,roads,this.surveyedRoad):align(pt,roads,false)
     if(!pose)continue
     const unit={...pose,service:s,along,speed:0}
     if(roads.length&&!unit.mapped)continue
     if(occupied(unit,this.units.values()))continue
     this.units.set(s.id,unit)
     this.pending.delete(s.id)
     break
    }
    if(!this.units.has(s.id))this.pending.set(s.id,planned)
   }
  }
  const limits=clearances([...this.units.values()],this.grants)
  for(const [id,u] of this.units){
   const s=u.service,age=time-s.start
   if(age<0||age>s.times[s.times.length-1]+45||distance(u,p)>400){this.units.delete(id);continue}
   const target=progress(s.times,age,s.bus)
   let speed=Math.min(s.bus?15:13,Math.max(0,(target-u.along)/5))
   const h=u.heading*Math.PI/180
   const brake=(q:Location,lift:number,gap:number)=>{
    if(Math.abs(lift-u.lift)>2)return
    const x=(q.lng-u.lng)*87837,y=(q.lat-u.lat)*111195
    const ahead=x*Math.sin(h)+y*Math.cos(h)
    if(ahead>0&&Math.abs(x*Math.cos(h)-y*Math.sin(h))<2.2)speed=Math.min(speed,Math.sqrt(5*Math.max(0,ahead-gap)))
   }
   brake(p,playerHeight,s.bus?9:13)
   for(const actor of obstacles){
    if(Math.abs(actor.p.lng-u.lng)>.0004||Math.abs(actor.p.lat-u.lat)>.00032)continue
    brake(actor.p,actor.lift,(s.bus?6:10)+(actor.car?4:1.6))
   }
   const available=limits.get(u)??Infinity
   speed=Math.min(speed,Math.sqrt(6*available))
   u.speed+=Math.max(-5*dt,Math.min(1.65*dt,speed-u.speed))
   // Enforce the boundary even on a slow frame or during timetable catch-up.
   const travel=Math.min(available,u.speed*dt,Math.max(0,(target-u.along)/10))
   if(dt>0)u.speed=travel/dt
   u.along+=travel*10
   const pt=shapePoint(s.path,u.along)
   if(!pt){this.units.delete(id);continue}
   const next=s.bus?busPose(s.path,u.along,roads,this.surveyedRoad)!:align(pt,roads,false)
   if(roads.length&&!next.mapped){this.units.delete(id);continue}
   if(next.mapped){
    if(s.bus)advanceBus(u,next,dt)
    else Object.assign(u,next)
    u.shift=0
    continue
   }
   let shift=0
   if(!s.bus)for(const b of this.units.values())if(b!==u)shift=Math.max(shift,separation(u,b))
   const old=u.shift??0
   u.shift=old+Math.max(-dt,Math.min(1.5*dt,shift-old))
   if(u.shift)Object.assign(next,move(next,next.heading-90,u.shift))
   const blend=Math.min(1-Math.exp(-10*dt),16*dt/Math.max(.001,distance(u,next)))
   u.lng+=(next.lng-u.lng)*blend;u.lat+=(next.lat-u.lat)*blend;u.lift=next.lift
   u.heading+=((next.heading-u.heading+900)%360-180)*blend
  }
 }
}
export async function timetable(){
 const res=await fetch(new URL('transit.json.gz',document.baseURI))
 if(!res.ok)throw Error('Timetable '+res.status)
 const bytes=await res.arrayBuffer()
 const data=new Uint8Array(bytes)[0]===31?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json():JSON.parse(new TextDecoder().decode(bytes))
 if(!data.stops?.length||!data.runs?.length)throw Error('Empty timetable')
 return new Timetable(data)
}
