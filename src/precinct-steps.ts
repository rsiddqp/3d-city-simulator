import type {Location} from './geo.ts'

export const precinctOrigin={lng:144.9671,lat:-37.8183}
export const stairs=[
 {x:6.1,z:-58.95,dx:-15,dz:-7.1,left:-5.75,right:5.75,depth:2.45,count:6},
 {x:163.6,z:-12.1,dx:3.3,dz:21.6,left:.5,right:20.5,depth:2.35,count:5}
]
export const tread=.35,rise=.16

// Use the same frames as the rendered stairs without feeding their height
// into the bridge selector. A short ramp smooths transitions between treads.
export function stepLift(p:Location){
 const x=(p.lng-precinctOrigin.lng)*87837,z=(precinctOrigin.lat-p.lat)*111195
 if(x< -4||x>170||z< -67||z>12)return 0
 for(const s of stairs){
  const len=Math.hypot(s.dx,s.dz)
  const u=((x-s.x)*s.dx+(z-s.z)*s.dz)/len
  if(u<s.left||u>s.right)continue
  const d=((z-s.z)*s.dx-(x-s.x)*s.dz)/len
  if(d>=0&&d<=s.depth+.15)return Math.min(s.count,(s.depth+.15-d)/tread)*rise
 }
 return 0
}
