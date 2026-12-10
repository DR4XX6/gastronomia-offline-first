import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

// GG_PWA_UPDATE_V1: precache versionado y activación explícita.
const distDirectory = fileURLToPath(new URL('../dist/', import.meta.url))
const allowedExtensions = /\.(?:html|js|css|wasm|svg|png|ico|webmanifest|jpg|jpeg|webp|gif|woff2?|ttf)$/i
async function listFiles(directory) {
  const items = await readdir(directory, { withFileTypes: true })
  const nested = await Promise.all(items.map(async (item) => {
    const path = join(directory, item.name)
    if (item.isDirectory()) return listFiles(path)
    return item.isFile() && allowedExtensions.test(item.name) && item.name !== 'service-worker.js' ? [path] : []
  }))
  return nested.flat()
}
const files = (await listFiles(distDirectory)).sort()
const paths = files.map(file => relative(distDirectory, file).split(sep).join('/'))
if (!paths.includes('index.html') || !paths.some(path => path.endsWith('.wasm'))) {
  throw new Error('Faltan index.html o SQLite WASM en dist.')
}
const indexPath = join(distDirectory, 'index.html')
const html = (await readFile(indexPath, 'utf8')).replace(/<meta name="gg-build-revision" content="[a-f0-9]{12}">/g, '')
if (!html.includes('</head>')) throw new Error('No se encontró el encabezado de index.html.')
const hash = createHash('sha256')
hash.update(await readFile(fileURLToPath(import.meta.url)))
for (let i = 0; i < files.length; i++) {
  hash.update(paths[i]); hash.update(paths[i] === 'index.html' ? html : await readFile(files[i]))
}
const revision = hash.digest('hex').slice(0, 12)
const marker = `<meta name="gg-build-revision" content="${revision}">`
await writeFile(indexPath, html.replace('</head>', marker + '</head>'), 'utf8')
const assets = ['./', ...paths.filter(path => path !== 'index.html').map(path => `./${path}`)]
const source = `/* Generado automáticamente para producción. Revisión: ${revision} */
const CACHE_PREFIX = 'gestor-gastronomico-offline-'
const CACHE_NAME = CACHE_PREFIX + '${revision}'
const PRECACHE = ${JSON.stringify(assets, null, 2)}
const PRECACHE_URLS = PRECACHE.map(path => new URL(path, self.registration.scope).href)
const SHELL = new URL('./', self.registration.scope).href
const REVISION_MARKER = ${JSON.stringify(marker)}

async function inCache(name, url) {
  const cache = await caches.open(name)
  const key = (await cache.keys()).find(entry => entry.url === url)
  return key ? cache.match(key, { ignoreVary: true }) : undefined
}
async function missingCurrent() {
  const missing = []
  for (const url of PRECACHE_URLS) {
    const response = await inCache(CACHE_NAME, url)
    if (!response || !response.ok) missing.push(url)
  }
  return missing
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME)
    // Evita recuperar la shell anterior de la caché HTTP.
    await cache.addAll(PRECACHE_URLS.map(url => new Request(url, { cache: 'reload' })))
    const missing = await missingCurrent()
    const shell = await inCache(CACHE_NAME, SHELL)
    if (missing.length || !shell || !(await shell.text()).includes(REVISION_MARKER)) {
      throw new Error('Precaché incompleto o shell de una versión distinta.')
    }
    // No usar skipWaiting aquí: una actualización espera autorización.
  })())
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    const previous = names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
    // Conserva una generación anterior para recursos con hash de pestañas antiguas.
    await Promise.all(previous.slice(0, -1).map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})
self.addEventListener('message', event => {
  const port = event.ports[0]
  if (event.data?.type === 'VERIFY_OFFLINE' && port) {
    event.waitUntil((async () => {
      const missing = await missingCurrent()
      const shell = await inCache(CACHE_NAME, SHELL)
      const correct = !!shell && (await shell.text()).includes(REVISION_MARKER)
      port.postMessage({ type: 'OFFLINE_STATUS', revision: '${revision}', ready: !missing.length && correct, missing })
    })())
  }
  if (event.data?.type === 'APPLY_UPDATE' && port) {
    event.waitUntil((async () => {
      try {
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        const others = windows.filter(client => client.id !== event.source?.id && client.url.startsWith(self.registration.scope))
        if (others.length) throw new Error('Cierra las otras pestañas o ventanas de esta aplicación antes de actualizar.')
        if ((await missingCurrent()).length) throw new Error('La actualización no tiene todos sus archivos. Intenta de nuevo con conexión.')
        await self.skipWaiting()
        port.postMessage({ ok: true })
      } catch (error) { port.postMessage({ ok: false, message: error instanceof Error ? error.message : String(error) }) }
    })())
  }
})
self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  const scope = new URL(self.registration.scope)
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return
  event.respondWith((async () => {
    const resource = request.mode === 'navigate' || url.pathname === scope.pathname || url.pathname === new URL(SHELL).pathname ? SHELL : url.origin + url.pathname
    const current = await inCache(CACHE_NAME, resource)
    if (current) return current
    // Nunca devolver una shell antigua ni declarar un recurso esencial listo usando otra caché.
    if (PRECACHE_URLS.includes(resource)) {
      console.error('Recurso precacheado no encontrado:', resource, 'revisión:', '${revision}')
      return new Response('Recurso de esta versión no disponible. Vuelve a conectar la aplicación.', { status: 503 })
    }
    // Compatibilidad temporal solo con activos de Vite que tienen nombre versionado.
    if (url.pathname.startsWith(new URL('./assets/', scope).pathname)) {
      for (const name of (await caches.keys()).filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).reverse()) {
        const old = await inCache(name, resource)
        if (old) return old
      }
    }
    return fetch(request)
  })())
})
`
await writeFile(join(distDirectory, 'service-worker.js'), source, 'utf8')
console.log(`Service Worker generado: ${assets.length} rutas en precaché (rev. ${revision}).`)
