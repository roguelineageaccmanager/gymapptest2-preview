/* global URL, console, process */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
const types = {
  json: 'application/json',
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  webp: 'image/webp',
  png: 'image/png',
  gif: 'image/gif',
  jpg: 'image/jpeg',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  woff: 'font/woff',
  md: 'text/plain',
}
const base = new URL('../', import.meta.url)
const port = Number(process.env.ART_LAB_PORT || 4275)
createServer(async (req, res) => {
  try {
    if (!/^127\.0\.0\.1:\d+$/.test(req.headers.host)) throw Error()
    let p = decodeURIComponent(req.url.split('?')[0]).slice(1)
    if (!p) p = 'artwork-lab/review/'
    if (p.endsWith('/')) p += 'index.html'
    const mime = types[extname(p).slice(1)]
    if (
      !mime ||
      p.includes('..') ||
      p.includes('\\') ||
      !/^((css|js|assets|fonts|vendor)\/|artwork-lab\/(review|references|comparisons|documentation|exports|prototypes)\/)/.test(
        p,
      )
    )
      throw Error()
    const file = await readFile(new URL(encodeURI(p), base))
    res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' })
    res.end(file)
  } catch {
    res.writeHead(404).end()
  }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/artwork-lab/review/`))
