/*
 * Vigia das rodadas do pente-fino (dono 22/12: "Esse erro não tem trava? Pra isso não acontecer?").
 * Em 21/12 e 22/12 o horário do GitHub pulou as rodadas das 13h, 20h e 6h e ninguém avisou: a conferência só rodava
 * depois de uma rodada, então rodada que não começa ficava calada. Agora a rotina do Google (gcp/rotina.sh), toda hora:
 *  - lê a hora da última rodada gravada (pentefino/{inst}/coletado_em, a mais nova de todos os clientes);
 *  - se a rodada das 6h, 13h ou 20h de Maceió não gravou nada até 1h30 depois, avisa o dono no WhatsApp e imprime
 *    DISPARAR (a rotina chama a rodada de novo sozinha). Tenta de novo mais uma vez 3h depois; aí só avisa.
 * node pente-fino-vigia-rodada.js
 */
const H = 3600e3
const HORAS_UTC = [9, 16, 23] // 6h, 13h e 20h de Maceió
const FOLGA = 1.5 * H

/** A rodada mais recente que já devia ter gravado (horário + 1h30), em ms. */
function rodadaDevida(agora) {
  const d = new Date(agora)
  const dia = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  const todas = []
  for (const k of [-1, 0]) for (const h of HORAS_UTC) todas.push(dia + k * 24 * H + h * H)
  return todas.filter((s) => s + FOLGA <= agora).pop()
}

/**
 * @param {number} ultima hora da última rodada gravada (ms)
 * @param {{rodada?: number, vezes?: number}} marca o que já foi feito para a rodada atrasada (pentefino_rodada/recuperar)
 * @returns {{ disparar: boolean, avisar: boolean, rodada: number, vezes: number, motivo: string }}
 */
function decidirRodada(ultima, marca, agora = Date.now()) {
  const rodada = rodadaDevida(agora)
  const hora = `${String((new Date(rodada).getUTCHours() + 21) % 24).padStart(2, '0')}h`
  if ((Number(ultima) || 0) >= rodada - 10 * 60e3) return { disparar: false, avisar: false, rodada, vezes: 0, motivo: `a rodada das ${hora} rodou` }
  const vezes = marca && marca.rodada === rodada ? Number(marca.vezes) || 0 : 0
  if (vezes === 0) return { disparar: true, avisar: true, rodada, vezes: 1, motivo: `a rodada das ${hora} de Maceió não rodou; pedi de novo` }
  if (vezes === 1 && agora >= rodada + 3 * H) return { disparar: true, avisar: true, rodada, vezes: 2, motivo: `a rodada das ${hora} de Maceió ainda não rodou; pedi pela segunda vez` }
  return { disparar: false, avisar: false, rodada, vezes, motivo: `a rodada das ${hora} já foi pedida de novo (${vezes}x)` }
}

module.exports = { decidirRodada, rodadaDevida }

if (require.main === module) {
  const admin = require('firebase-admin')
  const conta = process.env.FIREBASE_CONTA
  if (!conta && !process.env.ROBO_NA_NUVEM) { console.log('Falta o segredo FIREBASE_CONTA: vigia das rodadas não rodou.'); process.exit(0) }
  admin.initializeApp({ credential: conta ? admin.credential.cert(JSON.parse(conta)) : admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
  ;(async () => {
    const db = admin.database()
    const { access_token: tok } = await admin.app().options.credential.getAccessToken()
    const r = await fetch('https://timeoperacao-eb6d2-default-rtdb.firebaseio.com/pentefino.json?shallow=true', { headers: { Authorization: `Bearer ${tok}` } })
    const insts = Object.keys((await r.json()) || {})
    let ultima = 0
    for (const i of insts) ultima = Math.max(ultima, Number((await db.ref(`pentefino/${i}/coletado_em`).get()).val()) || 0)
    const ref = db.ref('pentefino_rodada/recuperar')
    const d = decidirRodada(ultima, (await ref.get()).val())
    console.log(`vigia das rodadas do pente-fino: ${d.motivo} (última gravada ${ultima ? new Date(ultima).toISOString() : 'nunca'})`)
    if (d.disparar) await ref.set({ rodada: d.rodada, vezes: d.vezes, em: Date.now() })
    if (d.avisar) await require('./dono-aviso').avisarDono('Pente-fino: rodada não rodou', `${d.motivo[0].toUpperCase()}${d.motivo.slice(1)}. O sistema pediu sozinho e confere de novo na próxima hora.`, 'pente-fino-rodada').catch((e) => console.log('aviso falhou:', String(e.message).slice(0, 120)))
    if (d.disparar) console.log('DISPARAR')
    process.exit(0)
  })().catch((x) => { console.error(String(x.message || x).slice(0, 300)); process.exit(1) })
}
