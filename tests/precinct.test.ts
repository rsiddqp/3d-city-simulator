import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {precinct} from '../src/precinct.ts'
import {precinctOrigin,stepLift,stairs,rise} from '../src/precinct-steps.ts'

test('station and stage steps meet the pavement and follow their own wall directions',()=>{
 for(const s of stairs){
  const length=Math.hypot(s.dx,s.dz)
  const lift=(depth:number,u=(s.left+s.right)/2)=>stepLift({
   lng:precinctOrigin.lng+(s.x+(s.dx*u-s.dz*depth)/length)/87837,
   lat:precinctOrigin.lat-(s.z+(s.dz*u+s.dx*depth)/length)/111195
  })
  assert.equal(lift(.18),s.count*rise)
  assert.equal(lift(s.depth+.2),0)
  assert.equal(lift(.2,s.right+.1),0)
  assert.ok(lift(.9)>lift(1.4))
 }
 assert.equal(stepLift(precinctOrigin),0)
})
test('only build requested landmarks and keep their signs facing the viewer',()=>{
 const materials=new Set<string>()
 const origin=new Vector3(-34,0,78)
 const draw=(station:boolean,square:boolean)=>precinct(origin,(name,a,b,c,d)=>{
  materials.add(name)
  for(const p of [a,b,c,d])assert.ok(Number.isFinite(p.length()))
  if(name==='stationEntrance'){
   assert.ok(a.y<=0&&d.y>22)
   assert.ok(Math.abs(a.distanceTo(b)-16.6)<.01)
   assert.ok(b.x<a.x&&b.z<a.z)
  }
 },station,square)
 draw(false,false)
 assert.equal(materials.size,0)
 draw(true,false)
 assert.ok(materials.has('stationEntrance')&&!materials.has('display'))
 materials.clear()
 draw(false,true)
 assert.ok(materials.has('acmi')&&materials.has('metro')&&materials.has('display')&&!materials.has('stationEntrance'))
})
