import {halfWidth,walkerDistance} from './evan-walker.ts'
import { distance,move,inBounds,type Location } from './geo.ts'
import { bearing,closestOnPath } from './navigation.ts'
import type { StreetSegment } from './traffic.ts'

export type VehicleState = {position:Location;heading:number;speed:number;steering:number;damage?:number}
export type DriveInput = {throttle:number;steering:number;brake:boolean}
export type DriveResult = VehicleState & {hit:boolean}
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n))
const approach=(n:number,target:number,step:number)=>n<target?Math.min(target,n+step):Math.max(target,n-step)
export const MAX_FORWARD=15.3 // 55 km/h
export const MAX_REVERSE=4.2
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
/** Keep the chassis inside the mapped carriageway, allowing minor seam error. */
export function canDriveAt(p:Location,heading:number,roads:StreetSegment[],blocked:(p:Location)=>boolean){
 if(!inBounds(p)||blocked(p)||!isRoad(p,roads,.45))return false
 for(const front of [-1.95,1.95])for(const side of [-.87,.87]){
  const corner=move(move(p,heading,front),heading+90,side)
  if(!inBounds(corner)||blocked(corner)||!isRoad(corner,roads,-.45))return false
 }
 return true
}
export function parkNear(p:Location,roads:StreetSegment[],blocked:(p:Location)=>boolean,preferredHeading?:number,occupied:(p:Location)=>boolean=()=>false):VehicleState|undefined{
 const candidates:{car:VehicleState;score:number}[]=[]
 for(const r of roads){
  if(r.kind!=='road'||r.width<5||r.length<6)continue
  const closest=closestOnPath(p,[[r.a.lng,r.a.lat],[r.b.lng,r.b.lat]])
  if(!closest||closest.meters>65)continue
  const along=clamp(distance(r.a,closest.point),3,r.length-3)
  for(const h of (r.oneway?[r.heading]:[r.heading,(r.heading+180)%360]))for(const advance of [0,5,-5,12,-12]){
   const center=move(r.a,r.heading,clamp(along+advance,3,r.length-3))
   const position=move(center,h-90,Math.max(1.1,r.width*.28))
   if(distance(position,p)>70||occupied(position)||!canFitCar(position,h,roads,blocked))continue
   let clear=0
   for(let n=2;n<=24;n+=2){if(!canFitCar(move(position,h,n),h,roads,blocked))break;clear=n}
   if(clear<8)continue
   const turn=preferredHeading===undefined?0:Math.abs((h-preferredHeading+540)%360-180)/180
   candidates.push({car:{position,heading:h,speed:0,steering:0},score:distance(position,p)+turn*6+(24-clear)*.6})
  }
 }
 return candidates.sort((a,b)=>a.score-b.score)[0]?.car
}
export function stepDrive(car:VehicleState,input:DriveInput,dt:number,allowed:(p:Location,heading:number)=>boolean):DriveResult{
 dt=clamp(dt,0,.05)
 const throttle=clamp(input.throttle,-1,1)
 let speed=car.speed
 const steering=approach(car.steering,clamp(input.steering,-1,1),dt*5)
 if(input.brake) speed=approach(speed,0,dt*12)
 else if(throttle>0)speed=approach(speed,MAX_FORWARD,dt*(speed<0?9:4.5))
 else if(throttle<0)speed=approach(speed,-MAX_REVERSE,dt*(speed>0?9:2.7))
 else speed=approach(speed,0,dt*1.65)
 const heading=(car.heading+steering*Math.sign(speed)*Math.min(66,Math.abs(speed)*19,440/Math.max(4,Math.abs(speed)))*dt+360)%360
 const next=move(car.position,heading,speed*dt)
 if(Math.abs(speed)>.01&&!allowed(next,heading)) return {...car,speed:0,steering,hit:true}
 return {...car,position:next,heading,speed,steering,hit:false}
}
export function exitPosition(car:VehicleState,blocked:(p:Location)=>boolean,roads:StreetSegment[]):Location|undefined{
 const candidates=[2.15,3.4,4.8].flatMap(m=>[-90,90].map(a=>move(car.position,car.heading+a,m)))
 const safe=candidates.filter(x=>inBounds(x)&&!blocked(x))
 return safe.find(x=>!isRoad(x,roads))||safe[0]
}

// Cache nearby segments once per geography refresh for prop and signal placement.
export function laneIndex(segments:StreetSegment[],includeCycles:boolean|'decks'=false){
 const cells=new Map<string,StreetSegment[]>(),cell=(v:number)=>Math.floor(v*2500)
 for(const s of segments){
  if(s.kind==='path'&&!(includeCycles==='decks'?s.bridge:includeCycles&&(s.cycle||s.bridge)))continue
  const pad=(s.width/2+2)/87000
  for(let x=cell(Math.min(s.a.lng,s.b.lng)-pad);x<=cell(Math.max(s.a.lng,s.b.lng)+pad);x++)
   for(let y=cell(Math.min(s.a.lat,s.b.lat)-pad);y<=cell(Math.max(s.a.lat,s.b.lat)+pad);y++){
    const key=x+':'+y,list=cells.get(key)||[]
    list.push(s);cells.set(key,list)
   }
 }
 return (p:Location,accept?:(s:StreetSegment)=>boolean)=>!!cells.get(cell(p.lng)+':'+cell(p.lat))?.some(s=>roadDistance(p,s)<s.width/2+.55&&(!accept||accept(s)))
}
export function onDeck(p:Location,bridges:StreetSegment[],vehicle=false){
 return bridges.some(s=>s.bridge&&s.kind!=='rail'&&(!vehicle||s.kind==='road')&&(
  s.walker?onWalker(p):roadDistance(p,s)<=s.width/2+(s.kind==='road'&&!vehicle?1.8:0)))
}
function onWalker(p:Location){
 const {d,t}=walkerDistance(p)
 return d<=halfWidth(t)
}
