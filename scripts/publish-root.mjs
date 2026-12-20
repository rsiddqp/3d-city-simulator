// Optional branch-source fallback. GitHub Actions publishes dist/ directly.
import { cpSync, mkdirSync } from 'node:fs'
import { execSync } from 'node:child_process'
execSync('npm run build', { stdio: 'inherit' })
mkdirSync('assets', { recursive: true })
cpSync('dist/assets', 'assets', { recursive: true })
cpSync('dist/trees.bin', 'trees.bin')
cpSync('dist/index.html', 'index.html')
