/**
 * Minimal fake dsh backend for the browser e2e check: serves a fake home
 * page and answers /api calls. Run with PORT env, e.g. `node fake-backend.mjs`.
 */
import http from 'node:http'

const port = Number(process.env.PORT ?? 8093)

http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (url.pathname === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<!doctype html><html><head><title>Fake DSH</title></head><body><h1 id="app-title">Fake DSH Home</h1></body></html>')
    return
  }
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ ok: true, path: url.pathname }))
}).listen(port, '127.0.0.1', () => {
  console.log(`fake-backend listening on ${port}`)
})
