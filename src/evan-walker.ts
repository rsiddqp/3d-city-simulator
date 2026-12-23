import type {Location} from './geo.ts'

// Bank connections from OpenFreeMap z14 (© OpenStreetMap contributors).
// The intermediate points in the walking graph describe turns around the
// lookout and island access, not the outer edges of independent decks.
export const north=[144.96516823768616,-37.81922173272701]
export const south=[144.96507704257965,-37.8201582404804]
export function walkerPart(line:number[][]){
 return line.length>1&&line.every(([x,y])=>x>144.96496&&x<144.96529&&y> -37.82018&&y< -37.81919)
}

// Linear interpolation between the same cross sections used by the mesh.
// The lookout widths are estimates. The through lane stays seven metres wide.
export const sections=70
function extent(i:number){
 const bay=(f:number)=>Math.max(0,1-Math.abs(i/sections-f)/.105)
 return 3.5+2.5*(bay(.21)+bay(.67))
}
export function halfWidth(t:number){
 const x=Math.max(0,Math.min(1,t))*sections,i=Math.floor(x)
 return extent(i)+(extent(i+1)-extent(i))*(x-i)
}
export function walkerDistance(p:Location){
 const dx=(south[0]-north[0])*87800,dz=(south[1]-north[1])*111195
 const x=(p.lng-north[0])*87800,z=(p.lat-north[1])*111195
 const t=Math.min(1,Math.max(0,(x*dx+z*dz)/(dx*dx+dz*dz)))
 return {t,d:Math.hypot(x-t*dx,z-t*dz)}
}

// The lookout is now part of the raised deck. Its old water cutout
// would otherwise expose an isolated triangle of the base plane.
export function lookoutCutout(ring:number[][]){
 return ring.length>=3&&ring.every(([lng,lat])=>
  lng>144.96504&&lng<144.96537&&lat> -37.81947&&lat< -37.81937)
}
