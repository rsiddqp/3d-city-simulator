import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import {createServer} from 'vite'

test('quality changes preserve the moving camera projection in every travel mode',async()=>{
 const server=await createServer({server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true}})
 try{
  const {DriveRenderer}=await server.ssrLoadModule('/@fs/'+process.cwd()+'/src/drive-renderer.ts')
  for(const [mode,fov] of Object.entries({walk:66,skate:70,bike:76,car:67})){
   const camera=new PerspectiveCamera(fov,16/9,.22,1300)
   const projection=camera.projectionMatrix.clone()
   let ratio=1,writes=0
   const renderer={getPixelRatio:()=>ratio,setDrawingBufferSize(_w:number,_h:number,r:number){ratio=r;writes++}}
   const view={camera,renderer,container:{clientWidth:1280,clientHeight:720},ratio}
   for(const scale of [.95,.9,.9,.925,1]){
    view.ratio=scale
    DriveRenderer.prototype.resize.call(view,true)
    assert.equal(camera.fov,fov,mode)
    assert.ok(camera.projectionMatrix.equals(projection),mode)
    assert.equal(ratio,scale)
   }
   assert.equal(writes,4)
   view.container.clientWidth=480
   DriveRenderer.prototype.resize.call(view,true)
   assert.equal(camera.aspect,480/720)
   assert.equal(camera.fov,fov)
   assert.ok(!camera.projectionMatrix.equals(projection))
  }
 }finally{await server.close()}
})
