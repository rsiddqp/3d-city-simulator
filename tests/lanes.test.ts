import {test} from 'node:test'
import assert from 'node:assert/strict'
import {START,move} from '../src/geo.ts'
import {streetSegments} from '../src/traffic.ts'
import {canDriveAt,laneIndex,onDeck} from '../src/driving.ts'
import {deckHeight,railConflict,sampleSurface} from '../src/elevation.ts'
import type {MapGeoJSONFeature} from 'maplibre-gl'

function way(bearing:number,length:number,properties:Record<string,unknown>){
 const coordinates=[-length/2,length/2].map(x=>{const p=move(START,bearing,x);return [p.lng,p.lat]})
 return {properties,geometry:{type:'LineString',coordinates}} as MapGeoJSONFeature
}
const road=way(90,100,{class:'primary'})
const bridge=(length:number)=>way(0,length,{class:'path',subclass:'footway',brunnel:'bridge'})
test('a low footway leaves the crossing flush and both traffic lanes open',()=>{
 const network=streetSegments([road,bridge(40)],START)
 const span=network.find(s=>s.bridge)!
 const occupied=laneIndex(network)
 for(let offset=-6;offset<=6;offset++){
  assert.equal(deckHeight(span,20+offset),0)
  const p=move(START,0,offset)
  assert(railConflict(span,p,move(p,0,1),0,0,occupied))
 }
 for(let d=-20;d<=20;d++)assert(canDriveAt(move(START,90,d),90,network,()=>false))
 assert(!canDriveAt(move(START,0,9),90,network,()=>false))
})
test('keep the parapet above a genuine underpass and widen the usable deck',()=>{
 const network=streetSegments([road,bridge(190)],START)
 const span=network.find(s=>s.bridge)!
 const height=deckHeight(span,95)
 assert.equal(height,5.6)
 assert(!railConflict(span,START,move(START,0,2),height,height,laneIndex(network)))
 for(const side of [-2,2]){
  const p=move(START,90,side)
  assert(onDeck(p,network))
  assert.equal(sampleSurface(network,p,height,false,0)?.deck,span)
  assert(!onDeck(p,network,true))
 }
 assert(!onDeck(move(START,90,2.8),network))
})
test('cycle tags distinguish pedestrian-only, shared and separated paths and exclude props',()=>{
 for(const [subclass,bicycle,foot,expected] of [
  ['cycleway','designated','designated','shared'],['footway','yes','yes','shared'],
  ['cycleway','yes','no','dedicated'],['footway','no','yes',undefined],['steps','yes','yes',undefined]
 ]){
  const paths=streetSegments([way(0,60,{class:'path',subclass,bicycle,foot})],START)
  assert.equal(paths[0].cycle,expected)
  assert.equal(laneIndex(paths,true)(START),!!expected)
  assert(!canDriveAt(START,0,paths,()=>false))
 }
})

import {Guardrails} from '../src/guardrails.ts'
test('rendered rails block a rider on the deck but leave the underpass open',()=>{
 const guards=new Guardrails()
 guards.add(START,move(START,0,3),5,5.3)
 const middle=move(START,0,1.5)
 assert(guards.blocks(move(middle,90,.2),5.15))
 assert(!guards.blocks(middle,0))
 assert(!guards.blocks(move(middle,90,.6),5.15))
 assert(!guards.blocks(move(START,0,4),5.3))
})
