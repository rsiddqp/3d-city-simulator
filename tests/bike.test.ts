import test from 'node:test'
import assert from 'node:assert/strict'
import {dialInput,mountBike,ride} from '../src/bike.ts'
import {START,distance} from '../src/geo.ts'

test('one thumb holds power through turns, then progressively brakes',()=>{
 assert.equal(dialInput(0,0).power,1)
 assert.equal(dialInput(.04,0).steer,0)
 assert.equal(dialInput(-.8,-.5).power,1)
 assert.ok(dialInput(-.8,-.5).steer<0)
 const light=dialInput(.7,.4),hard=dialInput(.7,1)
 assert.ok(light.brake>0&&light.brake<hard.brake)
 assert.equal(hard.power,0);assert.equal(hard.brake,1)
 assert.ok(hard.steer>0)
})
test('release coasts and braking stops without reversing',()=>{
 const bike=mountBike(START,358)
 const tick=(input:ReturnType<typeof dialInput>,n:number)=>{
  for(let i=0;i<n;i++)ride(bike,input,1/60,0,()=>false)
 }
 tick(dialInput(0,0),180)
 assert.ok(bike.speed>6&&distance(START,bike.position)>10)
 const v=bike.speed
 tick({power:0,steer:0,brake:0},30)
 assert.ok(bike.speed<v&&bike.speed>v-1)
 tick(dialInput(.8,0),30)
 assert.ok(bike.heading>0&&bike.heading<40&&bike.lean>0)
 tick(dialInput(0,1),120)
 assert.equal(bike.speed,0)
 const stop=bike.position
 tick(dialInput(0,1),60)
 assert.deepEqual(stop,bike.position)
})
test('grade affects speed and obstacles stop travel',()=>{
 const run=(grade:number,limit=100)=>{
  const b=mountBike(START,0)
  for(let i=0;i<120;i++)ride(b,dialInput(0,0),1/60,grade,p=>distance(START,p)>=limit)
  return b
 }
 assert.ok(run(.1).speed<run(-.1).speed)
 const stopped=run(0,3)
 assert.ok(stopped.travel<3&&stopped.travel>2.8)
})

test('cornering lean scales with speed, settles upright and is stable across frame rates',()=>{
 function turn(speed:number,hz:number){
  const bike=mountBike(START,0)
  bike.speed=speed
  for(let i=0;i<hz;i++)ride(bike,{steer:.65,power:0,brake:0},1/hz,0,()=>false)
  return bike
 }
 const fast=turn(8,60),slow=turn(3,60),mobile=turn(8,30)
 assert.ok(fast.lean>slow.lean&&fast.lean<.6)
 assert.ok(Math.abs(fast.heading-mobile.heading)<.02)
 assert.ok(distance(fast.position,mobile.position)<.01)
 for(let i=0;i<60;i++)ride(fast,{steer:0,power:0,brake:0},1/60,0,()=>false)
 assert.ok(Math.abs(fast.lean)<.002)
})
test('wet brakes need more distance and rough ground slows coasting',()=>{
 function run(rain:number,roughness:number,brake:number){
  const bike=mountBike(START,0)
  bike.speed=8
  for(let i=0;i<150;i++)ride(bike,{steer:0,power:0,brake},1/60,0,()=>false,rain,roughness)
  return bike
 }
 const wet=run(1,0,1),dry=run(0,0,1)
 assert.equal(wet.speed,0)
 assert.ok(wet.travel>dry.travel)
 assert.ok(run(0,1,0).speed<run(0,0,0).speed)
})
