import assert from 'node:assert/strict'
import test from 'node:test'
import type {MapGeoJSONFeature} from 'maplibre-gl'
import {north,south,halfWidth,lookoutCutout} from '../src/evan-walker.ts'
import {streetSegments,routePoint} from '../src/traffic.ts'
import {laneIndex,onDeck} from '../src/driving.ts'
import {railConflict,sampleSurface} from '../src/elevation.ts'
import {move,START} from '../src/geo.ts'

// OpenFreeMap z14, © OpenStreetMap contributors. The stair/landing ways
// used to reset the elevation twice and draw rails across the through path.
function path(coordinates:number[][],layer=2){
 return {geometry:{type:'LineString',coordinates},properties:{class:'path',subclass:'footway',brunnel:'bridge',layer}} as MapGeoJSONFeature
}
const lookout=[144.96522188,-37.81940819],island=[144.96505022,-37.81985737]
const crossing=path([south,[144.96499121,-37.81987856],island,[144.96509314,-37.81982347],[144.96517360,-37.81939547],lookout,north])
const branch=path([lookout,[144.96523798,-37.81946328]],1)
const stair=path([island,[144.96503413,-37.81980652]])
const origin={lng:north[0],lat:north[1]}

test('Evan Walker remains one stable deck with either tile order and no interior landing dips',()=>{
 for(const list of [[crossing],[branch,stair,crossing],[crossing,stair,branch,crossing]]){
  const spans=streetSegments(list,origin)
  assert.equal(spans.length,1)
  const s=spans[0]
  assert(s.key.endsWith('@walker'))
  assert(laneIndex(spans,true)(s.b))
  for(const dir of [1,-1])for(const offset of [-2,0,2]){
   let y=0,peak=0
   for(let i=0;i<=500;i++){
    const d=s.length*(dir===1?i:500-i)/500
    const p=routePoint(s,d,offset)
    const floor=sampleSurface(spans,p,y,false,s.heading)
    assert(floor?.deck===s)
    assert(onDeck(p,spans)&&!onDeck(p,spans,true))
    assert(Math.abs(floor.height-y)<.03)
    if(i>75&&i<425)assert(floor.height>.4)
    peak=Math.max(peak,floor.height)
    y=floor.height
   }
   assert(peak>3&&peak<4)
   assert(y<.01)
  }
 }
})

test('both lookout bays support the same surface width used by the renderer',()=>{
 const spans=streetSegments([crossing],origin),s=spans[0]
 for(const t of [.21,.5,.67]){
  const p=routePoint(s,t*s.length,5)
  assert.equal(onDeck(p,spans),halfWidth(t)>5)
  assert.equal(!!sampleSurface(spans,p,0,false,0,true)?.deck,halfWidth(t)>5)
 }
})

test('same-height pedestrian joins omit internal barriers while stacked paths retain rails',()=>{
 const points=[-40,40].map(d=>move(START,90,d)).map(p=>[p.lng,p.lat])
 const s=streetSegments([path(points)],START)[0]
 const lanes=laneIndex([s],'decks')
 const other={...s,key:'other'}
 const h=sampleSurface([s],START,0,false,0,true)!.height
 assert(railConflict(other,START,move(START,0,1),h,h,lanes))
 assert(!railConflict(other,START,move(START,0,1),h+4,h+4,lanes))
})

test('only the former lookout footprint is filled by the river surface',()=>{
 const ring=[[144.965061,-37.819451],[144.965351,-37.819391],[144.965270,-37.819387],[144.965061,-37.819451]]
 assert(lookoutCutout(ring))
 assert(!lookoutCutout(ring.map(([x,y])=>[x,y-.0003])))
 assert(!lookoutCutout([...ring,north]))
})
