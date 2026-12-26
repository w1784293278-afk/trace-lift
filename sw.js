const KEY="trace-local-8cdcd07a8be403",FILES=["./","manifest.webmanifest","icon.svg","icon-192.png","icon-512.png","hero.png","sample.mp4","poster.jpg","licenses.txt","models/pose_landmarker_lite.task","vendor/opencv.js","vendor/vision_wasm_internal.js","vendor/vision_wasm_internal.wasm","vendor/vision_wasm_nosimd_internal.js","vendor/vision_wasm_nosimd_internal.wasm","assets/Editor.js","assets/index.css","assets/Live.js","assets/output.js","assets/src.js","assets/trace.js","assets/vision_bundle.js"],VERSION="5.2",HASHES={"index.html":"8e2bf641fa736a03e5bfc3da83a3d4c49ff7f6acea911505738c8fe96c907f26","manifest.webmanifest":"3e2e6f11ce66dff18107db9f417fa03d777d3412d49260f75310c4f589dd39c2","icon.svg":"bb788f8c58a4daf66035a1993f3af6435ee143a779da578736edd515c40349ac","icon-192.png":"364f9d44d164ed8f63f70187cd7b3ff72889042c3059798545e3fb2997622b32","icon-512.png":"30cdc224092b8d599120f546c865def50f4316aedb1dbd8f5cf3feb3580e796e","hero.png":"39b2f234e77a97a2eba31c9be1069f8bf6a4c286def4b400c1da37c0f711ebcd","sample.mp4":"b421bceec7e39e8856f9fcf8574bb69fa06a25d8ec9304ede15fbc5a236a55c0","poster.jpg":"1b04178d89c1bee84f7ac0fad4aa8ea14a2bb7538e309ca44b9bdd0d5ec9ca2a","licenses.txt":"0351b087640cea7db7f20ca6246bdecd99529da080d71316b2dea0a43e0e8c9f","models/pose_landmarker_lite.task":"59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a","vendor/opencv.js":"bd0c3e6448043de04f6a64a12cb7b759f78c3ab8f7c35c9f2e0f71c88bb17103","vendor/vision_wasm_internal.js":"e7fd9858e8e8f221d9b96eddc11f8e077f263e0b7bbd79d3cbe882b134274f8c","vendor/vision_wasm_internal.wasm":"6a5c64584c2ab61c763b6e204afbdbc7ce1caf7f5216187322bca8df94f646bc","vendor/vision_wasm_nosimd_internal.js":"438d1fe8ff7f4d946025bc211c291543c037d8a3785ed4eee60f1f521b236296","vendor/vision_wasm_nosimd_internal.wasm":"8a3092d34c79d3f57e6ba8592105e8a90f6b07c27891ffecd14cca428bfd3e31","assets/Editor.js":"67f621e3a79a87c88d214b6fff60d9d590d73b70b1b670ad679852ccea5bd027","assets/index.css":"57041b923e6c9f28d8f4fcc37a0e1cfaf0063040d848ae849b97ed44e32b1bb1","assets/Live.js":"c6060f5842d92c8fa05ec383797ffc73e57aecbe05368d7ce06309abf1725faa","assets/output.js":"4e67e17fe66b022b7b6708fca44bc21db5cdf199fac4c2c3a7cb6b5093f649a6","assets/src.js":"4d09309219b5589ef43c8403760283d9b8b96045b39b321b0bc5cd8b0e777bcc","assets/trace.js":"47b36f6be332e6743f8b31fb9c85860db2e8ef1210778efadd98674210101bf1","assets/vision_bundle.js":"57485176dcff1d2cf694b3cb028d998c62c4251b3e56b5df00406ebf1aef8ba2"},SHARED=["sample.mp4","models/pose_landmarker_lite.task","vendor/vision_wasm_internal.wasm","vendor/vision_wasm_nosimd_internal.wasm"];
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

const incoming = new Map()
let olderCaches
async function checked(key, bytes) {
  if (!self.crypto?.subtle) return true
  const digest = await self.crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('') === HASHES[key]
}
function copyResponse(r, body, size) {
  const headers = new Headers(r.headers)
  headers.delete('content-encoding')
  headers.set('content-length', String(size))
  return new Response(body, { headers })
}
async function previousAsset(url) {
  // A copy of the same app under a different path has a different scope.
  // Reuse only byte-identical public files, never an old HTML shell.
  if (url === home || !self.crypto?.subtle) return
  const key = url.slice(base.href.length)
  if (!HASHES[key]) return
  olderCaches ??= (await caches.keys()).filter((name) => name.startsWith(prefix) && name !== bucket)
  for (const name of olderCaches) {
    try {
      const r = await (await caches.open(name)).match(url, { ignoreVary: true })
      if (!r || r.status !== 200) continue
      const bytes = await r.arrayBuffer()
      if (await checked(key, bytes)) return copyResponse(r, bytes, bytes.byteLength)
    } catch {
      /* Fetch a fresh copy if a previous cache was evicted. */
    }
  }
}

async function downloadFile(url, item) {
  const cache = await caches.open(bucket)
  if (await cache.match(url, { ignoreVary: true })) return
  const previous = await previousAsset(url)
  if (previous) {
    await cache.put(url, previous)
    return
  }
  const key = url.slice(base.href.length)
  let lastError
  for (let attempt = 0; attempt < 2; attempt++) {
    const ac = new AbortController()
    let timer
    const resetTimeout = (delay = 24000) => {
      clearTimeout(timer)
      timer = setTimeout(() => ac.abort(), delay)
    }
    const streamed = SHARED.includes(key)
    resetTimeout(streamed ? 20000 : 85000)
    try {
      const source = new URL(url)
      if (attempt) source.searchParams.set('trace-retry', KEY)
      const r = await fetch(source.href, { cache: attempt ? 'reload' : 'no-cache', signal: ac.signal })
      if (r.status !== 200 || (url !== home && /text\/html/i.test(r.headers.get('content-type') || '')))
        throw Error('Incomplete asset')
      // Reject a stale entry point or lazy-loaded chunk from an earlier
      // release, even if the CDN supplies a 200 response for it.
      const expected = url === home ? 'index.html' : key
      if (streamed && r.body?.getReader) {
        const chunks = []
        const reader = r.body.getReader()
        let received = 0,
          last = 0
        try {
          while (true) {
            const { value, done } = await reader.read()
            if (done) break
            chunks.push(value)
            received += value.byteLength
            resetTimeout()
            if (Date.now() - last > 100) {
              last = Date.now()
              item.bytes = received
              for (const send of item.listeners) send(received)
            }
          }
        } finally {
          reader.releaseLock()
        }
        const blob = new Blob(chunks, { type: r.headers.get('content-type') || 'application/octet-stream' })
        if (!(await checked(expected, await blob.arrayBuffer()))) throw Error('Invalid asset')
        await cache.put(url, copyResponse(r, blob, received))
      } else {
        const bytes = await r.arrayBuffer()
        if (!(await checked(expected, bytes))) throw Error('Inconsistent app files')
        if (url === home) {
          const shell = new TextDecoder().decode(bytes)
          if (!shell.includes('assets/trace.js') || !shell.includes('id="root"'))
            throw Error('Invalid app shell')
        }
        await cache.put(url, copyResponse(r, bytes, bytes.byteLength))
      }
      return
    } catch (e) {
      lastError = e
    } finally {
      clearTimeout(timer)
    }
  }
  throw lastError
}
function transfer(url, notify) {
  let item = incoming.get(url)
  if (!item) {
    item = { bytes: 0, listeners: new Set() }
    incoming.set(url, item)
    item.done = downloadFile(url, item).finally(() => incoming.delete(url))
  }
  if (notify) {
    item.listeners.add(notify)
    notify(item.bytes)
    return item.done.finally(() => item.listeners.delete(notify))
  }
  return item.done
}
async function prepare() {
  const cache = await caches.open(bucket)
  const existing = new Set((await cache.keys()).map((r) => r.url))
  const priority = (url) => {
    const f = url.slice(base.href.length)
    if (!f || f === 'sample.mp4' || f.startsWith('assets/') || f === 'poster.jpg') return 0
    if (f.includes('nosimd') || f === 'vendor/opencv.js') return 3
    if (f.endsWith('.wasm') || f.endsWith('.task')) return 2
    return 1
  }
  const queue = urls.filter((url) => !existing.has(url)).sort((a, b) => priority(a) - priority(b))
  async function download() {
    while (queue.length) {
      try {
        await transfer(queue.shift())
      } catch {
        /* keep other completed files for retry */
      }
    }
  }
  await Promise.allSettled(Array.from({ length: 3 }, download))
  if ((await countSaved(cache)) !== urls.length) throw Error('Offline files incomplete')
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
  if (e.data?.type === 'trace:read' && e.ports[0]) {
    const port = e.ports[0],
      key = e.data.key
    const send = (data) => {
      try {
        port.postMessage({ version: VERSION, ...data })
      } catch {
        /* closed by page */
      }
    }
    if (e.data.version !== VERSION || !SHARED.includes(key)) {
      send({ failed: true })
      port.close()
      return
    }
    e.waitUntil(
      transfer(new URL(key, base).href, (bytes) => send({ bytes }))
        .then(
          () => send({ ready: true }),
          () => send({ failed: true }),
        )
        .finally(() => port.close()),
    )
    return
  }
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
  if (u.searchParams.has('trace-retry') && SHARED.includes(name)) return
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
