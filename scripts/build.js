import { existsSync } from 'node:fs'
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import MarkdownIt from 'markdown-it'
import hljs from 'highlight.js'
import { parse } from 'yaml'
import sharp from 'sharp'
import { icon, illustration } from './graphics.js'

const read = (file) => readFile(file, 'utf8')
const site = 'TrainLCD Technical Notes'
const md = new MarkdownIt({
  highlight(code, lang) {
    const html =
      lang && hljs.getLanguage(lang)
        ? hljs.highlight(code, { language: lang, ignoreIllegals: true }).value
        : escape(code)
    return `<pre><span class="codebar">${escape(lang || 'text')}<button type="button" data-copy>${icon('copy', 15)}コピー</button></span><code tabindex="0">${html}</code></pre>`
  },
})
const escape = md.utils.escapeHtml
md.renderer.rules.table_open = () => '<div class="table-wrap" tabindex="0"><table>'
md.renderer.rules.table_close = () => '</table></div>'

// Keep both captures in the page so the existing offline cache can save both.
const renderImage = md.renderer.rules.image
md.renderer.rules.image = (tokens, index, options, env, renderer) => {
  const token = tokens[index]
  const match = /^\.\.\/\.\.\/(images\/screenshots\/[\w-]+(?:[./][\w-]+)*)-light\.png$/.exec(token.attrGet('src'))
  if (!match || token.level !== 0) return renderImage(tokens, index, options, env, renderer)

  const alt = escape(renderer.renderInlineAsText(token.children, options, env))
  const images = ['light', 'dark'].map((theme) => {
    const path = match[1] + '-' + theme + '.png'
    if (!existsSync('public/' + path)) throw Error('Missing screenshot: ' + path)
    return `<img class="${theme}" src="../../${path}" alt="${alt}">`
  }).join('')
  return `<button class="screenshot" aria-controls="lightbox" aria-haspopup="dialog">${images}<span class="sr">を拡大表示</span></button>`
}

async function parsePost(file) {
  const source = (await read('content/posts/' + file)).replaceAll('\r\n', '\n')
  const parts = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source)
  if (!parts || !/^[a-z0-9-]+\.md$/.test(file)) throw Error('Check filename and front matter: ' + file)
  const { title, date, description, tags, art = 'train', speakerDeckId } = parse(parts[1])
  if (
    ![title, date, description].every((t) => typeof t === 'string' && t.trim()) ||
    !Array.isArray(tags) ||
    !tags.every((t) => typeof t === 'string' && t.trim()) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    throw Error('Invalid title, date, description or tags: ' + file)
  if (speakerDeckId !== undefined &&
      (typeof speakerDeckId !== 'string' || !/^[a-f0-9]{32}$/.test(speakerDeckId)))
    throw Error('Invalid speakerDeckId: ' + file)
  const slides = speakerDeckId
    ? `<iframe class="speakerdeck-iframe" frameborder="0" src="https://speakerdeck.com/player/${speakerDeckId}" title="${escape(title)}" allowfullscreen="true" allow="web-share" style="border: 0px; background: padding-box rgba(0, 0, 0, 0.1); margin: 0px; padding: 0px; border-radius: 6px; box-shadow: rgba(0, 0, 0, 0.2) 0px 5px 40px; width: 100%; height: auto; aspect-ratio: 560 / 315;" data-ratio="1.7777777777777777"></iframe>`
    : ''
  const body = parts[2]
  const html = md.render(body).replaceAll('href="/posts/', 'href="../')
  const text = html.replace(/<[^>]+>/g, '').replace(/\s+/g, '')
  const minutes = Math.max(1, Math.ceil(text.length / 450))
  return {
    title: escape(title.replaceAll('\n', '')),
    headline: escape(title).replaceAll('\n', '<br>'),
    date,
    minutes,
    description: escape(description),
    tags,
    art,
    url: 'posts/' + file.slice(0, -3) + '/',
    html: slides + html,
  }
}

function meta(p) {
  return `<div class="meta"><time datetime="${p.date}">${icon('calendar', 16)}${p.date.replaceAll('-', '.')}</time><span>${icon('clock', 16)}${p.minutes}分で読めます</span></div>`
}
const tagLink = (root, tag, extra = '') =>
  `<a class="tag" href="${root}?tag=${encodeURIComponent(tag)}#articles">${escape(tag)}${extra}</a>`
const tags = (root, p) => `<div class="tags">${p.tags.map((t) => tagLink(root, t)).join('')}</div>`

function home([latest, ...others], allTags) {
  return `<h1 class="sr">${site}</h1>
    <a class="feature" href="${latest.url}">
      <img src="images/blueprint.webp" width="504" height="630" alt="" fetchpriority="high">
      <div class="lead">
        <div class="eyebrow"><span></span>LATEST ARTICLE</div>
        <h2>${latest.headline}</h2>
        ${meta(latest)}
        <span class="read">記事を読む ${icon('arrow', 19)}</span>
      </div>
    </a>
    <section id="articles" aria-labelledby="section-title">
      <div class="toolbar">
        <h2 id="section-title">記事一覧</h2>
        <div class="filters">
          <label class="filter">${icon('tag', 17)}
            <span>すべてのタグ</span>${icon('down', 16)}
            <select aria-label="タグで絞り込む">
              <option value="">すべてのタグ</option>
              ${allTags.map((t) => `<option>${escape(t)}</option>`).join('')}
            </select>
          </label>
          <div class="view" role="group" aria-label="表示形式">
            <button data-view="list" aria-pressed="true" aria-label="リスト表示">${icon('list', 21)}</button>
            <button data-view="grid" aria-pressed="false" aria-label="グリッド表示">${icon('grid', 19)}</button>
          </div>
        </div>
      </div>
      <div class="posts">
        ${[latest, ...others]
          .map(
            (p, i) => `<article class="post" ${i === 0 ? 'hidden' : ''}>
          ${illustration(p.art)}
          <div class="summary">
            ${meta(p)}
            <h3><a href="${p.url}">${p.title}</a></h3>
            ${tags('./', p)}
          </div>
          ${icon('right', 23)}
        </article>`,
          )
          .join('')}
      </div>
    </section>`
}

function article(p, next) {
  return `<article class="reader">
    <a class="back" href="../../#articles">${icon('back', 18)}記事一覧</a>
    <header>${meta(p)}<h1>${p.headline}</h1>${tags('../../', p)}</header>
    <div class="prose">${p.html}</div>
    <div class="after">
    ${next ? `<a href="../../${next.url}"><small>次の記事</small>${next.title} ${icon('arrow')}</a>` : ''}
    <a class="back" href="../../#articles">${icon('back', 18)}記事一覧に戻る</a>
    </div>
  </article>
  <dialog id="lightbox" aria-label="スクリーンショット">
    <button data-close aria-label="閉じる">${icon('close', 24)}</button>
    <div class="zoom"></div>
  </dialog>`
}

function dialog(id, title, body) {
  return `<dialog id="${id}" aria-label="${title}"><div class="modal-title"><h2>${title}</h2>
    <button data-close aria-label="閉じる">${icon('close')}</button></div>${body}</dialog>`
}

async function build() {
  const files = (await readdir('content/posts')).filter((f) => f.endsWith('.md'))
  const posts = (await Promise.all(files.map(parsePost))).sort((a, b) => b.date.localeCompare(a.date))
  if (!posts.length) throw Error('Add a Markdown file to content/posts')
  const allTags = [...new Set(posts.flatMap((p) => p.tags))].sort((a, b) => a.localeCompare(b, 'ja'))
  const css = await read('src/style.css')
  const js = await read('src/client.js')
  const description = '鉄道の車内案内表示を再現するアプリ TrainLCD の開発にまつわる技術ブログです。'
  function page(content, root, title, summary = description) {
    const nav = `<a href="${root}#articles" ${!title ? 'aria-current="page"' : ''}>記事一覧</a>
      <button data-open="topics">タグ</button>
      <button data-open="about">このサイトについて</button>`
    return `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title ? title + ' | ' : ''}${site}</title>
  <meta name="description" content="${summary}">
  <link rel="icon" href="${root}images/logo.webp">
  <script>let preferred;try{preferred=localStorage.theme}catch{}document.documentElement.dataset.theme=preferred||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')</script>
  <style>${css}</style>
</head>
<body data-root="${root}">
  <header class="masthead"><div class="wrap">
    <a class="brand" href="${root}"><img alt="" width="40" height="51" src="${root}images/splash-icon.webp"><span>TrainLCD Technical Notes</span></a>
    <nav>${nav}</nav>
    <div class="actions">
      <button aria-label="記事を検索" data-open="search">${icon('search', 23)}</button>
      <button id="theme" aria-label="テーマを切り替える">${icon('moon', 22)}${icon('sun', 22)}</button>
      <button data-open="menu" aria-label="メニュー">${icon('menu', 22)}</button>
    </div>
  </div></header>
  <main class="wrap">${content}</main>
  <footer><div class="wrap">
    <svg width="240.25" height="40" viewBox="0 0 961 160" role="img" aria-label="The Combination of Alpha. A piece of something else." lang="en">
      <use href="${root}images/footer-logo.svg#logo"/>
    </svg>
    <small>© TrainLCD Technical Notes</small>
    <a href="https://github.com/TrainLCD/TechNotes">GitHub ↗</a>
  </div></footer>
  ${dialog('menu', 'メニュー', `<nav>${nav}</nav>`)}
  ${dialog('topics', 'タグ一覧', `<div class="tags">${allTags.map((t) => tagLink(root, t, `<small>${posts.filter((p) => p.tags.includes(t)).length}</small>`)).join('')}</div>`)}
  ${dialog(
    'about',
    'このサイトについて',
    `<div class="intro"><img alt="" width="64" height="80" src="${root}images/logo.webp"><strong>${site}</strong></div>
    <p>${description}位置情報を使った駅の判定から、車内 LCD の描画、経路探索まで、開発の中で得た知見をお届けします。</p>
    <p>一度開いた記事は、対応ブラウザに保存され、オフラインでも読み返せます。</p>
    <a class="back" href="https://github.com/TrainLCD">TrainLCD on GitHub ↗</a>`,
  )}
  ${dialog(
    'search',
    '記事を検索',
    `<input type="search" autofocus placeholder="タイトルやタグで検索" aria-label="タイトルやタグで検索">
    <div class="results">${posts.map((p) => `<a href="${root + p.url}" data-tags="${escape(p.tags.join(' '))}"><small>${p.date.replaceAll('-', '.')}</small>${p.title}</a>`).join('')}</div>
    <p id="empty" hidden>条件に一致する記事はありません。</p>`,
  )}
  <script>${js}</script>
</body>
</html>`
  }
  const index = page(home(posts, allTags), './')
  await rm('dist', { force: true, recursive: true })
  await cp('public', 'dist', { recursive: true })
  await mkdir('dist/images', { recursive: true })
  await sharp('src/logo.png').resize(96, 120).webp({ quality: 90 }).toFile('dist/images/logo.webp')
  await sharp('src/splash-icon.png').resize(96).webp({ quality: 92 }).toFile('dist/images/splash-icon.webp')
  await sharp('src/logo.png').resize(504).webp({ quality: 87 }).toFile('dist/images/blueprint.webp')
  await writeFile('dist/index.html', index)
  const missing = `<section class="reader">
    <header><p class="meta">404</p><h1>ページが見つかりません</h1>
      <a class="back" href="/">${icon('back', 18)}記事一覧に戻る</a>
    </header>
  </section>`
  await writeFile('dist/404.html', page(missing, '/', 'ページが見つかりません'))
  await Promise.all(
    posts.map(async (post, i) => {
      await mkdir('dist/' + post.url, { recursive: true })
      await writeFile(
        'dist/' + post.url + 'index.html',
        page(article(post, posts[i + 1]), '../../', post.title, post.description),
      )
    }),
  )
  // Include all output changes in the worker revision, even when its own logic is unchanged.
  const hash = createHash('sha256')
  for (const file of (await readdir('dist', { recursive: true, withFileTypes: true })).filter((f) =>
    f.isFile(),
  )) {
    hash.update(await readFile(file.parentPath + '/' + file.name))
  }
  await writeFile(
    'dist/sw.js',
    (await read('src/sw.js')).replace('__REVISION__', hash.digest('hex').slice(0, 12)),
  )
  console.log('Built ' + posts.length + ' articles.')
}
await build()
