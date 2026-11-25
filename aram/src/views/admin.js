import { AuthError, getJson, sendJson, uploadFile } from '../api.js'
import { avatarFileName, avatarPicker, bindAvatarPicker, playerFields } from '../avatar-picker.js'
import { ddragonReady } from '../ddragon.js'
import { flashHtml, formHelpers, showFlash } from '../flash.js'
import { resetSession } from '../session.js'
import { avatar, escapeHtml, initials } from '../ui.js'
import { itemsTabHtml, mountItems } from './admin-items.js'
import { matchesTabHtml, mountMatches } from './admin-matches.js'

// Açık sekme; işlem sonrası yenilemede aynı sekmede kalınır.
let activeTab = 'players'
// Onay bekleyen maç varsa panel ilk açılışta bir kez Maçlar sekmesinde açılır.
let autoOpened = false

// ---------- Giriş ----------

function loginHtml() {
  return `
    <section class="login-wrap">
      <form class="panel login-card" id="login-form" novalidate>
        <img class="brand-logo login-logo" src="/logo.png" alt="123" width="56" height="56">
        <span class="eyebrow">MODERATÖR GİRİŞİ</span>
        <h1>Giriş yap</h1>
        <label class="field"><span>Kullanıcı adı</span><input name="username" autocomplete="username" required></label>
        <label class="field"><span>Şifre</span><input name="password" type="password" autocomplete="current-password" required></label>
        <p class="form-error" hidden></p>
        <button class="btn btn-primary" type="submit">Giriş yap</button>
      </form>
    </section>`
}

function mountLogin(main, { refresh }) {
  const form = main.querySelector('#login-form')
  const error = form.querySelector('.form-error')
  form.username.focus()
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const button = form.querySelector('button')
    button.disabled = true
    error.hidden = true
    try {
      await sendJson('POST', '/api/auth?action=login', { username: form.username.value, password: form.password.value })
      resetSession()
      refresh()
    } catch (err) {
      error.textContent = err.message
      error.hidden = false
      form.password.select()
      button.disabled = false
    }
  })
}

// ---------- Panel ----------

function playerRow(player) {
  const tag = player.tag ? `#${player.tag}` : ''
  const actions = [
    '<button class="btn btn-ghost btn-small" data-action="edit">Düzenle</button>',
    `<button class="btn btn-ghost btn-small" data-action="toggle">${player.isActive ? 'Pasifleştir' : 'Aktifleştir'}</button>`,
    player.games === 0 ? '<button class="btn btn-danger btn-small" data-action="delete">Sil</button>' : '',
  ].join('')
  return `
    <div class="admin-row ${player.isActive ? '' : 'inactive'}" data-id="${player.id}">
      ${avatar({ ...player, name: player.gameName })}
      <div class="admin-player"><strong>${escapeHtml(player.gameName)}</strong>${player.ingameName ? `<span class="admin-ingame">Oyun içi: ${escapeHtml(player.ingameName)}</span>` : ''}<span>${escapeHtml(tag)}</span></div>
      <span class="admin-games">${player.games} maç</span>
      <span class="badge ${player.isActive ? 'badge-on' : 'badge-off'}">${player.isActive ? 'Aktif' : 'Pasif'}</span>
      <div class="admin-actions">${actions}</div>
    </div>`
}

function editRow(player) {
  return `
    <form class="admin-edit" data-id="${player.id}" novalidate>
      ${avatarPicker(player)}
      <div class="admin-edit-fields">${playerFields(player, { ingame: true })}</div>
      <div class="admin-actions">
        ${player.avatarUrl ? '<button class="btn btn-ghost btn-small" type="button" data-action="remove-avatar">Resmi kaldır</button>' : ''}
        <button class="btn btn-ghost btn-small" type="button" data-action="cancel">İptal</button>
        <button class="btn btn-primary btn-small" type="submit">Kaydet</button>
      </div>
    </form>`
}

function tabButton(tab, label, count, alert = false) {
  const badge = count === undefined ? '' : ` <small class="${alert ? 'tab-alert' : ''}">${count}</small>`
  return `<button class="admin-tab ${activeTab === tab ? 'active' : ''}" type="button" data-tab="${tab}">${label}${badge}</button>`
}

function panelHtml(players, matches, pending) {
  const activeCount = players.filter((player) => player.isActive).length
  return `
    <section class="admin-bar"><button class="btn btn-ghost btn-small" data-action="logout">Çıkış yap</button></section>
    <nav class="admin-tabs">${tabButton('players', 'Oyuncular', players.length)}${tabButton('matches', 'Maçlar', pending.length ? `${pending.length} onay bekliyor` : matches.length, pending.length > 0)}${tabButton('items', 'Eşyalar')}</nav>
    ${flashHtml()}
    <section class="admin-layout admin-matches-layout" data-panel="items" ${activeTab === 'items' ? '' : 'hidden'}>${itemsTabHtml()}</section>
    <section class="admin-layout admin-matches-layout" data-panel="matches" ${activeTab === 'matches' ? '' : 'hidden'}>${matchesTabHtml(matches, pending)}</section>
    <section class="admin-layout" data-panel="players" ${activeTab === 'players' ? '' : 'hidden'}>
      <form class="panel admin-card" id="add-player" novalidate>
        <span class="eyebrow">YENİ OYUNCU</span>
        <h2>Oyuncu ekle</h2>
        ${avatarPicker()}
        ${playerFields({}, { ingame: true })}
        <button class="btn btn-primary" type="submit">Oyuncuyu ekle</button>
      </form>
      <section class="panel admin-card">
        <span class="eyebrow">OYUNCULAR · ${activeCount} AKTİF / ${players.length}</span>
        <h2>Oyuncu listesi</h2>
        <div class="admin-list">${players.length ? players.map(playerRow).join('') : '<p class="admin-empty">Henüz oyuncu yok. Soldaki formdan ilk oyuncuyu ekle.</p>'}</div>
      </section>
    </section>`
}

async function uploadAvatar(blob) {
  const { url } = await uploadFile('/api/admin/upload?folder=avatars', blob, avatarFileName(blob))
  return url
}

function readFields(form) {
  return { gameName: form.gameName.value, tag: form.tag.value, ingameName: form.ingameName?.value ?? '' }
}

function mountPanel(main, { refresh }, { players, matches, pending }) {
  const byId = new Map(players.map((player) => [player.id, player]))
  // Oturum düştüyse giriş ekranına dön
  const helpers = formHelpers(main, refresh, {
    onAuthError: (error) => {
      if (!(error instanceof AuthError)) return false
      resetSession()
      refresh()
      return true
    },
  })
  const { busy, done, fail } = helpers

  // Eşyalar sekmesi ilk açıldığında yüklenir (Data Dragon'dan eşya listesi çekilir).
  let itemsMounted = false
  function switchTab(tab) {
    activeTab = tab
    main.querySelectorAll('.admin-tab').forEach((button) => button.classList.toggle('active', button.dataset.tab === tab))
    main.querySelectorAll('[data-panel]').forEach((panel) => { panel.hidden = panel.dataset.panel !== tab })
    main.querySelector('.flash').hidden = true
    if (tab === 'items' && !itemsMounted) {
      itemsMounted = true
      mountItems(main, helpers)
    }
  }
  if (activeTab === 'items') switchTab('items')

  mountMatches(main, helpers, { matches, pending, players })

  main.querySelector('.admin-tabs').addEventListener('click', (event) => {
    const tab = event.target.closest('[data-tab]')?.dataset.tab
    if (tab) switchTab(tab)
  })

  const addForm = main.querySelector('#add-player')
  bindAvatarPicker(addForm, (message) => showFlash(main, message))
  addForm.addEventListener('submit', (event) => {
    event.preventDefault()
    busy(addForm, async () => {
      const fields = readFields(addForm)
      if (!fields.gameName.trim()) throw new Error('Nick boş olamaz.')
      const avatarUrl = addForm.avatarBlob ? await uploadAvatar(addForm.avatarBlob) : null
      await sendJson('POST', '/api/admin/players', { ...fields, avatarUrl })
      done(`${fields.gameName.trim()} eklendi.`)
    })
  })

  main.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]')
    if (!button) return
    const action = button.dataset.action
    const container = button.closest('[data-id]')
    const player = container && byId.get(Number(container.dataset.id))

    try {
      if (action === 'logout') {
        await sendJson('POST', '/api/auth?action=logout')
        resetSession()
        refresh()
      } else if (action === 'edit') {
        container.outerHTML = editRow(player)
        const form = main.querySelector(`.admin-edit[data-id="${player.id}"]`)
        bindAvatarPicker(form, (message) => showFlash(main, message))
        bindEditSubmit(form, player)
        form.gameName.focus()
      } else if (action === 'cancel') {
        container.outerHTML = playerRow(player)
      } else if (action === 'remove-avatar') {
        container.avatarBlob = null
        container.removeAvatar = true
        container.querySelector('.avatar-picker-preview').innerHTML = `<span>${escapeHtml(initials(player.gameName))}</span>`
        button.remove()
      } else if (action === 'toggle') {
        button.disabled = true
        await sendJson('PATCH', '/api/admin/players', { id: player.id, isActive: !player.isActive })
        done(`${player.gameName} ${player.isActive ? 'pasifleştirildi — leaderboard\'da görünmeyecek' : 'aktifleştirildi'}.`)
      } else if (action === 'delete') {
        if (!confirm(`${player.gameName} silinsin mi? Bu işlem geri alınamaz.`)) return
        button.disabled = true
        await sendJson('DELETE', `/api/admin/players?id=${player.id}`)
        done(`${player.gameName} silindi.`)
      }
    } catch (error) {
      button.disabled = false
      fail(error)
    }
  })

  function bindEditSubmit(form, player) {
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      busy(form, async () => {
        const fields = readFields(form)
        if (!fields.gameName.trim()) throw new Error('Nick boş olamaz.')
        const changes = { id: player.id, ...fields }
        if (form.avatarBlob) changes.avatarUrl = await uploadAvatar(form.avatarBlob)
        else if (form.removeAvatar) changes.avatarUrl = null
        await sendJson('PATCH', '/api/admin/players', changes)
        done(`${fields.gameName.trim()} güncellendi.`)
      })
    })
  }
}

export async function adminView() {
  // Üç istek aynı anda gider (arka arkaya beklemez); oturum yoksa hepsi 401 döner → giriş ekranı.
  let players, matches, pending
  try {
    ;[{ players }, { matches }, { pending }] = await Promise.all([
      getJson('/api/admin/players'),
      getJson('/api/admin/matches'),
      getJson('/api/admin/pending-matches'),
      ddragonReady(), // şampiyon ikonları için
    ])
  } catch (error) {
    if (error instanceof AuthError) return { html: loginHtml(), mount: mountLogin }
    throw error
  }
  if (pending.length && !autoOpened) activeTab = 'matches'
  autoOpened = true
  return { html: panelHtml(players, matches, pending), mount: (main, context) => mountPanel(main, context, { players, matches, pending }) }
}
