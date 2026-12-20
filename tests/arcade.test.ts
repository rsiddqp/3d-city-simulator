import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { classifyPOI,nearbyPlaces,mergePlaces,osmPlaces } from '../src/places.ts'
import { START,move,distance } from '../src/geo.ts'
import { crowdDensity,nearestReading } from '../src/footfall.ts'
import { nearestRoadReading,carDensity } from '../src/road-profile.ts'
import { streetSegments,createRoutes,advanceRoute,routePoint } from '../src/traffic.ts'
import type { MapGeoJSONFeature } from 'maplibre-gl'
test('real shop categories, listing distance, filtering and duplicate merge',()=>{
 assert.equal(classifyPOI('shop','convenience'),'shopping');assert.equal(classifyPOI('restaurant','cafe'),'food')
 const place=osmPlaces([{properties:{class:'shop',subclass:'convenience',name:'Test Market'},geometry:{type:'Point',coordinates:[START.lng,START.lat]}} as MapGeoJSONFeature])[0]
 assert.equal(nearbyPlaces([place],START,'shopping','market').length,1);assert.equal(nearbyPlaces([place],START,'food').length,0)
 assert.equal(mergePlaces([place],[{...place,id:'clue1',source:'City of Melbourne'}]).length,1)
 const data=JSON.parse(readFileSync(new URL('../public/businesses.json',import.meta.url),'utf8'))
 assert.equal(data.year,'2025');assert.ok(data.places.length>5000)
})
test('pedestrian and historical traffic density are bounded and use nearby sensor data',()=>{
 const reading={id:1,name:'Test sensor',location:START,count:2200,latest:Date.now()}
 const data={source:'live' as const,readings:[reading],latest:Date.now()}
 assert.equal(nearestReading(data,START)?.count,2200);assert.ok(crowdDensity(data,START)>30)
 assert.equal(nearestReading(data,move(START,0,900)),undefined)
 const profile=JSON.parse(readFileSync(new URL('../public/traffic-profile.json',import.meta.url),'utf8'))
 const road=nearestRoadReading(profile,START);assert.ok(road&&road.total>0);assert.ok(carDensity(road)>=6&&carDensity(road)<=28)
})
test('animated actors derive routes from mapped roads and remain in segment bounds',()=>{
 const a=move(START,270,60),b=move(START,90,60)
 const features=[{properties:{class:'primary'},geometry:{type:'LineString',coordinates:[[a.lng,a.lat],[b.lng,b.lat]]}} as MapGeoJSONFeature]
 const seg=streetSegments(features,START);assert.equal(seg.length,1)
 const actors=createRoutes(seg,START,10,()=>false,5)
 assert.ok(actors.some(x=>x.kind==='car'));assert.ok(actors.some(x=>x.kind==='pedestrian'))
 const actor=actors[0],before=routePoint(actor.segment,actor.along,actor.offset)
 advanceRoute(actor,.5);assert.ok(distance(before,routePoint(actor.segment,actor.along,actor.offset))>0.1)
 for(let i=0;i<1000;i++)advanceRoute(actor,.1)
 assert.ok(actor.along>0&&actor.along<actor.segment.length)
})
