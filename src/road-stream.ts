import type {StreetSegment} from './streets.ts'
import {distance,type Location} from './geo.ts'
import {physicalWays} from './western-crossings.ts'
import {half} from './tile.ts'

// A map viewport can omit the other end of a crossing, especially in portrait.
// Retain known geometry around the player until it is beyond tile eviction.
export function refreshRoads(previous:StreetSegment[],incoming:StreetSegment[],p:Location){
 const old=new Map(previous.map(s=>[s.key,s]))
 const merged=new Map(incoming.map(s=>[s.key,s]))
 for(const s of previous){
  if(merged.has(s.key))continue
  const mid={lng:(s.a.lng+s.b.lng)/2,lat:(s.a.lat+s.b.lat)/2}
  if(distance(p,mid)<950+s.length/2)merged.set(s.key,s)
 }
 const dirty=new Set<string>()
 const size=half*2
 function touch(s:StreetSegment){
  const x=(s.a.lng-145)*88000,z=-(s.a.lat+38)*111195
  const u=(s.b.lng-145)*88000,v=-(s.b.lat+38)*111195
  const pad=half+s.width/2+5
  for(let i=Math.ceil((Math.min(x,u)-pad)/size);i<=Math.floor((Math.max(x,u)+pad)/size);i++)
   for(let j=Math.ceil((Math.min(z,v)-pad)/size);j<=Math.floor((Math.max(z,v)+pad)/size);j++)
    dirty.add(i+','+j)
 }
 for(const s of incoming){
  const prior=old.get(s.key)
  if(!prior||s.width!==prior.width||s.cycle!==prior.cycle||
     s.a.lng!==prior.a.lng||s.a.lat!==prior.a.lat||s.b.lng!==prior.b.lng||s.b.lat!==prior.b.lat||
     JSON.stringify(s.profile)!==JSON.stringify(prior.profile)){
   if(prior)touch(prior)
   touch(s)
  }
 }
 const segments=[...merged.values()]
 return {segments,dirty,decks:physicalWays(segments.filter(s=>s.bridge),true)}
}
