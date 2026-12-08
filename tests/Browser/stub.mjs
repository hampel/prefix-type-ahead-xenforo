import http from 'node:http'
import fs from 'node:fs'
const D = process.argv[2]
const FORUM = process.env.FORUM_URL
const SELF = 'http://127.0.0.1:8765'
const ids = JSON.parse(fs.readFileSync(`${D}/ids.json`, 'utf8'))
const bravo = Object.entries(ids).find(([k]) => k.startsWith('Bravo Gardens'))[1]
const log = []
const refused = []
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
    // everything else the page asks for comes from the forum, through here, so that the page and
    // the forum's files share one origin: a forum that sends Cross-Origin-Resource-Policy would
    // otherwise refuse them all. Only reads are passed on, so nothing is written to the forum.
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      refused.push(req.method + ' ' + req.url)
      fs.writeFileSync(`${D}/refused.json`, JSON.stringify(refused))
      res.writeHead(404); return res.end()
    }
    fetch(FORUM + req.url, { method: req.method, redirect: 'manual' }).then(async r => {
      const headers = {}
      for (const name of ['content-type', 'cache-control', 'location']) {
        const value = r.headers.get(name)
        if (value) headers[name] = value.split(FORUM).join(SELF)
      }
      res.writeHead(r.status, headers)
      res.end(req.method === 'HEAD' ? undefined : Buffer.from(await r.arrayBuffer()))
    }, () => { res.writeHead(502); res.end() })
  })
}).listen(8765, '127.0.0.1')
