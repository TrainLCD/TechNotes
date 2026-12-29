const $ = selector => document.querySelector(selector)
const all = selector => document.querySelectorAll(selector)
const theme = document.documentElement.dataset
const scheme = matchMedia('(prefers-color-scheme:dark)')
function setTheme(value) {
  theme.theme = value
  $('#theme').setAttribute('aria-label', (value==='dark'?'ライト':'ダーク')+'テーマに切り替える')
}
function usePreference() {
  let saved
  try { saved=localStorage.theme } catch {}
  setTheme(saved || (scheme.matches?'dark':'light'))
}
usePreference()
scheme.addEventListener('change',usePreference)
$('#theme').onclick=()=>{
  setTheme(theme.theme==='dark'?'light':'dark')
  try { localStorage.theme=theme.theme } catch {}
}

const search = $('#search input')
function filterResults() {
  const words=search.value.toLowerCase().trim().split(/\s+/)
  for (const result of all('.results a')) {
    const text=(result.textContent+' '+result.dataset.tags).toLowerCase()
    result.hidden=!words.every(word=>text.includes(word))
  }
  $('#empty').hidden=!!$('.results a:not([hidden])')
}
search.oninput=filterResults
for (const button of all('[data-open]')) button.onclick=()=>{
  $('dialog[open]')?.close()
  const dialog=document.getElementById(button.dataset.open)
  if(dialog.id==='search'){
    search.value=''
    filterResults()
  }
  dialog.showModal()
}
for (const dialog of all('dialog')){
  dialog.querySelector('[data-close]').onclick=()=>dialog.close()
  dialog.onclick=event=>{
    if (event.target.closest('a')) dialog.close()
    if (event.target!==dialog) return
    const r=dialog.getBoundingClientRect()
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom) dialog.close()
  }
}
const select=$('.filter select')
if(select) {
  function setView(mode){
    $('.posts').classList.toggle('grid', mode==='grid')
    for(const b of all('[data-view]')) b.setAttribute('aria-pressed',String(b.dataset.view===mode))
  }
  for(const b of all('[data-view]')) b.onclick=()=>{
    setView(b.dataset.view)
    try { localStorage.view=b.dataset.view } catch {}
  }
  try { setView(localStorage.view||'list') } catch {}
  function filterPosts(){
    select.value=new URLSearchParams(location.search).get('tag')||''
    if (select.selectedIndex<0) select.selectedIndex=0
    $('.filter span').textContent=select.selectedOptions[0].text
    $('.feature').hidden=!!select.value
    for (const [i,post] of all('.post').entries()){
      post.hidden=select.value
        ? ![...post.querySelectorAll('.tag')].some(t=>t.textContent===select.value)
        : i===0
    }
  }
  select.onchange=()=>{
    const url=new URL(location.href)
    if(select.value) url.searchParams.set('tag',select.value)
    else url.searchParams.delete('tag')
    url.hash=select.value?'articles':''
    history.pushState(null,'',url)
    filterPosts()
    scrollTo(0,0)
  }
  addEventListener('popstate',filterPosts)
  filterPosts()
}
for(const button of all('[data-copy]')) button.onclick=async()=>{
  const text=button.closest('pre').querySelector('code').textContent
  try{
    await navigator.clipboard.writeText(text)
    button.lastChild.textContent='コピーしました'
  }catch { button.lastChild.textContent='コピーできませんでした' }
  setTimeout(()=>button.lastChild.textContent='コピー',1800)
}

if ('serviceWorker' in navigator) {
  const root=document.body.dataset.root
  const firstVisit=!navigator.serviceWorker.controller
  navigator.serviceWorker.register(root+'sw.js').then(()=>navigator.serviceWorker.ready).then(reg=>{
    // The first navigation predates the worker. Save it and its images explicitly.
    if(firstVisit && $('.reader')) reg.active.postMessage({page:location.href,images:[...all('.prose img')].map(i=>i.src)})
  }).catch(()=>{})
}
