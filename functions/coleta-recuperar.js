/*
 * Coleta que cai se recupera sozinha (dono 19/12: "isso tem que rodar só", "crie trava nas falhas").
 * Motivo: em 19/12 a coleta das 6h caiu por falta de memória (o processo morreu, sem gravar o fim) e só rodou de novo
 * quando o Claude mandou rodar. Agora:
 *  - node coleta-recuperar.js --caiu <código>   (functions/coleta-sp.sh, quando a coleta morre): tira a marca "em andamento"
 *    e avisa o dono que a rotina vai tentar de novo sozinha;
 *  - node coleta-recuperar.js                    (gcp/rotina.sh, toda hora de 7h a 20h): se a coleta de hoje ainda não
 *    terminou e nenhuma está rodando, imprime DISPARAR (a rotina chama o job "coleta-dados-sp" de novo). No máximo 3 vezes
 *    por dia; na 3ª sem sucesso, avisa o dono.
 */
const H = 3600e3
const MAX_POR_DIA = 3
const { semColeta } = require('./dia-de-coleta')
const diaDe = (agora) => new Date(agora - 3 * H).toISOString().slice(0, 10)
const inicioDoDia = (agora) => { const d = new Date(agora - 3 * H); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + 3 * H }

/**
 * Decide se a rotina deve disparar a coleta de novo.
 * @param {object} st coleta_status ({ por_onde: { 'google-sao-paulo': {em} }, em_andamento: {em}, recuperar: { 'AAAA-MM-DD': n } })
 * @returns {{ disparar: boolean, motivo: string, tentativa?: number, ultima?: boolean }}
 */
function decidir(st, agora = Date.now()) {
  st = st || {}
  if (semColeta(agora)) return { disparar: false, motivo: `hoje não tem coleta (${semColeta(agora)})` }
  const hoje = inicioDoDia(agora)
  const hora = Math.floor((agora - hoje) / H)
  if (hora < 7 || hora > 20) return { disparar: false, motivo: 'fora do horário de recuperar (7h às 20h)' }
  const google = Number(st.por_onde && st.por_onde['google-sao-paulo'] && st.por_onde['google-sao-paulo'].em) || 0
  if (google >= hoje + 5 * H) return { disparar: false, motivo: 'a coleta de hoje já terminou' }
  const andamento = Number(st.em_andamento && st.em_andamento.em) || 0
  if (andamento && agora - andamento < 2 * H) return { disparar: false, motivo: 'tem uma coleta rodando agora' }
  const feitas = Number(st.recuperar && st.recuperar[diaDe(agora)]) || 0
  if (feitas >= MAX_POR_DIA) return { disparar: false, motivo: `já tentou ${MAX_POR_DIA} vezes hoje` }
  return { disparar: true, motivo: 'a coleta de hoje não terminou', tentativa: feitas + 1, ultima: feitas + 1 === MAX_POR_DIA }
}

async function rodar({ db, avisar, agora = Date.now(), log = console.log, argv = process.argv }) {
  const i = argv.indexOf('--caiu')
  if (i >= 0) {
    const cod = argv[i + 1] || '?'
    await db().ref('coleta_status/em_andamento').remove().catch(() => undefined)
    const st = (await db().ref('coleta_status').get()).val() || {}
    const feitas = Number(st.recuperar && st.recuperar[diaDe(agora)]) || 0
    const texto = feitas >= MAX_POR_DIA
      ? `A coleta de dados caiu de novo (código ${cod}), pela ${feitas}ª vez hoje. O painel continua com os últimos dados bons; no próximo dia útil, às 6h, ela roda de novo.`
      : `A coleta de dados caiu no meio (código ${cod}). O painel continua com os últimos dados bons e a rotina do Google tenta de novo sozinha na próxima hora.`
    log(texto)
    await avisar('A coleta de dados caiu', texto, 'conferencia-coleta').catch((x) => log(`aviso não saiu: ${String(x.message || x).slice(0, 120)}`))
    return 'CAIU'
  }
  const st = (await db().ref('coleta_status').get()).val() || {}
  const d = decidir(st, agora)
  if (!d.disparar) { log(`recuperar coleta: não (${d.motivo})`); return 'NAO' }
  await db().ref(`coleta_status/recuperar/${diaDe(agora)}`).set(d.tentativa)
  for (const k of Object.keys(st.recuperar || {})) if (k < diaDe(agora - 7 * 24 * H)) await db().ref(`coleta_status/recuperar/${k}`).remove()
  log(`recuperar coleta: tentativa ${d.tentativa} de ${MAX_POR_DIA} hoje`)
  log('DISPARAR')
  return 'DISPARAR'
}

module.exports = { decidir, rodar, MAX_POR_DIA }

if (require.main === module) {
  const admin = require('firebase-admin')
  const conta = process.env.FIREBASE_CONTA
  admin.initializeApp({ credential: conta ? admin.credential.cert(JSON.parse(conta)) : admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
  const { avisarDono } = require('./dono-aviso')
  rodar({ db: () => admin.database(), avisar: avisarDono })
    .then(() => process.exit(0))
    .catch((x) => { console.error(String(x.message || x).slice(0, 300)); process.exit(1) })
}
