import fs from 'node:fs'
const packages = ['react', 'react-dom', 'scheduler', 'zod', 'idb', 'katex', 'lucide-react']
const credits = packages.map((name) => {
  const root = 'node_modules/' + name + '/'
  const version = JSON.parse(fs.readFileSync(root + 'package.json')).version
  return name + ' ' + version + '\n\n' + fs.readFileSync(root + 'LICENSE', 'utf8').trim()
})
fs.writeFileSync(
  'public/notices.txt',
  'Study408 — third-party software notices\n\n' +
    credits.join('\n\n-----------------------------------------\n\n') +
    '\n',
)
