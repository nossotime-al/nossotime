/*
 * Obra (dono 21/12, item 9): quem atualiza a obra manda junto a localização tirada pelo aparelho na hora.
 * Pede ao navegador uma vez por atualização; se a pessoa negar ou o aparelho não tiver GPS, a atualização vai sem ela.
 * A localização alimenta o mapa do Plano da gestão (item 9, peça do mapa).
 */
export type Local = { lat: number; lng: number; prec: number; em: number }
export function posicao(espera = 8000): Promise<Local | undefined> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(undefined)
  return new Promise((ok) => {
    const t = setTimeout(() => ok(undefined), espera + 500)
    navigator.geolocation.getCurrentPosition(
      (p) => { clearTimeout(t); ok({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), prec: Math.round(p.coords.accuracy), em: Date.now() }) },
      () => { clearTimeout(t); ok(undefined) },
      { enableHighAccuracy: true, timeout: espera, maximumAge: 60000 },
    )
  })
}
/** Última localização mandada nas atualizações da obra (registros e etapas concluídas). */
export function ultimaPosicao(regs: { local?: Local; nome: string; em: number }[]): { local: Local; nome: string } | null {
  let m: { local: Local; nome: string } | null = null
  for (const r of regs) if (r.local && (!m || r.local.em > m.local.em)) m = { local: r.local, nome: r.nome }
  return m
}
