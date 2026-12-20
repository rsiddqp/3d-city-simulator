import {test} from 'node:test'
import assert from 'node:assert/strict'
import {START,move,distance} from '../src/geo.ts'
import {parkNear,isRoad,canFitCar,stepDrive,exitPosition,MAX_FORWARD,MAX_REVERSE} from '../src/driving.ts'
import {continueRoute,type StreetSegment,type ActorRoute} from '../src/traffic.ts'
const a=move(START,270,100),b=move(START,90,100)
const roads:StreetSegment[]=[{a,b,length:200,heading:90,kind:'road',width:13,key:'flinders'}]
test('car parks on road and footprint cannot enter a building or leave road',()=>{
 const car=parkNear(START,roads,()=>false)
 assert.ok(car);assert.ok(distance(car.position,START)<12);assert.ok(canFitCar(car.position,car.heading,roads,()=>false))
 assert.equal(canFitCar(move(START,0,9),90,roads,()=>false),false)
 assert.equal(canFitCar(car.position,car.heading,roads,()=>true),false)
 assert.equal(isRoad(move(START,0,9),roads),false)
 assert.ok(exitPosition(car,()=>false,roads))
 assert.equal(exitPosition(car,()=>true,roads),undefined)
})
test('acceleration, reverse, steering, braking and blocked movement',()=>{
 let car={position:START,heading:90,speed:0,steering:0}
 for(let i=0;i<120;i++)car=stepDrive(car,{throttle:1,steering:0,brake:false},.05,()=>true)
 assert.equal(car.speed,MAX_FORWARD);assert.ok(distance(car.position,START)>40)
 car=stepDrive(car,{throttle:1,steering:1,brake:false},.05,()=>true)
 assert.ok(car.heading>90)
 const stopped=stepDrive(car,{throttle:1,steering:0,brake:false},.05,()=>false)
 assert.equal(stopped.speed,0);assert.equal(stopped.hit,true);assert.deepEqual(stopped.position,car.position)
 for(let i=0;i<40;i++)car=stepDrive(car,{throttle:0,steering:0,brake:true},.05,()=>true)
 assert.equal(car.speed,0)
 for(let i=0;i<50;i++)car=stepDrive(car,{throttle:-1,steering:0,brake:false},.05,()=>true)
 assert.equal(car.speed,-MAX_REVERSE)
})

test('NPC car continues onto a mapped connected road instead of flipping at every junction',()=>{
 const first=roads[0],second:StreetSegment={a:first.b,b:move(first.b,90,45),length:45,heading:90,kind:'road',width:13,key:'next'}
 const actor:ActorRoute={segment:first,kind:'car',along:196.99,direction:1,offset:-3,speed:6,phase:0,style:0}
 continueRoute(actor,.1,[first,second]);assert.equal(actor.segment.key,'next');assert.equal(actor.direction,1)
})
