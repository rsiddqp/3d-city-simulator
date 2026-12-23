// OpenMapTiles encodes most cycleways as a subclass of path. Treat an
// explicit foot restriction as a dedicated track, otherwise favour sharing.
export function cycleKind(tags:Record<string,unknown>){
 const cls=String(tags.class),sub=String(tags.subclass)
 if(!['path','pedestrian','cycleway'].includes(cls)||['steps','platform','corridor'].includes(sub))return
 if(['no','dismount','private'].includes(String(tags.bicycle))||['private','no'].includes(String(tags.access)))return
 const track=sub==='cycleway'||cls==='cycleway'
 if(!track&&!['yes','designated','permissive'].includes(String(tags.bicycle)))return
 return track&&['no','use_sidepath'].includes(String(tags.foot))?'dedicated' as const:'shared' as const
}
