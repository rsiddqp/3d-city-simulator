import {perf,mark} from './perf.ts'
import {TyreTrail} from './tyre-trail'
import * as THREE from 'three'
import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethod, type Map } from 'maplibre-gl'
import type { Location } from './geo'
import { StreetTrees } from './trees'
import { StreetFurniture } from './furniture'
import { CityTraffic } from './traffic'
import { Facades } from './facades'
import { PlayerVehicle } from './vehicle'
import { UrbanDetail } from './urban'
import { StorefrontSigns } from './storefronts'
import type { Place } from './places'
import { streetSegments,type StreetSegment } from './traffic'
import type { VehicleState } from './driving'
import { DriveRenderer } from './drive-renderer'
import type { WorldData } from './drive-world'
import type {CityDetail} from './city-detail'
import type { MapGeoJSONFeature } from 'maplibre-gl'
import type {CityEnvironment} from './live-city'
import type {ActivitySample} from './traffic-sim'
export class AvatarLayer implements CustomLayerInterface {
  id = 'walking-avatar'
  type = 'custom' as const
  renderingMode = '3d' as const
  private map?: Map
  private renderer?: THREE.WebGLRenderer
  private driveRenderer?: DriveRenderer
  private camera = new THREE.Camera()
  private scene = new THREE.Scene()
  private ambient=new THREE.HemisphereLight(0xe6f2ff,0x85786b,1.65)
  private sun=new THREE.DirectionalLight(0xfff1db,2.5)
  private environment?:CityEnvironment
  private headlight=new THREE.SpotLight(0xffeed0,0,42,Math.PI/5,.66,1.5)
  private headTarget=new THREE.Object3D()
  private night=0
  private trees = new StreetTrees()
  private furniture = new StreetFurniture()
  private traffic = new CityTraffic()
  private facades = new Facades()
  private trail=new TyreTrail()
  private vehicle = new PlayerVehicle()
  private urban = new UrbanDetail()
  private storefronts = new StorefrontSigns()
  private avatar = new THREE.Group()
  private body = new THREE.Group()
  private skateboard = new THREE.Group()
  private skating=false
  private legs: THREE.Group[] = []
  private arms: THREE.Group[] = []
  private heading = 0
  private step = 0
  private position: Location
  private walking = false
  private running = false
  constructor(position: Location) {
    this.position = position
    const skin = new THREE.MeshStandardMaterial({color: 0xc58c67, roughness: 0.85})
    const jacket = new THREE.MeshStandardMaterial({color: 0x176e5c, roughness: 0.9})
    const dark = new THREE.MeshStandardMaterial({color: 0x202d37, roughness: 1})
    const shoes = new THREE.MeshStandardMaterial({color: 0xf2eadb, roughness: 0.8})
    const hair = new THREE.MeshStandardMaterial({color: 0x2a211c, roughness: 1})
    const backpack = new THREE.MeshStandardMaterial({color: 0xc98b47, roughness: 0.9})
    const mesh = (parent: THREE.Group, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const object = new THREE.Mesh(g, m); object.position.set(x,y,z); parent.add(object); return object
    }
    this.avatar.add(this.body)
    const deck=new THREE.Mesh(new THREE.BoxGeometry(.25,.055,.86),new THREE.MeshStandardMaterial({color:0xdba637,roughness:.85}))
    deck.position.y=.105;this.skateboard.add(deck)
    const grip=new THREE.Mesh(new THREE.BoxGeometry(.23,.012,.82),dark);grip.position.y=.138;this.skateboard.add(grip)
    for(const x of [-.129,.129])for(const z of [-.27,.27]){
      const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.052,.052,.045,12),shoes);wheel.rotation.z=Math.PI/2;wheel.position.set(x,.052,z);this.skateboard.add(wheel)
    }
    this.skateboard.visible=false;this.avatar.add(this.skateboard)
    mesh(this.body, new THREE.CapsuleGeometry(0.21, 0.34, 4, 8), jacket, 0, 1.14, 0).scale.z = 0.65
    mesh(this.body, new THREE.BoxGeometry(0.28,0.36,0.18), backpack, 0, 1.18, 0.16)
    mesh(this.body, new THREE.SphereGeometry(0.155, 12, 8), skin, 0, 1.56, -0.01)
    mesh(this.body, new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI*2, 0, Math.PI*0.54), hair, 0, 1.58, 0)
    mesh(this.body, new THREE.BoxGeometry(0.26,0.20,0.20), dark, 0, 0.8, 0)
    for (const side of [-1,1]) {
      const leg = new THREE.Group(); leg.position.set(side*0.105,0.79,0); this.body.add(leg); this.legs.push(leg)
      mesh(leg, new THREE.CapsuleGeometry(0.085,0.50,4,8), dark,0,-0.33,0)
      mesh(leg,new THREE.BoxGeometry(0.16,0.11,0.29),shoes,0,-0.735,-0.055)
      const arm = new THREE.Group(); arm.position.set(side*0.24,1.35,0); this.body.add(arm); this.arms.push(arm)
      mesh(arm,new THREE.CapsuleGeometry(0.075,0.32,4,8),jacket,0,-0.22,0)
      mesh(arm,new THREE.SphereGeometry(0.071,8,6),skin,0,-0.48,0)
    }
    // A small ground ring maintains player visibility at wider camera distances.
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.48,0.53,40), new THREE.MeshBasicMaterial({ color: 0x1e9278, side: THREE.DoubleSide, transparent:true,opacity:0.35,depthWrite:false }))
    ring.rotation.x = -Math.PI/2; ring.position.y = 0.025; this.avatar.add(ring);ring.visible=false
    const shadowCanvas=document.createElement("canvas");shadowCanvas.width=shadowCanvas.height=32;const ctx=shadowCanvas.getContext("2d")!;const gr=ctx.createRadialGradient(16,16,1,16,16,16);gr.addColorStop(0,"rgba(0,0,0,.55)");gr.addColorStop(1,"rgba(0,0,0,0)");ctx.fillStyle=gr;ctx.fillRect(0,0,32,32);const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1.1,1.1),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.025;this.avatar.add(shadow)
    this.scene.add(this.trees.group, this.furniture.group, this.traffic.group, this.facades.group, this.urban.group, this.storefronts.group, this.vehicle.group,this.trail.mesh, this.avatar, this.ambient)
    this.sun.position.set(5,10,-7).setLength(410);this.headlight.target=this.headTarget;this.scene.add(this.sun,this.headlight,this.headTarget)
  }
  onAdd(map: Map, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map
    this.renderer = new THREE.WebGLRenderer({canvas:map.getCanvas(), context:gl as WebGL2RenderingContext,antialias:true})
    this.renderer.autoClear = false
    void this.trees.load().then(()=>{this.trees.update(this.position);map.triggerRepaint()})
  }
  update(position: Location, heading: number, walking: boolean, running: boolean, delta: number, cameraHeading=heading) {
    this.position = position; this.trees.update(position,delta); this.furniture.update(position); const t=perf?performance.now():0;this.traffic.update(position,delta,cameraHeading,this.nativeDriving);if(perf)mark('traffic',t);if(!this.driveRenderer?.enabled)this.facades.update(position);this.urban.update(position);this.storefronts.update(position); this.heading = heading; this.walking = walking; this.running = running
    if (walking&&!this.skating) this.step += delta * (running ? 12 : 8)
    const stride = walking&&!this.skating ? Math.sin(this.step) * (running ? 0.7 : 0.48) : 0
    this.legs[0].rotation.x = stride; this.legs[1].rotation.x = -stride
    this.arms[0].rotation.x = -stride; this.arms[1].rotation.x = stride
    this.body.position.y = this.skating?.125:walking ? Math.abs(Math.sin(this.step))*0.045 : 0
    this.body.rotation.y=this.skating?.95:0
    if(this.skating){
      this.legs[0].rotation.x=.10;this.legs[1].rotation.x=-.13
      this.arms[0].rotation.z=.38;this.arms[1].rotation.z=-.38
    }else{this.arms[0].rotation.z=0;this.arms[1].rotation.z=0}
    this.avatar.rotation.y = -heading * Math.PI / 180
    if (!this.driveRenderer?.enabled && (this.walking||this.traffic.group.visible)) this.map?.triggerRepaint()
  }
  private floor=0
  private slope=0
  setFloor(y:number,grade:number,ceiling:number,jump:number){
    this.floor=y;this.slope=grade
    this.traffic.setPlayerHeight(y)
    this.avatar.position.y=y+jump
    this.skateboard.rotation.x=Math.atan(grade)
    if(this.driveRenderer){
      this.driveRenderer.elevation=y
      this.driveRenderer.grade=grade
      this.driveRenderer.ceiling=ceiling
    }
  }
  setLift(y:number){this.avatar.position.y=y}
  setSkateboard(enabled:boolean){this.setLift(0);this.skating=enabled;this.skateboard.visible=enabled}
  shopAnchor(id:string){return this.storefronts.anchors.get(id)}
  *setFurniture(features:MapGeoJSONFeature[],occupied:(p:Location)=>boolean) { this.trees.setLanes(occupied);yield* this.furniture.receive(features,this.position,occupied);if(!this.driveRenderer?.enabled)this.map?.triggerRepaint() }
  setFacades(features:MapGeoJSONFeature[]){if(!this.driveRenderer?.enabled)this.facades.receive(features,this.position)}
  setStorefronts(places:Place[],features:MapGeoJSONFeature[]){return this.storefronts.receive(places,features,{...this.position})}
  *setTraffic(features:MapGeoJSONFeature[],blocked:(p:Location)=>boolean,detail?:CityDetail,heading=0,segments?:StreetSegment[],lanes?:ReturnType<typeof import('./driving.ts').laneIndex>){
    if(segments)this.trees.flocks.seedPaths(this.position,segments,p=>blocked(p)||!!detail?.road(p))
    yield* this.traffic.receive(features,this.position,blocked,detail,heading,segments,lanes)
    yield
    this.urban.receive(segments??streetSegments(features,this.position,260),this.position,p=>blocked(p)||!!detail?.road(p))}
  setBike(bike?:import('./bike').Bike){
    if(this.driveRenderer)this.driveRenderer.bike=bike
    if(bike){
      this.avatar.visible=false
      const h=bike.heading*Math.PI/180
      this.headlight.intensity=this.night*48
      this.headlight.position.set(0,this.floor+1,0)
      this.headTarget.position.set(Math.sin(h)*13,this.floor+.05+this.slope*13,-Math.cos(h)*13)
    }
  }
  setVehicle(car:VehicleState|undefined,driving:boolean,dt:number,braking:boolean){
    this.trail.update(driving?car:undefined,dt,braking,this.floor)
    if(this.driveRenderer)this.driveRenderer.car=driving?car:undefined
    this.avatar.visible=!driving;this.headlight.intensity=driving&&car?this.night*95:0;if(driving&&car){const h=car.heading*Math.PI/180;this.headlight.position.set(Math.sin(h)*1.9,this.floor+.7+this.slope*1.9,-Math.cos(h)*1.9);this.headTarget.position.set(Math.sin(h)*21,this.floor+.05+this.slope*21,-Math.cos(h)*21)}this.traffic.setPlayerCar(car?.position);this.vehicle.update(car,this.position,dt,braking);if(car&&driving){this.vehicle.group.position.y+=this.floor+this.vehicle.bump(car);this.vehicle.group.rotation.set(Math.atan(this.slope),-car.heading*Math.PI/180,0,"YXZ")};if(!this.driveRenderer?.enabled)this.map?.triggerRepaint()}
  setEnvironment(env:CityEnvironment){
    this.environment=env
    const d=env.daylight,night=1-d;this.night=night;this.trees.daylight=d
    this.ambient.color.set(0xb1c5ec).lerp(new THREE.Color(0xe6f2ff),d)
    this.ambient.groundColor.set(0x596272).lerp(new THREE.Color(0x85786b),d)
    this.ambient.intensity=.85+d*.80
    this.sun.color.set(0xfff1db).lerp(new THREE.Color(0xffb47a),env.twilight*.65)
    this.sun.intensity=.14+2.36*d*(1-env.cloud*.66)
    const az=env.azimuth*Math.PI/180,el=Math.max(3,env.altitude)*Math.PI/180
    this.sun.position.set(Math.sin(az)*Math.cos(el)*20,Math.sin(el)*20,-Math.cos(az)*Math.cos(el)*20).setLength(410)
    this.urban.setNight(night);this.vehicle.setNight(night);this.traffic.setAtmosphere(night,env.rain)
    if(this.driveRenderer)this.driveRenderer.setEnvironment(env)
    if(!this.driveRenderer?.enabled)this.map?.triggerRepaint()
  }
  setActivitySamples(car:ActivitySample[],pedestrian:ActivitySample[]){this.traffic.setActivitySamples(car,pedestrian)}
  setTramDensity(value:number){this.traffic.setTramDensity(value)}
  setCarDensity(value:number){this.traffic.setCarDensity(value,this.position)}
  setCrowdDensity(value:number){this.traffic.setDensity(value,this.position)}
  occupiedForSummon(p:Location){return this.traffic.occupiedForSummon(p)}
  pedestrianNear(talk=false){return this.traffic.pedestrianNear(this.position,talk)}
  nearestTram(p:Location){return this.traffic.nearestTram(p)}
  goldPaint(on:boolean){this.vehicle.gold=on}
  trafficCounts(){return this.traffic.counts()}
  trafficImpact(previous:Location,next:Location,heading:number,speed:number){return this.traffic.impact(previous,next,heading,speed)}
  trafficSignal(p:Location,h:number){return this.traffic.signal(p,h)}
  setWorldDetail(visible:boolean) { this.trees.setVisible(visible);this.furniture.group.visible=visible;this.traffic.group.visible=visible;this.facades.group.visible=visible&&!this.nativeDriving;this.urban.group.visible=visible;this.storefronts.group.visible=visible;this.vehicle.group.visible=visible;this.avatar.visible=visible; this.map?.triggerRepaint() }
  private ensureRenderer(){
    if(!this.driveRenderer)this.driveRenderer=new DriveRenderer(this.scene,document.getElementById('drive-viewport')!,()=>{this.stopDriving();window.dispatchEvent(new Event('drive-renderer-lost'))})
    return this.driveRenderer
  }
  *prepareDriving(data:WorldData,p:Location){
    try{yield* this.ensureRenderer().world.prepare(data,p)}
    catch(error){console.warn('Could not prepare the 3D view',error)}
  }
  startDriving(data:WorldData,heading:number,wide:boolean,driving=true){
    try{
      const renderer=this.ensureRenderer()
      if(!renderer.start(data,this.position,heading,wide,driving))return false
      if(this.environment)renderer.setEnvironment(this.environment)
      this.facades.group.visible=false;this.avatar.visible=!driving
      // Avoid duplicate surface meshes in the dedicated driving terrain.
      this.urban.setDriving(true);this.map?.triggerRepaint();return true
    }catch(error){console.warn('Dedicated driving view unavailable; using map view',error);this.stopDriving();return false}
  }
  stopDriving(){this.driveRenderer?.stop();this.facades.group.visible=true;this.urban.setDriving(false)}
  hitsRail(p:Location,height:number){
    return !!this.driveRenderer?.enabled&&this.driveRenderer.world.blocks(p,height)
  }
  get activeDecks(){return this.driveRenderer?.enabled?this.driveRenderer.world.activeDecks:undefined}
  get nativeDriving(){return !!this.driveRenderer?.enabled}
  refreshDriving(data:WorldData){this.driveRenderer?.refresh(data,this.position)}
  drawDriving(heading:number,speed:number,wide:boolean,dt:number,blocked:(p:Location)=>boolean,rawDt?:number,driving=true){this.driveRenderer?.render(this.position,heading,speed,wide,dt,blocked,rawDt,driving)}
  cycleDriveQuality(){return this.driveRenderer?.cycleQuality()}
  projectDriving(p:Location,height=2){return this.driveRenderer?.project(p,this.position,height)}
  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, matrix: Parameters<CustomRenderMethod>[1]) {
    if(!this.renderer||this.driveRenderer?.enabled) return
    const c = MercatorCoordinate.fromLngLat(this.position, 0.18)
    const scale = c.meterInMercatorCoordinateUnits()
    const transform = new THREE.Matrix4().makeTranslation(c.x,c.y,c.z)
      .scale(new THREE.Vector3(scale,-scale,scale))
      .multiply(new THREE.Matrix4().makeRotationX(Math.PI/2))
    this.camera.projectionMatrix.fromArray(Array.from(matrix)).multiply(transform)
    this.renderer.resetState()
    this.renderer.render(this.scene,this.camera)
  }
  onRemove() {
    this.driveRenderer?.dispose()
    this.scene.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose()
        for (const mat of Array.isArray(object.material)?object.material:[object.material]) mat.dispose()
      }
    })
    this.renderer?.dispose()
  }
}
