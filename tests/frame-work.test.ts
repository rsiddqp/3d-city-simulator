import test from 'node:test'
import assert from 'node:assert/strict'
import {FrameWork,FrameQuality} from '../src/frame-work.ts'
test('budgeted tasks yield, alternate, and cancel without running abandoned work',()=>{
 const queue=new FrameWork(),log:string[]=[];let tick=0
 function* job(key:string){for(let i=0;i<5;i++){log.push(key+i);tick++;yield}}
 queue.schedule('a',job('a'));queue.schedule('b',job('b'))
 queue.run(3,()=>tick);assert.deepEqual(log,['a0','b0','a1'])
 assert(queue.has('a'));queue.cancel('a');queue.run(10,()=>tick);assert.deepEqual(log,['a0','b0','a1','b1','b2','b3','b4']);assert(!queue.has('a'));assert(!queue.has('b'))
})
test('auto graphics lowers only after sustained lag and never repeatedly scales back up',()=>{
 const controller=new FrameQuality(1,.65)
 for(let i=0;i<500;i++)assert.equal(controller.update(i%180===0?65:16),false)
 let changed=0;for(let i=0;i<200;i++)if(controller.update(42))changed++
 assert.equal(changed,1);assert.equal(controller.scale,.88)
 for(let i=0;i<1000;i++)assert.equal(controller.update(16),false)
 assert.equal(controller.scale,.88)
})
