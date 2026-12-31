import {test} from 'node:test'
import assert from 'node:assert/strict'
import {MotionClock} from '../src/motion.ts'
import {clip,batch} from '../src/tile.ts'

for(const hz of [30,60,120])test('60 Hz simulation and continuous presentation at '+hz+' Hz',()=>{
 const clock=new MotionClock(),p={lng:0,lat:0}
 let last=0
 for(let i=0;i<hz*5;i++){
  const n=clock.begin('car',1/hz,p,0)
  for(let j=0;j<n;j++){clock.save(p,0);p.lng++}
  const x=clock.sample(p,0).lng
  if(i>1)assert(Math.abs(x-last-60/hz)<1e-8)
  last=x
 }
 assert.equal(p.lng,300)
 assert.equal(clock.begin('car',5,p,0),0)
 assert.equal(clock.sample(p,0).lng,300)
 clock.save(p,359);clock.begin('car',1/120,p,1)
 assert.equal(clock.sample(p,1).heading,360)
})
test('neighbouring tiles share boundary vertices and UVs',()=>{
 function edge(offset:number){
  const b=batch()
  b.positions=[80-offset,0,0,112-offset,0,0,80-offset,0,32]
  b.colors=Array(9).fill(1);b.uv=[0,0,1,0,0,1]
  const out=clip(b),points=new Set<string>()
  for(let i=0;i<out.positions.length;i+=3){
   assert(Math.abs(out.positions[i])<=96)
   if(out.positions[i]+offset===96)points.add([out.positions[i+2],...out.uv.slice(i/3*2,i/3*2+2)].join())
  }
  return points
 }
 assert.deepEqual(edge(0),new Set(['0,0.5,0','16,0.5,0.5']))
 assert.deepEqual(edge(0),edge(192))
})

import {mountBike,ride} from '../src/bike.ts'
import {driveStep,stepDrive,type VehicleState} from '../src/driving.ts'
test('car and bike integrate the same turns at 30, 60 and 120 Hz',()=>{
 function run(hz:number){
  const clock=new MotionClock(),origin={lng:144.955,lat:-37.813}
  const bike=mountBike(origin,350)
  let car:VehicleState={position:origin,heading:350,speed:32,boost:1,steering:0}
  for(let i=0;i<hz*4;i++){
   const ticks=clock.begin('car',1/hz,car.position,car.heading)
   for(let j=0;j<ticks;j++){
    ride(bike,{power:1,steer:.2,brake:0},1/60,0,()=>false)
    let left=1/60
    while(left>0){
     const dt=driveStep(left,car.speed)
     left-=dt
     car=stepDrive(car,{throttle:1,steering:.2,brake:false},dt,()=>true)
    }
   }
  }
  return {car,bike}
 }
 const reference=run(60)
 assert(reference.bike.travel>10)
 assert.notEqual(reference.car.position.lng,144.955)
 assert.deepEqual(run(30),reference)
 assert.deepEqual(run(120),reference)
})
