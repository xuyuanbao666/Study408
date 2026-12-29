import { build } from 'vite'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
// Build the same application without network dependencies. Keeping this out
// of the service worker cache avoids downloading a second copy on first use.
const portable = await build({
  configFile: false,
  base: './',
  mode: 'portable',
  logLevel: 'error',
  publicDir: 'public',
  build: {
    write: false,
    target: 'es2022',
    cssCodeSplit: false,
    modulePreload: false,
    assetsInlineLimit: 5_000_000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
const output = (Array.isArray(portable) ? portable[0] : portable).output
const chunks = output.filter((f) => f.type === 'chunk')
assert.equal(chunks.length, 1, 'portable version needs a single JS file')
const dataUrl = (name, type) =>
  'data:' + type + ';base64,' + readFileSync('public/' + name).toString('base64')
const logo = dataUrl('logo.svg', 'image/svg+xml')
const hero = dataUrl('rail.webp', 'image/webp')
const script = chunks[0].code.replaceAll('./logo.svg', logo).replace(/<\/script/gi, '<\\/script')
const styles = output
  .filter((f) => f.fileName.endsWith('.css'))
  .map((f) => f.source)
  .join('\n')
  .replace(/url\(["']?(?:\.\.\/|\.\/|\/)?rail\.webp["']?\)/g, 'url(' + hero + ')')
assert(styles.includes('data:image/webp'))
assert(!/url\(\s*['"]?(?!data:|['"]data:)[^()]*\.woff2/i.test(styles), 'font not embedded')
const manifest = JSON.parse(readFileSync('src/catalog.generated.json', 'utf8')).manifest
const pack = Object.entries(manifest)
  .map(([k, path]) => {
    const content = readFileSync('public/' + path, 'utf8').replaceAll('<', '\\u003c')
    return '<script type="application/json" id="pack-' + k + '">' + content + '</script>'
  })
  .join('\n')
const credits = readFileSync('public/notices.txt', 'utf8').replace(/<\/script/gi, '<\\/script')
const html =
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>研途 408 · 离线自习室</title><link rel="icon" href="' +
  logo +
  '"><style>' +
  styles +
  '</style></head><body style="margin:0"><div id="root">正在打开离线自习室…</div>' +
  pack +
  '<script type="text/plain" id="licenses">' +
  credits +
  '</script><script type="module">' +
  script +
  '</script></body></html>'
writeFileSync('dist/Study408.html', html)
console.log('Portable HTML', (Buffer.byteLength(html) / 1024 ** 2).toFixed(2), 'MiB')
