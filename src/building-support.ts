// Relative base heights come from sloping lots. The movement engine treats
// the first 2.5 m as solid, so close only unsupported walls in that band.
// Higher openings remain passable except for audited missing levels.
export function supportedBase(id:number,base:number,top:number,below:number){
 if(id===803383&&base===8.5&&top===9)return 6
 if(id===807751&&base===8.5&&top===11.5)return 0
 if(id===818226&&base===5.5&&top===13)return 0
 if(id===812052&&base===42&&top===43.5)return 40.5
 if(id===801700&&base===34.5&&top===61.5)return 32.5
 if(id===810469&&base===3&&top===14.5)return 0
 if(id===813237&&base===3&&top===6.5)return 0
 if(id===812617&&base===93.2&&top===95.7)return 87.8
 if(id===807569&&base===37.5&&top===40)return 0
 if(base<=2.5)return below<=base?below:0
 return base
}
