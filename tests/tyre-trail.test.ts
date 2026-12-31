import {test} from 'node:test'
import assert from 'node:assert/strict'
import {TyreTrail} from '../src/tyre-trail.ts'
import {MotionClock} from '../src/motion.ts'

test('drifting leaves skid marks fixed on the road when the interpolated pose is reused',()=>{
 const trail=new TyreTrail(),clock=new MotionClock()
 const car={position:clock.view,heading:0,speed:18,steering:.6,slip:20}
 function drive(metres:number,heading:number){
  const p={lng:144.96,lat:-37.81+metres/111195}
  clock.save(p,heading)
  car.heading=clock.sample(p,heading).heading
  trail.update(car,1/60,false,0)
 }
 drive(0,0)
 drive(.3,1)
 assert.equal(trail.mesh.count,2)
 const first=trail.mesh.instanceMatrix.array[14]+trail.mesh.position.z
 for(let i=2;i<=30;i++)drive(.3*i,i)
 assert.ok(Math.abs(trail.mesh.instanceMatrix.array[14]+trail.mesh.position.z-8.7-first)<1e-6)
})
