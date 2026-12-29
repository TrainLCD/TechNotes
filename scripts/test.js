import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chromium } from 'playwright'

process.env.PORT = '0'
const { server } = await import('./serve.js')
if (!server.listening) await once(server, 'listening')
const base = 'http://localhost:' + server.address().port + '/'
let browser
try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
  const page = await browser.newPage({ locale: 'ja-JP', colorScheme: 'light' })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(base)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  const latest = await page.locator('.feature').getAttribute('href')
  const articles = await page.locator('.post h3 a').evaluateAll((links) => links.map((a) => a.href))
  assert.equal(articles[0], base + latest)
  for (const width of [320, 375, 430, 680, 720, 810, 1024, 1440]) {
    await page.setViewportSize({ width, height: 880 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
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
  await direct.waitForFunction(async (url) => !!(await caches.match(url)), articles[0], { timeout: 8000 })
  await direct.context().setOffline(true)
  await direct.goto(articles[0])
  assert.equal(await direct.locator('.prose').textContent(), original)
  assert.equal(await direct.getAttribute('html', 'data-theme'), 'dark')
  console.log('Passed navigation, layout, theme, tags, search, highlighting and offline checks.')
} finally {
  await browser?.close()
  server.close()
}
