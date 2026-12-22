import {move,type Location} from './geo.ts'
import {steeringAxis} from './touch.ts'

export type Bike={position:Location;heading:number;speed:number;steer:number;lean:number;brake:number;travel:number}
export const mountBike=(position:Location,heading:number):Bike=>({position,heading,speed:0,steer:0,lean:0,brake:0,travel:0})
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

export function ride(b:Bike,input:ReturnType<typeof dialInput>,dt:number,grade:number,blocked:(p:Location)=>boolean){
 b.steer=ease(b.steer,input.steer,10,dt)
 b.brake=ease(b.brake,input.brake,14,dt)
 const motor=input.brake?0:input.power*3.9*(1-(b.speed/10)**2)
 b.speed=Math.min(10,Math.max(0,b.speed+dt*(motor-.56-.07*b.speed-input.brake*7.6-grade*5*clamp(b.speed))))
 // Limit yaw at speed, but allow a tight pivot to get clear of obstacles.
 const yaw=b.steer*108/(1+.078*b.speed)
 b.heading=(b.heading+yaw*dt+360)%360
 b.lean=ease(b.lean,yaw*.00023*b.speed,6,dt)
 if(!b.speed)return
 const d=b.speed*dt,next=move(b.position,b.heading,d)
 if(blocked(next)){b.speed=0;return}
 b.travel+=d;b.position=next
}
