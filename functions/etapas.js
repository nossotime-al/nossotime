/*
 * Etapas do monitoramento (sugestão 5, dono 14/12, desenho A): ao criar um Monitoramento ou Monitoramento de Obras, de
 * qualquer assunto, a IA lê o título e a descrição (do banco, nunca do app) e monta os cartões e as etapas.
 * Usa a mesma IA do sistema (comLimite: Gemini, com o limite de gasto do cliente no Time ADM). Nada de serviço novo.
 * Grava em itens/{id}/etapas = { cartoes: { c1: { titulo, ordem, etapas: { e1: { texto, ordem } } } }, ia: { estado, em, modelo } }.
 * Refazer só enquanto nenhuma etapa tiver prova (a prova nunca se perde).
 */
// firebase-admin só é carregado quando roda de verdade, assim as contas puras podem ser conferidas sem instalar nada
const admin = { database: () => require('firebase-admin').database() }

const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const CHEFES = ['prefeito', 'vice_prefeito', 'gabinete_prefeito', 'secretario', 'gabinete']
const DONO = 'bene.jr84@gmail.com'

/** Texto de uma linha, sem caracteres de controle, cortado no tamanho. */
const linha = (x, max) => String(x ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)

/** Confere e arruma a resposta da IA: 2 a 5 cartões, 2 a 6 etapas cada, textos curtos. Devolve null se não der. */
function limparEtapas(o) {
  const lista = Array.isArray(o?.cartoes) ? o.cartoes : []
  const cartoes = {}
  let n = 0
  for (const c of lista) {
    if (n >= 5) break
    const titulo = linha(c?.titulo, 60)
    const vistas = new Set()
    const etapas = (Array.isArray(c?.etapas) ? c.etapas : [])
      .map((e) => linha(typeof e === 'string' ? e : e?.texto, 160))
      .filter((t) => t.length >= 4 && !vistas.has(t.toLowerCase()) && vistas.add(t.toLowerCase()))
      .slice(0, 6)
    if (!titulo || etapas.length < 1) continue
    n++
    cartoes['c' + n] = { titulo, ordem: n, etapas: Object.fromEntries(etapas.map((t, k) => ['e' + (k + 1), { texto: t, ordem: k + 1 }])) }
  }
  const total = Object.values(cartoes).reduce((s, c) => s + Object.keys(c.etapas).length, 0)
  return n >= 1 && total >= 2 ? cartoes : null
}

/** O pedido para a IA, só com o que está no cartão. */
function montarPrompt(i) {
  const dataBr = (t) => (typeof t === 'number' ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '-')
  return [
    'Você organiza o acompanhamento de um trabalho da gestão pública brasileira (prefeitura ou governo).',
    'Leia o assunto abaixo e divida o trabalho em 2 a 5 cartões (fases), cada um com 2 a 6 etapas, na ordem em que acontecem.',
    'Regras:',
    '- Português do Brasil simples, sem jargão. Cada etapa começa com um verbo no infinitivo (ex.: "Conferir", "Enviar").',
    '- Cada etapa é uma ação concreta que alguém consegue comprovar com uma foto ou um texto curto.',
    '- Fique só no assunto. Não invente nomes de pessoas, números, valores nem datas que não estejam no assunto.',
    '- Título do cartão com no máximo 4 palavras. Etapa com no máximo 14 palavras.',
    i.formato === 'obra' ? '- É uma obra: inclua as fases da obra que fazem sentido para o que foi descrito (não invente fases sem relação).' : '',
    'Responda só com JSON no formato: {"cartoes":[{"titulo":"...","etapas":["...","..."]}]}',
    '',
    `Tipo: ${i.formato === 'obra' ? 'Monitoramento de Obras' : 'Monitoramento'}`,
    `Assunto: ${linha(i.titulo, 200)}`,
    i.descricao ? `Descrição: ${String(i.descricao).slice(0, 2000)}` : '',
    i.local ? `Local: ${linha(i.local, 200)}` : '',
    `Prazo: ${dataBr(i.prazo)}`,
  ].filter(Boolean).join('\n')
}

/** Quem pode pedir: quem criou, os responsáveis, o chefe do órgão, o ADM, o topo e o dono. */
async function podeGerar(u, inst, org, i) {
  if (u.email === DONO && u.email_verified) return true
  if (i.criador === u.uid || i.responsaveis?.[u.uid]) return true
  const db = admin.database()
  if ((await db.ref(`timeadm_admins/${u.uid}/ativo`).get()).val() === true) return true
  if ((await db.ref(`instituicoes/${inst}/gabinete/${u.uid}`).get()).exists()) return true
  const m = (await db.ref(`instituicoes/${inst}/orgaos/${org}/membros/${u.uid}`).get()).val()
  return Boolean(m && m.ativo === true && (CHEFES.includes(m.tipo) || m.adm === true))
}

const temProva = (etapas) => Object.values(etapas?.cartoes ?? {}).some((c) => Object.values(c?.etapas ?? {}).some((e) => e?.feito))

async function gerarEtapas({ u, inst, org, item, comLimite, lerJson }) {
  if (!idOk(inst) || !idOk(org) || !idOk(item)) throw Object.assign(new Error('Pedido inválido.'), { codigo: 400 })
  const ref = admin.database().ref(`instituicoes/${inst}/orgaos/${org}/itens/${item}`)
  const i = (await ref.get()).val()
  if (!i) throw Object.assign(new Error('Monitoramento não encontrado.'), { codigo: 404 })
  if (i.formato !== 'monitoramento' && i.formato !== 'obra') throw Object.assign(new Error('As etapas automáticas são só para monitoramento.'), { codigo: 400 })
  if (!(await podeGerar(u, inst, org, i))) throw Object.assign(new Error('Só quem criou, o responsável ou o chefe pedem as etapas automáticas.'), { codigo: 403 })
  if (temProva(i.etapas)) throw Object.assign(new Error('Já há etapa concluída com prova: ajuste as etapas à mão.'), { codigo: 409 })
  // já com a IA (outra chamada): não pede duas vezes. 'pedida' é a marca do app ao criar: segue.
  if (i.etapas?.ia?.estado === 'gerando' && Date.now() - (i.etapas.ia.em || 0) < 90e3) return { estado: 'gerando' }
  await ref.child('etapas').set({ ia: { estado: 'gerando', em: Date.now(), por: u.uid } })
  try {
    const { texto, modelo } = await comLimite(inst, montarPrompt(i), 1200, true, { org, parte: 'analise' })
    const cartoes = limparEtapas(lerJson(texto))
    if (!cartoes) throw Object.assign(new Error('As etapas vieram incompletas. Tente de novo.'), { codigo: 502 })
    // se alguém concluiu ou ajustou enquanto a IA pensava, não passa por cima
    const agora = (await ref.child('etapas').get()).val()
    if (agora?.cartoes) return { estado: 'pronto' }
    await ref.child('etapas').set({ cartoes, ia: { estado: 'pronto', em: Date.now(), modelo, por: u.uid } })
    await ref.child('atualizado_em').set(Date.now())
    return { estado: 'pronto' }
  } catch (e) {
    await ref.child('etapas/ia').set({ estado: 'erro', em: Date.now(), erro: e.codigo === 429 || e.codigo === 503 ? e.message : 'Não foi possível montar as etapas agora.' })
    throw e
  }
}

module.exports = { gerarEtapas, podeGerar, limparEtapas, montarPrompt, temProva }
