import { onDataChange, prefetch } from './api.js'
import { getSession } from './session.js'
import { stateBox } from './ui.js'
import { adminView } from './views/admin.js'
import { drawPageView } from './views/draw-page.js'
import { historyView } from './views/history.js'
import { leaderboardView } from './views/leaderboard.js'
import { matchDetailView } from './views/match-detail.js'

// Moderatör giriş/panel yolu (navbar'daki "Giriş" butonu buraya gider).
export const BASE = '/aram'
export const ADMIN_PATH = '/admin'
const rel = (p) => (p.startsWith(BASE) ? p.slice(BASE.length) : p).replace(/\/+$/, '') || '/'

const routes = {
  '/': leaderboardView,
  '/bok': () => leaderboardView('bok'),
  '/history': historyView,
  '/kura': drawPageView('normal'),
  '/esya-kurasi': drawPageView('items'),
  [ADMIN_PATH]: adminView,
}

// Sayfa → ihtiyaç duyduğu veri (menü linkinin üzerine gelince önceden çekilir).
const DATA_FOR = { '/': '/api/leaderboard', '/bok': '/api/leaderboard', '/history': '/api/matches', '/kura': '/api/leaderboard', '/esya-kurasi': '/api/leaderboard' }

// Sadece okuma yapılan sayfalar, veri arka planda değişince kendiliğinden yenilenir (formlu sayfalar yenilenmez).
const isLiveRoute = (path) => path === '/' || path === '/bok' || path.startsWith('/history')

// Dinamik rotalar: /history/<maç id> → maç detayı
function resolveView(path) {
  const detail = path.match(/^\/history\/(\d+)\/?$/)
  if (detail) return () => matchDetailView(Number(detail[1]))
  return routes[path] ?? leaderboardView
}

const NAV = [['/', 'Leaderboard'], ['/history', 'Maç geçmişi'], ['/kura', 'Normal Kura'], ['/esya-kurasi', 'Eşya Kurası']]

const isActive = (link, current) => (link === '/' ? current === '/' || current === '/bok' : current === link || current.startsWith(`${link}/`))

// Kabuk (menü + alt bilgi) bir kez çizilir; sayfa geçişinde sadece <main> ve aktif link değişir.
function ensureShell() {
  if (document.querySelector('.app-shell')) return
  document.querySelector('#app').innerHTML = `
    <header class="top"><div class="in">
      <a class="brand" href="/aram/" data-link><img class="brand-logo" src="/logo.png" alt="" width="36" height="36">ARAM</a>
      <nav>${NAV.map(([href, label]) => `<a class="nav-link" href="${BASE}${href === '/' ? '/' : href}" data-link>${label}</a>`).join('')}</nav>
      <div class="top-r">
        <a href="/nihor">← Nihor</a>
        <a class="login-link" href="${BASE}${ADMIN_PATH}" data-link data-role="login-link">Giriş</a>
      </div>
    </div></header>
    <div class="app-shell">
      <main></main>
      <footer><span>ARAM ARENA <b>•</b> SEZON 01</span></footer>
    </div>`
}

function updateShell(path) {
  document.querySelectorAll('.top .nav-link').forEach((link) => link.classList.toggle('active', isActive(rel(link.getAttribute('href')), path)))
  const login = document.querySelector('[data-role="login-link"]')
  login.classList.toggle('active', path === ADMIN_PATH)
  // Giriş yapılmışsa buton "Panel" olur.
  getSession().then((me) => { login.textContent = me ? 'Panel' : 'Giriş' })
}

// Hızlı sayfa geçişlerinde eski isteğin sonucu yeni sayfanın üstüne yazılmasın diye.
let renderId = 0
let currentPath = null

async function render(path) {
  path = rel(path)
  const id = ++renderId
  currentPath = path
  ensureShell()
  updateShell(path)
  document.body.classList.remove('bok-mode') // sadece BOK List sayfası kendi rengini açar
  const main = document.querySelector('main')

  // Yükleme göstergesi yok: önceki sayfa yeni sayfa hazır olana kadar yerinde kalır,
  // önbellekteki veriyle sayfalar anında açılır (veri arka planda tazelenir).
  // View ya HTML string ya da { html, mount } döndürür; mount, form/buton olaylarını bağlamak içindir.
  let result
  try {
    result = await resolveView(path)()
  } catch (error) {
    result = stateBox(error.message || 'Bir şeyler ters gitti.', 'error')
  }
  if (id !== renderId) return
  main.innerHTML = typeof result === 'string' ? result : result.html
  result.mount?.(main, { refresh: () => render(path) })
}

export function navigate(path) {
  if (rel(path) !== rel(window.location.pathname)) window.history.pushState({}, '', BASE + (rel(path) === '/' ? '/' : rel(path)))
  render(path)
  window.scrollTo(0, 0)
}

export function startRouter() {
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-link]')
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
    event.preventDefault()
    navigate(link.getAttribute('href'))
  })
  // Linkin üzerine gelince (veya dokununca) o sayfanın verisini önceden çek.
  const warm = (event) => {
    const href = event.target.closest?.('a[data-link]')?.getAttribute('href')
    const r = href && rel(href)
    const data = r && (DATA_FOR[r] ?? (r.startsWith('/history/') ? '/api/matches' : null))
    if (data) prefetch(data)
  }
  document.addEventListener('pointerover', warm)
  document.addEventListener('touchstart', warm, { passive: true })

  // Arka planda tazelenen veri değiştiyse, okuma sayfalarını kaydırma konumunu bozmadan yenile.
  onDataChange(() => {
    if (isLiveRoute(currentPath)) render(currentPath)
  })

  window.addEventListener('popstate', () => render(window.location.pathname))
  render(window.location.pathname)

  // Açılışta diğer sayfaların verisini de boşta önceden çek → geçişler anında olur.
  const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 1200))
  idle(() => {
    prefetch('/api/leaderboard')
    prefetch('/api/matches')
  })
}
