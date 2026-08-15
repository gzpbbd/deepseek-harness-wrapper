// Server-side verification of the deployed wrapper.
// Upload to the server and run with: node verify-server.mjs
// ADMIN_PASSWORD env holds the login password (never hardcode it).
const base = 'http://127.0.0.1:8011'
const password = process.env.ADMIN_PASSWORD ?? 'CHANGE_ME'
const creds = { username: 'admin', password }

// 1. Login
const login = await fetch(`${base}/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(creds),
})
const loginText = await login.text()
console.log('login:', login.status, loginText)
const cookie = login.headers.get('set-cookie')?.split(';')[0] ?? ''
if (login.status !== 200) process.exit(1)

// 2. Unauthenticated API must be refused
const anon = await fetch(`${base}/api/events.mux`, { redirect: 'manual' })
console.log('anon api:', anon.status)

// 3. Authenticated home forwards to dsh and carries injection
const home = await fetch(`${base}/`, { headers: { cookie } })
const html = await home.text()
console.log('home:', home.status, 'isDsh=' + html.includes('__DSH_BOOT__'))
console.log('polyfill=' + html.includes('crypto.randomUUID') + ' mobileCss=' + html.includes('dsh-wrapper-mobile'))

// 4. Public entry (through the security group)
const pub = await fetch('http://124.221.91.25:8011/', { headers: { cookie } })
console.log('public:', pub.status)
