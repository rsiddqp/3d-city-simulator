import test from 'node:test'
import assert from 'node:assert/strict'
import {flight,Flocks} from '../src/flocks.ts'
import {START,move} from '../src/geo.ts'

test('takeoff ripples through the flock and returns to the same feeding spot',()=>{
 const first=flight(.5,12,6,0,true),last=flight(.5,12,6,8,true)
 assert.ok(first.y>last.y+.5)
 assert.equal(last.spread,0)
 const start=flight(0,12,6,2,true),end=flight(11,12,6,2,true)
 assert.ok(Math.hypot(start.x-end.x,start.z-end.z)<.01)
 assert.equal(end.spread,0)
})
test('park flocks react to approach, fit the instance buffer and disappear at night',()=>{
 const flock=new Flocks()
 flock.update(START,START,1,0)
 const birdY=()=>flock.mesh.instanceMatrix.array[13]
 const resting=birdY()
 for(let i=0;i<90;i++)flock.update(START,move(START,265,10),1,1/60)
 assert.ok(birdY()>resting+3)
 assert.ok(flock.mesh.count>0&&flock.mesh.count<=flock.mesh.instanceMatrix.count)
 flock.update(START,START,0,0)
 assert.equal(flock.mesh.count,0)
})
