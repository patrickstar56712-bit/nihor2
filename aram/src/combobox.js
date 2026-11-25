import { escapeHtml } from './ui.js'

const MAX_RESULTS = 8

// Arama için: küçük harf, Türkçe karakterler sadeleşir (ş→s, ı→i, ğ→g ...), böylece "sari" → "SARI ŞEKER" bulunur.
export function normalize(text) {
  return String(text ?? '')
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
}

// Yazdıkça öneri gösteren oyuncu kutusu.
// options(): [{ id, label, hint }] · isTaken(id): başka satırda seçili mi · onChange(id | null)
// onCreate(yazılan ad): eşleşen oyuncu yoksa "+ Oyuncu ekle" seçeneği gösterilir; yeni oyuncunun id'sini döndürmeli (vazgeçilirse null).
export function createCombobox(root, { options, isTaken, onChange, onCreate }) {
  const input = root.querySelector('input')
  const list = root.querySelector('ul')
  let selectedId = null
  let matches = []
  let active = 0

  const labelOf = (id) => options().find((option) => option.id === id)?.label ?? ''

  function close() {
    list.hidden = true
    input.setAttribute('aria-expanded', 'false')
  }

  function render() {
    const query = normalize(input.value)
    matches = options()
      .filter((option) => option.id === selectedId || !isTaken(option.id))
      .filter((option) => !query || normalize(option.label).includes(query))
      .slice(0, MAX_RESULTS)
    // Eşleşme yoksa (ve onCreate verilmişse) tek seçenek: yazılan adla yeni oyuncu ekle.
    if (!matches.length && onCreate) matches = [{ create: true }]
    active = Math.min(active, Math.max(matches.length - 1, 0))
    const typed = input.value.trim()
    list.innerHTML = matches.length
      ? matches.map((option, index) => option.create
        ? `<li role="option" data-create class="create ${index === active ? 'active' : ''}">+ ${typed ? `"${escapeHtml(typed)}" adlı ` : ''}oyuncuyu ekle</li>`
        : `<li role="option" data-id="${option.id}" class="${index === active ? 'active' : ''}">${escapeHtml(option.label)}${option.hint ? ` <small>${escapeHtml(option.hint)}</small>` : ''}</li>`).join('')
      : '<li class="empty">Eşleşen oyuncu yok</li>'
    list.hidden = false
    input.setAttribute('aria-expanded', 'true')
  }

  async function create() {
    close()
    const id = await onCreate(input.value.trim())
    if (id) select(id)
    else input.focus()
  }

  function choose(option) {
    if (option.create) create()
    else select(option.id)
  }

  function select(id, { silent = false } = {}) {
    selectedId = id
    input.value = id ? labelOf(id) : ''
    root.classList.toggle('invalid', false)
    root.classList.toggle('filled', Boolean(id))
    close()
    if (!silent) onChange(id)
  }

  input.addEventListener('focus', () => {
    input.select()
    active = 0
    render()
  })

  input.addEventListener('input', () => {
    if (selectedId) {
      selectedId = null
      root.classList.remove('filled')
      onChange(null)
    }
    active = 0
    render()
  })

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (list.hidden) return render()
      active = (active + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % Math.max(matches.length, 1)
      render()
    } else if (event.key === 'Enter') {
      if (!list.hidden && matches[active]) {
        event.preventDefault() // formu göndermek yerine öneriyi seç
        choose(matches[active])
      }
    } else if (event.key === 'Escape') {
      close()
    }
  })

  // mousedown: input odağını kaybetmeden seçim yapılsın
  list.addEventListener('mousedown', (event) => {
    event.preventDefault()
    const item = event.target.closest('li')
    if (item?.hasAttribute('data-create')) create()
    else if (item?.dataset.id) select(Number(item.dataset.id))
  })

  // Odak çıkınca: yazılan ad tek bir oyuncuyla birebir eşleşiyorsa onu seç; değilse geçersiz işaretle.
  input.addEventListener('blur', () => {
    close()
    if (selectedId) {
      input.value = labelOf(selectedId)
      return
    }
    const query = normalize(input.value)
    if (!query) return root.classList.remove('invalid')
    const exact = options().filter((option) => !isTaken(option.id) && normalize(option.label) === query)
    if (exact.length === 1) select(exact[0].id)
    else root.classList.add('invalid')
  })

  return {
    get value() {
      return selectedId
    },
    set(id) {
      select(id ?? null, { silent: true })
    },
    // Seçim yapmadan kutuya metin yazar (ör. hızlı eklemede bulunamayan oyuncu adı); geçersiz olarak işaretlenir.
    setText(text) {
      select(null, { silent: true })
      input.value = text ?? ''
      root.classList.toggle('invalid', Boolean(text))
    },
  }
}
