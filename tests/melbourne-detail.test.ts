import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {CityDetail} from '../src/city-detail.ts'
import {TrafficSimulation} from '../src/traffic-sim.ts'
import {START as FLAGSTAFF_START,distance,inPolygon,move,type Location} from '../src/geo.ts'
import {bearing} from '../src/navigation.ts'
import type {StreetSegment} from '../src/traffic.ts'
// The original street fixture covers Flinders Street, not the new spawn.
const START={lng:144.967738,lat:-37.817249},START_HEADING=219
const detail=new CityDetail(JSON.parse(gunzipSync(readFileSync(new URL('../public/city-detail.json.gz',import.meta.url))).toString()))
const streets:StreetSegment[]=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/cbd-streets.json.gz',import.meta.url))).toString())
const buildings=detail.nearBuildings(START,500).filter(b=>b.properties.render_min_height<2.5).flatMap(b=>b.geometry.type==='Polygon'?[b.geometry.coordinates]:[]).map(poly=>({poly,x:Math.min(...poly[0].map(v=>v[0])),X:Math.max(...poly[0].map(v=>v[0])),y:Math.min(...poly[0].map(v=>v[1])),Y:Math.max(...poly[0].map(v=>v[1]))}))
const blocked=(p:Location)=>buildings.some(b=>p.lng>=b.x&&p.lng<=b.X&&p.lat>=b.y&&p.lat<=b.Y&&inPolygon(p,b.poly))
const env={signals:detail.signals,covers:(p:Location)=>detail.covers(p),sidewalk:(p:Location)=>detail.sidewalk(p),road:(p:Location)=>detail.road(p)}
test('bundled Melbourne data includes real stacked station and cathedral forms and a safe surveyed start',()=>{
 assert(detail.buildings.length>7000);assert(detail.surfaces.length>15000);assert(detail.signals.length>250)
 assert(detail.buildings.some(b=>b.properties.landmark==='station'&&b.properties.render_height>35))
 assert(detail.buildings.some(b=>b.properties.landmark==='cathedral'&&b.properties.render_height>80))
 assert(detail.sidewalk(START));assert(!blocked(START));assert(detail.sidewalk(FLAGSTAFF_START));assert(!detail.road(FLAGSTAFF_START))
 assert(detail.nearBuildings(FLAGSTAFF_START,100).every(b=>Number(b.properties.render_min_height)>2.5||b.geometry.type!=='Polygon'||!inPolygon(FLAGSTAFF_START,b.geometry.coordinates)))
})
test('real CBD graph populates all categories and retains active nearby crowds as player moves',()=>{
 const sim=new TrafficSimulation();sim.receive(streets,START,blocked,env,START_HEADING)
 const local=(k:string,p=START)=>sim.actors.filter(a=>a.kind===k&&distance(a.position,p)<180)
 assert(local('pedestrian').length>=18);assert(local('car').length>=9);assert(local('tram').length>=2)
 const visible=local('pedestrian').filter(a=>{const d=distance(START,a.position),h=bearing(START,a.position);if(d>110||Math.abs((h-START_HEADING+540)%360-180)>50)return false;for(let i=3;i<d-2;i+=4)if(blocked(move(START,h,i)))return false;return true})
 assert(visible.length>=5,'starting viewpoint has no visible pedestrian activity')
 const signs=sim.signals(START)
 assert(signs.length>0&&signs.length<24);assert(signs.every(s=>detail.signals.some(site=>site.id===s.id)&&!detail.road(s.position)))
 for(let i=0;i<1000;i++)sim.step(START,.05,undefined,START_HEADING)
 assert(local('pedestrian').filter(a=>a.speed>.35).length>=12)
 assert(local('car').filter(a=>a.speed>.35).length>=3)
 const p=move(START,70,140)
 for(let i=0;i<1400;i++){const q=move(START,70,i*.1);if(i%150===0)sim.receive(streets,q,blocked,env,70);sim.step(q,.05,undefined,70)}
 assert(local('pedestrian',p).length>=15);assert(local('car',p).length>=5)
})

import {slope,elevation} from '../src/relief.ts'
import {ridge} from '../src/roof.ts'

test('western and riverside previews are clear of the surveyed buildings and roads',()=>{
 const source=readFileSync(new URL('../src/main.ts',import.meta.url),'utf8')
 for(const [name,id] of Object.entries({stadium:808392,arts:810427,library:805833,latrobe:0})){
  const match=source.match(new RegExp(name+':\\[([0-9.]+),(-[0-9.]+)'))
  assert(match)
  const p={lng:+match[1],lat:+match[2]}
  assert(detail.covers(p)&&detail.sidewalk(p)&&!detail.road(p),name)
  const nearby=detail.nearBuildings(p,400)
  assert(nearby.length>0&&new Set(nearby).size===nearby.length)
  if(id)assert(nearby.some(f=>f.properties.structure_id===id))
  assert(nearby.every(f=>f.properties.render_min_height>2.5||f.geometry.type!=='Polygon'||!inPolygon(p,f.geometry.coordinates)),name)
  const dx=200/88000,dy=200/111195
  const expected=detail.surfaces.filter(s=>s.minX<p.lng+dx&&s.maxX>p.lng-dx&&s.minY<p.lat+dy&&s.maxY>p.lat-dy)
  assert.deepEqual(detail.nearSurfaces(p,200),expected)
 }
})
test('relief samples are continuous and absent grid is flat',()=>{
 assert.equal(detail.terrain?.length,1800)
 const p={lng:144.959,lat:-37.81}
 assert(elevation(detail.terrain,p)>3)
 assert.deepEqual(slope(undefined,p),{x:0,z:0})
 const a=slope(detail.terrain,p),b=slope(detail.terrain,{...p,lng:p.lng+.000001})
 assert(Math.hypot(a.x-b.x,a.z-b.z)<.001)
})
test('pitched roofs stay within their surveyed envelope and reject concave rings',()=>{
 const ring=[{x:0,y:0},{x:20,y:0},{x:20,y:8},{x:0,y:8}]
 for(const kind of [1,2,3,4]){
  const shape=ridge(ring,kind,5)
  assert(shape&&shape.rise>0&&shape.rise<5)
  assert(shape.points.every(p=>p.x>=0&&p.x<=20&&p.y>=0&&p.y<=8&&p.lift<=shape.rise))
 }
 assert.equal(ridge([...ring,{x:4,y:4}],2,5),undefined)
})

test('Flagstaff roof levels join their support and streaming retains complete buildings',()=>{
 const parts=(id:number)=>detail.buildings.filter(f=>f.properties.structure_id===id)
 for(const [id,top,base] of [[803383,9,6],[807751,11.5,0],[818226,13,0],[812052,43.5,40.5],[801700,61.5,32.5],[810469,14.5,0],[813237,6.5,0],[812617,95.7,87.8],[807569,40,0]]){
  assert.equal(parts(id).find(f=>f.properties.render_height===top)?.properties.render_min_height,base)
 }
 for(const radius of [110,280,435,570]){
  const visible=detail.completeBuildings(FLAGSTAFF_START,radius)
  const ids=new Set(visible.map(f=>f.properties.structure_id))
  assert.equal(new Set(visible).size,detail.buildings.filter(f=>ids.has(f.properties.structure_id)).length)
 }
})
