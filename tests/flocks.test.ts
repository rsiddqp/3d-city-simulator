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

test('the starting flock is close enough to see before the rider moves',()=>{
 const flock=new Flocks()
 flock.update(START,START,1,0)
 const m=flock.mesh.instanceMatrix.array
 // The first ten pigeons have eight parts each. Count bodies ahead of the
 // start, on the path and within 11 metres of the viewing position.
 let visible=0
 for(let i=0;i<10;i++){
  const j=i*8*16
  if(m[j+12]<-5&&m[j+12]>-11&&Math.abs(m[j+14])<3&&m[j+13]<.5)visible++
 }
 assert.ok(visible>=8)
})

test('a clear footway outside landmark areas gets one persistent flock',()=>{
 const p=move(START,90,500)
 const path={a:move(p,0,10),b:move(p,180,10),kind:'path' as const,key:'footway',heading:180,length:20,width:3}
 const flock=new Flocks()
 flock.seedPaths(p,[path],()=>true)
 flock.seedPaths(p,[{...path,bridge:true},{...path,kind:'road'}],()=>false)
 flock.update(p,p,1,0)
 assert.equal(flock.mesh.count,0)
 flock.seedPaths(p,[path,path],()=>false)
 flock.update(p,p,1,0)
 assert.equal(flock.mesh.count,40)
 for(let i=0;i<15;i++)flock.update(p,p,1,.1)
 flock.seedPaths(p,[path],()=>false)
 flock.update(p,p,1,0)
 assert.equal(flock.mesh.count,40)
 assert.ok(flock.mesh.instanceMatrix.array[13]>2)
})
