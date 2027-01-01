import {cycleKind} from './cycle-path.ts'
import type { Map as MapLibreMap, MapGeoJSONFeature } from 'maplibre-gl'
import { distance, move, type Location } from './geo.ts'
import type { Landmark } from './wiki'
import { categories,type Place } from './places.ts'
type XY = [number,number]
type Shape = { kind:'water'|'park'|'building'|'road'|'path'|'cycle'; points: number[][][] }
const radius=145
function relative(p:Location,c:number[]): XY {return [(c[0]-p.lng)*111195*Math.cos(p.lat*Math.PI/180),-(c[1]-p.lat)*111195]}
function segmentDistance(p:Location,a:number[],b:number[]): number {
  const [x,y]=relative(p,a),[xx,yy]=relative(p,b), dx=xx-x,dy=yy-y
  const t=Math.max(0,Math.min(1,(-x*dx-y*dy)/(dx*dx+dy*dy||1)))
  return Math.hypot(x+t*dx,y+t*dy)
}
export function pathDistance(p:Location, coords:number[][]): number {
  let result=Infinity
  for(let i=1;i<coords.length;i++)result=Math.min(result,segmentDistance(p,coords[i-1],coords[i]))
  return result
}
function lines(f:MapGeoJSONFeature):number[][][]{
  const g=f.geometry
  return g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[]
}
function polygons(f:MapGeoJSONFeature):number[][][][]{
  const g=f.geometry
  return g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]
}
function near(p:Location, points:number[][]):boolean{
  if(!points.length)return false
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity
  for(const c of points){const [x,y]=relative(p,c);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}
  return minX<radius+125 && maxX>-radius-60 && minY<radius+125 && maxY>-radius-60
}
export function bearing(from:Location,to:Location) {
  const [x,y]=relative(from,[to.lng,to.lat])
  return (Math.atan2(x,-y)*180/Math.PI+360)%360
}
export class NavigationMap {
  private canvas: HTMLCanvasElement
  private ctx:CanvasRenderingContext2D|null
  private frontages=new Map<string,{line:number[][],cls:string}[]>()
  private names:MapGeoJSONFeature[]=[]
  private shapes:Shape[]=[]
  private anchor?:Location
  private map:MapLibreMap
  constructor(map:MapLibreMap,canvas:HTMLCanvasElement){this.map=map;this.canvas=canvas;this.ctx=canvas.getContext('2d')}
  refresh(p:Location) {
    if(!this.map.getSource('openmaptiles')) return
    const data=(name:string)=>{try{return this.map.querySourceFeatures('openmaptiles',{sourceLayer:name})}catch{return []}}
    for(const _ of this.prepare(p,data)){}
  }
  *prepare(p:Location,data:(name:string)=>MapGeoJSONFeature[]){
    const shapes:Shape[]=[],frontages=new Map<string,{line:number[][],cls:string}[]>()
    let count=0
    for(const [layer,kind] of [['water','water'],['park','park'],['building','building']] as const){
      for(const f of data(layer)){
        if(++count%128===0)yield
        for(const poly of polygons(f)) if(near(p,poly[0]))shapes.push({kind,points:poly})
      }
    }
    for(const f of data('transportation')){
      if(++count%96===0)yield
      if(f.properties?.brunnel==='tunnel')continue
      const cls=String(f.properties?.class)
      if(!['motorway','trunk','primary','secondary','tertiary','minor','street','street_limited','service','track','path','pedestrian','cycleway'].includes(cls))continue
      for(const line of lines(f)){
        if(near(p,line))shapes.push({kind:cycleKind(f.properties)?'cycle':['path','pedestrian','cycleway'].includes(cls)?'path':'road',points:[line]})
        if(line.length<2||['motorway','trunk','track','cycleway'].includes(cls))continue
        // Expand by at least 45 m at Melbourne latitudes so a single cell
        // includes every eligible road, even across a cell boundary.
        let west=Infinity,east=-Infinity,south=Infinity,north=-Infinity
        for(const [x,y] of line){
          west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,y);north=Math.max(north,y)
        }
        const entry={line,cls}
        for(let x=Math.floor(west*1000-.53);x<=Math.floor(east*1000+.53);x++)
          for(let y=Math.floor(south*1000-.41);y<=Math.floor(north*1000+.41);y++){
            const key=x+':'+y,list=frontages.get(key)??[]
            list.push(entry);frontages.set(key,list)
          }
      }
    }
    const names:MapGeoJSONFeature[]=[]
    for(const f of data('transportation_name')){
      if(++count%128===0)yield
      if((f.properties?.name||f.properties?.name_en)&&lines(f).some(line=>near(p,line)))names.push(f)
    }
    this.anchor={...p};this.shapes=shapes;this.frontages=frontages;this.names=names
  }
  frontage(p:Location):Location {
    let best:{point:Location;meters:number;cls:string}|undefined
    const key=Math.floor(p.lng*1000)+':'+Math.floor(p.lat*1000)
    for(const {line,cls} of this.frontages.get(key)??[]){
      const candidate=closestOnPath(p,line)
      if(candidate&&candidate.meters<45&&(!best||candidate.meters<best.meters))best={...candidate,cls}
    }
    if(!best||best.meters<3)return p
    const width=['primary','secondary'].includes(best.cls)?8:['tertiary'].includes(best.cls)?6.2:['path','pedestrian'].includes(best.cls)?1.5:5.1
    return move(best.point,bearing(best.point,p),Math.min(width,best.meters))
  }
  street(p:Location):string | undefined{
    let best=45,street:string|undefined
    for(const f of this.names){
      if(f.properties?.brunnel==='tunnel')continue
      for(const line of lines(f)){
        if(!near(p,line))continue
        const dist=pathDistance(p,line)
        if(dist<best){best=dist;street=String(f.properties?.name_en||f.properties?.name)}
      }
    }
    return street
  }
  streetLabels(p:Location,heading:number) {
    const probe=move(p,heading,40), labels=new Map<string,{point:Location;meters:number}>()
    for(const f of this.names){
      const name=String(f.properties?.name_en||f.properties?.name||'')
      if(!name||/entrance|exit/i.test(name)||f.properties?.brunnel==='tunnel')continue
      for(const line of lines(f)){
        const point=closestOnPath(probe,line)
        if(point&&point.meters<115&&(!labels.has(name)||point.meters<labels.get(name)!.meters))labels.set(name,point)
      }
    }
    return [...labels].sort((a,b)=>a[1].meters-b[1].meters).slice(0,5).map(([name,{point}])=>({type:'Feature' as const,properties:{name},geometry:{type:'Point' as const,coordinates:[point.lng,point.lat]}}))
  }
  draw(p:Location, heading:number,places:Landmark[],target?:Landmark,trail:Location[]=[],parkedCar?:Location){
    const ctx=this.ctx;if(!ctx)return
    const size=this.canvas.width, scale=size/(radius*2), mid=size/2
    if(!this.anchor)this.refresh(p)
    ctx.clearRect(0,0,size,size);ctx.fillStyle='#273a3c';ctx.fillRect(0,0,size,size)
    const xy=(c:number[])=>{const [x,y]=relative(p,c);return [mid+x*scale,mid+y*scale] as XY}
    const path=(points:number[][],close:boolean)=>{
      if(!points.length)return
      points.forEach((c,i)=>{const [x,y]=xy(c);i?ctx.lineTo(x,y):ctx.moveTo(x,y)})
      if(close)ctx.closePath()
    }
    for(const kind of ['water','park','building','road','path','cycle'] as const){
      for(const s of this.shapes){
        if(s.kind!==kind)continue
        ctx.beginPath();for(const points of s.points)path(points,kind!=='road'&&kind!=='path'&&kind!=='cycle')
        if(kind==='road'||kind==='path'||kind==='cycle') {
          ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=kind==='cycle'?'#6aebc0':kind==='road'?'#a0a9a1':'#647d70';ctx.lineWidth=kind==='cycle'?2.3*size/200:kind==='road'?3.2*size/200:1.4*size/200;ctx.stroke()
        } else { ctx.fillStyle=kind==='water'?'#467e96':kind==='park'?'#456c50':'#536463';ctx.fill('evenodd') }
      }
    }
    if(trail.length>1){ctx.beginPath();path(trail.map(x=>[x.lng,x.lat]),false);ctx.strokeStyle='#8fe2bc91';ctx.lineWidth=2;ctx.setLineDash([3,5]);ctx.stroke();ctx.setLineDash([])}
    for(const place of places){const [x,y]=xy([place.location.lng,place.location.lat]);ctx.fillStyle='category' in place?categories[(place as Place).category].color:'#68c6aa';ctx.beginPath();ctx.arc(x,y,3.0*size/200,0,Math.PI*2);ctx.fill()}
    if(parkedCar){const [x,y]=xy([parkedCar.lng,parkedCar.lat]);ctx.fillStyle='#80b9df';ctx.strokeStyle='#153948';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(x-5,y-7,10,14,3);ctx.fill();ctx.stroke()}
    if(target){
      let [x,y]=xy([target.location.lng,target.location.lat])
      const d=Math.hypot(x-mid,y-mid), max=mid-12
      if(d>max){x=mid+(x-mid)/d*max;y=mid+(y-mid)/d*max}
      ctx.strokeStyle='#f1bd65';ctx.lineWidth=2.5;ctx.setLineDash([6,4]);ctx.beginPath();ctx.moveTo(mid,mid);ctx.lineTo(x,y);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#f1bd65';ctx.beginPath();ctx.arc(x,y,5,0,Math.PI*2);ctx.fill()
    }
    ctx.save();ctx.translate(mid,mid);ctx.rotate(heading*Math.PI/180)
    ctx.fillStyle='#84e5c12b';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,mid*.64,-Math.PI*0.72,-Math.PI*0.28);ctx.closePath();ctx.fill()
    ctx.fillStyle='#8fe2bc';ctx.strokeStyle='#142528';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(7,8);ctx.lineTo(0,4);ctx.lineTo(-7,8);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore()
    ctx.fillStyle='#d9e8e4';ctx.font='bold '+(size/12)+'px system-ui';ctx.textAlign='center';ctx.fillText('N',mid,17*size/200)
    ctx.strokeStyle='#d9e8e4';ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(12,size-12);ctx.lineTo(12+50*scale,size-12);ctx.stroke();ctx.textAlign='left';ctx.font=(size/17)+'px system-ui';ctx.fillText('50 m',12,size-19)
  }
}

export function closestOnPath(p:Location,coords:number[][]): {point:Location;meters:number}|undefined {
  let best: {point:Location;meters:number}|undefined
  for(let i=1;i<coords.length;i++){
    const a=coords[i-1],b=coords[i], [x,y]=relative(p,a),[xx,yy]=relative(p,b)
    const dx=xx-x,dy=yy-y,k=Math.max(0,Math.min(1,(-x*dx-y*dy)/(dx*dx+dy*dy||1)))
    const meters=Math.hypot(x+k*dx,y+k*dy)
    if(!best||meters<best.meters)best={point:{lng:a[0]+k*(b[0]-a[0]),lat:a[1]+k*(b[1]-a[1])},meters}
  }
  return best
}

// The location panel accepts only map data, never a nearby article title.
export function locationLabel(p:Location,street?:string){
 const gardens=p.lng>144.9534&&p.lng<144.95576&&p.lat>-37.81225&&p.lat< -37.8086
 const name=street?.trim()
 return {
  title:gardens?'Flagstaff Gardens':name||'Melbourne',
  context:gardens&&name?'Nearest street: '+name:'Melbourne, Australia'
 }
}
