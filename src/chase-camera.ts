export type ChaseState={heading:number;distance:number;height:number;lookAhead:number}
export const angleDelta=(target:number,current:number)=>(target-current+540)%360-180
/** Frame-rate-independent spring-like response, using exponential damping. */
export const damp=(value:number,target:number,rate:number,dt:number)=>target+(value-target)*Math.exp(-rate*Math.max(0,dt))
export function chaseState(heading:number,wide:boolean,speed:number,driving=true):ChaseState{
 if(!driving)return {heading,distance:wide?6.6:4.2,height:wide?3.8:2.65,lookAhead:wide?3.6:2.4}
 const s=Math.min(1,Math.abs(speed)/15.3)
 return {heading,distance:wide?13+s*2:7.8+s*1.65,height:wide?6.4+s*.5:3.65+s*.45,lookAhead:wide?6.5:4.3+s*1.7}
}
export function smoothChase(current:ChaseState,target:ChaseState,dt:number):ChaseState{
 return {heading:(current.heading+angleDelta(target.heading,current.heading)*(1-Math.exp(-6*dt))+360)%360,distance:damp(current.distance,target.distance,4,dt),height:damp(current.height,target.height,4,dt),lookAhead:damp(current.lookAhead,target.lookAhead,4,dt)}
}
