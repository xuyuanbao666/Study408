import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
const files = readdirSync('dist', { recursive: true })
  .map((f) => f.replaceAll('\\', '/'))
  .filter(
    (f) =>
      statSync('dist/' + f).isFile() &&
      !/\.(ttf|woff|map)$/.test(f) &&
      f !== 'sw.js' &&
      f !== 'Study408.html',
  )
  .sort()
const hash = createHash('sha256')
const bytes = files.reduce((n, f) => {
  const b = readFileSync('dist/' + f)
  hash.update(f).update(b)
  return n + b.length
}, 0)
const template = readFileSync('scripts/worker.js', 'utf8')
const build = hash.update(template).digest('hex').slice(0, 14)
writeFileSync(
  'dist/sw.js',
  template.replace('/*PRECACHE*/', JSON.stringify(files)).replace('/*REVISION*/', JSON.stringify(build)),
)
console.log('Offline', build, files.length, 'files', (bytes / 1024 ** 2).toFixed(2), 'MiB')
