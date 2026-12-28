/*
 * Apagar junto (dono 27/12: "quando você exclui a Meta e qualquer projeto que tenha dentro dessa Meta, tudo que era
 * relacionado a ela também tem que ser excluído").
 * Roda no servidor, sozinho, para qualquer app e qualquer aparelho:
 *  - projeto (item) que saiu de itens/{id}: tira o que só existia por causa dele (painel de cada pessoa, resposta do risco,
 *    ligação com promessa e com a meta, lugar na pauta das reuniões, avisos que apontam para ele). Se o projeto foi para a
 *    lixeira, o que saiu fica guardado nela (levou) e volta quando o ADM restaurar.
 *  - meta apagada (planos/{pid}/apagada): as reuniões marcadas para a meta vão para a lixeira (30 dias, o ADM restaura),
 *    e os avisos delas saem. Comando que nasceu da ata de uma dessas reuniões NÃO sai: ele já é de outra pessoa.
 * A conta do que sai é pura (oQueSaiDoProjeto, oQueSaiDaMeta) e é conferida pela trava scripts/testar-apagar-junto.mjs.
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const { oQueSaiDoProjeto, oQueSaiDaMeta, oQueSaiDaReuniao, devolverDoProjeto } = require('./apagar-junto-conta')

const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const obj = (v) => (v && typeof v === 'object' ? v : {})

/* ------------------------------------------------------------------ no servidor (só quando roda como função) */
const db = () => admin.database()
const lerEvento = (ev) => { let d = ev.data; if (Buffer.isBuffer(d)) d = d.toString(); if (typeof d === 'string') { try { d = JSON.parse(d) } catch { d = null } } return d || {} }
const caminhoDe = (ev) => String(ev.ref || ev.subject || '').replace(/^refs\//, '').replace(/^\//, '')
const ler = async (b, nos) => Object.fromEntries(await Promise.all(nos.map(async (n) => [n, (await db().ref(`${b}/${n}`).get()).val()])))

/* projeto saiu de itens/{id} (lixeira ou de vez) */
functions.cloudEvent('apagarJuntoProjeto', async (ev) => {
  const p = caminhoDe(ev).split('/') // instituicoes/{inst}/orgaos/{org}/itens/{id}
  const id = p[5], b = p.slice(0, 4).join('/')
  if (p[0] !== 'instituicoes' || p[4] !== 'itens' || !idOk(id) || !idOk(p[1]) || !idOk(p[3])) return
  const o = await ler(b, ['caixa', 'riscos', 'promessas', 'planos', 'reunioes', 'avisos'])
  const { mud, levou } = oQueSaiDoProjeto(o, id, b)
  if (!Object.keys(mud).length) return
  if ((await db().ref(`${b}/lixeira/item_${id}`).get()).exists() && Object.keys(levou).length) mud[`${b}/lixeira/item_${id}/levou`] = levou
  await db().ref().update(mud)
  console.log('apagarJuntoProjeto', id, Object.keys(mud).length)
})

/* meta apagada: planos/{pid}/apagada = { em, por, nome } */
functions.cloudEvent('apagarJuntoMeta', async (ev) => {
  const p = caminhoDe(ev).split('/') // instituicoes/{inst}/orgaos/{org}/planos/{pid}/apagada
  const pid = p[5], b = p.slice(0, 4).join('/')
  if (p[0] !== 'instituicoes' || p[4] !== 'planos' || p[6] !== 'apagada' || !idOk(pid) || !idOk(p[1]) || !idOk(p[3])) return
  const marca = obj(lerEvento(ev).delta)
  const o = await ler(b, ['planos', 'reunioes', 'avisos', 'itens'])
  if (obj(obj(o.planos)[pid]).estado !== 'arquivado') return // a meta voltou antes de o servidor chegar: nada sai
  const { mud, reunioes, ficam } = oQueSaiDaMeta(o, pid, b, { uid: idOk(marca.por) ? marca.por : '', nome: String(marca.nome || '').slice(0, 120) }, Date.now())
  mud[`${b}/planos/${pid}/apagada/levou`] = { reunioes: reunioes.length, comandos_da_ata_ficaram: ficam.length }
  await db().ref().update(mud)
  console.log('apagarJuntoMeta', pid, reunioes.length, ficam.length)
})

/* restauração do projeto pelo ADM: lixeira/item_{id} saiu e itens/{id} voltou */
functions.cloudEvent('apagarJuntoVolta', async (ev) => {
  const p = caminhoDe(ev).split('/') // instituicoes/{inst}/orgaos/{org}/lixeira/item_{id}
  const k = p[5] || '', b = p.slice(0, 4).join('/')
  if (p[0] !== 'instituicoes' || p[4] !== 'lixeira' || !k.startsWith('item_')) return
  const id = k.slice(5), levou = obj(obj(lerEvento(ev).data).levou)
  if (!idOk(id) || !Object.keys(levou).length || !(await db().ref(`${b}/itens/${id}`).get()).exists()) return
  const o = await ler(b, ['planos', 'reunioes'])
  const mud = devolverDoProjeto(o, id, b, levou)
  if (Object.keys(mud).length) await db().ref().update(mud)
})

/* reunião que saiu de reunioes/{id} (apagada à mão, pela meta ou pelo ADM): os avisos dela saem (dono 27/12 22h07: "Já cria aí uma trava") */
functions.cloudEvent('apagarJuntoReuniao', async (ev) => {
  const p = caminhoDe(ev).split('/') // instituicoes/{inst}/orgaos/{org}/reunioes/{id}
  const rid = p[5], b = p.slice(0, 4).join('/')
  if (p[0] !== 'instituicoes' || p[4] !== 'reunioes' || !idOk(rid) || !idOk(p[1]) || !idOk(p[3])) return
  const mud = oQueSaiDaReuniao(await ler(b, ['avisos']), rid, b)
  if (Object.keys(mud).length) await db().ref().update(mud)
})
