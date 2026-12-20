import type { Map, ExpressionSpecification, FilterSpecification } from 'maplibre-gl'

// Keep roads legible at walking-scale zoom. OpenFreeMap provides centerlines,
// not surveyed curb edges: the widths and markings below are illustrative.
const centerLat = -37.817
const pixelsPerMeter = (zoom: number) => 512 * 2 ** zoom / (40075016.686 * Math.cos(centerLat * Math.PI / 180))
const roadWidth = (extra: number): ExpressionSpecification =>
  ['+', ['match', ['get','class'], ['motorway','trunk'],16, ['primary','secondary'],13, 'tertiary',10, ['minor','street','street_limited'],8, 'service',4, 'track',3, 5], extra]
const pathWidth: ExpressionSpecification = ['match',['get','class'],'pedestrian',4, 'path',1.65,2]
const toPixels = (meters: number | ExpressionSpecification): ExpressionSpecification =>
  ['interpolate',['exponential',2],['zoom'],15,['*',meters,pixelsPerMeter(15)],23,['*',meters,pixelsPerMeter(23)]]
const lines: ExpressionSpecification = ['match',['geometry-type'],['LineString','MultiLineString'],true,false]
const drivable: ExpressionSpecification = ['match',['get','class'],['motorway','trunk','primary','secondary','tertiary','minor','street','street_limited','service','track'],true,false]
const pedestrian: ExpressionSpecification = ['match',['get','class'],['path','pedestrian'],true,false]
const major: ExpressionSpecification = ['match',['get','class'],['motorway','trunk','primary','secondary','tertiary'],true,false]
const tram: ExpressionSpecification = ['all',['==',['get','class'],'transit'],['match',['get','subclass'],['tram','light_rail'],true,false]]
const filter = (kind: ExpressionSpecification, bridge = false): FilterSpecification => ['all',lines,kind,bridge?['==',['get','brunnel'],'bridge']:['match',['get','brunnel'],['bridge','tunnel'],false,true]]
const highDetailLayers: string[] = []
export function installStreetStyle(map: Map) {
  if(!map.getSource('openmaptiles')) return
  const add = (id:string, condition:FilterSpecification, color:string, width:number|ExpressionSpecification, before:string|undefined, extra: Record<string,unknown> = {}) => {
    map.addLayer({id,type:'line',source:'openmaptiles','source-layer':'transportation',minzoom:17.6,
      filter:condition,layout:{'line-cap':'round','line-join':'round'},
      paint:{'line-color':color,'line-width':toPixels(width),...extra}},before)
    highDetailLayers.push(id)
  }
  const beforeRoad=map.getLayer('road_major_rail')?'road_major_rail':map.getLayer('building-3d')?'building-3d':undefined
  const beforeBridge=map.getLayer('bridge_major_rail')?'bridge_major_rail':map.getLayer('building-3d')?'building-3d':undefined
  for (const [prefix,bridge,before] of [['street',false,beforeRoad],['bridge',true,beforeBridge]] as const) {
    const base=filter(drivable,bridge)
    // Distinct layers avoid double curbs in the middle of intersecting roads.
    add('city-'+prefix+'-outer',base,'#898d82',roadWidth(5.4),before)
    add('city-'+prefix+'-sidewalk',base,'#d6cdb9',roadWidth(4.9),before)
    add('city-'+prefix+'-curb',base,'#ededdf',roadWidth(0.42),before)
    add('city-'+prefix+'-asphalt',base,'#59666a',roadWidth(0),before)
    add('city-'+prefix+'-centerline',filter(major,bridge),'#e1d8bb',0.12,before,{'line-dasharray':[22,22],'line-opacity':0.88})
    add('city-'+prefix+'-path-edge',filter(pedestrian,bridge),'#a5a290',['+',pathWidth,0.35],before)
    add('city-'+prefix+'-path',filter(pedestrian,bridge),'#e8d9b9',pathWidth,before)
    // Only draw paired rails for features identified as tram/light rail in source data.
    for(const side of [-1,1]) {
      add('city-'+prefix+'-rail-'+(side===-1?'l':'r'),filter(tram,bridge),'#363c3e',0.11,before,{'line-offset':toPixels(side*0.65)})
    }
  }
  if(map.getLayer('background')) map.setPaintProperty('background','background-color','#c9c7b7')
  if(map.getLayer('water')) map.setPaintProperty('water','fill-color','#5da3bc')
  if(map.getLayer('park')) {map.setPaintProperty('park','fill-color','#91bb78');map.setPaintProperty('park','fill-opacity',1)}
  for(const id of ['landcover_grass','landcover_wood']) if(map.getLayer(id)) {map.setPaintProperty(id,'fill-color',id.endsWith('wood')?'#729765':'#a4c88b');map.setPaintProperty(id,'fill-opacity',0.9)}
  if(map.getLayer('road_area_pattern')) {map.setPaintProperty('road_area_pattern','fill-pattern',null);map.setPaintProperty('road_area_pattern','fill-color','#e1d3b9')}
  if(map.getLayer('building-3d')){
    map.setPaintProperty('building-3d','fill-extrusion-opacity',1)
    map.setPaintProperty('building-3d','fill-extrusion-height',['max',['to-number',['get','render_height'],8],3])
    map.setPaintProperty('building-3d','fill-extrusion-base',['to-number',['get','render_min_height'],0])
    map.setPaintProperty('building-3d','fill-extrusion-color',['to-color',['get','colour'],['interpolate',['linear'],['to-number',['get','render_height'],8],3,['to-color','#b6a28c'],12,['to-color','#d7c1a5'],28,['to-color','#b6b7a9'],60,['to-color','#8d9eaa'],150,['to-color','#b5d0d8']]])
    map.setPaintProperty('building-3d','fill-extrusion-vertical-gradient',true)
  }
  // Visible transit stops from the actual POI layer, not invented routes.
  const stopFilter:FilterSpecification=['all',['match',['geometry-type'],['Point','MultiPoint'],true,false],['match',['get','subclass'],['tram_stop','bus_stop','train_station_entrance','station'],true,false]]
  map.addLayer({id:'city-transit-points',type:'circle',source:'openmaptiles','source-layer':'poi',minzoom:17.6,filter:stopFilter,paint:{'circle-radius':5,'circle-color':'#f2bd63','circle-stroke-color':'#32494d','circle-stroke-width':2}})
  highDetailLayers.push('city-transit-points')
  if(map.getStyle().glyphs){
    map.addLayer({id:'city-transit-names',type:'symbol',source:'openmaptiles','source-layer':'poi',minzoom:18,filter:stopFilter,layout:{'text-field':['coalesce',['get','name_en'],['get','name'],['match',['get','subclass'],'tram_stop','Tram stop','bus_stop','Bus stop','Train station']],'text-font':['Noto Sans Regular'],'text-size':13,'text-anchor':'top','text-offset':[0,.75],'text-pitch-alignment':'viewport','text-max-width':12},paint:{'text-color':'#ffdb8d','text-halo-color':'#35464a','text-halo-width':2}})
    highDetailLayers.push('city-transit-names')
  }
  if(map.getStyle().glyphs) {
    map.addSource('city-street-labels',{type:'geojson',data:{type:'FeatureCollection',features:[]}})
    map.addLayer({id:'city-street-labels',type:'symbol',source:'city-street-labels',minzoom:17.6,
      layout:{'text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-size':15,'text-anchor':'center','text-pitch-alignment':'viewport','text-rotation-alignment':'viewport','text-max-width':16},
      paint:{'text-color':'#f6f0df','text-halo-color':'#35464a','text-halo-width':2}})
    highDetailLayers.push('city-street-labels')
  }
  // Parallel ground names remain readable in pitch; prominent labels face camera.
  for(const id of ['highway-name-path','highway-name-minor','highway-name-major']) {
    if(!map.getLayer(id)) continue
    map.setLayoutProperty(id,'text-size',['interpolate',['linear'],['zoom'],15,13,18,15,22,17])
    map.setLayoutProperty(id,'text-pitch-alignment','viewport')
    map.setPaintProperty(id,'text-color','#f6f0df')
    map.setPaintProperty(id,'text-halo-color','#35464a')
    map.setPaintProperty(id,'text-halo-width',1.75)
    map.setLayoutProperty(id,'symbol-spacing',500)
  }
}
export function setStreetDetail(map: Map, enabled: boolean) {
  for(const id of ['highway-name-path','highway-name-minor','highway-name-major','highway-shield-non-us','highway-shield-us-interstate','highway-shield-us-state','road_shield_us','road_one_way_arrow','road_one_way_arrow_opposite','poi_r20','poi_r7','poi_r1','poi_transit']) if(map.getLayer(id))map.setLayoutProperty(id,'visibility',id.startsWith('poi_')?'none':enabled?'none':'visible')
  for(const id of highDetailLayers) if(map.getLayer(id)) map.setLayoutProperty(id,'visibility',enabled?'visible':'none')
  for(const id of ['highway-name-path','highway-name-minor','highway-name-major']) if(map.getLayer(id)) {
    map.setPaintProperty(id,'text-color',enabled?'#f6f0df':'#35464a')
    map.setPaintProperty(id,'text-halo-color',enabled?'#35464a':'#f9f7eb')
  }
}
