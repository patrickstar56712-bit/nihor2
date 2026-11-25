import { getJson } from '../api.js'
import { getAllItems, getChampions } from '../ddragon.js'
import { flashHtml, formHelpers } from '../flash.js'
import { playerOption } from '../player-modal.js'
import { drawHtml, mountDraw } from './draw.js'
import { matchFormHtml, mountMatchForm } from './match-form.js'

// İki sayfa aynı akışı kullanır: oyuncu seç → kura → grup birden çok maç oynar → her maç onaya gider.
//  normal → Normal Kura
//  items  → Rastgele Eşya Kurası (her maçta her oyuncuya rastgele ARAM eşyaları)
const PAGES = {
  normal: { title: 'Normal Kura', storageKey: 'aram-group:normal', items: false },
  items: { title: 'Rastgele Eşya Kurası', storageKey: 'aram-group:items', items: true },
}

export function drawPageView(kind = 'normal') {
  return async () => {
    const page = PAGES[kind]
    const { players } = await getJson('/api/leaderboard')
    // Şampiyon/eşya listelerini arka planda hazırla (seçim paneli açılınca beklemesin)
    getChampions().catch(() => {})
    if (page.items) getAllItems().catch(() => {})

    return {
      html: `
        <section class="hero-heading"><div><span class="eyebrow">SEZON 01 · ARAM ARENA</span><h1>${page.title}</h1></div></section>
        ${flashHtml()}
        <section class="admin-layout admin-matches-layout">
          ${drawHtml()}
          ${matchFormHtml('public', { items: page.items })}
        </section>`,
      mount: (main, { refresh }) => {
        // Ortak öneri listesi: kurada ve maç formunda eklenen yeni oyuncular ikisinde de görünür.
        const options = players.map(playerOption)
        const rated = players.filter((player) => player.games > 0)
        const averageKda = rated.length ? rated.reduce((sum, player) => sum + Number(player.kda), 0) / rated.length : 1
        const kdaById = new Map(rated.map((player) => [player.id, Number(player.kda)]))
        // Maçı olmayan (yeni) oyuncular ortalama KDA ile değerlendirilir.
        const kdaOf = (id) => kdaById.get(id) ?? averageKda

        const helpers = formHelpers(main, refresh)
        let draw
        const form = mountMatchForm(main, helpers, {
          mode: 'public',
          options,
          items: page.items,
          storageKey: page.storageKey,
          onGroupClosed: () => draw.clear(),
        })
        draw = mountDraw(main, {
          options,
          kdaOf,
          onDraw: (teams) => {
            if (!form.loadTeams(teams)) return false
            helpers.showFlash('Takımlar belirlendi! Her maç bitince "Maçı gönder"e bas; takımlar aynı kalır. Oyun bitince "Grubu kapat".', 'success')
            main.querySelector('#match-form').scrollIntoView({ behavior: 'smooth', block: 'start' })
            return true
          },
        })
        // Yarım kalan grup varsa kura alanına da oyuncuları yerleştir
        const saved = form.playerIds()
        if (saved.some(Boolean)) draw.setPlayers(saved)
      },
    }
  }
}
