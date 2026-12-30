import {BOUNDS,type Location} from './geo.ts'

// Distances in the same moving local frame as the city. No duplicated
// geographic constants when the playable rectangle expands.
export function edges(p:Location){
 const scale=111195*Math.cos(p.lat*Math.PI/180)
 const west=(BOUNDS.minLng-p.lng)*scale,east=(BOUNDS.maxLng-p.lng)*scale
 const north=(p.lat-BOUNDS.maxLat)*111195,south=(p.lat-BOUNDS.minLat)*111195
 return [
  {vertical:false,at:north,start:west,end:east},
  {vertical:false,at:south,start:west,end:east},
  {vertical:true,at:west,start:north,end:south},
  {vertical:true,at:east,start:north,end:south}
 ]
}
