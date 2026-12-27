import {move,type Location} from './geo.ts'

// Probe both sides of the intended path. Small deflections come first so
// grazing a wall doesn't throw the player across a lane. Never skip a blocker.
export function glide(origin:Location,heading:number,travel:number,preferred:number,free:(p:Location,offset:number)=>boolean){
 const side=preferred<0?-1:1
 for(const angle of [12,28,48,70,90,106]){
  for(const sign of [side,-side]){
   const offset=angle*sign
   const point=move(origin,heading+offset,travel*Math.max(.42,Math.cos(angle*Math.PI/180)))
   if(free(point,offset))return {point,offset}
  }
 }
}
