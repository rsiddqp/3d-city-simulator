import {move,type Location} from './geo.ts'
export type SkateState={position:Location;heading:number;speed:number}
export function stepSkate(state:SkateState,desired:number|undefined,brake:boolean,boost:boolean,dt:number,blocked:(p:Location)=>boolean):SkateState{
 dt=Math.max(0,Math.min(.05,dt))
 const goal=brake?0:desired===undefined?0:boost?7.2:4.8
 const rate=brake?9:desired===undefined?1.8:3.8
 let speed=state.speed<goal?Math.min(goal,state.speed+rate*dt):Math.max(goal,state.speed-rate*dt)
 let heading=state.heading
 if(desired!==undefined){const delta=(desired-heading+540)%360-180;heading=(heading+Math.sign(delta)*Math.min(Math.abs(delta),240*dt)+360)%360}
 const position=move(state.position,heading,speed*dt)
 if(blocked(position))return {...state,heading,speed:0}
 return {position,heading,speed}
}
