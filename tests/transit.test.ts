import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {serviceTime,progress,align,active,shapePoint,Timetable,type Feed} from '../src/transit.ts'
import {START,move,distance} from '../src/geo.ts'
import {TrafficSimulation} from '../src/traffic-sim.ts'
const feed:Feed=JSON.parse(gunzipSync(readFileSync('public/transit.json.gz')).toString())
test('Melbourne service day includes previous-night trips past midnight',()=>{
 const {day,time}=serviceTime('2026-12-21',new Date('2026-12-21T13:01:00Z'))
 assert.equal(day,1);assert.equal(time,60)
 const runs:Feed['runs']=[[0,'Night',[0,0,0,3000,210,210],1,[86401]]]
 assert.equal(active({...feed,runs},day,time)[0].start,1)
 assert.equal(active({...feed,runs},day+1,time).length,0)
})
test('rounded GTFS calls have a dwell and continuous movement',()=>{
 const times=[0,0,0,3000,60,60,5000,60,60]
 assert.equal(progress(times,69,false),3000)
 assert.ok(progress(times,75,false)>3000&&progress(times,75,false)<5000)
 assert.equal(progress(times,110,false),5000)
 assert.equal(shapePoint([0,0,0,20000,1,1],100),undefined)
})
test('bundled calendar includes Swanston platforms, working tram and bus trips',()=>{
 assert.ok(feed.stops.filter(s=>s[0]===3).length>170)
 assert.ok(feed.stops.some(s=>s[1].includes('Melbourne Central Station/Swanston')&&s[5].includes('6')))
 const services=active(feed,5,60000)
 for(const bus of [true,false])assert.ok(services.some(s=>s.bus===bus&&shapePoint(s.path,progress(s.times,60000-s.start,bus))))
})
test('a facing rail beats a perpendicular crossing',()=>{
 const base={a:START,b:move(START,0,100),heading:0,width:2,length:100,key:'tram',kind:'rail' as const}
 const target=move(START,0,15)
 const point=align({...move(target,90,2),heading:1},[{...base,heading:90},base],false)
 assert.ok(distance(point,target)<.05)
})
test('service moves smoothly and a rider on the line stops it',t=>{
 const fake:Feed={first:'2026-12-22',stops:[],lines:[[3,'6',[0,0,0,6000,0,5400]]],runs:[[0,'North',[0,0,0,6000,100,100],1,[43200]]]}
 let now=Date.parse('2026-12-22T01:00:00Z')
 t.mock.method(Date,'now',()=>now)
 const table=new Timetable(fake),player={lng:144.96,lat:-37.8095}
 let prev={lng:144.96,lat:-37.81}
 for(let i=0;i<480;i++){
  table.update(player,[],.05,0);now+=50
  const unit=Array.from(table.units.values())[0]
  assert.ok(distance(prev,unit)<.82)
  prev={...unit}
 }
 assert.ok(distance(prev,player)>10&&distance(prev,player)<17)
})
test('a car yields to a player even without a summoned vehicle',()=>{
 const sim=new TrafficSimulation()
 const b=move(START,0,110),c=move(b,0,110)
 sim.receive([START,b].map((a,i)=>({a,b:i?c:b,kind:'road',heading:0,width:10,length:110,key:String(i)})),START,()=>false)
 const car=sim.actors.find(a=>a.kind==='car')!
 sim.actors=[car];sim.setDensity('car',1);sim.setDensity('pedestrian',0)
 const p=move(car.position,car.heading,10)
 for(let i=0;i<80;i++)sim.step(p,.05)
 assert.ok(car.speed<.2&&distance(car.position,p)>3)
})
test('a pedestrian steps aside for an approaching rider but stays on a separate level',()=>{
 for(const height of [0,7]){
  const sim=new TrafficSimulation()
  sim.setDensity('pedestrian',1);sim.setDensity('car',0)
  sim.receive([{a:START,b:move(START,0,98),length:98,heading:0,key:'path',kind:'path',width:4}],START,()=>false)
  const walker=sim.actors[0],p={...walker.position}
  sim.playerHeight=height
  for(let i=0;i<17;i++)sim.step(move(p,walker.heading,8-i*.4),.05)
  const lateral=Math.hypot(walker.offset.lat*111195,walker.offset.lng*87837)
  if(height===0)assert.ok(lateral>.5)
  else assert.equal(lateral,0)
 }
})

const crossing:Feed={
 first:'2026-12-22',stops:[],
 lines:[[3,'86',[0,-1138,0,2000,1138,0]],[3,'6',[0,0,-900,2000,0,900]]],
 runs:[[0,'East',[0,0,0,2000,40,40],1,[43200]],[1,'North',[0,0,0,2000,40,40],1,[43200]]]
}
const centre={lng:144.96,lat:-37.81}
test('simultaneous crossing trams wait for rear clearance and both leave',t=>{
 let now=Date.parse('2026-12-22T01:00:00Z')
 t.mock.method(Date,'now',()=>now)
 const table=new Timetable(crossing)
 for(let i=0;i<300;i++){
  now+=150;table.update(centre,[],.15,8)
  const [a,b]=table.units.values()
  assert.ok(a&&b)
  assert.ok(distance(a,centre)>11.4||distance(b,centre)>11.4)
 }
 assert.ok([...table.units.values()].every(u=>u.along>1900))
})
test('coincident timetable spawns queue along the track and resume after a blockage',t=>{
 let now=Date.parse('2026-12-22T01:00:20Z')
 t.mock.method(Date,'now',()=>now)
 const table=new Timetable({...crossing,runs:['A','B','C'].map(name=>[0,name,[0,0,0,2000,40,40],1,[43200]])})
 const start=move(centre,90,17)
 for(let i=0;i<240;i++){
  table.update(start,[],.15,i<50?0:8)
  const [a,b,c]=table.units.values()
  assert.ok(distance(a,b)>20&&distance(b,c)>20)
  now+=150
 }
 assert.ok([...table.units.values()].every(u=>u.along>1350))
})
test('a blocked platform at the first point delays the second spawn',t=>{
 let now=Date.parse('2026-12-22T01:00:00Z')
 t.mock.method(Date,'now',()=>now)
 const table=new Timetable({...crossing,runs:['A','B'].map(name=>[0,name,[0,0,0,2000,40,40],1,[43200]])})
 table.update(centre,[],.1,0)
 assert.equal(table.units.size,1)
 for(let i=0;i<100;i++){now+=100;table.update(centre,[],.1,0)}
 assert.equal(table.units.size,2)
})
