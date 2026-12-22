/*
 * Pente-fino: salvar gasto para monitorar e marcar caso certo ou errado (dono 22/12).
 * "Coloque tbm pro gestor salvar algum gasto que ele considera que deve monitorar! Ter a opção de salvar e guardar na
 * página do pente fino." e "Aprender com você: cada caso que você marcar como certo ou errado vira ajuste nas palavras e
 * nos limites" (nenhuma regra muda sem o sim do dono: as marcas só viram SUGESTÃO na aba Como funciona).
 *
 * Tudo passa pela mesma função penteFino (functions/pente-fino.js), DEPOIS do crachá, da senha e do cargo: quem não abre
 * o pente-fino do cliente não salva nem marca nada nele. Fica por cliente (inst), em caminhos que o banco não abre:
 *   pentefino_salvos/{inst}/{id} = { aba, titulo, orgao, credor, valor, salvo_em, por, por_uid }
 *   pentefino_marcas/{inst}/{id} = { marca, regra, aba, titulo, palavra, em, por, por_uid }
 * Secretário (recorte da pasta) só salva e marca casos que ele vê, e só vê o que é da pasta dele (ou o que ele salvou).
 * Trava em functions/testar-dados-publicos.js.
 */
const ID_RE = /^[a-z0-9-]{1,120}$/
const ABAS = ['mesa', 'curva', 'absurdos', 'outras', 'sem_regra']
const MARCAS = ['certo', 'errado']
const LIMITE_SALVOS = 2000
const erro = (codigo, msg) => Object.assign(new Error(msg), { codigo })

/** Mesmo jeito da tela (src/telas/PenteFino.tsx, idCaso): sem acento, minúsculo, só letras, números e traço. */
const idCaso = (x) => String(x == null ? '' : x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 120).replace(/-+$/, '')
const texto = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
const lista = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []).filter((x) => x && typeof x === 'object')

/** Os ids (já no jeito idCaso) de todos os casos que esta pessoa vê agora (o recorte da pasta já foi feito antes). */
function idsVisiveis(v) {
  const s = new Set()
  const pos = (x) => { const k = idCaso(x); if (k) s.add(k) }
  if (!v || typeof v !== 'object') return s
  for (const i of lista(v.itens)) pos(i.id)
  for (const c of lista(v.curva && v.curva.itens)) pos(c.id)
  const f = v.filtro && typeof v.filtro === 'object' ? v.filtro : {}
  for (const c of lista(f.curva)) pos(c.id != null ? c.id : `t-${c.orgao}-${c.mes}-${c.titulo}`)
  for (const a of lista(f.absurdos)) pos(a.id != null ? a.id : `a-${a.orgao}-${a.titulo}-${a.valor}`)
  for (const x of lista(v.sem_regra && v.sem_regra.itens)) pos(x.id)
  return s
}

/** Nome de quem salvou ou marcou: o do cadastro no cliente, senão o do crachá. */
async function nomeDe(db, u, inst, org) {
  const m = (await db.ref(`instituicoes/${inst}/orgaos/${org}/membros/${u.uid}/nome`).get()).val()
  const c = m ? null : (await db.ref(`orgaos/${org}/usuarios/${u.uid}/nome`).get()).val()
  return texto(m || c || u.name || String(u.email || '').split('@')[0] || 'Alguém do time', 120)
}

/** Lê os salvos e as marcas do cliente; o secretário só recebe o que vê (ou o que ele mesmo salvou). */
async function lerDoCliente(db, inst, { quem, uid, v }) {
  const [sv, mk] = await Promise.all([db.ref(`pentefino_salvos/${inst}`).get(), db.ref(`pentefino_marcas/${inst}`).get()])
  const ver = quem === 'pasta' ? idsVisiveis(v) : null
  const limpar = (o, meu) => {
    const r = {}
    for (const [k, x] of Object.entries(o && typeof o === 'object' ? o : {})) {
      if (!ID_RE.test(k) || !x || typeof x !== 'object') continue
      if (ver && !ver.has(k) && !(meu && x.por_uid === uid)) continue
      const { por_uid: _p, ...resto } = x
      r[k] = resto
    }
    return r
  }
  return { salvos: limpar(sv.val(), true), marcas: limpar(mk.val(), false) }
}

/**
 * Ações 'salvar', 'tirar' e 'marcar'. Chamada só depois de conferir crachá, senha e cargo (tratar, em pente-fino.js),
 * sempre com o inst que a pessoa abriu e o recorte (v) do que ela pode ver.
 */
async function acao(db, { u, inst, org, quem, v }, b) {
  const id = typeof b.id === 'string' ? b.id : ''
  if (!ID_RE.test(id)) throw erro(400, 'Caso inválido.')
  const ver = idsVisiveis(v)
  const ref = (p) => db.ref(`${p}/${inst}/${id}`)
  if (b.acao === 'salvar' || (b.acao === 'marcar' && b.marca != null)) {
    if (!ver.has(id)) throw erro(404, 'Este caso não está mais no pente-fino de hoje.')
    if (!ABAS.includes(b.aba)) throw erro(400, 'Caso inválido.')
  }
  const meu = async (p) => { const x = (await ref(p).get()).val(); return !x || quem !== 'pasta' || ver.has(id) || x.por_uid === u.uid }
  if (b.acao === 'salvar') {
    const valor = Number(b.valor)
    if (typeof b.valor !== 'number' || !Number.isFinite(valor)) throw erro(400, 'Valor inválido.')
    const todos = (await db.ref(`pentefino_salvos/${inst}`).get()).val() || {}
    if (!todos[id] && Object.keys(todos).length >= LIMITE_SALVOS) throw erro(409, `Já são ${LIMITE_SALVOS} gastos salvos. Tire algum antes de salvar outro.`)
    await ref('pentefino_salvos').set({ aba: b.aba, titulo: texto(b.titulo, 200), orgao: texto(b.orgao, 120), credor: texto(b.credor, 120), valor: Math.round(valor * 100) / 100, salvo_em: Date.now(), por: await nomeDe(db, u, inst, org), por_uid: u.uid })
  } else if (b.acao === 'tirar') {
    if (!(await meu('pentefino_salvos'))) throw erro(403, 'Você não pode tirar este caso.')
    await ref('pentefino_salvos').remove()
  } else if (b.acao === 'marcar') {
    if (b.marca == null) {
      if (!(await meu('pentefino_marcas'))) throw erro(403, 'Você não pode mudar esta marca.')
      await ref('pentefino_marcas').remove()
    } else {
      if (!MARCAS.includes(b.marca)) throw erro(400, 'Marca inválida.')
      const palavra = texto(b.palavra, 120)
      await ref('pentefino_marcas').set({ marca: b.marca, regra: texto(b.regra, 120), aba: b.aba, titulo: texto(b.titulo, 200), ...(palavra ? { palavra } : {}), em: Date.now(), por: await nomeDe(db, u, inst, org), por_uid: u.uid })
    }
  } else throw erro(400, 'Pedido inválido.')
  return { ok: true, ...(await lerDoCliente(db, inst, { quem, uid: u.uid, v })) }
}

module.exports = { acao, lerDoCliente, idsVisiveis, idCaso, ID_RE, LIMITE_SALVOS }
