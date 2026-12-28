/*
 * A Central pergunta à equipe e avisa antes do atraso (dono 23/12: "O que você recomendar pode fazer").
 *  1. Projeto do Plano parado há mais de 7 dias: pergunta ao responsável se a etapa da vez terminou. A resposta (no app, com um
 *     toque) atualiza o projeto (src/telas/PerguntaProjeto.tsx). Se a pessoa disse para quando fica, só pergunta de novo depois.
 *  2. O ritmo mostra que o prazo não vai ser cumprido: avisa o chefe antes de vencer, com a cobrança já escrita na tela.
 * Uma rodada por dia em cada secretaria, de segunda a sexta, no horário de trabalho. No máximo 2 perguntas por pessoa e 3 avisos
 * por chefe no dia (os piores primeiro), para não encher ninguém.
 * Guardado em itens/{id}/pergunta e itens/{id}/previa. O aviso em avisos/{uid} sai no celular e no WhatsApp (avisoPush).
 * As contas de ritmo são as mesmas da Central (src/lib/plano.ts); scripts/travas.mjs confere que as duas dão igual.
 */
const admin = require('firebase-admin')
const { instituicaoDe } = require('./coleta')
const { planejarConclusoes } = require('./conclusao-meta')

const DIA = 864e5, FUSO = 3 * 3600e3
const PARADO = 7, ATRASO_MIN = 3, MAX_PERGUNTAS = 2, MAX_AVISOS = 3
const FECHADO = ['resolvido', 'cancelado', 'rejeitado']
const dias = (n) => `${n} ${n === 1 ? 'dia' : 'dias'}`
const curta = (t) => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit' })
const semBuraco = (o) => Object.values(o || {}).filter(Boolean)

/** Dia em Maceió e se é hora de trabalho (segunda a sexta, das 8h às 17h). */
function momento(agora) {
  const d = new Date(agora - FUSO), sem = d.getUTCDay(), h = d.getUTCHours()
  return { dia: d.toISOString().slice(0, 10), util: sem >= 1 && sem <= 5 && h >= 8 && h < 17 }
}

function etapasDe(item) {
  const ordem = (a, b) => (a.ordem || 0) - (b.ordem || 0) || (a.id < b.id ? -1 : 1)
  const lista = (o) => Object.entries(o || {}).filter(([, x]) => x).map(([id, x]) => ({ ...x, id })).sort(ordem)
  return lista(item.etapas && item.etapas.cartoes).flatMap((c) => lista(c.etapas).filter((e) => typeof e.texto === 'string').map((e) => ({ c: c.id, e: e.id, texto: e.texto, feito: Boolean(e.feito), ...(e.de ? { de: e.de } : {}) })))
}
/** % feito, % que devia estar feito e os dias de atraso no ritmo de hoje (null = cedo demais ou projeto que não mede em %). */
function lerRitmo(item, agora) {
  const ini = (item.plano && item.plano.inicio) || item.criado_em, fim = item.prazo
  const ets = etapasDe(item), ps = semBuraco(item.participantes)
  const mede = ets.length > 0 || item.medida !== 'entrega'
  const feito = ets.length ? Math.round((ets.filter((e) => e.feito).length / ets.length) * 100)
    : item.medida === 'pct' || item.responsavel ? Math.max(0, Math.min(100, item.progresso || 0))
    : ps.length ? Math.round((ps.filter((p) => p.concluiu).length / ps.length) * 100) : 0
  const previsto = !(fim > ini) ? (agora >= fim ? 100 : 0) : Math.max(0, Math.min(100, Math.round(((agora - ini) / (fim - ini)) * 100)))
  const passou = agora - ini
  let atraso = null
  if (feito >= 100) atraso = 0
  else if (mede && passou >= 3 * DIA) atraso = feito > 0 ? Math.max(0, Math.ceil((ini + passou * (100 / feito) - fim) / DIA)) : agora > ini + 0.15 * (fim - ini) ? Math.ceil((fim - ini) / DIA) : null
  return { ini, feito, previsto, atraso }
}
/** Cobrar não conta como novidade (igual à Central). */
const diasParado = (item, agora) => Math.floor((agora - Math.max((item.plano && item.plano.inicio) || item.criado_em, ...semBuraco(item.registros).filter((r) => r.tipo !== 'cobranca' && r.tipo !== 'indice').map((r) => r.em || 0))) / DIA)

const casaDe = (item, u) => { const o = item.participantes && item.participantes[u] && item.participantes[u].org; return typeof o === 'string' && /^[\w-]{1,80}$/.test(o) ? o : '' }
/** Quem responde pelo projeto: os responsáveis; sem eles, quem recebeu. Nunca quem mandou, e só quem está ativo. */
function quemResponde(item, membros) {
  // dono 27/12: responsável de outra secretaria também é perguntado (a pasta dele está em participantes/{uid}/org)
  const ativo = (u) => u !== item.criador && ((membros[u] && membros[u].ativo === true) || Boolean(casaDe(item, u)))
  const resp = Object.entries(item.responsaveis || {}).filter(([u]) => ativo(u))
  if (resp.length) return Object.fromEntries(resp.map(([u, n]) => [u, String(n)]))
  if (item.responsavel && ativo(item.responsavel)) return { [item.responsavel]: item.responsavel_nome || membros[item.responsavel].nome || '' }
  return Object.fromEntries(Object.entries(item.participantes || {}).filter(([u, p]) => p && p.papel === 'destino' && ativo(u)).map(([u, p]) => [u, p.nome || '']))
}

/** A pergunta do projeto parado, ou null. */
function perguntaDe(item, membros, agora) {
  const ini = (item.plano && item.plano.inicio) || item.criado_em
  if (FECHADO.includes(item.status) || ini > agora) return null
  const parado = diasParado(item, agora), antes = item.pergunta
  if (parado <= PARADO || (antes && agora - antes.em < PARADO * DIA)) return null
  // disse "fica pronta no dia tal": espera esse dia passar
  if (antes && antes.resposta && antes.resposta.para && agora < antes.resposta.para + DIA) return null
  const para = quemResponde(item, membros)
  if (!Object.keys(para).length) return null
  const ets = etapasDe(item), vez = ets.find((e) => !e.feito)
  if (ets.length && !vez) return null
  // tarefa com dono (dono 27/12): só ele conclui, então a pergunta vai para ele
  const donoDaTarefa = vez && vez.de && para[vez.de] !== undefined ? { [vez.de]: para[vez.de] } : para
  return { em: agora, dias: parado, para: donoDaTarefa, ...(vez ? { etapa: { c: vez.c, e: vez.e, texto: vez.texto } } : {}) }
}
/** O aviso antes do atraso, ou null. Volta a avisar só se piorou mais 7 dias ou mais. */
function previaDe(item, chefe, agora) {
  if (!chefe || FECHADO.includes(item.status) || item.prazo <= agora) return null
  const r = lerRitmo(item, agora)
  if (r.atraso == null || r.atraso < ATRASO_MIN) return null
  const antes = item.previa
  if (antes && (agora - antes.em < 7 * DIA || r.atraso < antes.atraso + 7)) return null
  return { em: agora, atraso: r.atraso, feito: r.feito, previsto: r.previsto, para: chefe }
}

const fraseEtapa = (p) => (p.etapa ? `a etapa "${p.etapa.texto}" terminou?` : 'o projeto andou nestes dias?')
// Dono 23/12 (13h57): o WhatsApp só liberou mensagem de tarefa. Sai no modelo aprovado: "Sua tarefa {titulo} no Nosso Time foi
// atualizada. Status atual: {texto}". Por isso o título é só o nome do projeto e o texto começa pela situação dela.
const avisoPergunta = (item, id, p) => ({ titulo: item.titulo, texto: `Aguardando sua resposta. Sem novidade há ${dias(p.dias)}: ${fraseEtapa(p)} Abra a tarefa e responda com um toque.`, item: id, curto: true, em: p.em })
const avisoPrevia = (item, id, p) => ({
  titulo: item.titulo,
  texto: p.feito > 0 ? `Atraso previsto de ${dias(p.atraso)}. Está com ${p.feito}% e devia estar com ${p.previsto}% (prazo ${curta(item.prazo)}). A cobrança já está escrita, abra a tarefa e envie com um toque.`
    : `Não começou e já devia estar com ${p.previsto}% (prazo ${curta(item.prazo)}). A cobrança já está escrita, abra a tarefa e envie com um toque.`,
  ...(id ? { item: id } : {}), curto: true, em: p.em,
})

/**
 * Tudo o que sai no dia para os planos de uma secretaria. itens = { id: item } dos projetos valendo; chefeDe = uid do dono de cada
 * plano. onde = { id: { base, membros } } só dos projetos que moram na pasta do secretário que cuida (o topo escolheu): a pergunta
 * vai para lá, e o aviso do chefe continua na pasta dele.
 */
function planejar({ base, itens, chefeDe, membros, agora, chave, onde = {} }) {
  const mud = {}, nPerg = {}, nPrev = {}, conta = { perguntas: 0, avisos: 0 }
  const l = Object.entries(itens).filter(([, i]) => i).map(([id, i]) => ({ id, i, r: lerRitmo(i, agora) }))
  for (const { id, i } of [...l].sort((a, b) => diasParado(b.i, agora) - diasParado(a.i, agora))) {
    const la = onde[id] || { base, membros }, p = perguntaDe(i, la.membros, agora)
    if (!p) continue
    for (const u of Object.keys(p.para)) if ((nPerg[u] || 0) >= MAX_PERGUNTAS) delete p.para[u]
    const quem = Object.keys(p.para)
    if (!quem.length) continue
    mud[`${la.base}/itens/${id}/pergunta`] = p
    for (const u of quem) { nPerg[u] = (nPerg[u] || 0) + 1; const o = casaDe(i, u); mud[`${o ? la.base.replace(/[^/]+$/, o) : la.base}/avisos/${u}/${chave()}`] = avisoPergunta(i, id, p) }
    conta.perguntas++
  }
  for (const { id, i } of [...l].sort((a, b) => (b.r.atraso || 0) - (a.r.atraso || 0))) {
    const chefe = [i.criador, chefeDe[id]].find((u) => u && membros[u] && membros[u].ativo === true)
    const p = previaDe(i, chefe, agora)
    if (!p || (nPrev[chefe] || 0) >= MAX_AVISOS) continue
    nPrev[chefe] = (nPrev[chefe] || 0) + 1
    mud[`${(onde[id] || { base }).base}/itens/${id}/previa`] = p
    mud[`${base}/avisos/${chefe}/${chave()}`] = avisoPrevia(i, onde[id] ? undefined : id, p)
    conta.avisos++
  }
  return { mud, conta }
}

async function rodar(agora = Date.now()) {
  const total = { perguntas: 0, avisos: 0 }, m = momento(agora)
  if (!m.util) return total
  const db = admin.database()
  const clientes = semBuraco((await db.ref('timeadm/clientes').get()).val()).filter((c) => c.id && c.status !== 'suspenso' && !c.demo)
  for (const inst of [...new Set(clientes.map(instituicaoDe))]) {
    const orgs = Object.keys((await db.ref(`instituicoes/${inst}/config/orgaos`).get()).val() || {})
    const gab = (await db.ref(`instituicoes/${inst}/config/gabinete_org`).get()).val()
    if (gab && !orgs.includes(gab)) orgs.push(gab)
    // só o topo tem projeto em outra secretaria; o que outra pasta escrever em "fora" não vale
    const topo = [gab, (await db.ref(`instituicoes/${inst}/config/governanca_org`).get()).val()].filter(Boolean)
    for (const org of orgs) {
      const base = `instituicoes/${inst}/orgaos/${org}`
      const planos = Object.entries((await db.ref(`${base}/planos`).get()).val() || {}).filter(([, p]) => p && p.estado === 'valendo').map(([id, p]) => ({ ...p, id }))
      const chefeDe = {}, foraDe = {}
      for (const p of planos) for (const pr of semBuraco(p.programas)) for (const id of Object.keys(pr.itens || {})) {
        chefeDe[id] = p.aprovado_por || p.por
        const o = (p.fora || {})[id]
        if (o && topo.includes(org) && orgs.includes(o)) foraDe[id] = o
      }
      const ids = Object.keys(chefeDe)
      if (!planos.length) continue
      // uma rodada por dia: a primeira hora que chega pega o dia (duas rodadas juntas: só uma segue)
      const vez = await db.ref(`${base}/perguntas_dia`).transaction((v) => (v === m.dia ? undefined : m.dia))
      if (!vez.committed) continue
      const [membros, ...lidos] = await Promise.all([db.ref(`${base}/membros`).get(), ...ids.map((id) => db.ref(`${foraDe[id] ? `instituicoes/${inst}/orgaos/${foraDe[id]}` : base}/itens/${id}`).get())])
      const onde = {}
      for (const [id, o] of Object.entries(foraDe)) onde[id] = { base: `instituicoes/${inst}/orgaos/${o}`, membros: (Object.keys(onde).map((k) => onde[k]).find((x) => x.base.endsWith(`/${o}`)) || {}).membros || (await db.ref(`instituicoes/${inst}/orgaos/${o}/membros`).get()).val() || {} }
      const itens = Object.fromEntries(ids.map((id, k) => [id, lidos[k].val()]))
      const { mud, conta } = planejar({ base, itens, chefeDe, membros: membros.val() || {}, agora, onde, chave: () => db.ref().push().key })
      // dono 27/12: a meta que terminou espera o chefe concluir
      Object.assign(mud, planejarConclusoes({ base, planos, itens, membros: membros.val() || {}, agora, chave: () => db.ref().push().key }))
      if (Object.keys(mud).length) await db.ref().update(mud)
      total.perguntas += conta.perguntas; total.avisos += conta.avisos
    }
  }
  return total
}

module.exports = { momento, lerRitmo, diasParado, quemResponde, perguntaDe, previaDe, planejar, rodar, avisoPergunta, avisoPrevia }
