import {glide} from './glide.ts'
import {halfWidth,walkerDistance} from './evan-walker.ts'
import { distance,move,inBounds,type Location } from './geo.ts'
import { closestOnPath } from './navigation.ts'
import type { StreetSegment } from './traffic.ts'

export type VehicleState = {position:Location;heading:number;speed:number;steering:number;damage?:number;slip?:number;charge?:number;boost?:number;impact?:number;slide?:number;kerb?:number;onRoad?:boolean}
export type DriveInput = {throttle:number;steering:number;brake:boolean;drift?:boolean;rain?:number}
export type DriveResult = VehicleState & {hit:boolean}
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n))
const approach=(n:number,target:number,step:number)=>n<target?Math.min(target,n+step):Math.max(target,n-step)
export const MAX_FORWARD=25 // 90 km/h
export const BOOST_SPEED=32
export const MAX_REVERSE=6
export function roadDistance(p:Location,segment:StreetSegment){
 const scale=111195*Math.cos(p.lat*Math.PI/180)
 const ax=(segment.a.lng-p.lng)*scale,az=(segment.a.lat-p.lat)*111195
 const bx=(segment.b.lng-p.lng)*scale,bz=(segment.b.lat-p.lat)*111195
 const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,-(ax*dx+az*dz)/(dx*dx+dz*dz||1)))
 return Math.hypot(ax+t*dx,az+t*dz)
}
export function isRoad(p:Location,roads:StreetSegment[],margin=0){
 return roads.some(r=>{
  if(r.kind!=='road')return false
  const pad=(r.width/2-margin)/88000
  if(p.lng<Math.min(r.a.lng,r.b.lng)-pad||p.lng>Math.max(r.a.lng,r.b.lng)+pad||p.lat<Math.min(r.a.lat,r.b.lat)-pad||p.lat>Math.max(r.a.lat,r.b.lat)+pad)return false
  return roadDistance(p,r)<=r.width/2-margin
 })
}
export function canFitCar(p:Location,heading:number,roads:StreetSegment[],blocked:(p:Location)=>boolean){
 if(!inBounds(p)||blocked(p)||!isRoad(p,roads,.35))return false
 for(const front of [-1.95,1.95])for(const side of [-.87,.87]){
  const corner=move(move(p,heading,front),heading+90,side)
  if(!inBounds(corner)||blocked(corner)||!isRoad(corner,roads,-.10))return false
 }
 return true
}
// Physical collision is independent of the inferred lane width. Only
// road-bound callers require a mapped carriageway beneath every wheel.
export function clearChassis(p:Location,heading:number,blocked:(p:Location)=>boolean){
 if(!inBounds(p)||blocked(p))return false
 for(const front of [-1.95,1.95]){
  const axle=move(p,heading,front)
  for(const side of [-.87,.87]){
   const corner=move(axle,heading+90,side)
   if(!inBounds(corner)||blocked(corner))return false
  }
 }
 return true
}
export function canDriveAt(p:Location,heading:number,roads:StreetSegment[],blocked:(p:Location)=>boolean){
 return isRoad(p,roads,-.45)&&clearChassis(p,heading,q=>blocked(q)||!isRoad(q,roads,-1.45))
}
export function kerbResponse(car:VehicleState,onRoad:boolean,dt:number){
 const crossed=car.onRoad!==undefined&&car.onRoad!==onRoad
 car.kerb=Math.max(0,(car.kerb??0)-dt)
 if(crossed&&car.kerb===0&&Math.abs(car.speed)>1.5){
  car.kerb=.34
  car.speed*=.968
 }
 car.onRoad=onRoad
 // A gentle rolling penalty beyond the kerb. Even at low speed the
 // driver can turn back onto the street without reversing.
 if(!onRoad)car.speed*=Math.exp(-dt*.56)
}
// Sample the rendered tyre centres and body corners in the same local
// metric frame. A deck has its own surface above the survey polygons.
export function carFootprint(p:Location,heading:number,allowed:(q:Location)=>boolean){
 if(!allowed(p))return false
 const a=heading*Math.PI/180,x=Math.sin(a),y=Math.cos(a)
 const scale=111195*Math.cos(p.lat*Math.PI/180)
 for(const d of [-1.29,1.29,-2.075,2.075])for(const side of [-.9,.9]){
  if(!allowed({lng:p.lng+(x*d+y*side)/scale,lat:p.lat+(y*d-x*side)/111195}))return false
 }
 return true
}
type Survey={road:(p:Location)=>boolean;sidewalk:(p:Location)=>boolean;covers:(p:Location)=>boolean}
export function surveyedLane(p:Location,survey:Survey){
 return survey.road(p)||(!survey.sidewalk(p)&&!survey.covers(p))
}
export function parkNear(p:Location,roads:StreetSegment[],blocked:(p:Location)=>boolean,preferredHeading?:number,occupied:(p:Location)=>boolean=()=>false,survey?:Survey):VehicleState|undefined{
 const candidates:{car:VehicleState;score:number}[]=[]
 const local=roads.filter(r=>r.kind==='road'&&roadDistance(p,r)<110)
 for(const r of local){
  if(r.kind!=='road'||r.width<5||r.length<6)continue
  const closest=closestOnPath(p,[[r.a.lng,r.a.lat],[r.b.lng,r.b.lat]])
  if(!closest||closest.meters>95)continue
  const along=clamp(distance(r.a,closest.point),3,r.length-3)
  // On a divided street the left lane may be entirely occupied by a kerb
  // extension. Prefer the other legal lane over straddling the painted line.
  const offsets=[Math.min(3,r.width*.25),1.75,1.3,.25]
  if(r.oneway)offsets.push(-1.75,-Math.min(3,r.width*.25))
  for(const h of (r.oneway?[r.heading]:[r.heading,(r.heading+180)%360]))for(const advance of [0,5,-5,12,-12])for(const offset of offsets){
   if(candidates.length&&closest.meters>candidates[0].score+24)break
   const center=move(r.a,r.heading,clamp(along+advance,3,r.length-3))
   const position=move(center,h-90,offset)
   if(distance(position,p)>100||occupied(position)||!canFitCar(position,h,local,blocked))continue
   const clearLane=(q:Location)=>!blocked(q)&&(r.bridge?roadDistance(q,r)<=r.width/2:!survey||surveyedLane(q,survey))
   if(!carFootprint(position,h,clearLane))continue
   let clear=0
   for(let n=2;n<=24;n+=2){const q=move(position,h,n);if(!canFitCar(q,h,local,blocked)||!carFootprint(q,h,clearLane))break;clear=n}
   if(clear<8)continue
   const turn=preferredHeading===undefined?0:Math.abs((h-preferredHeading+540)%360-180)/180
   candidates.push({car:{position,heading:h,speed:0,steering:0},score:distance(position,p)+turn*6+(24-clear)*.6+Math.abs(Math.abs(offset)-r.width*.25)+(Math.abs(offset)<1?9:offset<0?1:0)})
  }
 }
 return candidates.sort((a,b)=>a.score-b.score)[0]?.car
}
// Keep the swept distance below the width of a kerb or skate rail gap.
export function driveStep(remaining:number,speed:number){
 return Math.min(remaining,.025,.375/(Math.abs(speed)+.5))
}
export function stepDrive(car:VehicleState,input:DriveInput,dt:number,allowed:(p:Location,heading:number)=>boolean):DriveResult{
 dt=clamp(dt,0,.05)
 const throttle=clamp(input.throttle,-1,1)
 const wet=clamp(input.rain??0,0,1)
 const response=8.5-3.5*clamp((Math.abs(car.speed)-8)/24,0,1)
 const steering=approach(car.steering,clamp(input.steering,-1,1),dt*response)
 const drifting=input.drift&&!input.brake&&car.speed>6&&Math.abs(steering)>.23
 const slip=approach(car.slip??0,drifting?steering*28:0,dt*(drifting?80:108-25*wet))
 const building=drifting?dt*(.68+Math.abs(steering)*.65):0
 const charge=input.drift&&!input.brake&&throttle>=0&&car.speed>6?Math.min(1,(car.charge??0)+building):0
 const release=!input.drift&&!input.brake&&throttle>=0&&(car.charge??0)>=.44
 const boost=input.brake||throttle<0||drifting?0:release?.68+.52*(car.charge??0):Math.max(0,(car.boost??0)-dt)
 let speed=car.speed
 if(input.brake)speed=approach(speed,0,dt*(18-4*wet))
 else if(boost>0)speed=approach(speed,BOOST_SPEED,dt*15)
 else if(throttle>0)speed=approach(speed,MAX_FORWARD,dt*(speed<0?15:speed>MAX_FORWARD?4:8.6)*throttle)
 else if(throttle<0)speed=approach(speed,-MAX_REVERSE,dt*(speed>0?16:5)*-throttle)
 else speed=approach(speed,0,dt*1.35)
 if(drifting)speed=approach(speed,0,dt*2.4)
 const yaw=Math.min(98,Math.abs(speed)*25,1050/Math.max(5,Math.abs(speed)))*(drifting?1.55:1)
 const heading=(car.heading+steering*Math.sign(speed)*yaw*dt+360)%360
 const travel=speed*dt,course=heading-slip
 const position=move(car.position,course,travel)
 const impact=Math.max(0,(car.impact??0)-dt*3.8)
 if(Math.abs(travel)<1e-6||allowed(position,heading))
  return {...car,position,heading,speed,steering,charge,slip,boost,impact,slide:0,hit:false}
 // A turn can clip the front bumper even when the current pose still fits.
 // Test the whole chassis for each alternative, including the original yaw.
 let fit=car.heading
 const path=glide(car.position,course,travel,car.slide||-steering,(p,offset)=>{
  const h=(heading+clamp(offset,-145*dt,145*dt)+360)%360
  if(allowed(p,h)){fit=h;return true}
  return allowed(p,car.heading)
 })
 if(path){
  const hard=Math.abs(path.offset)>60
  return {...car,position:path.point,heading:fit,steering,
   slide:path.offset,speed:speed*Math.exp(-dt*(hard?3.8:.65)),slip:0,charge:0,boost:hard?0:boost,
   impact:Math.max(impact,Math.min(hard?.68:.16,Math.abs(speed)/35)),hit:false}
 }
 return {...car,speed:0,steering,slip:0,charge:0,boost:0,impact:Math.max(impact,Math.abs(speed)/BOOST_SPEED),hit:true}
}
export function exitPosition(car:VehicleState,blocked:(p:Location)=>boolean,roads:StreetSegment[]):Location|undefined{
 const candidates=[2.15,3.4,4.8].flatMap(m=>[-90,90].map(a=>move(car.position,car.heading+a,m)))
 const safe=candidates.filter(x=>inBounds(x)&&!blocked(x))
 return safe.find(x=>!isRoad(x,roads))||safe[0]
}

// Cache nearby segments once per geography refresh for prop and signal placement.
export function laneIndex(segments:StreetSegment[],includeCycles:boolean|'decks'=false){
 const job=streamLaneIndex(segments,includeCycles)
 for(;;){const step=job.next();if(step.done)return step.value}
}
export function* streamLaneIndex(segments:StreetSegment[],includeCycles:boolean|'decks'=false){
 const cells=new Map<string,StreetSegment[]>(),cell=(v:number)=>Math.floor(v*2500)
 let count=0
 for(const s of segments){
  if(++count%128===0)yield
  if(s.kind==='path'&&!(includeCycles==='decks'?s.bridge:includeCycles&&(s.cycle||s.bridge)))continue
  const pad=(s.width/2+4)/87000
  for(let x=cell(Math.min(s.a.lng,s.b.lng)-pad);x<=cell(Math.max(s.a.lng,s.b.lng)+pad);x++)
   for(let y=cell(Math.min(s.a.lat,s.b.lat)-pad);y<=cell(Math.max(s.a.lat,s.b.lat)+pad);y++){
    const key=x+':'+y,list=cells.get(key)||[]
    list.push(s);cells.set(key,list)
   }
 }
 const empty:StreetSegment[]=[]
 const nearby=(p:Location)=>cells.get(cell(p.lng)+':'+cell(p.lat))??empty
 return Object.assign((p:Location,accept?:(s:StreetSegment)=>boolean)=>nearby(p).some(s=>roadDistance(p,s)<s.width/2+.55&&(!accept||accept(s))),{nearby})
}
export function onDeck(p:Location,bridges:StreetSegment[],vehicle=false){
 return bridges.some(s=>s.bridge&&s.kind!=='rail'&&(!vehicle||s.kind==='road')&&(
  s.walker?onWalker(p):roadDistance(p,s)<=s.width/2+(s.kind==='road'&&!vehicle?1.8:0)))
}
function onWalker(p:Location){
 const {d,t}=walkerDistance(p)
 return d<=halfWidth(t)
}
