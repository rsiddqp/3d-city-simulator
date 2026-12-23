import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {distance,inPolygon,move,type Location} from '../src/geo.ts'
import {bearing} from '../src/navigation.ts'
import {CityDetail} from '../src/city-detail.ts'
import {mountBike,ride} from '../src/bike.ts'
import {gradeBridges,ground,heightOn,sampleSurface} from '../src/elevation.ts'
import {physicalWays,stationLanding} from '../src/western-crossings.ts'
import type {StreetSegment} from '../src/traffic.ts'

// OpenFreeMap z14 transport lines, © OpenStreetMap contributors (ODbL), 20 Dec 2026.
const lines:[StreetSegment['kind'],number,number,number,number,number,number][]=
 JSON.parse(readFileSync(new URL('./fixtures/western.json',import.meta.url),'utf8'))
const spans=lines.map(([kind,layer,width,x,y,X,Y],i)=>{
 const a={lng:x,lat:y},b={lng:X,lat:Y}
 return {a,b,kind,width,layer,heading:bearing(a,b),length:distance(a,b),key:String(i),bridge:true}
}) as StreetSegment[]
gradeBridges(spans)
const decks=physicalWays(spans)
const city=new CityDetail(JSON.parse(gunzipSync(readFileSync(new URL('../public/city-detail.json.gz',import.meta.url))).toString()))

test('Collins tram, pedestrian and vehicle lines agree with the physical deck',()=>{
 const deck=decks.find(s=>s.key==='deck/collins')!
 const ways=spans.filter(s=>s.profile?.crossing==='collins')
 assert.equal(ways.length,42)
 for(const s of ways)for(const p of [s.a,move(s.a,s.heading,s.length/2),s.b]){
  assert(Math.abs(heightOn(s,p)-heightOn(deck,p))<.02)
 }
})
test('both Southern Cross approach ramps meet the west concourse landing',()=>{
 const links=decks.filter(s=>stationLanding(s.a)||stationLanding(s.b))
 assert.equal(links.length,3)
 for(const s of links)assert(heightOn(s,stationLanding(s.a)?s.a:s.b)<.01)
})
for(const name of ['collins','bourke'])test(name+' e-bike climbs and descends both ways with clear building geometry',()=>{
 const s=decks.find(r=>r.key==='deck/'+name)!
 const buildings=city.nearBuildings(s.a,s.length+20)
 for(const offset of name==='collins'?[-12.25,-11,-5,0,5,11,12.25]:[-3,0,3])for(const reverse of [false,true]){
  const heading=reverse?s.heading+180:s.heading
  const bike=mountBike(move(reverse?s.b:s.a,s.heading+90,offset),heading)
  let floor=ground,peak=0,check=0
  for(let i=0;i<3600&&bike.travel<s.length;i++){
   const sample=(p:Location)=>sampleSurface(decks,p,floor.height,false,heading)
   ride(bike,{power:1,steer:0,brake:0},1/60,floor.grade,p=>!sample(p))
   const next=sample(bike.position)
   assert(next&&Math.abs(next.height-floor.height)<.04)
   floor=next;peak=Math.max(peak,floor.height)
   if(bike.travel>=check){
    check+=2
    for(const f of buildings){
     if(f.properties.render_min_height>floor.height+2||f.properties.render_height<floor.height)continue
     if(f.geometry.type==='Polygon')assert(!inPolygon(bike.position,f.geometry.coordinates),JSON.stringify([offset,bike.travel,f.properties.structure_id]))
    }
   }
  }
  assert(bike.travel>=s.length&&peak>5&&floor.height<.05)
 }
})
