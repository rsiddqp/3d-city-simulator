import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {freshness,ageLabel,parseRoadRecords,roadActivity,parseWeather,cityEnvironment,solarPosition,googleTrafficUrl,weatherLabel,type CountLineIndex,type RoadRecord} from '../src/live-city.ts'
import {START,move} from '../src/geo.ts'
import {nearestReading,crowdDensity} from '../src/footfall.ts'
const now=Date.parse('2026-12-20T06:40:00Z')
test('hourly counts geocode only exact count-line ID/name and reject unlocated or future records',()=>{
 const index=JSON.parse(readFileSync(new URL('../public/road-locations.json',import.meta.url),'utf8')) as CountLineIndex
 assert.ok(Object.keys(index.lines).length>=50)
 const id='58090',source=index.lines[id]
 assert.ok(source)
 const row:RoadRecord={countlineid:id,countlinename:source[0],classcounts_car:49,datetime:'2026-12-20T05:00:00Z',geo_point_2d:null}
 const readings=parseRoadRecords([row,{...row,datetime:'2026-12-20T04:00:00Z',classcounts_car:200},{...row,countlinename:'Unrelated line'},{...row,countlineid:'fake'}, {...row,datetime:'2026-12-21T05:00:00Z'}],index,now)
 assert.equal(readings.length,1);assert.equal(readings[0].count,49);assert.equal(readings[0].geometryDate,source[3])
 const sensorLocation=readings[0].location
 const recent=roadActivity({readings,retrieved:now},sensorLocation,now)
 assert.equal(recent.nearest?.status,'recent');assert.ok(Math.abs(recent.mean!-49)<1e-9)
 const delayed=roadActivity({readings,retrieved:now},sensorLocation,now+2*3600000)
 assert.equal(delayed.nearest?.status,'delayed');assert.equal(delayed.mean,undefined)
 assert.equal(roadActivity({readings,retrieved:now},move(sensorLocation,0,2000),now).nearest,undefined)
})
test('freshness uses observation timestamp; a recent city sensor does not make a stale local one recent',()=>{
 assert.equal(freshness(now-60*60000,now,45),'delayed')
 assert.equal(freshness(now+12*60000,now),'unavailable')
 assert.equal(ageLabel(now-80*60000,now),'1h ago')
 const readings=[{id:1,name:'Stale near',location:START,count:5000,latest:now-2*3600000},{id:2,name:'Recent farther',location:move(START,0,100),count:80,latest:now-60000}]
 assert.equal(nearestReading({readings,source:'live'},START,now)?.id,2)
 assert.ok(crowdDensity({readings,source:'live'},START,new Date(now))<20)
})
test('solar state follows actual UTC instant and Melbourne seasonal daylight',()=>{
 const summerNoon=solarPosition(new Date('2026-12-20T01:00:00Z'))
 const night=solarPosition(new Date('2026-12-20T13:00:00Z'))
 const winterEvening=solarPosition(new Date('2026-06-20T08:00:00Z'))
 assert.ok(summerNoon.altitude>60);assert.equal(summerNoon.phase,'Day');assert.equal(night.phase,'Night');assert.ok(night.daylight<.05)
 assert.ok(winterEvening.altitude<0);assert.ok(solarPosition(new Date('2026-12-20T08:00:00Z')).altitude>0)
})
test('weather drives rain and clouds only while observation is recent',()=>{
 const current={time:now/1000,temperature_2m:17.2,relative_humidity_2m:90,precipitation:.8,weather_code:63,cloud_cover:92,wind_speed_10m:20,wind_direction_10m:180}
 const w=parseWeather({current},now);assert.ok(w);assert.equal(weatherLabel(w.code),'Rain')
 const wet=cityEnvironment(new Date(now),w)
 assert.ok(wet.rain>.5);assert.ok(wet.cloud>.8)
 assert.equal(cityEnvironment(new Date(now+3*3600000),w).rain,0)
 assert.equal(parseWeather({current:{...current,temperature_2m:null}},now),undefined)
 const url=new URL(googleTrafficUrl(START));assert.equal(url.searchParams.get('layer'),'traffic')
})
