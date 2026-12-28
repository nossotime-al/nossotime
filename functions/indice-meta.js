/*
 * O índice da meta, acompanhado até a conclusão (dono 28/12). Cada mudança do número vira um ponto na linha do tempo:
 *  - meta de Dado público ou do aplicativo: o Nosso Time lê o número duas vezes por dia (gcp/rotina.sh) e anota quando mudou;
 *  - meta que o Nosso Time não mede: os responsáveis escolhem entre eles quem alimenta o índice, antes da primeira etapa, e essa pessoa informa.
 * O ponto vai para planos/{pid}/meta/leituras e para cada projeto da meta (itens/{id}/indice/pontos, com a etapa em que a equipe estava,
 * e o histórico), e todos que acompanham são avisados. Chegar ao número não conclui nada: quem conclui é o chefe que criou a meta.
 * itens/{id}/indice só este arquivo grava (scripts/regras.mjs). As contas do número são as da tela (numeros-meta.gerado.js).
 */
const admin = { database: () => require('firebase-admin').database() }
const { caminhosDosNumeros, numerosDe, numerosDoApp, indicadoresDeMeta } = require('./numeros-meta.gerado')

const FUSO = 3 * 3600e3, ROBO = 'nosso-time', NOME = 'Nosso Time'
const FECHADO = ['resolvido', 'cancelado', 'rejeitado']
const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const erro = (m, codigo) => Object.assign(new Error(m), { codigo })
const valores = (o) => Object.values(o || {}).filter(Boolean)
const mostrar = (m, v) => `${m.u === 'R$' ? 'R$ ' : ''}${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: m.casas || 0, maximumFractionDigits: m.casas || 0 })}${m.u === '%' ? '%' : ''}`
const temNumero = (p) => Boolean(p && p.meta && p.meta.de !== 'obra' && typeof p.meta.base === 'number' && typeof p.meta.meta === 'number')
const atualDe = (m) => (typeof m.atual === 'number' ? m.atual : m.base)
const mudou = (m, v) => Math.abs(v - atualDe(m)) >= 0.5 * 10 ** -(m.casas || 0)
const chegou = (m, v) => (m.meta < m.base || (m.meta === m.base && m.sentido === 'descer') ? v <= m.meta : v >= m.meta)

/** A etapa em que a equipe está: a primeira que ainda não terminou (a mesma conta de src/lib/etapaTime.ts). */
function etapaDeAgora(i) {
  const gente = Object.keys(i.responsaveis || (i.responsavel ? { [i.responsavel]: 1 } : {})).filter((u) => u !== i.criador)
  const l = Object.entries((i.etapas && i.etapas.cartoes) || {}).filter(([, c]) => c && c.titulo).sort((a, b) => (a[1].ordem || 0) - (b[1].ordem || 0) || (a[0] < b[0] ? -1 : 1))
  const pronta = (c) => { const ts = valores(c.etapas); return Boolean(c.fechada) || (ts.length > 0 && ts.every((t) => t.feito) && (!ts.some((t) => t.de) || gente.every((u) => ts.some((t) => t.de === u)))) }
  const a = l.find(([, c]) => !pronta(c))
  return a ? { id: a[0], nome: String(a[1].titulo).slice(0, 80) } : null
}
/** O retrato da meta que o projeto carrega: quem trabalha nele não lê o plano do chefe. */
function retrato(pid, org, m) {
  return { pid, org, de: m.de, nome: String(m.nome || '').slice(0, 200), u: m.u || '', casas: m.casas || 0, sentido: m.sentido, base: m.base, meta: m.meta, desde: m.desde, atual: atualDe(m), ...(m.atual_em ? { atual_em: m.atual_em } : {}), ...(m.quem ? { quem: m.quem } : {}) }
}
const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
/** Põe ou acerta o retrato em cada projeto. Fase nova (o começo mudou): a linha do tempo recomeça; a de antes fica na história da meta. */
function ligar({ org, pid, p, itens, onde }) {
  const mud = {}
  if (!temNumero(p)) return mud
  const novo = retrato(pid, org, p.meta)
  for (const [id, i] of Object.entries(itens)) {
    if (!i) continue
    const tem = i.indice, base = `${onde(id)}/itens/${id}/indice`
    if (tem && tem.pid === pid && tem.desde === novo.desde) { for (const k of ['nome', 'u', 'casas', 'sentido', 'base', 'meta', 'atual', 'atual_em', 'quem']) if (!igual(tem[k], novo[k])) mud[`${base}/${k}`] = novo[k] ?? null; continue }
    const pontos = Object.fromEntries(Object.entries(p.meta.leituras || {}).filter(([, l]) => l && l.em >= novo.desde).map(([k, l]) => [k, { v: l.v, em: l.em, nome: String(l.por || NOME).slice(0, 120) }]))
    mud[base] = { ...novo, ...(Object.keys(pontos).length ? { pontos } : {}) }
  }
  return mud
}
/** Um valor novo do índice: a linha do tempo da meta e de cada projeto, o histórico e o aviso para todos que acompanham. */
function anotar({ org, base, pid, p, itens, onde, v, em, por, chave, ativo = () => true }) {
  const m = p.meta, antes = atualDe(m), nome = por ? por.nome : NOME, k = String(em)
  const mud = ligar({ org, pid, p: { ...p, meta: { ...m, atual: v, atual_em: em } }, itens, onde }), avisar = new Map()
  mud[`${base}/planos/${pid}/meta/atual`] = v; mud[`${base}/planos/${pid}/meta/atual_em`] = em; mud[`${base}/planos/${pid}/meta/atual_por`] = nome
  mud[`${base}/planos/${pid}/meta/leituras/${k}`] = { v, em, por: nome }
  const diz = antes === v ? `continua em ${mostrar(m, v)}` : `foi de ${mostrar(m, antes)} para ${mostrar(m, v)}`, fim = `A meta é ${mostrar(m, m.meta)}.${chegou(m, v) ? ' O número chegou na meta. Quem criou a meta decide quando concluir; até lá, seguimos acompanhando.' : ''}`
  const chefe = p.aprovado_por || p.por
  for (const [id, i] of Object.entries(itens)) {
    if (!i) continue
    const la = onde(id), no = `${la}/itens/${id}`, e = etapaDeAgora(i), ponto = { v, em, nome, ...(por ? { por: por.id } : {}), ...(e ? { etapa: e.id, etapa_nome: e.nome } : {}) }
    if (mud[`${no}/indice`]) mud[`${no}/indice`].pontos = { ...(mud[`${no}/indice`].pontos || {}), [k]: ponto }
    else mud[`${no}/indice/pontos/${k}`] = ponto
    if (FECHADO.includes(i.status)) continue
    mud[`${no}/registros/ix${k}`] = { tipo: 'indice', texto: `${m.nome}: ${diz}. ${fim}`.slice(0, 600), uid: por ? por.id : ROBO, nome, em }
    mud[`${no}/atualizado_em`] = em
    for (const u of new Set([...Object.keys(i.participantes || {}), ...Object.keys(i.responsaveis || {}), ...Object.keys(i.monitores || {}), i.responsavel, i.criador])) {
      if (!u || (por && u === por.id) || avisar.has(u)) continue
      const o = i.participantes && i.participantes[u] && i.participantes[u].org, casa = idOk(o) ? la.replace(/[^/]+$/, o) : la
      if (ativo(casa, u)) avisar.set(u, { casa, id, titulo: i.titulo, fora: casa !== la ? la.split('/').pop() : '' })
    }
  }
  if (chefe && !avisar.has(chefe) && !(por && por.id === chefe) && ativo(base, chefe)) avisar.set(chefe, { casa: base, titulo: p.objetivo })
  // só sai como tarefa no WhatsApp (dono 23/12): o título é o nome do projeto e o texto começa pela situação
  for (const [u, a] of avisar) mud[`${a.casa}/avisos/${u}/${chave()}`] = { titulo: String(a.titulo || 'Meta').slice(0, 120), texto: `Índice atualizado. ${m.nome}: ${diz}. ${fim}`.slice(0, 600), ...(a.id ? { item: a.id } : {}), ...(a.fora ? { item_org: a.fora } : {}), curto: true, em }
  return mud
}

/* ------------------------------------------------------------------ ler do banco */
const ler = async (c) => (await admin.database().ref(c).get()).val()
const itensDaMeta = (p) => [...new Set(valores(p.programas).flatMap((g) => Object.keys(g.itens || {})))].filter(idOk)
async function carregar(inst, org, p) {
  const raiz = `instituicoes/${inst}/orgaos`, onde = (id) => `${raiz}/${idOk((p.fora || {})[id]) ? p.fora[id] : org}`, ids = itensDaMeta(p)
  const lidos = await Promise.all(ids.map((id) => ler(`${onde(id)}/itens/${id}`)))
  // o projeto precisa dizer que é desta meta: "fora" escrito errado não leva a gravação para o projeto de outra pessoa
  const itens = Object.fromEntries(ids.map((id, k) => [id, lidos[k]]).filter(([, i]) => i && i.titulo && i.plano && itensDaMeta(p).length && i.plano.pid))
  return { onde, itens }
}
const soDaMeta = (itens, pid) => Object.fromEntries(Object.entries(itens).filter(([, i]) => i.plano.pid === pid))
/** Quem está ativo em cada pasta, lido uma vez só. */
async function ativos(itens, onde, base) {
  const casas = new Set([base]), m = {}
  for (const [id, i] of Object.entries(itens)) { casas.add(onde(id)); for (const x of valores(i.participantes)) if (idOk(x.org)) casas.add(onde(id).replace(/[^/]+$/, x.org)) }
  await Promise.all([...casas].map(async (c) => { m[c] = (await ler(`${c}/membros`)) || {} }))
  return (casa, u) => Boolean(m[casa] && m[casa][u] && m[casa][u].ativo === true)
}
/** O valor de hoje de cada número pedido. ks = ids dos Dados públicos ou "lido:quadro:numero". */
async function publicos(inst, ks) {
  const ext = `instituicoes_extensoes/${inst}`, r = {}, comuns = ks.filter((k) => !k.startsWith('lido:'))
  if (comuns.length) {
    const governo = (await ler(`${ext}/indicadores/lugar/tipo`)) === 'estado', caminhos = caminhosDosNumeros(governo)
    const lidos = Object.fromEntries(await Promise.all(caminhos.map(async (c) => [c, await ler(`${ext}/indicadores/${c}`)]))), nums = numerosDe(governo, lidos)
    let d = { nums }
    if (comuns.some((k) => !nums.some((n) => n.id === k))) {
      const [alfa, minimos, pessoal, cidade, cobertura] = await Promise.all(['alfabetizacao', 'siconfi/minimos', 'siconfi/pessoal', 'educacao_inep/cidade', 'pni/cobertura'].map((c) => ler(`${ext}/indicadores/${c}`)))
      d = { nums, alfa, sc: { minimos, pessoal }, ed: { cidade }, pn: { cobertura } }
    }
    for (const n of indicadoresDeMeta(d)) if (comuns.includes(n.id) && typeof n.atual === 'number') r[n.id] = n.atual
  }
  for (const q of new Set(ks.filter((k) => k.startsWith('lido:')).map((k) => k.split(':')[1]).filter(idOk))) {
    const l = valores(await ler(`${ext}/indicadores_leitura/${q}/numeros`))
    for (const k of ks.filter((x) => x.startsWith(`lido:${q}:`))) { const id = k.split(':').slice(2).join(':'), n = l.find((x) => x.id === id || valores(x.alias).includes(id)); if (n && typeof n.valor === 'number') r[k] = n.valor }
  }
  return r
}

/** Uma rodada de manhã (das 9h) e outra de tarde (das 15h), depois das coletas. A primeira que chega pega a vez. */
function vezDe(agora) { const d = new Date(agora - FUSO), h = d.getUTCHours(); return h < 9 ? null : `${d.toISOString().slice(0, 10)}${h < 15 ? 'a' : 'b'}` }
async function rodar(agora = Date.now(), vez = vezDe(agora)) {
  const total = { metas: 0, mudaram: 0 }
  if (!vez) return total
  const db = admin.database(), { instituicaoDe } = require('./coleta'), clientes = valores(await ler('timeadm/clientes')).filter((c) => c.id && c.status !== 'suspenso' && !c.demo)
  for (const inst of [...new Set(clientes.map(instituicaoDe))]) {
    const orgs = new Set(Object.keys((await ler(`instituicoes/${inst}/config/orgaos`)) || {})), gab = await ler(`instituicoes/${inst}/config/gabinete_org`)
    if (idOk(gab)) orgs.add(gab)
    for (const org of orgs) {
      const base = `instituicoes/${inst}/orgaos/${org}`, planos = Object.entries((await ler(`${base}/planos`)) || {}).filter(([, p]) => p && p.estado === 'valendo' && temNumero(p))
      if (!planos.length) continue
      if (!(await db.ref(`${base}/indice_vez`).transaction((v) => (v === vez ? undefined : vez))).committed) continue
      const ks = [...new Set(planos.flatMap(([, p]) => (p.meta.de === 'publico' && typeof p.meta.k === 'string' ? [p.meta.k] : [])))], pub = ks.length ? await publicos(inst, ks) : {}
      let app = {}
      if (planos.some(([, p]) => p.meta.de === 'app')) app = Object.fromEntries(numerosDoApp(Object.entries((await ler(`${base}/itens`)) || {}).filter(([, i]) => i).map(([id, i]) => ({ ...i, id })), agora).map((n) => [n.id, n.atual]))
      for (const [pid, p] of planos) {
        total.metas++
        const { onde, itens: todos } = await carregar(inst, org, p), itens = soDaMeta(todos, pid), v = p.meta.de === 'publico' ? pub[p.meta.k] : p.meta.de === 'app' ? app[p.meta.k] : null
        const mud = typeof v === 'number' && mudou(p.meta, v) ? anotar({ org, base, pid, p, itens, onde, v, em: agora, chave: () => db.ref().push().key, ativo: await ativos(itens, onde, base) }) : ligar({ org, pid, p, itens, onde })
        if (typeof v === 'number' && mudou(p.meta, v)) total.mudaram++
        if (Object.keys(mud).length) await db.ref().update(mud)
      }
    }
  }
  return total
}

/* ------------------------------------------------------------------ o que o app pede (função ia, tipo "indice_meta"; não usa análise nenhuma) */
const NUCLEO = ['secretario', 'gabinete', 'assessoria', 'prefeito', 'vice_prefeito', 'gabinete_prefeito']
/** O plano da meta: na pasta do projeto ou na do topo, que é quem põe projeto em outra secretaria. E ele precisa listar o projeto. */
async function planoDo(inst, orgItem, id, i) {
  const pid = i && i.plano && i.plano.pid
  if (!idOk(pid)) return null
  const cfg = await Promise.all(['gabinete_org', 'governanca_org'].map((c) => ler(`instituicoes/${inst}/config/${c}`)))
  for (const org of [...new Set([orgItem, ...cfg])].filter(idOk)) { const p = await ler(`instituicoes/${inst}/orgaos/${org}/planos/${pid}`); if (p && itensDaMeta(p).includes(id) && (org === orgItem || (p.fora || {})[id] === orgItem)) return { org, pid, p } }
  return null
}
async function indiceDaMeta({ u, inst, org, corpo, agora = Date.now() }) {
  const db = admin.database(), chave = () => db.ref().push().key, { op, id, item } = corpo || {}
  if (!idOk(inst) || !idOk(org) || !['ligar', 'quem', 'informar'].includes(op)) throw erro('Pedido inválido.', 400)
  let onde1 = null, i = null
  if (item !== undefined) {
    const oi = idOk(corpo.org_item) ? corpo.org_item : org
    if (!idOk(item)) throw erro('Pedido inválido.', 400)
    i = await ler(`instituicoes/${inst}/orgaos/${oi}/itens/${item}`)
    onde1 = i && (await planoDo(inst, oi, item, i))
    // quem não está no projeto não fica sabendo se ele existe
    const part = i && i.participantes && i.participantes[u.uid], casa = part && idOk(part.org) ? part.org : oi, eu = i && (await ler(`instituicoes/${inst}/orgaos/${casa}/membros/${u.uid}`))
    if (!onde1 || !((eu && eu.ativo === true && (part || (i.responsaveis || {})[u.uid] !== undefined || i.criador === u.uid || NUCLEO.includes(eu.tipo))) || (await require('./analise-meta').podeAnalisar(u, inst, oi)))) throw erro('Este projeto não está ligado a uma meta sua.', 403)
  } else {
    if (!idOk(id)) throw erro('Pedido inválido.', 400)
    const eu = await ler(`instituicoes/${inst}/orgaos/${org}/membros/${u.uid}`)
    if (!(eu && eu.ativo === true && NUCLEO.includes(eu.tipo)) && !(await require('./analise-meta').podeAnalisar(u, inst, org))) throw erro('Só quem cuida da meta muda este número.', 403)
    const p = await ler(`instituicoes/${inst}/orgaos/${org}/planos/${id}`)
    if (!p) throw erro('Meta não encontrada.', 404)
    onde1 = { org, pid: id, p }
  }
  const { pid, p } = onde1, base = `instituicoes/${inst}/orgaos/${onde1.org}`
  if (!temNumero(p)) return { ok: true, semNumero: true }
  const { onde, itens: todos } = await carregar(inst, onde1.org, p), itens = soDaMeta(todos, pid)
  if (op === 'ligar') { const mud = ligar({ org: onde1.org, pid, p, itens, onde }); if (Object.keys(mud).length) await db.ref().update(mud); return { ok: true } }
  if (p.estado !== 'valendo') throw erro('Esta meta já foi concluída.', 409)
  if (p.meta.de !== 'mao') throw erro('Este índice é atualizado pelo Nosso Time.', 409)
  if (op === 'quem') {
    // dono 28/12: "o chefe não diz quem alimenta; isso é atividade dos responsáveis se conversar"
    const r = (i && i.responsaveis) || {}, quem = corpo.quem
    if (!i || r[u.uid] === undefined) throw erro('Quem escolhe são os responsáveis pelo projeto.', 403)
    if (!idOk(quem) || r[quem] === undefined || quem === i.criador) throw erro('Escolha um dos responsáveis pelo projeto.', 400)
    const q = { id: quem, nome: String(r[quem] || 'Responsável').slice(0, 120), item }
    const mud = { ...ligar({ org: onde1.org, pid, p: { ...p, meta: { ...p.meta, quem: q } }, itens, onde }), [`${base}/planos/${pid}/meta/quem`]: q, [`${onde(item)}/itens/${item}/registros/iq${agora}`]: { tipo: 'indice', texto: `${q.nome} vai alimentar o índice da meta: ${p.meta.nome}.`.slice(0, 400), uid: u.uid, nome: String(r[u.uid] || '').slice(0, 120), em: agora } }
    if (quem !== u.uid) { const o = i.participantes && i.participantes[quem] && i.participantes[quem].org, la = onde(item), casa = idOk(o) ? la.replace(/[^/]+$/, o) : la
      mud[`${casa}/avisos/${quem}/${chave()}`] = { titulo: String(i.titulo).slice(0, 120), texto: `Você alimenta o índice da meta: ${p.meta.nome}. Atualize o número em cada etapa, dentro do projeto.`.slice(0, 600), item, ...(casa !== la ? { item_org: la.split('/').pop() } : {}), curto: true, em: agora } }
    await db.ref().update(mud)
    return { ok: true }
  }
  const v = corpo.v
  if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1e13) throw erro('Escreva o número de hoje.', 400)
  if (p.meta.u === '%' && v < 0) throw erro('A porcentagem não pode ser menor que zero.', 400)
  if (i && !(p.meta.quem && p.meta.quem.id === u.uid)) throw erro('Só quem foi escolhido pela equipe alimenta este índice.', 403)
  const eu = i ? { nome: p.meta.quem.nome } : (await ler(`${base}/membros/${u.uid}`)) || {}
  await db.ref().update(anotar({ org: onde1.org, base, pid, p, itens, onde, v, em: agora, por: { id: u.uid, nome: String(eu.nome || 'Quem cuida da meta').slice(0, 120) }, chave, ativo: await ativos(itens, onde, base) }))
  return { ok: true }
}

module.exports = { etapaDeAgora, ligar, anotar, vezDe, rodar, indiceDaMeta, mostrar }
