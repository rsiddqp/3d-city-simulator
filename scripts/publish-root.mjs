// Optional branch-source fallback. GitHub Actions publishes dist/ directly.
import { cpSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import { execSync } from 'node:child_process'
execSync('npm run build', { stdio: 'inherit' })
mkdirSync('assets', { recursive: true })
const current=new Set(readdirSync('dist/assets'))
for(const name of readdirSync('assets')){
 if(/^(index|streets\.worker)-[\w-]+\.(css|js)$/.test(name)&&!current.has(name))unlinkSync('assets/'+name)
}
cpSync('dist/assets', 'assets', { recursive: true })
for (const name of readdirSync('public')) cpSync('dist/'+name, name, { recursive: true })
cpSync('dist/index.html', 'index.html')
