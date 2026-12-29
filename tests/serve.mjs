import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, sep, extname } from 'node:path'
export async function serve() {
  const root = resolve('dist')
  const mime = {
    '.html': 'text/html;charset=utf-8',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
    '.webmanifest': 'application/manifest+json',
  }
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname
    const name = resolve(root, path.replace(/^\/Study408\//, '') || 'index.html')
    if (!path.startsWith('/Study408/') || !name.startsWith(root + sep)) {
      res.writeHead(404).end()
      return
    }
    try {
      const bytes = await readFile(name)
      res.writeHead(200, {
        'Content-Type': mime[extname(name)] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      })
      res.end(bytes)
    } catch {
      res.writeHead(404).end()
    }
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return { server, url: 'http://127.0.0.1:' + server.address().port + '/Study408/' }
}
