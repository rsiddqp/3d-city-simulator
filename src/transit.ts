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
export type Pose=Location&{heading:number,lift:number}
export function align(p:Location&{heading:number},roads:StreetSegment[],bus:boolean):Pose{
 let score=bus?10:6,point={...p,lift:0}
 const h=p.heading*Math.PI/180
 for(const s of roads){
  if(s.kind!==(bus?'road':'rail'))continue
  const x=(p.lng-s.a.lng)*87837,y=(p.lat-s.a.lat)*111195
  if(Math.abs(x)>s.length+11||Math.abs(y)>s.length+11)continue
  const a=s.heading*Math.PI/180,match=Math.cos(a-h)
  if(Math.abs(match)<.82||s.oneway&&bus&&match<0)continue
  const t=x*Math.sin(a)+y*Math.cos(a)
  if(t<-.5||t>s.length+.5)continue
  const offset=x*Math.cos(a)-y*Math.sin(a)
  const lane=bus?-(match>0?1:-1)*Math.min(s.width*.25,3):0
  const cost=Math.abs(offset-lane)+5*(1-Math.abs(match))
  if(cost>=score)continue
  score=cost
  const q=move(p,s.heading+90,lane-offset)
  point={...q,heading:s.heading+(match<0?180:0),lift:heightOn(s,q)}
 }
 return point
}
export type Unit=Pose&{service:Service,along:number,speed:number}
export class Timetable{
 units=new Map<string,Unit>()
 private services:Service[]=[]
 representative=false
 private tick=-Infinity
 private now=0
 private refresh=-Infinity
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
   this.now=time;this.tick=ms
  }
  const time=this.now+(ms-this.tick)/1000
  if(ms-this.refresh>650||ms<this.refresh){
   this.refresh=ms
   for(const s of this.services){
    if(this.units.has(s.id))continue
    const along=progress(s.times,time-s.start,s.bus),pt=shapePoint(s.path,along)
    if(!pt||distance(pt,p)>360)continue
    this.units.set(s.id,{...align(pt,roads,s.bus),service:s,along,speed:0})
   }
  }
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
   for(const b of this.units.values())if(b!==u)brake(b,b.lift,(s.bus?6:10)+(b.service.bus?6:10)+2)
   u.speed+=Math.max(-5*dt,Math.min(1.65*dt,speed-u.speed))
   u.along=Math.max(u.along,Math.min(target,u.along+u.speed*dt*10))
   const pt=shapePoint(s.path,u.along)
   if(!pt){this.units.delete(id);continue}
   const next=align(pt,roads,s.bus)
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
