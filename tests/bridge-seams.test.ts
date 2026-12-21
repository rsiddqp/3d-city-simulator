import test from 'node:test'
import assert from 'node:assert/strict'
import type {MapGeoJSONFeature} from 'maplibre-gl'
import {streetSegments} from '../src/traffic.ts'
import {stitchLines} from '../src/bridge-lines.ts'
import {deckHeight,sampleSurface} from '../src/elevation.ts'
import {canDriveAt} from '../src/driving.ts'
import {distance,move} from '../src/geo.ts'
import {bearing} from '../src/navigation.ts'

// Charles Grimes Bridge Road, OpenFreeMap z14, © OpenStreetMap contributors.
const approach=[144.94751930236816,-37.82263717423738]
const bank=[144.94756758213043,-37.82274310972239]
const clip=[144.94764804840088,-37.8230736274583]
const bend=[144.9477767944336,-37.82356516391783]
const merge=[144.9479216337204,-37.823777032071774]
const far=[144.94808793067932,-37.82449737924566]
const exit=[144.94812548160553,-37.82520924483944]
const point=([lng,lat]:number[])=>({lng,lat})
function line(id:number,coordinates:number[][],layer=1){
 return {id,properties:{class:'minor',oneway:1,layer,brunnel:layer?'bridge':undefined},geometry:{type:'LineString',coordinates}} as MapGeoJSONFeature
}
const short=line(9812085912,[clip,bank]),full=line(9812085912,[bend,bank])
const route=[line(1,[bank,approach],0),line(2,[merge,bend]),line(3,[far,merge]),line(4,[exit,far],0)]
test('Charles Grimes approach stays connected with either tile, both tile orders and no way ID',()=>{
 for(const tiles of [[short],[full],[short,full],[full,short],[{...short,id:undefined},full]]){
  const roads=streetSegments([...tiles,...route] as MapGeoJSONFeature[],point(bank),700)
  const spans=roads.filter(s=>s.bridge)
  assert.equal(spans.length,3)
  const entry=spans.find(s=>distance(s.b,point(bank))<.1)!
  assert.equal(deckHeight(entry,entry.length),0)
  assert(entry.oneway)
  for(const path of [[approach,bank,bend,merge,far,exit],[exit,far,merge,bend,bank,approach]]){
   let height=0,peak=0
   for(let i=1;i<path.length;i++){
    const a=point(path[i-1]),b=point(path[i]),h=bearing(a,b)
    for(let d=0;d<distance(a,b);d+=.3){
     const p=move(a,h,d),floor=sampleSurface(spans,p,height,true,h)
     assert(floor)
     assert(Math.abs(floor.height-height)<.07)
     assert(canDriveAt(p,h,roads,q=>floor.height>.35&&!sampleSurface(spans,q,floor.height,true,h,false,.6,.35)))
     height=floor.height;peak=Math.max(peak,height)
    }
   }
   assert(peak>5)
   assert.equal(height,0)
  }
 }
})
test('a layer transition on a connected branch shares the junction elevation',()=>{
 const spans=streetSegments([...route,full,line(5,[merge,[144.95,-37.82378]],2)],point(bank),700).filter(s=>s.bridge)
 const heights=spans.filter(s=>distance(s.a,point(merge))<.1||distance(s.b,point(merge))<.1)
  .map(s=>deckHeight(s,distance(s.a,point(merge))<.1?0:s.length))
 assert.equal(heights.length,3)
 assert(Math.min(...heights)>4)
 assert(Math.max(...heights)-Math.min(...heights)<.001)
})
test('overlapping clips stitch into a single line without extending unrelated alignments',()=>{
 const at=(x:number)=>[144.95+x/88000,-37.81]
 assert.deepEqual(stitchLines([[at(0),at(55)],[at(35),at(100)]]),[[at(0),at(100)]])
 assert.equal(stitchLines([[at(0),at(55)],[at(62),at(100)]]).length,2)
})
