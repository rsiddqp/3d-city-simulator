import assert from 'node:assert/strict'
import test from 'node:test'
import {stationShell,wave} from '../src/southern-cross.ts'
import {WallCoverage} from '../src/wall-coverage.ts'

test('coincident wall strips are emitted once, including reversed partial overlaps',()=>{
 const a={x:13.72,y:-42},b={x:-38.9,y:-11}
 const walls=new WallCoverage()
 assert.deepEqual(walls.claim(a,b,5,10),[[5,10]])
 assert.deepEqual(walls.claim(b,a,7,8),[])
 assert.deepEqual(walls.claim(b,a,3,15),[[3,5],[10,15]])
 assert.deepEqual(walls.claim(a,b,0,20),[[0,3],[15,20]])
 assert.deepEqual(walls.claim(a,b,0,20),[])
 assert.deepEqual(walls.claim(a,{x:b.x+.2,y:b.y},0,20),[[0,20]])
})

test('one continuous station roof, bounded mesh complexity and clear bridge approach',()=>{
 const job=stationShell()
 let step=job.next(),slices=0
 while(!step.done){slices++;step=job.next()}
 const shell=step.value
 assert(slices>40)
 let triangles=0
 for(const g of Object.values(shell)){
  triangles+=g.index!.count/3
  const points=g.getAttribute('position')
  for(let i=0;i<points.count;i++){
   const x=points.getX(i),y=points.getY(i),z=points.getZ(i)
   assert(Number.isFinite(x+y+z)&&z>4.5&&z<224)
   if(g===shell.roof)assert(Math.abs(y-wave(x,z))<.00001)
  }
 }
 assert(triangles<40000)
 assert.equal(shell.roof.index!.count,62*71*6)
})
