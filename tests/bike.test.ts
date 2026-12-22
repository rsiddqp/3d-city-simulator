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
