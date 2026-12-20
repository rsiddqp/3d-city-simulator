import test from 'node:test'
import assert from 'node:assert/strict'
import {TrafficSimulation} from '../src/traffic-sim.ts'
import {START,move,distance} from '../src/geo.ts'
import {bearing} from '../src/navigation.ts'
import type {StreetSegment} from '../src/traffic.ts'
const road=(a:typeof START,b:typeof START,key:string,kind:StreetSegment['kind']='road',oneway=false):StreetSegment=>({a,b,key,kind,width:kind==='road'?12:2,length:distance(a,b),heading:bearing(a,b),oneway})
const junction=move(START,0,90),north=move(junction,0,95),east=move(junction,90,90),west=move(junction,270,90)
const roads=[road(START,junction,'a'),road(junction,north,'b'),road(junction,east,'c'),road(junction,west,'d'),road(east,move(east,0,160),'e'),road(north,move(north,90,120),'f')]
test('traffic actors keep identities and positions across map updates and density changes',()=>{
 const sim=new TrafficSimulation();sim.receive(roads,START,()=>false);assert(sim.actors.length>5)
 const before=sim.actors.map(a=>({id:a.id,p:{...a.position}}))
 sim.setDensity('car',4);sim.receive([...roads].reverse(),move(START,0,12),()=>false)
 assert.deepEqual(sim.actors.map(a=>({id:a.id,p:a.position})),before)
})
test('actual runtime traverses junctions without jumps for cars, trams or pedestrians',()=>{
 const rail=[road(move(START,90,15),move(junction,90,15),'r1','rail'),road(move(junction,90,15),move(north,90,15),'r2','rail')]
 const sim=new TrafficSimulation();sim.receive([...roads,...rail],START,()=>false)
 const initial=new Map(sim.actors.map(a=>[a.id,{...a.position}]))
 assert(sim.actors.some(a=>a.kind==='tram'))
 let moving=0,crossed=false
 for(let i=0;i<1800;i++){
  const prior=new Map(sim.actors.map(a=>[a.id,{p:{...a.position},heading:a.heading}]))
  sim.step(START,.05)
  for(const a of sim.actors){const old=prior.get(a.id);if(!old)continue;assert(distance(old.p,a.position)<.75,'actor jumped '+a.id);if(a.leg.next)crossed=true}
 }
 for(const a of sim.actors){const old=initial.get(a.id);if(old&&distance(old,a.position)>10)moving++}
 assert(moving>3);assert(crossed)
})
test('collisions impart a bounded impulse and maintain actor identity',()=>{
 const sim=new TrafficSimulation();sim.receive(roads,START,()=>false)
 const a=sim.actors.find(x=>x.kind==='car')!;assert(a)
 const old={...a.position};const hit=sim.impact(move(old,a.heading,-4),move(old,a.heading,-1),a.heading,12)
 assert(hit);assert(a.impact>0);assert(a.impulse>0)
 sim.step(START,.05);assert(sim.actors.includes(a));assert(distance(old,a.position)<1.5)
})
test('one-way traffic uses forward direction and red-green phases alternate',()=>{
 const sim=new TrafficSimulation();sim.receive(roads.map(r=>({...r,oneway:true})),START,()=>false)
 assert(sim.actors.filter(a=>a.kind==='car').every(a=>a.leg.edge.dir===1))
 const initial=sim.signals(junction);assert(initial.length>0)
 let changed=false
 for(let i=0;i<1200;i++){sim.step(START,.05);const sig=sim.signals(junction)[0];if(sig&&sig.green!==initial[0].green)changed=true}
 assert(changed)
})
