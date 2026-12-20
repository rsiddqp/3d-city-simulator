import {test} from 'node:test'
import assert from 'node:assert/strict'
import {angleDelta,damp,chaseState,smoothChase} from '../src/chase-camera.ts'
test('chase camera interpolates over the 360 degree boundary without snapping',()=>{
 assert.equal(angleDelta(2,358),4)
 const a=chaseState(358,false,0),b=chaseState(2,true,12)
 const next=smoothChase(a,b,.1)
 assert.ok(next.heading>358||next.heading<2)
 assert.ok(next.distance>a.distance&&next.distance<b.distance)
 assert.ok(next.height>a.height&&next.height<b.height)
})
test('exponential damping is independent of frame subdivision',()=>{
 const once=damp(0,10,4,.1),twice=damp(damp(0,10,4,.05),10,4,.05)
 assert.ok(Math.abs(once-twice)<1e-9)
})
