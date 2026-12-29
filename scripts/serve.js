import { createServer } from 'node:http'
import { watch } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { execFileSync } from 'node:child_process'
import { gzipSync } from 'node:zlib'

const root = resolve('dist')
const portIndex = process.argv.indexOf('--port')
const port = Number(portIndex < 0 ? process.env.PORT || 4321 : process.argv[portIndex + 1])
if (process.argv.includes('--watch')) {
  const build = () => execFileSync(process.execPath, ['scripts/build.js'], { stdio: 'inherit' })
  build()
  let timer
  for (const dir of ['src', 'scripts', 'content', 'public'])
    watch(dir, { recursive: true }, () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        try {
          build()
        } catch {
          console.error('Build failed.')
        }
      }, 80)
    })
}
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.js': 'text/javascript',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
}
export const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost')
    const path = decodeURIComponent(url.pathname)
    const target = resolve(root, '.' + path)
    if (target !== root && !target.startsWith(root + sep)) throw Error()
    const file = path.endsWith('/') ? resolve(target, 'index.html') : target
    const ext = extname(file)
    let data = await readFile(file)
    res.setHeader('Content-Type', mime[ext] || 'application/octet-stream')
    res.setHeader('Cache-Control', 'no-cache')
    if (['.svg', '.html', '.js'].includes(ext) && req.headers['accept-encoding']?.includes('gzip')) {
      data = gzipSync(data)
      res.setHeader('Content-Encoding', 'gzip')
      res.setHeader('Vary', 'Accept-Encoding')
    }
    res.end(data)
  } catch (error) {
    if (error.code === 'EISDIR') {
      const url = new URL(req.url, 'http://localhost')
      res.writeHead(301, { Location: url.pathname + '/' + url.search }).end()
    } else res.writeHead(404).end('Not found')
  }
}).listen(port, '0.0.0.0', () => console.log('http://localhost:' + server.address().port))
