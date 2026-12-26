const KEY="0fc09d0375b79e9b3439e793a3e8855a6f2560bb688aa723a1b8f0610604c165",VERSION="5.4";
// The complete UI, demo, editor and decoder share a single public HTML
// response. Install this independently of model downloads and never cache
// user-selected files. The previous verified component cache remains usable.
const base = new URL(self.registration.scope)
const home = base.href
const bucket = 'trace-studio:' + base.pathname + ':mobile-shell'
const metadata = ['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'licenses.txt']
let saving
async function verified(cache) {
  const hit = await cache.match(home)
  if (hit?.headers.get('x-trace-build') === KEY) return hit
}
async function installShell() {
  const cache = await caches.open(bucket)
  if (await verified(cache)) return
  for (const path of ['./', 'play.html?v=' + VERSION]) {
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), 22000)
    try {
      const response = await fetch(new URL(path, base), { cache: 'no-cache', signal: ac.signal })
      if (!response.ok) continue
      const bytes = await response.arrayBuffer()
      const digest = await crypto.subtle.digest('SHA-256', bytes)
      const value = Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, '0')).join('')
      if (value !== KEY) continue
      const headers = new Headers(response.headers)
      headers.delete('content-encoding')
      headers.set('content-length', String(bytes.byteLength))
      headers.set('x-trace-build', KEY)
      await cache.put(home, new Response(bytes, { headers }))
      return
    } catch {
      /* Try the equivalent alternate entry. */
    } finally {
      clearTimeout(timer)
    }
  }
  throw Error('Page not ready for offline use')
}
function save() {
  return (saving ??= installShell().finally(() => {
    saving = undefined
  }))
}
self.addEventListener('install', (e) => e.waitUntil(save().then(() => self.skipWaiting())))
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('message', (e) => {
  if (!e.ports[0] || e.data?.type !== 'trace:offline') return
  const port = e.ports[0]
  e.waitUntil(
    (async () => {
      try {
        if (e.data.repair) await save()
        const saved = (await verified(await caches.open(bucket))) ? 1 : 0
        port.postMessage({ version: VERSION, total: 1, saved, busy: !!saving })
      } catch {
        port.postMessage({ failed: true })
      } finally {
        port.close()
      }
    })(),
  )
})
self.addEventListener('fetch', (e) => {
  const req = e.request,
    u = new URL(req.url)
  if (req.method !== 'GET' || u.origin !== base.origin || !u.pathname.startsWith(base.pathname)) return
  const name = u.pathname.slice(base.pathname.length)
  const page = req.mode === 'navigate' && ['', 'index.html', 'play', 'play.html'].includes(name)
  if (!page && !metadata.includes(name)) return
  e.respondWith(
    (async () => {
      let cache
      try {
        cache = await caches.open(bucket)
      } catch {
        return fetch(req)
      }
      const key = page ? home : new URL(name, base).href
      const hit = await cache.match(key).catch(() => undefined)
      if (hit?.ok) {
        if (page && Number(u.searchParams.get('v')) > Number(VERSION)) {
          const ac = new AbortController()
          const timer = setTimeout(() => ac.abort(), 5500)
          try {
            const newer = await fetch(req, { signal: ac.signal })
            if (newer.ok) return newer
          } catch {
          } finally {
            clearTimeout(timer)
          }
        }
        return hit
      }
      const live = await fetch(req)
      if (!page && live.ok) {
        try {
          await cache.put(key, live.clone())
        } catch {}
      }
      return live
    })(),
  )
})
