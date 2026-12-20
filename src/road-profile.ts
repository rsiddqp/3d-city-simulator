import { distance,type Location } from './geo.ts'
type Profile={start:string;end:string;days:number;sensors:[string,number,number,number][]}
export type RoadReading={name:string;location:Location;total:number;perHour:number;meters:number;start:string;end:string}
export async function loadRoadProfile():Promise<Profile|undefined>{
 try{const r=await fetch(new URL('traffic-profile.json',document.baseURI));if(r.ok)return await r.json()}catch{}
}
export function nearestRoadReading(profile:Profile|undefined,p:Location):RoadReading|undefined{
 return profile?.sensors.map(([name,lng,lat,total])=>({name:name.replace(/^S\d+_/i,'').replace(/_bn\d+|_clm\d+/gi,'').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' '),location:{lng,lat},total,perHour:Math.round(total/(profile.days*24)),meters:distance(p,{lng,lat}),start:profile.start,end:profile.end})).filter(x=>x.meters<550).sort((a,b)=>a.meters-b.meters)[0]
}
export function carDensity(reading:RoadReading|undefined,now=new Date()){
 const h=Number(new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Melbourne',hour:'2-digit',hourCycle:'h23'}).format(now))
 const scale=h>=7&&h<=19?1.1:h>=21||h<5?.45:.7
 return Math.max(6,Math.min(28,Math.round((reading?9+reading.perHour/40:19)*scale)))
}
