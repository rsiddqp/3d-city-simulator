import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('the station and square scans are self-contained with embedded attribution',()=>{
 let bytes=0,triangles=0
 for(const name of ['flinders28','flinders29','flinders34','flinders35','square']){
  const file=readFileSync('public/precinct/'+name+'.glb')
  bytes+=file.length
  assert.equal(file.toString('ascii',0,4),'glTF')
  assert.equal(file.readUInt32LE(4),2)
  assert.equal(file.readUInt32LE(8),file.length)
  const doc=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)))
  assert.match(doc.asset.copyright,/City of Melbourne.*CC BY 4.0/)
  assert.ok(doc.extensionsRequired.includes('EXT_meshopt_compression'))
  assert.ok(Number.isInteger(doc.images[0].bufferView))
  assert.equal(doc.images[0].mimeType,'image/jpeg')
  assert.equal(doc.meshes.length,1)
  triangles+=doc.accessors[doc.meshes[0].primitives[0].indices].count/3
 }
 assert.ok(bytes<6*1024*1024)
 assert.ok(triangles>0&&triangles<180000)
})
