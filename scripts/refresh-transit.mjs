// Only the existing Pages job needs a network refresh. Keep local builds offline.
import {spawnSync} from 'node:child_process'
if(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_WORKFLOW==='Deploy simulator to GitHub Pages'){
 const result=spawnSync('python3',['scripts/update-transit.py','--refresh'],{stdio:'inherit',timeout:360000})
 if(result.status!==0)console.warn('Transit refresh failed. Using last available timetable.')
}
