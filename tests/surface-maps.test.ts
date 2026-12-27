import assert from 'node:assert/strict'
import test from 'node:test'
import {surfaceMaps} from '../src/surface-maps.ts'

test('surface maps repeat across reloads with bounded tangent normals and packed roughness',()=>{
 const stone=surfaceMaps(128)
 assert.deepEqual(stone,surfaceMaps(128))
 assert.notDeepEqual(stone.normal,surfaceMaps(128,true).normal)
 const values=new Set<number>()
 for(let i=0;i<stone.normal.length;i+=4){
  const [x,y,z,a]=stone.normal.subarray(i,i+4)
  assert(Math.abs(Math.hypot(x-128,y-128,z-128)-127)<2)
  assert(z>128&&a===255)
  assert(stone.mask[i]>=182&&stone.mask[i+1]>=151)
  values.add(stone.mask[i+1])
 }
 assert(values.size>60)
})
