export const crown = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 7 4.5 4L12 4l4.5 7L21 7l-1.5 12h-15L3 7Z"/><path d="M5 22h14"/></svg>'

export function relativeTime(iso) {
  if (!iso) return '—'
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'az önce'
  if (minutes < 60) return `${minutes} dk önce`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} sa önce`
  return `${Math.floor(minutes / (60 * 24))} gün önce`
}

export function stateBox(message, kind = '') {
  return `<div class="state-box ${kind}">${escapeHtml(message)}</div>`
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
}

export function initials(name) {
  return String(name ?? '').trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toLocaleUpperCase('tr')
}

// Profil resmi varsa yuvarlak içinde gösterilir, yoksa baş harfler.
export function avatar(player, size = '') {
  const content = player.avatarUrl
    ? `<img src="${escapeHtml(player.avatarUrl)}" alt="${escapeHtml(player.name)}" loading="lazy">`
    : `<span>${escapeHtml(player.initials ?? initials(player.name))}</span>`
  return `<div class="avatar avatar-${player.color ?? 'blue'} ${size}">${content}</div>`
}
