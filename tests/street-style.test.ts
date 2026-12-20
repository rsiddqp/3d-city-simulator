import test from 'node:test'
import assert from 'node:assert/strict'
import {validateStyleMin} from '@maplibre/maplibre-gl-style-spec'
import {installStreetStyle,setStreetDetail} from '../src/street-style.ts'
test('street-detail layers validate against the MapLibre style specification',()=>{
  const style:any={version:8,glyphs:'https://example.com/{fontstack}/{range}.pbf',sources:{openmaptiles:{type:'vector',tiles:['https://example.com/{z}/{x}/{y}.pbf']}},layers:[
    {id:'background',type:'background'},
    {id:'road_major_rail',type:'line',source:'openmaptiles','source-layer':'transportation'},
    {id:'bridge_major_rail',type:'line',source:'openmaptiles','source-layer':'transportation'},
    {id:'building-3d',type:'fill-extrusion',source:'openmaptiles','source-layer':'building'},
    {id:'highway-name-major',type:'symbol',source:'openmaptiles','source-layer':'transportation_name'}
  ]}
  const fake:any={getStyle:()=>style,addSource:(id:string,source:any)=>{style.sources[id]=source},getSource:(id:string)=>style.sources[id],getLayer:(id:string)=>style.layers.find((l:any)=>l.id===id),
    addLayer:(layer:any,before?:string)=>{const i=style.layers.findIndex((l:any)=>l.id===before);style.layers.splice(i<0?style.layers.length:i,0,layer)},
    setPaintProperty:(id:string,key:string,val:any)=>{const layer=fake.getLayer(id);layer.paint??={};if(val===null)delete layer.paint[key];else layer.paint[key]=val},
    setLayoutProperty:(id:string,key:string,val:any)=>{const layer=fake.getLayer(id);layer.layout??={};layer.layout[key]=val}}
  installStreetStyle(fake)
  assert.deepEqual(validateStyleMin(style).map(x=>x.message),[])
  assert.ok(fake.getLayer('city-street-asphalt'))
  assert.ok(fake.getLayer('city-transit-names'))
  setStreetDetail(fake,false);assert.equal(fake.getLayer('city-street-asphalt').layout.visibility,'none')
  setStreetDetail(fake,true);assert.equal(fake.getLayer('city-street-asphalt').layout.visibility,'visible')
})
