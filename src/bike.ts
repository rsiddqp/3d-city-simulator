import {move,type Location} from './geo.ts'
import {steeringAxis} from './touch.ts'

export type Bike={position:Location;heading:number;speed:number;steer:number;lean:number;rollRate:number;fork:number;acceleration:number;roughness:number;brake:number;travel:number}
export const mountBike=(position:Location,heading:number):Bike=>({position,heading,speed:0,steer:0,lean:0,rollRate:0,fork:0,acceleration:0,roughness:0,brake:0,travel:0})
const clamp=(v:number)=>Math.max(0,Math.min(1,v))
const ease=(a:number,b:number,rate:number,dt:number)=>a+(b-a)*(1-Math.exp(-rate*dt))

export function dialInput(x:number,y:number){
 const brake=clamp((y-.18)/.64)
 return {steer:steeringAxis(x),power:brake>0?0:1,brake}
}
export function bindDial(dial:HTMLElement){
 let pointer:number|undefined,rect:DOMRect
 let input={steer:0,power:0,brake:0}
 function reset(){
  pointer=undefined;input={steer:0,power:0,brake:0}
  dial.classList.remove('engaged','braking')
  dial.style.setProperty('--thumb','0px,0px')
 }
 function track(e:PointerEvent){
  if(e.pointerId!==pointer)return
  const radius=rect.width/2,x=(e.clientX-rect.left)/radius-1,y=(e.clientY-rect.top)/radius-1
  const scale=(radius-22)/Math.max(1,Math.hypot(x,y))
  input=dialInput(x*1.35,y)
  dial.style.setProperty('--thumb',x*scale+'px,'+y*scale+'px')
  dial.classList.toggle('braking',input.brake>0)
 }
 dial.onpointerdown=e=>{
  if(pointer!==undefined||e.button!==0)return
  e.preventDefault();pointer=e.pointerId;rect=dial.getBoundingClientRect()
  dial.setPointerCapture(pointer);dial.classList.add('engaged');track(e)
 }
 dial.onpointermove=track
 dial.onpointerup=dial.onpointercancel=dial.onlostpointercapture=e=>{if(pointer===e.pointerId)reset()}
 dial.oncontextmenu=e=>e.preventDefault()
 window.addEventListener('resize',reset)
 return {read:()=>input,reset}
}

// Bicycle model in metres, seconds and radians. Bound each integration step
// so the roll spring and obstacle checks behave consistently at low frame rates.
export function ride(b:Bike,input:ReturnType<typeof dialInput>,dt:number,grade:number,blocked:(p:Location)=>boolean,rain=0,roughness=0){
 for(let left=dt;left>0;left-=1/120){
  const h=Math.min(left,1/120),v=b.speed
  b.steer=ease(b.steer,input.steer,13,h)
  b.brake=ease(b.brake,input.brake,19,h)
  b.roughness=ease(b.roughness,clamp(roughness),7,h)
  const grip=1-.28*clamp(rain)-.18*b.roughness
  const motor=input.brake?0:input.power*3.65*Math.max(0,1-(v/10)**2)
  const resistance=.29+.006*v*v+b.roughness*(.34+.015*v*v)+9.81*Math.sin(Math.atan(grade))*clamp(v)
  const braking=b.brake*7.5*grip
  b.speed=Math.min(12,Math.max(0,v+h*(motor-resistance-braking)))
  b.acceleration=ease(b.acceleration,(b.speed-v)/h,8,h)

  // Share tyre grip between braking and cornering. Reduce steering lock
  // as speed increases, retaining tight turns for paths and slow manoeuvres.
  const speed=(b.speed+v)*.5
  const lock=.59/(1+.024*speed*speed)
  const lateralLimit=5.9*grip*Math.sqrt(1-.76*b.brake*b.brake)
  const curvature=Math.sign(b.steer)*Math.min(Math.tan(Math.abs(b.steer)*lock)/1.12,lateralLimit/Math.max(.1,speed*speed))
  b.fork=Math.atan(curvature*1.12)
  const target=Math.atan(speed*speed*curvature/9.81)
  b.rollRate+=h*(128*(target-b.lean)-19*b.rollRate)
  b.lean+=h*b.rollRate
  // At a standstill the rider can put a foot down and pivot away from a wall.
  const yaw=speed*curvature+clamp(1-speed/1.8)*b.steer*1.05
  const turn=yaw*h*180/Math.PI
  const d=speed*h,course=b.heading+turn/2
  b.heading=(b.heading+turn+360)%360
  if(d<=0)continue
  const next=move(b.position,course,d)
  if(blocked(next)){b.speed=0;continue}
  b.travel+=d;b.position=next
 }
}
