import test from 'node:test'
import assert from 'node:assert/strict'
import {START,move} from '../src/geo.ts'
import {deckHeight,ground,overhead,sampleSurface} from '../src/elevation.ts'
import {streetSegments} from '../src/traffic.ts'
import {canDriveAt,stepDrive} from '../src/driving.ts'
import {TrafficSimulation} from '../src/traffic-sim.ts'
import type {MapGeoJSONFeature} from 'maplibre-gl'
function span(points:number[],layer=1,cls='primary'){
 const coordinates=points.map(d=>{const p=move(START,0,d);return [p.lng,p.lat]})
 return streetSegments([{properties:{brunnel:'bridge',layer,class:cls},geometry:{type:'LineString',coordinates}} as MapGeoJSONFeature],START,700)
}
test('split bridge approaches join without dipping at internal map vertices',()=>{
 const split=span([-110,-48,0,21,110]),single=span([-110,110])
 for(let i=-110;i<=110;i++){
  const p=move(START,0,i)
  const a=sampleSurface(split,p,0,true,0,true)!,b=sampleSurface(single,p,0,true,0,true)!
  assert(Math.abs(a.height-b.height)<.01,JSON.stringify({i,a,b}))
  assert(Math.abs(a.grade)<.11)
 }
 assert.equal(overhead(split,START,0),5.6)
 assert.equal(overhead(split,START,5.6),Infinity)
})
test('ground path stays beneath the road and lateral deck exits are blocked',()=>{
 const roads=span([-100,100])
 assert.equal(sampleSurface(roads,START,0,false,90),ground)
 assert.equal(sampleSurface(roads,START,5.6,false,0)?.height,5.6)
 assert.equal(sampleSurface(roads,move(START,90,12),5.6,true,0),undefined)
 assert.equal(sampleSurface(span([-100,100],1,'path'),START,0,true,0,true),ground)
})
test('layer ordering distinguishes stacked decks',()=>{
 const roads=[...span([-190,190]),...span([-190,190],2)]
 assert.equal(sampleSurface(roads,START,11.2,true,0)?.height,11.2)
 assert.equal(overhead(roads,START,5.6),11.2)
})
test('drive a Queens Bridge length crossing in both directions, including car corners',()=>{
 for(const heading of [0,180]){
  const roads=span([-48,48])
  const approaches=span([-80,80]).map(s=>({...s,bridge:false,profile:undefined}))
  let car={position:move(START,heading,-57),heading,speed:12,steering:0},height=0,peak=0
  for(let i=0;i<320;i++){
   const result=stepDrive(car,{throttle:1,steering:0,brake:false},.025,(p,h)=>{
    const f=sampleSurface(roads,p,height,true,h)
    return !!f&&canDriveAt(p,h,[...roads,...approaches],q=>f.height>.35&&!sampleSurface(roads,q,f.height,true,h,false,.6,.35))
   })
   assert(!result.hit,JSON.stringify({i,heading,height,result}))
   car=result
   const next=sampleSurface(roads,car.position,height,true,heading)!.height
   assert(Math.abs(next-height)<.05)
   height=next;peak=Math.max(peak,height)
  }
  assert(peak>3&&peak<4)
  assert.equal(height,0)
 }
})
test('traffic on a separate level does not register a collision',()=>{
 const roads=span([-100,0,100]),sim=new TrafficSimulation()
 sim.receive(roads,START,()=>false)
 const actor=sim.actors.find(a=>a.kind==='car')!
 assert(actor)
 sim.actors=[actor];actor.position=START
 const hit=()=>sim.impact(move(START,180,3),move(START,180,1),0,10)
 assert.equal(hit(),undefined)
 sim.playerHeight=5.6
 assert.equal(hit()?.kind,'car')
})
