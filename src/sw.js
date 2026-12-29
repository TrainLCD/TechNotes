const root = self.registration.scope
const prefix = 'trainlcd:' + root
const shell = prefix + 'shell-__REVISION__'
const library = prefix + 'articles'
const local = url => url.startsWith(root)
const key = url => url.split(/[?#]/)[0].replace(/\/index\.html$/, '/')
const pageUrl = url => /^posts\/[a-z0-9-]+\/?$/.test(url.slice(root.length))

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(shell)
    await cache.addAll(['./', 'images/logo.webp', 'images/splash-icon.webp', 'images/blueprint.webp'])
    await self.skipWaiting()
  })())
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // A new deployment replaces the shell without deleting previously read articles.
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix+'shell-') && name !== shell) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('message', event => {
  if (!event.data?.page || !local(event.data.page) || !pageUrl(key(event.data.page))) return
  event.waitUntil((async () => {
    const cache = await caches.open(library)
    const urls = [event.data.page, ...event.data.images].filter(local)
    await Promise.allSettled(urls.map(url => cache.add(key(url))))
  })())
})

async function offline() {
  const cache = await caches.open(library)
  const links = []
  for (const entry of await cache.keys()) {
    if (!pageUrl(entry.url)) continue
    const html = await (await cache.match(entry)).text()
    const title = html.match(/<title>(.*?) \| TrainLCD Technical Notes<\/title>/)?.[1]
    if (title) links.push(`<p><a href="${entry.url}">${title}</a></p>`)
  }
  return new Response(`<!doctype html><html lang="ja"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>オフライン | TrainLCD Technical Notes</title>
    <style>:root{color-scheme:light dark;font:16px/1.8 sans-serif}body{max-width:640px;margin:12vh auto;padding:20px}h1{font-size:24px}a{color:light-dark(#063d9f,#9fc6ff)}</style>
    <img src="${root}images/logo.webp" alt="" width="48" height="60">
    <h1>オフラインです</h1><p>この記事はまだ保存されていません。通信できる場所でもう一度開いてください。</p>
    ${links.length?'<h2>保存済みの記事</h2>'+links.join(''):''}
    <a href="${root}">記事一覧に戻る</a></html>`,{headers:{'Content-Type':'text/html; charset=utf-8'}})
}

async function networkFirst(req, url, page) {
  const cache = await caches.open(url === root ? shell : library)
  try {
    const res = await fetch(req)
    if (res.status === 200 && !res.redirected) await cache.put(url, res.clone()).catch(()=>{})
    return res
  } catch {
    if (page && !url.endsWith('/')) return Response.redirect(url + '/')
    const saved = await cache.match(url)
    if (saved) return saved
    return page ? offline() : Response.error()
  }
}

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET' || !local(req.url)) return
  const url = key(req.url)
  if ([root + 'images/logo.webp', root + 'images/splash-icon.webp', root + 'images/blueprint.webp'].includes(url)) {
    event.respondWith(caches.open(shell).then(async cache => (await cache.match(url)) || fetch(req)))
    return
  }
  const page = req.mode === 'navigate' && (url === root || pageUrl(url))
  if (page || req.destination === 'image') event.respondWith(networkFirst(req, url, page))
})
