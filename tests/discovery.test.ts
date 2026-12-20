import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {choosePins,discoveryCandidates,overlaps} from '../src/discovery.ts'
import {eventPlaces,melbourneDay,type EventSnapshot} from '../src/events.ts'
import {stepSkate} from '../src/skating.ts'
import {START,distance,move} from '../src/geo.ts'
import type {Place} from '../src/places.ts'
function place(id:string,meters:number,category:Place['category']='food'):Place{return {id,title:id,location:move(START,90,meters),source:'OpenStreetMap',category,kind:'Place',extract:'',url:'https://www.openstreetmap.org/'}}
test('discovery selects visible separated pointers, retains tracked place, avoids HUD',()=>{
 const pins=[{place:place('near',20),x:300,y:330,meters:20,priority:0},{place:place('tracked',110),x:320,y:340,meters:110,priority:0},{place:place('event',40,'events'),x:650,y:400,meters:40,priority:-24},{place:place('behind HUD',10),x:100,y:90,meters:10,priority:0}]
 const selected=choosePins(pins,1000,700,[{left:0,top:0,right:210,bottom:150}],7,new Set(),'tracked')
 assert.deepEqual(selected.map(p=>p.place.id),['tracked','event'])
 assert.equal(overlaps({left:20,top:20,right:40,bottom:40},{left:42,top:22,right:52,bottom:34},5),true)
})
test('discovery filters category and search but preserves nearby tracked location',()=>{
 const a=place('Cafe',10),b=place('Event',40,'events'),c=place('Distant',170,'events')
 assert.deepEqual(discoveryCandidates([a,b,c],START,135,'events','',a.id).map(x=>x.place.id),['Cafe','Event'])
 assert.deepEqual(discoveryCandidates([a,b,c],START,135,'all','cafe').map(x=>x.place.id),['Cafe'])
})
test('event index uses real dated local coordinates; expired events disappear using Melbourne date',()=>{
 const data=JSON.parse(readFileSync(new URL('../public/events.json',import.meta.url),'utf8')) as EventSnapshot
 assert.ok(data.events.length>0)
 const first=data.events[0]
 const now=new Date(first.start+'T04:00:00Z')
 const valid=eventPlaces(data,now)
 assert.ok(valid.some(e=>e.title===first.title&&e.event?.start===first.start&&e.location.lat===first.location.lat))
 assert.ok(eventPlaces({retrieved:data.retrieved,events:[first]},new Date('2099-01-01T00:00:00Z')).length===0)
 assert.equal(melbourneDay(new Date('2026-12-20T14:00:00Z')),'2026-12-21')
 const duplicate=eventPlaces({retrieved:data.retrieved,events:[first,first]},now)
 assert.equal(duplicate.length,1)
})
test('skateboard accelerates, coasts and brakes without crossing obstacles',()=>{
 let s={position:START,heading:90,speed:0}
 for(let i=0;i<80;i++)s=stepSkate(s,90,false,false,.05,()=>false)
 assert.ok(s.speed>4&&s.speed<=4.8);assert.ok(distance(START,s.position)>10)
 const glide=stepSkate(s,undefined,false,false,.05,()=>false)
 assert.ok(glide.speed<s.speed&&glide.speed>4)
 const stopped=stepSkate(glide,90,false,false,.05,()=>true)
 assert.equal(stopped.speed,0);assert.equal(distance(stopped.position,glide.position),0)
 for(let i=0;i<15;i++)s=stepSkate(s,90,true,false,.05,()=>false)
 assert.equal(s.speed,0)
})
