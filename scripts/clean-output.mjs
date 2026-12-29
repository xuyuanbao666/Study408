// Remove only the hash-named Vite output left by earlier Study408 builds.
// A Windows reparse point, shared asset directory or unrelated output is left untouched.
import { existsSync, lstatSync, readFileSync, realpathSync, readdirSync, unlinkSync } from 'node:fs'
import { resolve } from 'node:path'

const root = realpathSync(process.cwd())
const dist = resolve(root, 'dist')
const assets = resolve(dist, 'assets')
const worker = resolve(dist, 'sw.js')
if (
  existsSync(worker) &&
  existsSync(assets) &&
  realpathSync(dist) === dist &&
  realpathSync(assets) === assets &&
  lstatSync(worker).isFile() &&
  !lstatSync(worker).isSymbolicLink()
) {
  const prev = readFileSync(worker, 'utf8')
  if (prev.includes('study408-v1:')) {
    const paths = new Set(prev.match(/assets\/[\w-]+-[\w-]{8}\.(?:js|css)\b/g) || [])
    for (const file of readdirSync(assets, { withFileTypes: true })) {
      if (!file.isFile() || file.isSymbolicLink() || !paths.has('assets/' + file.name)) continue
      const target = resolve(assets, file.name)
      if (target !== realpathSync(target)) continue
      unlinkSync(target)
    }
  }
}
