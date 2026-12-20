// Optional branch-source fallback. GitHub Actions publishes dist/ directly.
import { cpSync, mkdirSync, readdirSync } from 'node:fs'
import { execSync } from 'node:child_process'
execSync('npm run build', { stdio: 'inherit' })
mkdirSync('assets', { recursive: true })
cpSync('dist/assets', 'assets', { recursive: true })
for (const name of readdirSync('public')) cpSync('dist/'+name, name, { recursive: true })
cpSync('dist/index.html', 'index.html')
