// KDA = (kill + asist) / ölüm; ölüm 0 ise 1 kabul edilir.
export function getKda(player) {
  return (player.kills + player.assists) / Math.max(player.deaths, 1)
}
