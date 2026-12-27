import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {CityDetail} from '../src/city-detail.ts'
import {quay,kingsPassage} from '../src/riverfront.ts'
import {inPolygon} from '../src/geo.ts'

const city=new CityDetail(JSON.parse(gunzipSync(readFileSync('public/city-detail.json.gz')).toString()))
function at(x:number,z:number,level=1){
 const p=quay(x,z)
 return city.nearBuildings(p,5).filter(f=>f.properties.render_min_height<=level&&f.properties.render_height>level&&f.geometry.type==='Polygon'&&inPolygon(p,f.geometry.coordinates)).map(f=>f.properties.structure_id)
}
test('Kings Way stays open below the connected Crown podium',()=>{
 assert(at(680,380).includes(811161))
 assert(at(798,320).includes(811161))
 assert(at(733,380,10.5).includes(811161))
 for(const lane of [[[741,446],[735,430],[729,412],[724,389],[718,357],[716,335]],[[725,329],[729,363],[738,406],[744,425],[751,441]]]){
  assert(kingsPassage(lane.map(([x,z])=>Object.values(quay(x,z)))))
  assert(!kingsPassage(lane.map(([x,z])=>Object.values(quay(x+50,z)))))
  for(let i=1;i<lane.length;i++){
   const [a,b]=lane[i-1],[u,w]=lane[i]
   for(let t=0;t<=1;t+=.05)for(const offset of [-8,0,8])assert.deepEqual(at(a+(u-a)*t+offset,b+(w-b)*t),[])
  }
 }
})
test('shared path clears the exhibition gallery, Clarendon canopy and Crown frontage',()=>{
 for(const [a,b,u,w] of [[322,570,348,549],[348,549,526,410],[570,399,635,356],[635,356,751,281],[658,342,932,163]]){
  for(let i=0;i<=300;i++){
   const x=a+(u-a)*i/300,z=b+(w-b)*i/300
   for(const offset of [-1.5,0,1.5])assert.deepEqual(at(x,z+offset),[],x+','+z)
  }
 }
 assert(at(526,410,8).includes(805197))
 assert(at(465,490).includes(805197))
 for(const [x,z] of [[542,397],[226,469],[795,252],[849,374],[266,479]])assert.deepEqual(at(x,z),[],x+','+z)
})
