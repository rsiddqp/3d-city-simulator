import type {Location} from './geo.ts'
// Decimetres, south-west first. Smooth the two adjacent slopes across
// cell boundaries so the rider does not pitch abruptly on a grid line.
export function elevation(grid:number[]|undefined,p:Location){
 if(grid?.length!==1800)return 0
 const x=Math.max(0,Math.min(48.99999,(p.lng-144.933)*1000)),y=Math.max(0,Math.min(34.99999,(p.lat+37.832)*1000))
 const i=Math.floor(x),j=Math.floor(y),n=j*50+i
 const row=(k:number)=>grid[k]+(x-i)*(grid[k+1]-grid[k])
 return (row(n)+(y-j)*(row(n+50)-row(n)))/10
}
export function slope(grid:number[]|undefined,p:Location){
 const dx=.0005,dy=.0005
 const x=(elevation(grid,{...p,lng:p.lng+dx})-elevation(grid,{...p,lng:p.lng-dx}))/88
 const z=(elevation(grid,{...p,lat:p.lat-dy})-elevation(grid,{...p,lat:p.lat+dy}))/111.195
 // Hold the harbour and river approaches level, ease into the CBD hills.
 const blend=Math.min(1,Math.max(0,(elevation(grid,p)-3)/6))
 return {x:x*blend,z:z*blend}
}
export function along(g:{x:number;z:number},heading:number){
 const a=heading*Math.PI/180
 return g.x*Math.sin(a)-g.z*Math.cos(a)
}
