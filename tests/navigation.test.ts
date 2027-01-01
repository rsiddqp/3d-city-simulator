import test from 'node:test'
import assert from 'node:assert/strict'
import { NavigationMap, bearing, pathDistance } from '../src/navigation.ts'
import { START, move, distance } from '../src/geo.ts'
import { decodeTrees } from '../src/trees.ts'
import { readFileSync } from 'node:fs'
test('navigation bearings and nearest-street distance are geographic',()=>{
  const east=move(START,90,50),west=move(START,270,50)
  assert.ok(Math.abs(bearing(START,east)-90)<.1)
  assert.ok(Math.abs(bearing(START,west)-270)<.1)
  const south=move(START,180,20)
  assert.ok(Math.abs(pathDistance(south,[[west.lng,west.lat],[east.lng,east.lat]])-20)<.1)
})
test('urban forest snapshot contains valid in-bounds tree records',()=>{
  const bytes=readFileSync(new URL('../public/trees.bin',import.meta.url))
  const trees=decodeTrees(Uint8Array.from(bytes).buffer)
  assert.equal(bytes.length%5,0)
  assert.equal(trees.length,23636)
  assert.ok(trees.every(t=>t.lat>=-37.83&&t.lat<=-37.798&&t.lng>=144.945&&t.lng<=144.99&&t.height>=2&&t.height<=20))
})

import {locationLabel} from '../src/navigation.ts'
import {isStoryOnly,nearest} from '../src/wiki.ts'
test('Mackenzie Street stays a street when the nearest story is the Russell Street bombing',()=>{
 const p={lng:144.96727645,lat:-37.80712}
 const article={id:'story',title:'Russell Street bombing',location:p,extract:'',url:''}
 const entries=nearest([article,{...article,id:'site',title:'Russell Street Police Headquarters',location:move(p,90,20)}],p)
 assert.equal(entries[0].title,article.title)
 assert.deepEqual(entries.filter(a=>!isStoryOnly(a)).map(a=>a.id),['site'])
 assert.equal(locationLabel(p,'Mackenzie Street').title,'Mackenzie Street')
 assert.equal(locationLabel(p).title,'Melbourne')
 assert.equal(locationLabel(START,'Peel Street').title,'Flagstaff Gardens')
})
test('frontages include crossing streets and nearby cells but exclude tunnels and distant roads',()=>{
  const p={lng:144.96001,lat:-37.81001}
  const nav=new NavigationMap({getSource:()=>true,querySourceFeatures:()=>[]} as any,{getContext:()=>null} as any)
  const road=(offset:number,tunnel=false)=>{
    const centre=move(p,270,offset)
    return {properties:{class:'street',brunnel:tunnel?'tunnel':''},geometry:{type:'LineString',coordinates:[0,180].map(h=>{
      const q=move(centre,h,200)
      return [q.lng,q.lat]
    })}} as any
  }
  const load=(roads:ReturnType<typeof road>[])=>{
    for(const _ of nav.prepare(p,name=>name==='transportation'?roads:[])){}
  }
  load([road(7,true),road(44),road(16)])
  assert.ok(Math.abs(distance(p,nav.frontage(p))-10.9)<.1)
  const pending=nav.prepare(p,()=>Array(130).fill(road(51)))
  pending.next();pending.return()
  assert.ok(Math.abs(distance(p,nav.frontage(p))-10.9)<.1)
  load([road(46)])
  assert.deepEqual(nav.frontage(p),p)
})
