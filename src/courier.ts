import {distance,type Location} from './geo.ts'
import type {Landmark} from './wiki.ts'

// Choose short legs near the player, with no repeat destinations.
export function deliveryRoute(origin:Location,places:Landmark[]){
 const route:Landmark[]=[]
 let from=origin
 while(route.length<3){
  let best:Landmark|undefined,score=Infinity
  for(const place of places){
   const d=distance(from,place.location)
   if(d<120||d>700||Math.abs(d-250)>=score)continue
   if(route.some(s=>s.id===place.id||distance(s.location,place.location)<100))continue
   best=place;score=Math.abs(d-250)
  }
  if(!best)break
  route.push(best);from=best.location
 }
 return route
}
export function canDeliver(metres:number,speed:number){
 return metres<=35&&Math.abs(speed)<1
}
