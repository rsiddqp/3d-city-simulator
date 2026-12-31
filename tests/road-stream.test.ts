import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {createServer} from 'vite'
import {refreshRoads} from '../src/road-stream.ts'
import {clip} from '../src/tile.ts'
import type {StreetSegment} from '../src/streets.ts'
import {deckHeight} from '../src/elevation.ts'

test('late bridge data repairs both neighbours, survives a partial query and expires at distance',()=>{
 const p={lng:145-22.5*192/88000,lat:-38+105*192/111195}
 const span:StreetSegment={a:{...p,lng:p.lng-.0005},b:{...p,lng:p.lng+.0005},key:'bridge',kind:'road',width:12,heading:90,length:88,bridge:true}
 const first=refreshRoads([],[span],p)
 assert.deepEqual(first.dirty,new Set(['-23,-105','-22,-105']))
 const next=refreshRoads(first.segments,[],p)
 assert(next.decks.includes(span))
 assert.equal(next.dirty.size,0)
 assert.equal(refreshRoads(next.segments,[span],p).dirty.size,0)
 assert.equal(refreshRoads(next.segments,[],{...p,lat:p.lat+.02}).segments.length,0)
})

test('Collins and Bourke have continuous rendered decks before map features arrive',async()=>{
 const server=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
 try{
  const {DriveWorld}=await server.ssrLoadModule('/@fs/'+process.cwd()+'/src/drive-world.ts')
  const keys='road sidewalk curb path rail cycle shared pier bluestone median grass water paint wire lettering plaza trim glass display metro acmi stationEntrance federation sandstone slate zinc roof copper'.split(' ')
  const data={buildings:[],transport:[],parks:[],water:[],segments:[]}
  const decks=refreshRoads([],[],{lng:144.95,lat:-37.82}).decks
  assert.equal(decks.length,2)
  for(const deck of decks){
   const tiles=new Map<string,THREE.Mesh>()
   for(let i=1;i<deck.length;i++){
    const f=i/deck.length
    const x=(deck.a.lng+(deck.b.lng-deck.a.lng)*f-145)*88000
    const z=-(deck.a.lat+(deck.b.lat-deck.a.lat)*f+38)*111195
    const u=Math.round(x/192)*192,v=Math.round(z/192)*192,key=u+','+v
    if(!tiles.has(key)){
     const job=DriveWorld.build(data,{lng:145+u/88000,lat:-38-v/111195},keys)
     let result=job.next()
     while(!result.done)result=job.next()
     const b=clip(result.value.batches[deck.kind==='road'?'road':'sidewalk'])
     const geometry=new THREE.BufferGeometry()
     geometry.setAttribute('position',new THREE.Float32BufferAttribute(b.positions,3))
     tiles.set(key,new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide})))
    }
    const ray=new THREE.Raycaster(new THREE.Vector3(x-u,30,z-v),new THREE.Vector3(0,-1,0))
    const hit=ray.intersectObject(tiles.get(key)!)[0]
    assert(hit&&Math.abs(hit.point.y-deckHeight(deck,i))<.2,deck.key+' at '+i+'m')
   }
   assert(tiles.size>=2)
  }
 }finally{await server.close()}
})

test('roads and deck edges remain visible when scenery exhausts the mobile budget',async()=>{
 const server=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
 try{
  const {DriveWorld}=await server.ssrLoadModule('/@fs/'+process.cwd()+'/src/drive-world.ts')
  const camera=new THREE.PerspectiveCamera(65,.5,.22,1300)
  camera.updateMatrixWorld()
  const group=new THREE.Group()
  group.position.z=-120
  const geometry=new THREE.BoxGeometry()
  geometry.computeBoundingSphere()
  geometry.setDrawRange(0,3000)
  for(const name of [...Array(251).fill('old'),'road','sidewalk','curb','rail']){
   const mesh=new THREE.Mesh(geometry)
   mesh.name=name
   group.add(mesh)
  }
  const world={compact:true,tiles:new Map([['tile',{group}]]),ordered:[],frustum:new THREE.Frustum(),projection:new THREE.Matrix4(),sphere:new THREE.Sphere()}
  for(const preset of ['High','Medium','Low']){
   DriveWorld.prototype.limit.call(world,camera,preset,32)
   assert(group.children.slice(-4).every(o=>o.visible))
   assert.equal(group.children.filter(o=>o.visible).length,185)
  }
 }finally{await server.close()}
})
