import test from 'node:test'
import assert from 'node:assert/strict'
import {START,move} from '../src/geo.ts'
import {localTip} from '../src/conversation.ts'
import {crowdDensity} from '../src/footfall.ts'
import {TrafficSimulation} from '../src/traffic-sim.ts'
import {starterPlaces} from '../src/wiki.ts'

const now=new Date('2026-12-21T21:30:00Z') // Tuesday 08:30 in Melbourne
test('Melbourne estimates reflect morning commuters, weekends, retail and night',()=>{
 const station={lng:144.9525,lat:-37.8185}
 const at=(p:typeof START,d:Date)=>crowdDensity({readings:[],source:'unavailable'},p,d)
 assert(at(station,now)>at(station,new Date('2026-12-18T21:30Z')))
 assert(at(station,now)>at(station,new Date('2026-12-21T16:30Z')))
 const lunch=new Date('2026-12-22T02:00Z')
 assert(at({lng:144.964,lat:-37.8135},lunch)>at(START,lunch))
})
test('busy and quiet counters blend without multiplying measured peaks',()=>{
 const readings=[80,2300].map((count,id)=>({count,id,name:'counter',location:move(START,90,id*60),latest:+now}))
 const level=crowdDensity({readings,source:'live'},START,now)
 assert(level>20&&level<90)
 readings[1].latest-=46*60000
 assert(crowdDensity({readings,source:'live'},START,now)<20)
})
test('conversation rotates local information and excludes expired, distant and stale listings',()=>{
 const e={title:'Garden walk',venue:'Flagstaff Gardens',address:'',start:'2026-12-22',end:'2026-12-22',location:START,url:'https://whatson.melbourne.vic.gov.au/things-to-do/garden-walk'}
 const listing={retrieved:now.toISOString(),events:[e]}
 assert.match(localTip(START,listing,starterPlaces(START),0,now).line,/Garden walk/)
 assert.match(localTip(START,listing,starterPlaces(START),1,now).line,/Flagstaff Gardens/)
 for(const snapshot of [undefined,{...listing,retrieved:'2026-11-20'}, {...listing,events:[{...e,location:move(START,0,700)}]},{...listing,events:[{...e,start:'2026-12-20',end:'2026-12-21'}]}]){
  assert.equal(localTip(START,snapshot,undefined,0,now).line,'Good day mate!')
 }
})
test('talk requires proximity, a clear path and the same elevation',()=>{
 let blocked=false
 const sim=new TrafficSimulation()
 sim.receive([{kind:'path',a:START,b:move(START,0,100),key:'garden',heading:0,width:2,length:100}],START,()=>blocked)
 const actor=sim.actors[0]
 assert(actor)
 assert.equal(sim.pedestrianNear(START),undefined)
 blocked=true
 assert.equal(sim.pedestrianNear(actor.position),undefined)
 blocked=false
 sim.playerHeight=5
 assert.equal(sim.pedestrianNear(actor.position),undefined)
 sim.playerHeight=0
 assert.equal(sim.pedestrianNear(actor.position,true),actor.id)
 assert(actor.dwell>0)
})
