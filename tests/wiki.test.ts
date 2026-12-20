import test from 'node:test'
import assert from 'node:assert/strict'
import { START, move } from '../src/geo.ts'
import { getWiki, nearest, starterPlaces } from '../src/wiki.ts'
test('Wiki feed fetches geographical results, caches them and reports the source', async t => {
  const store=new Map<string,string>()
  t.mock.method(globalThis,'fetch',async (url: string)=>{
    const parsed=new URL(url)
    assert.equal(parsed.searchParams.get('generator'),'geosearch')
    assert.equal(parsed.searchParams.get('ggscoord'),START.lat+'|'+START.lng)
    return new Response(JSON.stringify({query:{pages:{'123':{pageid:123,title:'Nearby place',extract:'Description',coordinates:[{lat:START.lat,lon:START.lng}]}}}}))
  })
  const existing=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>store.get(key)||null,setItem:(key:string,value:string)=>store.set(key,value)}})
  t.after(()=>existing?Object.defineProperty(globalThis,'localStorage',existing):Reflect.deleteProperty(globalThis,'localStorage'))
  const live=await getWiki(START,true)
  assert.equal(live.source,'live')
  assert.equal(live.places[0].title,'Nearby place')
  assert.equal(nearest(live.places,START)[0].meters,0)
  assert.equal((await getWiki(START)).source,'cache')
  assert.equal(nearest(live.places,move(START,0,800)).length,0)
})
test('Wiki fallback is clearly distinguished from live data', async t => {
  t.mock.method(globalThis,'fetch',async()=>{throw new Error('offline')})
  const result=await getWiki(START,true)
  assert.equal(result.source,'starter')
  assert.ok(nearest(starterPlaces(START).places,START).some(p=>p.title==='Flagstaff Gardens'))
})
