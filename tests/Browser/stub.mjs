import http from 'node:http'
import fs from 'node:fs'
const D = process.argv[2]
const ids = JSON.parse(fs.readFileSync(`${D}/ids.json`, 'utf8'))
const bravo = Object.entries(ids).find(([k]) => k.startsWith('Bravo Gardens'))[1]
const log = []
http.createServer((req, res) => {
  let body = ''
  req.on('data', c => body += c)
  req.on('end', () => {
    if (req.url.startsWith('/harness')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      return res.end(fs.readFileSync(`${D}/harness.html`))
    }
    if (req.url === '/search') {
      const data = JSON.parse(body || '{}')
      log.push({ q: data.q, content_type: data.content_type, n: (data.prefix_ids || []).length, token: !!data._xfToken })
      fs.writeFileSync(`${D}/search-log.json`, JSON.stringify(log))
      const matches = /former/i.test(data.q) ? [{ id: bravo, name: 'Former Bravo Name' }, { id: 999999, name: 'Not in menu' }] : []
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end(JSON.stringify({ q: data.q, matches, status: 'ok' }))
    }
    if (req.url === '/submitted') {
      fs.writeFileSync(`${D}/submitted.txt`, 'yes')
      res.writeHead(200); return res.end('submitted')
    }
    res.writeHead(404); res.end()
  })
}).listen(8765, '127.0.0.1')
