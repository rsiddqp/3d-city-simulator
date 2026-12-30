import test from 'node:test'
import assert from 'node:assert/strict'
import {START,move,BOUNDS,type Location} from '../src/geo.ts'
import {edges} from '../src/boundary.ts'
import {clearChassis,kerbResponse,type VehicleState} from '../src/driving.ts'
import {thumbTravel,stickInput} from '../src/touch.ts'
import {TrafficSimulation} from '../src/traffic-sim.ts'
import {align} from '../src/transit.ts'
import type {StreetSegment} from '../src/traffic.ts'

test('fence meets the playable corners and spans each side',()=>{
 for(const lng of [BOUNDS.minLng,BOUNDS.maxLng])for(const lat of [BOUNDS.minLat,BOUNDS.maxLat]){
  const sides=edges({lng,lat})
  assert.equal(sides.filter(s=>s.at===0).length,2)
  assert(sides.every(s=>s.start<=0&&s.end>=0&&s.end>s.start))
 }
})
test('a kerb is one brief impulse, a solid wall still blocks the chassis',()=>{
 const car:VehicleState={position:START,heading:0,speed:15,steering:0,onRoad:true}
 assert(clearChassis(START,0,()=>false))
 assert(!clearChassis(START,0,q=>q.lat>START.lat))
 kerbResponse(car,false,.01)
 assert(car.speed>14&&car.speed<15&&car.kerb)
 const first=car.kerb
 kerbResponse(car,true,.01)
 assert(car.kerb<first&&car.speed>14)
})
test('the same thumb movement turns and advances walkers and skaters',()=>{
 for(const skate of [false,true]){
  const right=thumbTravel(stickInput(.7,-.7),skate)
  assert(right.turn>0&&right.forward>0)
  assert(thumbTravel(stickInput(-1,0),skate).turn<0)
  assert(thumbTravel(stickInput(0,-1),skate).fast)
  assert.equal(thumbTravel(stickInput(0,1),skate).brake,skate)
 }
})
function segment(a:Location,key:string,kind:StreetSegment['kind']='road'):StreetSegment{
 return {a,b:move(a,0,90),length:90,heading:0,width:kind==='road'?12:2,key,kind,oneway:false}
}
const roads=[segment(START,'a'),segment(move(START,0,90),'b')]
test('NPC cars follow narrow measured asphalt and refuse pavement-only routes',()=>{
 const road=(p:Location)=>Math.abs(p.lng-START.lng)*87837<1.9
 const sim=new TrafficSimulation()
 sim.receive(roads,START,()=>false,{covers:()=>true,road,sidewalk:p=>!road(p)})
 assert(sim.actors.some(a=>a.kind==='car'))
 for(let i=0;i<200;i++){
  sim.step(START,.05)
  for(const a of sim.actors)if(a.kind==='car')assert(road(a.position))
 }
 const closed=new TrafficSimulation()
 closed.receive(roads,START,()=>false,{covers:()=>true,road:()=>false,sidewalk:()=>true})
 assert(!closed.actors.some(a=>a.kind==='car'))
})
test('tram poses use the correct rail of a pair and ignore ordinary roads',()=>{
 const left=segment(move(START,270,1.75),'left','rail')
 const right=segment(move(START,90,1.75),'right','rail')
 const p={...move(START,0,35),heading:0}
 const rails=[...roads,left,right]
 assert.equal(align(p,roads,false).mapped,false)
 assert(Math.abs(align(p,rails,false).lng-left.a.lng)<1e-7)
 assert(Math.abs(align({...p,heading:180},rails,false).lng-right.a.lng)<1e-7)
})
