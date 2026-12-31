import {distance,type Location} from './geo.ts'
import type {StreetSegment} from './traffic.ts'

// Collins slab sits 2.1 m south of the tracks to clear the northern podiums.
// Bourke Street follows the mapped pedestrian link.
// OpenFreeMap z14, © OpenStreetMap contributors, 2026-12-20.
function axis(a:Location,b:Location){
 const length=distance(a,b),scale=111195*Math.cos((a.lat+b.lat)*Math.PI/360)
 const dx=(b.lng-a.lng)*scale,dy=(b.lat-a.lat)*111195
 const heading=Math.atan2(dx,dy)*180/Math.PI
 function project(p:Location){
  const x=(p.lng-a.lng)*scale,y=(p.lat-a.lat)*111195
  return {along:(x*dx+y*dy)/length,side:(x*dy-y*dx)/length}
 }
 return {a,b,length,heading,project}
}
export const trackOffset=-2.1
const collins=axis({lng:144.949598,lat:-37.820399},{lng:144.953007,lat:-37.819409})
const bourke=axis({lng:144.950679,lat:-37.817815},{lng:144.952782,lat:-37.817217})
const crossings={collins,bourke}
export type Crossing=keyof typeof crossings

// Preserve the original directed ways for traffic and navigation. Project
// all stops, short crossings and branches onto the same longitudinal ramp.
export function alignWesternCrossings(spans:StreetSegment[]){
 for(const s of spans){
  if(!s.bridge||s.walker)continue
  const id=s.layer===2?'collins':s.layer===1&&s.kind==='path'?'bourke':undefined
  if(!id)continue
  const route=crossings[id],a=route.project(s.a),b=route.project(s.b)
  const half=id==='collins'?17:3
  if([a,b].some(p=>Math.abs(p.side)>half||p.along< -3||p.along>route.length+3))continue
  const x=a.along,y=b.along
  s.profile={crossing:id,shared:true,start:x<y?x:route.length-x,end:x<y?route.length-y:y,
   scale:Math.abs(y-x)/s.length,crest:route.length/2,limit:id==='collins'?11.2:5.6}
 }
}

// One slab and one pair of edge rails. Internal OSM way boundaries are
// neither fall edges nor obstacles, including at the tram platforms.
export function physicalWays(ways:StreetSegment[],includeSurveyed=false){
 const built=new Set<Crossing>(),out:StreetSegment[]=[]
 for(const s of ways){
  const id=s.profile?.crossing
  if(id)built.add(id)
  else out.push(s)
 }
 // These complete axes are bundled, even when the map has loaded only one bank.
 if(includeSurveyed){built.add('collins');built.add('bourke')}
 for(const id of built){
  const {a,b,length,heading}=crossings[id]
  const road=id==='collins'
  out.push({key:'deck/'+id,a,b,length,heading,bridge:true,kind:road?'road':'path',
   width:road?21:8,layer:road?2:1,profile:{crossing:id,start:0,end:0,crest:length/2,limit:road?11.2:5.6}})
 }
 return out
}

// Cut the north edge of the Southern Cross podium back from the concourse.
// Both the renderer and the collision index consume this closed ring.
export function stationEdge(ring:number[][]){
 const points:number[][]=[]
 const gap=([lng,lat]:number[])=>bourke.project({lng,lat}).side-5
 for(let i=1;i<ring.length;i++){
  const a=ring[i-1],b=ring[i],u=gap(a),v=gap(b)
  if(u>=0)points.push(a)
  if((u>=0)!==(v>=0)){
   const t=u/(u-v)
   points.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])
  }
 }
 return points.length>=3?[...points,points[0]]:ring
}

// The two western access ramps and the main concourse meet on a flat landing.
export function stationLanding(p:Location){
 return Math.abs(p.lng-bourke.a.lng)<.000003&&Math.abs(p.lat-bourke.a.lat)<.000003
}
