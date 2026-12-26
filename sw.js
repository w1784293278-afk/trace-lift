const KEY="trace-local-239266925bce25",FILES=["./","manifest.webmanifest","icon.svg","icon-192.png","icon-512.png","hero.png","sample.mp4","poster.jpg","licenses.txt","models/pose_landmarker_lite.task","vendor/opencv.js","vendor/vision_wasm_internal.js","vendor/vision_wasm_internal.wasm","vendor/vision_wasm_nosimd_internal.js","vendor/vision_wasm_nosimd_internal.wasm","assets/Editor.js","assets/index.css","assets/Live.js","assets/output.js","assets/src.js","assets/trace.js","assets/vision_bundle.js"],VERSION="5.1";
// FILES, KEY and VERSION are generated from this build. Only public app assets
// are eligible for caching. Training footage never enters this request list.
const base = new URL(self.registration.scope)
const home = new URL('./', base).href
const urls = FILES.map((path) => new URL(path, base).href)
const byURL = new Set(urls)
const prefix = 'trace-studio:' + base.pathname + ':'
const bucket = prefix + KEY
let saving

async function countSaved(cache) {
  const keys = await cache.keys()
  return new Set(keys.map((r) => r.url).filter((url) => byURL.has(url))).size
}

async function prepare() {
  const cache = await caches.open(bucket)
  const existing = new Set((await cache.keys()).map((r) => r.url))
  const queue = urls.filter((url) => !existing.has(url))
  async function download() {
    while (queue.length) {
      const url = queue.shift()
      let lastError
      for (let attempt = 0; attempt < 2; attempt++) {
        const ac = new AbortController()
        const timer = setTimeout(() => ac.abort(), 90000)
        try {
          const response = await fetch(url, { cache: 'reload', signal: ac.signal })
          if (
            response.status !== 200 ||
            (url !== home && /text\/html/i.test(response.headers.get('content-type') || ''))
          )
            throw new Error('Incomplete asset')
          // Only store an app shell, not a hosting error or sign-in page.
          if (url === home) {
            const shell = await response.clone().text()
            if (!shell.includes('assets/trace.js') || !shell.includes('id="root"'))
              throw new Error('Invalid app shell')
          }
          await cache.put(url, response)
          lastError = null
          break
        } catch (error) {
          lastError = error
        } finally {
          clearTimeout(timer)
        }
      }
      if (lastError) throw lastError
    }
  }
  // Keep completed downloads for a retry on a flaky connection.
  await Promise.allSettled(Array.from({ length: 4 }, download))
  if ((await countSaved(cache)) !== urls.length) throw new Error('Offline files incomplete')
}

function ensureSaved() {
  if (!saving)
    saving = prepare().finally(() => {
      saving = undefined
    })
  return saving
}

self.addEventListener('install', (e) => e.waitUntil(ensureSaved().then(() => self.skipWaiting())))
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      await self.clients.claim()
      // Only retire this app's prior asset caches after a complete installation.
      for (const name of await caches.keys()) {
        if (
          (name.startsWith(prefix) && name !== bucket) ||
          (base.pathname === '/' && /^trace-local-[0-9a-f]{14}$/.test(name))
        )
          await caches.delete(name)
      }
    })(),
  ),
)
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'trace:offline' || !e.ports[0]) return
  e.waitUntil(
    (async () => {
      const port = e.ports[0]
      try {
        if (e.data.repair && !saving) await ensureSaved()
        const n = await countSaved(await caches.open(bucket))
        port.postMessage({ version: VERSION, saved: n, total: urls.length, busy: Boolean(saving) })
      } catch {
        port.postMessage({ failed: true })
      }
    })(),
  )
})

function asPage(hit) {
  // A navigation must not receive a previously redirected response.
  return hit.redirected
    ? new Response(hit.body, { headers: hit.headers, status: hit.status, statusText: hit.statusText })
    : hit
}
self.addEventListener('fetch', (e) => {
  const req = e.request,
    u = new URL(req.url)
  if (req.method !== 'GET' || u.origin !== base.origin || !u.pathname.startsWith(base.pathname)) return
  const name = u.pathname.slice(base.pathname.length)
  const page = req.mode === 'navigate' && ['', 'index.html', 'play', 'play.html'].includes(name)
  const url = page ? home : new URL(u.pathname, base.origin).href
  if (!page && (!byURL.has(url) || url === home || req.headers.has('range'))) return
  e.respondWith(
    (async () => {
      let hit
      try {
        hit = await (await caches.open(bucket)).match(url, { ignoreVary: true })
      } catch {}
      if (hit?.ok) {
        // A new version-specific recovery link may request a newer bundle.
        // Fall back immediately for offline devices, even at /play?v=...
        const version = u.searchParams.get('v')
        if (page && name.startsWith('play') && Number(version) > Number(VERSION)) {
          const ac = new AbortController()
          const timer = setTimeout(() => ac.abort(), 4000)
          try {
            const fresh = await fetch(req, { signal: ac.signal })
            if (fresh.ok) return asPage(fresh)
          } catch {
          } finally {
            clearTimeout(timer)
          }
        }
        return page ? asPage(hit) : hit
      }
      return fetch(req)
    })(),
  )
})
