// Local survey coordinates, metres east and south of 144.95 E, 37.82 S.
export const quay=(x:number,z:number)=>({lng:144.95+x/87850,lat:-37.82-z/111195})
type Ring=number[][]
function clip(ring:Ring,side:(x:number,z:number)=>number){
 const result:Ring=[]
 for(let i=1;i<ring.length;i++){
  const a=ring[i-1],b=ring[i],da=side((a[0]-144.95)*87850,(-37.82-a[1])*111195),db=side((b[0]-144.95)*87850,(-37.82-b[1])*111195)
  if((da>=0)!==(db>=0))result.push(a.map((v,k)=>v+(b[k]-v)*da/(da-db)))
  if(db>=0)result.push(b)
 }
 if(result.length>2){result.push(result[0]);return [[result]]}
 return []
}
// The survey includes the Clarendon canopy in the solid ground floor,
// and spans Kings Way with a continuous footprint. Open the lower levels
// in the shared geometry so collision, picking and the mesh agree.
export function accessibleParts(id:number,base:number,poly:Ring[]){
 if(id===815363)return [] // duplicate solid of the overhead Clarendon blade
 if(id===805197&&base===0)return clip(poly[0],(x,z)=>z+.767*x-822)
 if(id===811161&&base<10)return [-1,1].flatMap(sign=>clip(poly[0],(x,z)=>sign*(x-722-.22*(z-335))-20))
 return [poly]
}
export function kingsPassage(line:Ring){
 return line.length>=2&&line.every(([lng,lat])=>{
  const z=(-37.82-lat)*111195
  return z>320&&z<455&&Math.abs((lng-144.95)*87850-722-.22*(z-335))<15
 })&&Math.abs(line[0][1]-line[line.length-1][1])>.0005
}
