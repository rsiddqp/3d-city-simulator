import test from 'node:test'
import assert from 'node:assert/strict'
import { bearing, pathDistance } from '../src/navigation.ts'
import { START, move } from '../src/geo.ts'
import { decodeTrees } from '../src/trees.ts'
import { readFileSync } from 'node:fs'
test('navigation bearings and nearest-street distance are geographic',()=>{
  const east=move(START,90,50),west=move(START,270,50)
  assert.ok(Math.abs(bearing(START,east)-90)<.1)
  assert.ok(Math.abs(bearing(START,west)-270)<.1)
  const south=move(START,180,20)
  assert.ok(Math.abs(pathDistance(south,[[west.lng,west.lat],[east.lng,east.lat]])-20)<.1)
})
test('urban forest snapshot contains valid in-bounds tree records',()=>{
  const bytes=readFileSync(new URL('../public/trees.bin',import.meta.url))
  const trees=decodeTrees(Uint8Array.from(bytes).buffer)
  assert.equal(bytes.length%5,0)
  assert.equal(trees.length,23636)
  assert.ok(trees.every(t=>t.lat>=-37.83&&t.lat<=-37.798&&t.lng>=144.945&&t.lng<=144.99&&t.height>=2&&t.height<=20))
})
