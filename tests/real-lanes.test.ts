import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {CityDetail} from '../src/city-detail.ts'
import {parkNear,carFootprint} from '../src/driving.ts'
import {TrafficSimulation} from '../src/traffic-sim.ts'
import {inPolygon,move,type Location} from '../src/geo.ts'
import type {StreetSegment} from '../src/streets.ts'
import {advanceBus,busPose} from '../src/transit.ts'

const load=(name:string)=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.json.gz',import.meta.url))).toString())
const detail=new CityDetail(load('../public/city-detail'),load('../public/city-edges'))
// OpenFreeMap transportation, 2026-12-27, z14. © OpenStreetMap contributors, ODbL.
const sites:Record<string,[Location,number,StreetSegment[]]>=load('./fixtures/car-lanes')
const blocked=(q:Location)=>detail.nearBuildings(q,1).some(b=>!b.properties.station_shell&&b.properties.render_min_height<=2.5&&b.geometry.type==='Polygon'&&inPolygon(q,b.geometry.coordinates))
for(const [site,[p,heading,roads]] of Object.entries(sites)){
 test('summon on measured asphalt at '+site,()=>{
  const car=parkNear(p,roads,blocked,heading,()=>false,detail)
  assert(car)
  for(let i=0;i<=8;i+=2)assert(carFootprint(move(car.position,car.heading,i),car.heading,q=>detail.road(q)&&!blocked(q)))
 })
}
test('wheel paths on actual CBD streets stay off footpaths throughout motion',()=>{
 let moving=0
 for(const [p,h,roads] of Object.values(sites)){
  const sim=new TrafficSimulation()
  sim.setDensity('pedestrian',0)
  sim.receive(roads,p,blocked,{road:q=>detail.road(q),sidewalk:q=>detail.sidewalk(q),covers:q=>detail.covers(q)},h)
  for(let i=0;i<200;i++){
   sim.step(p,.05)
   for(const a of sim.actors){
    if(a.kind!=='car'||a.leg.edge.segment.bridge||a.leg.next?.segment.bridge)continue
    if(a.speed>.35)moving++
    for(const z of [-1.29,1.29])for(const x of [-.9,.9]){
     const wheel=move(move(a.position,a.heading,z),a.heading+90,x)
     assert(detail.road(wheel)||!detail.sidewalk(wheel))
    }
   }
  }
 }
 assert(moving>500)
})
test('the walkway beneath 817439 is clear and the station hall has no hidden podium',()=>{
 const p={lng:144.95682285288737,lat:-37.82087425122544}
 assert(detail.sidewalk(p)&&!blocked(p))
 const hall={lng:144.95125,lat:-37.81775}
 assert(detail.sidewalk(hall)&&!blocked(hall))
 // The neighbouring six-metre utility building still has a solid wall.
 assert(blocked({lng:144.95241001411873,lat:-37.817259006789875}))
})
test('supplemental survey adds structures and roads beyond the old bounds',()=>{
 assert(detail.buildings.some(b=>b.geometry.type==='Polygon'&&b.geometry.coordinates[0][0][0]>144.982))
 assert(detail.surfaces.some(a=>a.maxY< -37.832&&a.kind===0))
})
test('bus corrections are speed limited at a junction, with no invented route through a long gap',()=>{
 const p={lng:144.96,lat:-37.81,heading:0,lift:0}
 const next={...move(p,90,9),heading:90,lift:1}
 advanceBus(p,next,.05)
 assert((p.lng-144.96)*88000<.81&&p.heading===5)
 assert.equal(busPose([0,0,0,1000,0,900],500,sites.library[2])?.mapped,false)
})
test('bus service links accept close matching routes and exclude parallel footpaths',()=>{
 const p={lng:144.97147,lat:-37.80780}
 const path=[0,11470,2000,400,11470,2400]
 const road:StreetSegment={a:move(p,180,20),b:move(p,0,20),heading:0,width:4,length:40,kind:'road',oneway:true,key:'bay'}
 assert(busPose(path,220,[road])?.mapped)
 assert(!busPose(path,220,[{...road,kind:'path'}])?.mapped)
 assert(!busPose(path,220,[{...road,a:move(road.a,90,4),b:move(road.b,90,4)}])?.mapped)
})
