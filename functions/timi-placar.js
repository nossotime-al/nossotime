/*
 * O placar do Timi (dono 28/12 11h39: "ir acompanhando quantas % de perguntas ele já consegue responder... até chegar em 100%").
 * Conta quantas perguntas e pedidos o Timi resolveu, e quem resolveu. Só números: nem a pergunta, nem quem fez.
 *  - sozinho: as regras, no aparelho. O app manda a soma de tempos em tempos (src/lib/placarTimi.ts).
 *  - lembrou: já tinha aprendido com o Gemini.   - gemini: o Gemini respondeu por ele.
 *  - nao: ninguém soube.   - fora: não era do Nosso Time (fica fora da conta da porcentagem).
 * Lugar: instituicoes_extensoes/{inst}/timi_placar/{AAAA-MM-DD}/{tipo}. Nenhum app lê nem grava direto: só o servidor.
 * O Time ADM (IA, Memória do Timi) lê por aqui, e só o dono.
 */
const admin = { database: () => require('firebase-admin').database() }
const { FORA, REGRA } = require('./timi-memoria')
const { paraODono } = require('./timi-jeitos')
const { rodadaOk } = require('./timi-treino-guardar')
const TIPOS = ['sozinho', 'lembrou', 'gemini', 'nao', 'fora']
const DO_APP = ['sozinho', 'nao'] // o resto quem conta é o servidor
const DIAS = 90
const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const diaDe = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'America/Maceio' })

/** Soma no dia de hoje. Falhar aqui nunca atrapalha a resposta à pessoa. */
async function contar(inst, somas, agora = Date.now()) {
  const l = Object.entries(somas).filter(([k, n]) => TIPOS.includes(k) && Number.isInteger(n) && n > 0)
  try { await Promise.all(l.map(([k, n]) => admin.database().ref(`instituicoes_extensoes/${inst}/timi_placar/${diaDe(agora)}/${k}`).transaction((v) => (Number(v) || 0) + n))) } catch (e) { console.error('timi_placar', e.message) }
}
/** O que o app contou no aparelho: só pessoa ativa do órgão, e no máximo 200 de cada por vez. */
async function contarDoApp({ u, inst, org, corpo }) {
  const m = (await admin.database().ref(`instituicoes/${inst}/orgaos/${org}/membros/${u.uid}`).get()).val()
  if (!m || m.ativo !== true) throw Object.assign(new Error('Sem acesso a este órgão.'), { codigo: 403 })
  const n = (x) => Math.min(200, Math.max(0, Math.floor(Number(x) || 0)))
  await contar(inst, Object.fromEntries(DO_APP.map((k) => [k, n(corpo?.somas?.[k])])))
  return { ok: true }
}
/** Para o Time ADM: os dias, o que ele aprendeu com o Gemini em cada cliente, e as provas. */
async function memoriaDoTimi({ insts, agora = Date.now() }) {
  const desde = diaDe(agora - DIAS * 864e5), clientes = {}
  await Promise.all([...new Set((Array.isArray(insts) ? insts : []).filter(idOk))].slice(0, 60).map(async (inst) => {
    const base = admin.database().ref(`instituicoes_extensoes/${inst}`)
    const [p, a, je] = await Promise.all([base.child('timi_placar').get(), base.child('timi_aprendeu').get(), base.child('timi_jeitos').get()])
    const aprendeu = Object.values(a.val() || {}).filter((v) => v && v.regra === REGRA && typeof v.resposta === 'string' && v.resposta !== FORA)
      .map((v) => ({ pergunta: String(v.dita || v.pergunta || ''), resposta: v.resposta, em: Number(v.em) || 0 })).concat(paraODono(je.val())).sort((x, y) => y.em - x.em)
    clientes[inst] = { dias: Object.fromEntries(Object.entries(p.val() || {}).filter(([d]) => d >= desde)), aprendeu }
  }))
  // as provas feitas à mão e as do robô de todo dia (timi-treino-robo.js), em ordem
  const doRobo = Object.values((await admin.database().ref('timi_treino/rodadas').get().catch(() => null))?.val() || {}).filter(rodadaOk)
  return { clientes, treino: [...require('./timi-treino.json').rodadas, ...doRobo].sort((x, y) => Date.parse(x.em) - Date.parse(y.em)) }
}
module.exports = { contar, contarDoApp, memoriaDoTimi, TIPOS, diaDe }
