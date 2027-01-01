import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chromium } from 'playwright'

process.env.PORT = '0'
const { server } = await import('./serve.js')
if (!server.listening) await once(server, 'listening')
const base = 'http://localhost:' + server.address().port + '/'

async function waitForCache(page, urls) {
  await page.evaluate(async (pending) => {
    const deadline = performance.now() + 8000
    while (pending.length) {
      const cached = await Promise.all(pending.map((url) => caches.match(url)))
      pending = pending.filter((_, i) => !cached[i])
      if (!pending.length) return
      if (performance.now() >= deadline) throw Error('Not cached: ' + pending.join(', '))
      await new Promise(requestAnimationFrame)
    }
  }, urls)
}

async function checkMasthead(page, selector) {
  const target = page.locator(selector)
  await target.evaluate((el) => el.scrollIntoView())
  assert.ok(await page.evaluate(() => window.scrollY > 0))
  const header = await page.locator('.masthead').boundingBox()
  assert.equal(header.y, 0)
  assert.ok((await target.boundingBox()).y >= header.height)
  await page.evaluate(() => window.scrollTo(0, 0))
}

async function checkFooterLogo(page) {
  const logo = page.locator('footer').getByRole('img')
  // The outer SVG keeps its dimensions even if the external reference fails to load.
  assert.ok(await logo.evaluate((svg) => svg.getBBox().width > 0))
}

let browser
try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
  const page = await browser.newPage({ locale: 'ja-JP', colorScheme: 'light' })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(base)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await checkFooterLogo(page)
  const latest = await page.locator('.feature').getAttribute('href')
  const articles = await page.locator('.post h3 a').evaluateAll((links) => links.map((a) => a.href))
  assert.equal(articles[0], base + latest)
  for (const width of [320, 375, 430, 680, 720, 810, 1024, 1440]) {
    await page.setViewportSize({ width, height: 880 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    const footer = page.locator('footer .wrap')
    const logo = await footer.getByRole('img').boundingBox()
    assert.equal(logo.x, (await footer.boundingBox()).x)
    assert.equal(logo.width, width <= 680 ? 180 : 240.25)
    await checkMasthead(page, '#articles')
  }
  await page.click('[data-view=grid]')
  assert.ok(await page.isVisible('.posts.grid'))
  await page.click('#theme')
  await page.reload()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  assert.ok(await page.isVisible('.posts.grid'))
  await page.click('[data-view=list]')
  const tag = await page.locator('.post .tag').first().textContent()
  await page.selectOption('.filter select', tag)
  assert.ok(await page.isHidden('.feature'))
  assert.ok((await page.locator('.post:visible').count()) > 0)
  for (const post of await page.locator('.post:visible').all()) {
    assert.ok((await post.locator('.tag').allTextContents()).includes(tag))
  }
  await page.goBack()
  assert.ok(await page.isVisible('.feature'))
  await page.click('[data-open=search]')
  await page.fill('#search input', '__missing__')
  assert.ok(await page.isVisible('#empty'))
  await page.fill('#search input', tag)
  assert.ok(await page.isVisible('.results a:first-child'))
  await page.click('#search [data-close]')
  await page.click('.feature')
  const original = await page.locator('.prose').textContent()
  await page.context().setOffline(true)
  await page.reload()
  assert.equal(await page.locator('.prose').textContent(), original)
  await page.goto(base)
  assert.ok(
    await page
      .locator('img')
      .first()
      .evaluate((img) => img.naturalWidth > 0),
  )
  if (articles.length > 1) {
    await page.goto(articles[1])
    assert.equal(await page.locator('h1').textContent(), 'オフラインです')
    await page.locator('p a').first().click()
    assert.equal(await page.locator('.prose').textContent(), original)
  }
  await page.context().setOffline(false)
  await page.setViewportSize({ width: 360, height: 760 })
  for (const url of articles) {
    await page.goto(url)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360)
    for (const block of await page.locator('pre code').all()) {
      assert.ok(await block.textContent())
      if (await block.locator('span').count()) assert.ok(await block.locator('[class^="hljs-"]').count())
    }
  }

  await page.click('[data-open=menu]')
  await page.click('#menu [data-open=topics]')
  await page.locator('#topics a').first().click()
  assert.ok(await page.isHidden('.feature'))
  assert.deepEqual(errors, [])

  // A reader who follows a direct link has never loaded the homepage.
  const direct = await browser.newPage({ colorScheme: 'dark' })
  await direct.goto(articles[0] + '?source=direct')
  await waitForCache(direct, [articles[0], base + 'images/footer-logo.svg'])
  await direct.context().setOffline(true)
  await direct.goto(articles[0])
  assert.equal(await direct.locator('.prose').textContent(), original)
  assert.equal(await direct.getAttribute('html', 'data-theme'), 'dark')
  await checkFooterLogo(direct)
  const reader = await browser.newPage({ colorScheme: 'dark', hasTouch: true })
  // Delay the first registration until the reader has moved a pair into the lightbox.
  await reader.addInitScript(() => {
    if (window !== top || navigator.serviceWorker.controller) return
    const sw = navigator.serviceWorker
    const register = sw.register.bind(sw)
    sw.register = async (...args) => {
      await new Promise((resolve) => document.addEventListener('click', resolve, { once: true }))
      return register(...args)
    }
  })
  await reader.goto(base + 'posts/raptor-route-search/')
  await checkMasthead(reader, '.prose h2:first-of-type')
  const viewer = reader.locator('#lightbox')
  const shots = reader.locator('.screenshot img:visible')
  async function checkScreenshots(theme) {
    const images = await shots.evaluateAll((imgs) =>
      imgs.map((img) => [img.src, img.naturalWidth]),
    )
    assert.equal(images.length, 5)
    for (const [src, width] of images) {
      assert.ok(src.endsWith('-' + theme + '.png'))
      assert.ok(width > 0)
    }
  }
  await checkScreenshots('dark')
  const images = await reader.locator('.screenshot img').evaluateAll((imgs) => imgs.map((img) => img.src))
  assert.equal(images.length, 10)
  await shots.last().click()
  await waitForCache(reader, [reader.url(), ...images])
  await reader.context().setOffline(true)
  await reader.emulateMedia({ colorScheme: 'light' })
  await viewer.locator('img[src$="stops-light.png"]:visible').waitFor()
  assert.equal(await viewer.locator('img:visible').count(), 1)
  await reader.keyboard.press('Escape')
  await viewer.waitFor({ state: 'hidden' })
  await checkScreenshots('light')
  await reader.reload()
  await checkScreenshots('light')
  await reader.click('#theme')
  await checkScreenshots('dark')
  const articleUrl = reader.url()
  const zoom = viewer.locator('.zoom')
  const settle = () => zoom.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)).then(() => true))
  const inlineWidth = await shots.first().evaluate((img) => img.offsetWidth)
  const firstImage = await shots.first().getAttribute('src')
  await shots.first().click()
  const scroll = await reader.evaluate(() => window.scrollY)
  assert.equal(reader.url(), articleUrl)
  assert.equal(await viewer.locator('img:visible').getAttribute('src'), firstImage)
  await settle()
  assert.ok(await zoom.evaluate((el) => el.getAnimations()[0].effect.getKeyframes()[0].transform))
  assert.ok((await zoom.evaluate((el) => el.offsetWidth)) > inlineWidth)
  await viewer.locator('img:visible').click()
  await viewer.waitFor({ state: 'hidden' })
  assert.equal(await reader.evaluate(() => window.scrollY), scroll)
  assert.ok(await reader.isVisible('.screenshot:focus'))
  await reader.keyboard.press('Enter')
  await settle()
  assert.equal(await viewer.evaluate((el) => el.scrollTop), 0)
  await reader.keyboard.press('Escape')
  await viewer.waitFor({ state: 'hidden' })
  assert.equal(await reader.evaluate(() => window.scrollY), scroll)
  assert.ok(await reader.isVisible('.screenshot:focus'))
  await checkScreenshots('dark')
  await reader.emulateMedia({ reducedMotion: 'reduce' })
  await reader.setViewportSize({ width: 360, height: 760 })
  await reader.click('#theme')
  await shots.last().click()
  assert.ok((await viewer.locator('img:visible').getAttribute('src')).endsWith('stops-light.png'))
  assert.equal(await zoom.evaluate((el) => el.getAnimations().length), 0)
  assert.ok(await viewer.evaluate((el) => el.scrollHeight > el.clientHeight && el.scrollWidth === el.clientWidth))
  await viewer.evaluate((el) => { el.scrollTop = el.scrollHeight })
  await viewer.locator('img:visible').tap()
  assert.ok(await viewer.isHidden())
  await shots.first().tap()
  assert.equal(await viewer.evaluate((el) => el.scrollTop), 0)
  await viewer.locator('[data-close]').click()
  assert.ok(await viewer.isHidden())
  assert.equal(reader.url(), articleUrl)
  await reader.setViewportSize({ width: 320, height: 790 })
  await shots.first().tap()
  await reader.touchscreen.tap(3, 300)
  assert.ok(await viewer.isHidden())
  await checkScreenshots('light')
  console.log('Passed navigation, layout, theme, tags, search, highlighting and offline checks.')
} finally {
  await browser?.close()
  server.close()
}
