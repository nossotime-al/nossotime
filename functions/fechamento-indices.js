/*
 * Fechamento do Índice de Desempenho (Bloco 5), a cada 30 dias.
 * Disparado pelo Cloud Scheduler via HTTP (POST /fecharIndices?inst=...&ano_mes=AAAA-MM).
 * Escreve com privilégio de administrador em instituicoes_extensoes/{inst}/indices_mensais/{ano_mes}/{org}.
 * Regras: notaMensal = entrega(50) + resolução(30) + peso de volume(20), conforme a especificação oficial.
 */
const admin = require('firebase-admin')

const DIA = 864e5
const cargaMedia = (lista) => {
  const com = lista.filter((u) => u.total > 0)
  if (!com.length) return 1
  return com.reduce((n, u) => n + u.total / Math.max(u.servidores, 1), 0) / com.length
}
function notaMensal(d, media) {
  if (d.total === 0) return null
  const entrega = (d.noPrazo / d.total) * 50
  const resolucao = ((d.noPrazo + 0.5 * d.comAtraso) / d.total) * 30
  const carga = d.total / Math.max(d.servidores, 1)
  const peso = Math.min(20, (carga / Math.max(media, 1)) * 15)
  return Math.min(100, entrega + resolucao + peso)
}

/** Conta uma organização no período. Itens e chamados seguem as mesmas regras da Sala de Comando. */
function contar(itens, chamados, membros, agora) {
  const d = { total: 0, noPrazo: 0, comAtraso: 0, pendentesVencidos: 0, servidores: Object.values(membros || {}).filter((m) => m && m.ativo).length }
  const tratar = (x) => {
    if (x.status === 'cancelado') return
    d.total++
    const prazo = x.prazo ?? Infinity
    if (x.status === 'resolvido') {
      const fim = x.resolvido_em ?? x.concluido_em ?? 0
      if (fim <= prazo) d.noPrazo++; else d.comAtraso++
    } else if (prazo < agora) d.pendentesVencidos++
    else d.noPrazo++
  }
  Object.values(itens || {}).forEach((x) => x && tratar(x))
  Object.values(chamados || {}).forEach((x) => x && tratar(x))
  return d
}

/** Mês anterior ao atual, no fuso de Maceió, no formato AAAA-MM. */
function mesAnterior() {
  const [a, m] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Maceio', year: 'numeric', month: '2-digit' })
    .format(new Date()).split('-').map(Number)
  const ano = m === 1 ? a - 1 : a
  const mes = m === 1 ? 12 : m - 1
  return `${ano}-${String(mes).padStart(2, '0')}`
}

function registrarFechamento() {
  const db = admin.database()
  return async (req, res) => {
    const inst = String(req.query.inst || '')
    const anoMes = String(req.query.ano_mes || mesAnterior())
    if (!inst || !/^\d{4}-\d{2}$/.test(anoMes)) return res.status(400).send('inst e ano_mes (AAAA-MM) são obrigatórios')
    const agora = Date.now()
    const orgs = (await db.ref(`instituicoes/${inst}/orgaos`).get()).val() || {}
    const unidades = Object.entries(orgs).map(([org, v]) => ({ org, ...contar(v.itens, v.chamados, v.membros, agora) }))
    const media = cargaMedia(unidades)
    const saida = {}
    for (const u of unidades) {
      const nota = notaMensal(u, media)
      saida[u.org] = { periodo: anoMes, nota, total: u.total, resolvidosNoPrazo: u.noPrazo, pendentesVencidos: u.pendentesVencidos, fechado_em: agora }
    }
    await db.ref(`instituicoes_extensoes/${inst}/indices_mensais/${anoMes}`).set(saida)
    res.status(200).json({ ok: true, unidades: unidades.length })
  }
}

module.exports = { registrarFechamento, contar, notaMensal, cargaMedia, mesAnterior }
