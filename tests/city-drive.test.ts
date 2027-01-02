import test from 'node:test'
import assert from 'node:assert/strict'
import {deliveryRoute,canDeliver} from '../src/courier.ts'
import {move,START} from '../src/geo.ts'
import {stepDrive} from '../src/driving.ts'
test('courier chooses distinct short legs and requires a stop',()=>{
 const venues=[1,1,3,2,10].map(i=>({id:String(i),location:move(START,90,i*250),title:'Shop',url:'',extract:''}))
 assert.deepEqual(deliveryRoute(START,venues).map(p=>p.id),['1','2','3'])
 assert.equal(deliveryRoute(START,[]).length,0)
 assert.ok(canDeliver(35,0))
 assert.ok(!canDeliver(36,0)&&!canDeliver(10,-5)&&!canDeliver(10,5))
})
test('wet roads extend braking and steering input ramps more gently at speed',()=>{
 const step=(speed:number,rain:number)=>stepDrive({position:START,heading:0,speed,steering:0},{throttle:0,steering:1,brake:true,rain},1/60,()=>true)
 assert.ok(step(20,1).speed>step(20,0).speed)
 assert.ok(step(32,0).steering<step(5,0).steering)
 assert.equal(step(20,2).speed,step(20,1).speed)
})
