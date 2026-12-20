import {move,type Location} from './geo.ts'
import type {Place} from './places.ts'

export const parks:Place[]=[
 {id:'skate:riverslide',title:'Riverslide Skate Park',address:'Boathouse Drive, Alexandra Gardens',location:{lng:144.973022,lat:-37.820506}},
 {id:'skate:graham',title:'Graham Street Skate Park',address:'Graham Street, Port Melbourne',location:{lng:144.936613,lat:-37.837691}}
].map(p=>({...p,category:'culture',kind:'Skate park',source:'OpenStreetMap',extract:p.address,url:'https://www.openstreetmap.org/?mlat='+p.location.lat+'&mlon='+p.location.lng+'#map=19/'+p.location.lat+'/'+p.location.lng}))

// Local metres east and south. The same dimensions drive rendering and collision.
export const features=[
 {x:-6,z:-4,width:5,depth:1,height:.36},
 {x:5,z:4,width:4,depth:1.2,height:.47},
 {x:0,z:0,width:.24,depth:4,height:.42},
 {x:10,z:-3,width:.9,depth:3,height:.29}
]
export function obstacleHeight(p:Location){
 for(const park of parks){
  const x=(p.lng-park.location.lng)*111195*Math.cos(park.location.lat*Math.PI/180)
  const z=(park.location.lat-p.lat)*111195
  if(Math.abs(x)>14||Math.abs(z)>10)continue
  for(const o of features)if(Math.abs(x-o.x)<o.width/2+.12&&Math.abs(z-o.z)<o.depth/2+.12)return o.height
 }
 return 0
}
export type SkateState={position:Location;heading:number;speed:number;height?:number;vy?:number}
export function stepSkate(state:SkateState,desired:number|undefined,brake:boolean,boost:boolean,dt:number,blocked:(p:Location)=>boolean,jump=false):SkateState{
 dt=Math.max(0,Math.min(.05,dt))
 const goal=brake?0:boost?11:desired===undefined?0:4.8
 const rate=brake?13:boost?8:desired===undefined?1.25:state.speed>goal?1.9:3.8
 let speed=state.speed<goal?Math.min(goal,state.speed+rate*dt):Math.max(goal,state.speed-rate*dt)
 let heading=state.heading
 const floor=obstacleHeight(state.position),height=state.height??floor
 const grounded=height<=floor+.001
 if(desired!==undefined){
  const delta=(desired-heading+540)%360-180
  heading=(heading+Math.sign(delta)*Math.min(Math.abs(delta),(grounded?240:75)*dt)+360)%360
 }
 let vy=(jump&&grounded?4.4:state.vy??0)-11*dt
 let y=height+vy*dt
 let position=move(state.position,heading,speed*dt)
 if(blocked(position)||obstacleHeight(position)>Math.max(y,height)+.001){
  position=state.position;speed=0
 }
 const ground=obstacleHeight(position)
 if(y<=ground){y=ground;vy=0}
 return {position,heading,speed,height:y,vy}
}
