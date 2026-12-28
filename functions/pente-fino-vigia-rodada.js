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
const { temColeta } = require('./dia-de-coleta') // 28/12 (dono): fim de semana e feriado não têm rodada

/** A rodada mais recente que já devia ter gravado (horário + 1h30), em ms. */
function rodadaDevida(agora) {
  const d = new Date(agora)
  const dia = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  const todas = []
  for (let k = -10; k <= 0; k++) for (const h of HORAS_UTC) todas.push(dia + k * 24 * H + h * H)
  return todas.filter((s) => s + FOLGA <= agora && temColeta(s)).pop()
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

/**
 * 22/12 (dono: "enquanto meu computador tiver ligado ele vai revendo e filtrando de novo"): pede uma rodada quando o robô do
 * computador mandou leitura nova depois da última rodada gravada. Espera 10 minutos sem leitura nova (o robô terminou o
 * ciclo), não pede de novo enquanto uma rodada pedida assim pode estar rodando (90 min) e deixa para as rodadas fixas das 6h, 13h e 20h.
 */
function pedirPorLeitura(leituraNova, ultima, pedidoEm, agora = Date.now()) {
  const l = Number(leituraNova) || 0
  if (!temColeta(agora)) return { disparar: false, motivo: 'hoje não tem rodada (fim de semana ou feriado); a leitura nova entra na próxima' }
  if (!l || l <= (Number(ultima) || 0)) return { disparar: false, motivo: 'nenhuma leitura nova do computador depois da última rodada' }
  if (agora - l < 10 * 60e3) return { disparar: false, motivo: 'o robô do computador ainda está mandando a leitura' }
  if ((Number(pedidoEm) || 0) > agora - 90 * 60e3) return { disparar: false, motivo: 'já pedi uma rodada pela leitura nova há pouco' }
  if (HORAS_UTC.includes(new Date(agora).getUTCHours())) return { disparar: false, motivo: 'a rodada fixa desta hora já cobre a leitura nova' }
  // corte de gasto 3 (dono 22/12): rodada extra pela leitura nova no máximo a cada 6 horas; as fixas das 6h, 13h e 20h seguem
  if ((Number(ultima) || 0) > agora - 6 * 3600e3) return { disparar: false, motivo: 'a última rodada foi há menos de 6 horas; a leitura nova entra na próxima' }
  return { disparar: true, motivo: 'leitura nova do computador do dono: pedi uma rodada para o filtro rodar de novo' }
}

module.exports = { decidirRodada, rodadaDevida, pedirPorLeitura }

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
    // leitura nova do computador do dono: o filtro roda de novo (só se a vigia acima não pediu já)
    if (!d.disparar) {
      const [nova, pedido] = await Promise.all(['leitura_nova', 'por_leitura'].map((k) => db.ref(`pentefino_rodada/${k}`).get().then((x) => x.val())))
      const p = pedirPorLeitura(nova, ultima, pedido, Date.now())
      console.log(`leitura do computador: ${p.motivo}`)
      if (p.disparar) { await db.ref('pentefino_rodada/por_leitura').set(Date.now()); d.disparar = true }
    }
    if (d.disparar) console.log('DISPARAR')
    process.exit(0)
  })().catch((x) => { console.error(String(x.message || x).slice(0, 300)); process.exit(1) })
}
