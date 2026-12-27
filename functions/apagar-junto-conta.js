/* Conta pura do apagar junto (functions/apagar-junto.js). Sem banco: a trava scripts/testar-apagar-junto.mjs confere. */
const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const obj = (v) => (v && typeof v === 'object' ? v : {})
/** O banco não aceita "/" numa chave: o caminho guardado em levou usa "|" no lugar. */
const chave = (p) => p.split('/').join('|'), caminhoDaChave = (k) => k.split('|').join('/')
const listaAssuntos = (a) => (Array.isArray(a) ? a : Object.values(obj(a))).filter(Boolean)

/** O que sai junto quando o projeto {id} sai. o = dados do órgão; b = caminho do órgão. mud vai para o banco; levou volta na restauração. */
function oQueSaiDoProjeto(o, id, b) {
  const mud = {}, levou = {}
  const tira = (p, v, guarda = true) => { mud[`${b}/${p}`] = null; if (guarda) levou[chave(p)] = v }
  for (const [uid, c] of Object.entries(obj(o.caixa))) if (obj(c)[id] != null) tira(`caixa/${uid}/${id}`, c[id])
  if (obj(o.riscos)[id] != null) tira(`riscos/${id}`, o.riscos[id])
  for (const [k, p] of Object.entries(obj(o.promessas))) if (obj(obj(p).itens)[id]) tira(`promessas/${k}/itens/${id}`, true)
  for (const [pid, p] of Object.entries(obj(o.planos))) {
    for (const [g, pr] of Object.entries(obj(obj(p).programas))) if (obj(obj(pr).itens)[id]) tira(`planos/${pid}/programas/${g}/itens/${id}`, true)
    if (obj(obj(p).fora)[id] != null) tira(`planos/${pid}/fora/${id}`, p.fora[id])
  }
  for (const [rid, r] of Object.entries(obj(o.reunioes))) {
    const l = listaAssuntos(obj(r).assuntos)
    const fica = l.filter((a) => a.item !== id)
    if (fica.length !== l.length) { mud[`${b}/reunioes/${rid}/assuntos`] = fica.length ? fica : null; levou[chave(`reunioes/${rid}/assuntos`)] = { volta_item: id } }
  }
  // aviso não volta na restauração: só sai
  for (const [uid, av] of Object.entries(obj(o.avisos))) for (const [k, a] of Object.entries(obj(av))) if (obj(a).item === id) tira(`avisos/${uid}/${k}`, null, false)
  return { mud, levou }
}

/** O que sai junto quando a meta {pid} é apagada. Reuniões dela vão para a lixeira; comandos da ata ficam (são de outras pessoas). */
function oQueSaiDaMeta(o, pid, b, quem, agora) {
  const mud = {}, reunioes = [], ficam = []
  const p = obj(obj(o.planos)[pid])
  const nomeMeta = String(p.objetivo || '').slice(0, 300)
  for (const [rid, r] of Object.entries(obj(o.reunioes))) {
    if (obj(r).meta !== pid) continue
    reunioes.push(rid)
    mud[`${b}/lixeira/reuniao_${rid}`] = { tipo: 'reuniao', titulo: String(r.assunto || 'Reunião').slice(0, 200), dados: r, excluido_por: quem.uid || 'servidor', excluido_nome: quem.nome || 'Nosso Time', excluido_em: agora, junto_de: { tipo: 'meta', id: pid, nome: nomeMeta } }
    mud[`${b}/reunioes/${rid}`] = null
  }
  const saem = new Set(reunioes)
  for (const [uid, av] of Object.entries(obj(o.avisos))) for (const [k, a] of Object.entries(obj(av))) if (saem.has(obj(a).reuniao)) mud[`${b}/avisos/${uid}/${k}`] = null
  for (const [id, it] of Object.entries(obj(o.itens))) if (saem.has(obj(obj(it).da_reuniao).id)) ficam.push(id)
  return { mud, reunioes, ficam }
}

/** O que sai junto quando a reunião {rid} sai (apagada à mão ou junto com a meta): os avisos dela. */
function oQueSaiDaReuniao(o, rid, b) {
  const mud = {}
  for (const [uid, av] of Object.entries(obj(o.avisos))) for (const [k, a] of Object.entries(obj(av))) if (obj(a).reuniao === rid) mud[`${b}/avisos/${uid}/${k}`] = null
  return mud
}

/** Na restauração do projeto: devolve o que saiu junto, sem desfazer o que mudou depois. */
function devolverDoProjeto(o, id, b, levou) {
  const mud = {}
  for (const [k, v] of Object.entries(obj(levou))) {
    const p = caminhoDaChave(k)
    if (!/^[\w/-]+$/.test(p)) continue
    if (/^reunioes\/[\w-]+\/assuntos$/.test(p)) {
      const rid = p.split('/')[1], r = obj(o.reunioes)[rid]
      if (!r) continue
      const l = listaAssuntos(r.assuntos)
      if (!l.some((a) => a.item === id)) mud[`${b}/${p}`] = [...l, { item: id }]
    } else if (/^planos\/([\w-]+)\//.test(p) && !obj(o.planos)[p.split('/')[1]]) continue
    else mud[`${b}/${p}`] = v
  }
  return mud
}

module.exports = { chave, oQueSaiDoProjeto, oQueSaiDaMeta, oQueSaiDaReuniao, devolverDoProjeto }
