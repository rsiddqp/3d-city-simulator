import test from 'node:test'
import assert from 'node:assert/strict'
import { START, distance, move, direction, cardinal, inPolygon, inBounds, formatDistance } from '../src/geo.ts'
test('walking distances and cardinal bearings use real geographic coordinates', () => {
  const north=move(START,0,100), east=move(START,90,100)
  assert.ok(north.lat>START.lat)
  assert.ok(east.lng>START.lng)
  assert.ok(Math.abs(distance(START,north)-100)<0.01)
  assert.ok(Math.abs(distance(START,east)-100)<0.01)
  assert.equal(direction(1,0,90),90)
  assert.equal(direction(0,1,0),90)
  assert.equal(direction(0,-1,0),270)
  assert.equal(cardinal(360),'N')
  assert.equal(formatDistance(1234),'1.23 km')
})
test('building footprint handles exterior and courtyard holes', () => {
  const poly=[[[0,0],[10,0],[10,10],[0,10],[0,0]],[[4,4],[6,4],[6,6],[4,6],[4,4]]]
  assert.equal(inPolygon({lng:1,lat:1},poly),true)
  assert.equal(inPolygon({lng:5,lat:5},poly),false)
  assert.equal(inPolygon({lng:11,lat:2},poly),false)
  assert.equal(inBounds(START),true)
  assert.equal(inBounds({lng:0,lat:0}),false)
})
