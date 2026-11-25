import { getJson, sendJson } from '../api.js'
import { ITEM_CATEGORIES, getAllItems, getVersion, itemIcon } from '../ddragon.js'
import { normalize } from '../combobox.js'
import { escapeHtml } from '../ui.js'

// GEÇİCİ admin sekmesi: Rastgele Eşya Kurası havuzundan istenmeyen eşyaları seçmek için.
// Bir eşyaya tıklamak onu "istenmeyen" yapar (kurada dağıtılmaz), tekrar tıklamak geri alır.

export function itemsTabHtml() {
  return `
    <section class="panel admin-card items-card" id="items-admin">
      <span class="eyebrow">RASTGELE EŞYA KURASI · EŞYA HAVUZU</span>
      <h2>İstenmeyen eşyaları seç</h2>
      <p class="draw-intro">Riot'un listesindeki bütün eşyalar burada. Kurada, <b>istenmeyen</b> işaretlemediğin her eşya çıkabilir (bot slotu botlardan, diğer 5 slot geri kalanlardan). Eşyaya tıklayınca istenmeyen olur, tekrar tıklayınca havuza döner; her grubu toplu da işaretleyebilirsin. Değişiklik anında kaydedilir.</p>
      <div class="items-toolbar">
        <input class="items-search" type="search" placeholder="Eşya ara…" autocomplete="off" spellcheck="false">
        <div class="table-sort" data-role="filter">
          <button type="button" data-filter="all" class="active">Tümü</button>
          <button type="button" data-filter="in">Havuzdakiler</button>
          <button type="button" data-filter="out">İstenmeyenler</button>
        </div>
        <span class="items-count" data-role="count"></span>
      </div>
      <div data-role="items"></div>
    </section>`
}

export async function mountItems(main, helpers) {
  const root = main.querySelector('#items-admin')
  const list = root.querySelector('[data-role="items"]')
  let all, excluded
  try {
    await getVersion()
    ;[all, { items: excluded }] = await Promise.all([getAllItems(), getJson('/api/excluded-items?admin=1')])
  } catch (error) {
    list.innerHTML = `<p class="admin-empty">${escapeHtml(error.message || 'Eşya listesi alınamadı.')}</p>`
    return
  }
  const skip = new Set(excluded.map((item) => item.id))
  const byId = new Map(all.map((item) => [item.id, item]))
  let filter = 'all'
  let query = ''

  function section(category, items) {
    const visible = items
      .filter((item) => filter === 'all' || (filter === 'out') === skip.has(item.id))
      .filter((item) => !query || normalize(item.name).includes(query))
    if (!visible.length) return ''
    const outCount = items.filter((item) => skip.has(item.id)).length
    return `
      <div class="items-section-head">
        <h3 class="items-section">${category.title} <small>${items.length - outCount} havuzda · ${outCount} istenmeyen</small></h3>
        <div class="items-bulk">
          <button class="btn btn-danger btn-small" type="button" data-bulk="out" data-cat="${category.key}">Hepsini istenmeyen yap</button>
          <button class="btn btn-ghost btn-small" type="button" data-bulk="in" data-cat="${category.key}">Hepsini havuza al</button>
        </div>
      </div>
      <div class="pool-grid">${visible.map((item) => `
        <button type="button" class="pool-item ${skip.has(item.id) ? 'excluded' : ''}" data-item="${item.id}" title="${escapeHtml(item.name)}">
          ${itemIcon(item)}<span class="pool-name">${escapeHtml(item.name)}</span><small>${item.gold} altın</small>
          <i class="pool-flag">${skip.has(item.id) ? 'İSTENMİYOR' : ''}</i>
        </button>`).join('')}
      </div>`
  }

  function render() {
    const inPool = all.filter((item) => !skip.has(item.id))
    root.querySelector('[data-role="count"]').textContent = `Havuzda ${inPool.length} · İstenmeyen ${all.length - inPool.length}`
    list.innerHTML = ITEM_CATEGORIES.map((category) => section(category, all.filter((item) => item.category === category.key))).join('') || '<p class="admin-empty">Eşya bulunamadı.</p>'
  }

  root.querySelector('.items-search').addEventListener('input', (event) => {
    query = normalize(event.target.value.trim())
    render()
  })
  root.querySelector('[data-role="filter"]').addEventListener('click', (event) => {
    const value = event.target.closest('[data-filter]')?.dataset.filter
    if (!value) return
    filter = value
    root.querySelectorAll('[data-filter]').forEach((button) => button.classList.toggle('active', button.dataset.filter === value))
    render()
  })
  // Toplu: bir kategorideki (aramaya uyan) bütün eşyaları istenmeyen yap / havuza al
  async function bulk(button) {
    const exclude = button.dataset.bulk === 'out'
    const items = all
      .filter((item) => item.category === button.dataset.cat)
      .filter((item) => !query || normalize(item.name).includes(query))
      .filter((item) => skip.has(item.id) !== exclude)
    if (!items.length) return
    const title = ITEM_CATEGORIES.find((category) => category.key === button.dataset.cat).title
    if (!confirm(`${title}: ${items.length} eşya ${exclude ? 'istenmeyenlere eklensin' : 'havuza geri alınsın'} mi?`)) return
    button.disabled = true
    try {
      await sendJson('PUT', '/api/excluded-items', { items: items.map((item) => ({ itemId: item.id, name: item.name })), excluded: exclude })
      items.forEach((item) => (exclude ? skip.add(item.id) : skip.delete(item.id)))
      render()
    } catch (error) {
      button.disabled = false
      helpers.fail(error)
    }
  }

  // Tıklama anında görünür; kayıt başarısız olursa geri alınır.
  list.addEventListener('click', async (event) => {
    const bulkButton = event.target.closest('[data-bulk]')
    if (bulkButton) return bulk(bulkButton)
    const id = event.target.closest('[data-item]')?.dataset.item
    if (!id) return
    const exclude = !skip.has(id)
    if (exclude) skip.add(id)
    else skip.delete(id)
    render()
    try {
      await sendJson('PUT', '/api/excluded-items', { itemId: id, name: byId.get(id)?.name, excluded: exclude })
    } catch (error) {
      if (exclude) skip.delete(id)
      else skip.add(id)
      render()
      helpers.fail(error)
    }
  })

  render()
}
