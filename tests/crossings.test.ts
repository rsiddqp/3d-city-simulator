import test from 'node:test'
import assert from 'node:assert/strict'
import {streetSegments} from '../src/traffic.ts'
import {canDriveAt,laneIndex,onDeck} from '../src/driving.ts'
import {distance,inBounds,move,START} from '../src/geo.ts'
import {parks,stepSkate,obstacleHeight,type SkateState} from '../src/skating.ts'
import {steeringAxis} from '../src/touch.ts'
import type {MapGeoJSONFeature} from 'maplibre-gl'

function crossing(cls:string,brunnel='bridge'){
 const a=move(START,180,35),b=move(START,0,35)
 return streetSegments([{properties:{class:cls,brunnel},geometry:{type:'LineString',coordinates:[[a.lng,a.lat],[b.lng,b.lat]]}} as MapGeoJSONFeature],START)
}
test('bridge centre and vehicle corners clear the river, but not beyond the deck',()=>{
 const roads=crossing('primary')
 assert.equal(roads.length,1)
 for(let d=-30;d<30;d++){
  const p=move(START,0,d)
  assert(canDriveAt(p,0,roads,q=>!onDeck(q,roads,true)))
 }
 assert(!onDeck(move(START,90,8),roads,true))
 assert(!crossing('primary','tunnel').length)
})
test('footbridges support skating and walking only',()=>{
 const paths=crossing('path')
 assert(onDeck(START,paths))
 assert(!onDeck(START,paths,true))
 assert(!canDriveAt(START,0,paths,()=>false))
})
test('lane exclusion includes tram tracks, road edges and junction approaches',()=>{
 const road=crossing('primary')
 const occupied=laneIndex([...road,{...road[0],kind:'rail',width:2,a:move(START,90,15),b:move(START,90,40)}])
 for(const m of [0,6.8,18,40])assert(occupied(move(START,90,m)))
 assert(!occupied(move(START,90,9)))
})
test('touch steering centres in dead zone, scales smoothly and clamps',()=>{
 assert.equal(steeringAxis(.04),0)
 assert(steeringAxis(.5)>0&&steeringAxis(.5)<.5)
 assert.equal(steeringAxis(-.5),-steeringAxis(.5))
 assert.equal(steeringAxis(2),1)
})
test('push from rest, jump without double jumping and land',()=>{
 let state:SkateState={position:START,heading:0,speed:0}
 for(let i=0;i<80;i++)state=stepSkate(state,undefined,false,true,.025,()=>false)
 assert.equal(state.speed,15)
 let peak=0
 for(let i=0;i<40;i++){
  state=stepSkate(state,0,false,true,.025,()=>false,i===0||i===12)
  peak=Math.max(peak,state.height!)
 }
 assert(peak>1&&peak<1.25)
 assert.equal(state.height,0)
})
test('both parks have a low rail that can be cleared, buildings still block jumps',()=>{
 for(const {location:p} of parks){
  assert(inBounds(p)&&obstacleHeight(p)>.3)
  const start={position:move(p,270,2),heading:90,speed:4.8}
  let roll:SkateState=start,jump:SkateState=start
  for(let i=0;i<40;i++){
   roll=stepSkate(roll,90,false,false,.025,()=>false)
   assert.equal(obstacleHeight(roll.position),0)
   jump=stepSkate(jump,90,false,false,.025,()=>false,i===0)
  }
  assert(roll.speed>0&&distance(start.position,roll.position)>1.5)
  assert(distance(start.position,jump.position)>4)
  assert.equal(stepSkate(start,90,false,true,.025,()=>true,true).speed,0)
 }
})
