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
test('cars do not repeatedly lap a tiny one-way circuit or reverse at a dead end',()=>{
 const a=START,b=move(a,90,45),c=move(b,0,45),d=move(a,0,45),out=move(c,90,105)
 const sim=new TrafficSimulation()
 sim.receive([road(a,b,'a','road',true),road(b,c,'b','road',true),road(c,d,'c','road',true),road(d,a,'d','road',true),road(c,out,'exit','road',true)],a,()=>false)
 const history=new Map<number,Set<string>>(),last=new Map<number,string>()
 for(let i=0;i<2600;i++){
  sim.step(a,.05)
  for(const car of sim.actors.filter(v=>v.kind==='car')){
   const key=car.leg.edge.segment.key;if(last.get(car.id)===key)continue
   const seen=history.get(car.id)||new Set<string>();assert(!seen.has(key),'car repeated an edge: '+key)
   seen.add(key);history.set(car.id,seen);last.set(car.id,key);assert.equal(car.leg.edge.dir,1)
  }
 }
 assert(history.size>0);assert([...history.values()].some(s=>s.size>2))
})
test('cancelling a streamed road refresh preserves the active graph',()=>{
 const sim=new TrafficSimulation()
 sim.receive(roads,START,()=>false)
 const original=sim.actors.slice()
 const job=sim.streamNetwork(Array(100).fill(roads[0]),move(START,0,900),()=>false)
 assert.equal(job.next().done,false)
 job.return()
 assert.deepEqual(sim.actors,original)
 sim.step(START,1/60)
 assert.ok(sim.actors.length)
})
