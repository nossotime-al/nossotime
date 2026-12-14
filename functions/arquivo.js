/*
 * Sugestão 10 (14/12): cartões fechados há mais de 90 dias ficam leves. Roda sozinho uma vez por dia (03h de Maceió)
 * na rotina do Google Cloud (gcp/rotina.sh), sem ninguém mandar.
 * O histórico pesado (registros e cobranças) vai para orgaos/{org}/arquivo/{id}; o cartão fica com a marca `arquivado`
 * e continua na lista, na busca, nas contas e no relatório. O app busca o histórico quando alguém abre o cartão.
 * Nada é apagado: 1) copia para o arquivo; 2) lê a cópia de volta e confere chave por chave; 3) só então tira do cartão
 * as chaves que copiou (o que chegar no meio fica no cartão). Cartão guardado que foi reaberto recebe o histórico de volta.
 * A conta do prazo é a mesma de src/lib/arquivo.ts (a trava confere as duas).
 */
const admin = require('firebase-admin')
const { instituicaoDe } = require('./coleta')

const ARQUIVO_DIAS = 90
const CAMPOS = ['registros', 'cobrancas']
const FECHADO = ['resolvido', 'rejeitado', 'cancelado']
const fechadoEm = (i) => (i.fechamento && i.fechamento.em) || (i.cancelamento && i.cancelamento.em) || (i.rejeicao && i.rejeicao.em) || i.atualizado_em || i.criado_em || 0
const igual = (a, b) => JSON.stringify(ordenado(a)) === JSON.stringify(ordenado(b))
function ordenado(v) {
  if (!v || typeof v !== 'object') return v
  if (Array.isArray(v)) return v.map(ordenado)
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, ordenado(v[k])]))
}

/** Guardar? Fechado há mais de 90 dias, sem a marca e com histórico. Devolve a cópia (só o que vai para o arquivo) ou null. */
function planejarGuardar(item, agora) {
  if (!item || !FECHADO.includes(item.status) || item.arquivado) return null
  if (fechadoEm(item) > agora - ARQUIVO_DIAS * 864e5) return null
  const copia = {}
  for (const c of CAMPOS) if (item[c] && typeof item[c] === 'object' && Object.keys(item[c]).length) copia[c] = item[c]
  return Object.keys(copia).length ? copia : null
}
/** Gravações de cada passo, com o caminho do cartão (base/itens/id) e do arquivo (base/arquivo/id). */
function passos({ base, id, item, copia, agora }) {
  const copiar = {}, tirar = {}
  for (const c of CAMPOS) for (const [k, v] of Object.entries(copia[c] || {})) {
    copiar[`${base}/arquivo/${id}/${c}/${k}`] = v
    tirar[`${base}/itens/${id}/${c}/${k}`] = null
  }
  copiar[`${base}/arquivo/${id}/em`] = agora
  const entregas = Object.values(copia.registros || {}).filter((r) => r && r.tipo === 'entrega').length
  tirar[`${base}/itens/${id}/arquivado`] = { em: agora, fechado_em: fechadoEm(item), entregas }
  return { copiar, tirar }
}
/** A cópia no arquivo tem tudo o que vai sair do cartão? */
function copiaConfere(copia, noArquivo) {
  for (const c of CAMPOS) for (const [k, v] of Object.entries(copia[c] || {})) {
    if (!noArquivo || !noArquivo[c] || !igual(noArquivo[c][k], v)) return false
  }
  return true
}
/** Cartão guardado que foi reaberto: devolve ao cartão o que falta e tira a marca. */
function planejarDevolver({ base, id, item, noArquivo }) {
  if (!item || !item.arquivado || FECHADO.includes(item.status)) return null
  const mud = { [`${base}/itens/${id}/arquivado`]: null }
  for (const c of CAMPOS) for (const [k, v] of Object.entries((noArquivo && noArquivo[c]) || {})) {
    if (!(item[c] && k in item[c])) mud[`${base}/itens/${id}/${c}/${k}`] = v
  }
  return mud
}

async function rodar(agora = Date.now()) {
  const db = admin.database()
  const clientes = Object.values((await db.ref('timeadm/clientes').get()).val() || {}).filter((c) => c && c.id && c.status !== 'suspenso')
  const insts = [...new Set(clientes.map(instituicaoDe))]
  const conta = { guardados: 0, devolvidos: 0, conferencia_falhou: 0 }
  for (const inst of insts) {
    const orgs = Object.keys((await db.ref(`instituicoes/${inst}/config/orgaos`).get()).val() || {})
    const gab = (await db.ref(`instituicoes/${inst}/config/gabinete_org`).get()).val()
    if (gab && !orgs.includes(gab)) orgs.push(gab)
    for (const org of orgs) {
      const base = `instituicoes/${inst}/orgaos/${org}`
      // cartões ainda não guardados (os guardados não são baixados de novo)
      const soltos = (await db.ref(`${base}/itens`).orderByChild('arquivado/em').equalTo(null).get()).val() || {}
      for (const [id, item] of Object.entries(soltos)) {
        const copia = planejarGuardar(item, agora)
        if (!copia) continue
        const p = passos({ base, id, item, copia, agora })
        await db.ref().update(p.copiar)
        const noArquivo = (await db.ref(`${base}/arquivo/${id}`).get()).val()
        if (!copiaConfere(copia, noArquivo)) { conta.conferencia_falhou++; continue }
        // o cartão pode ter sido reaberto enquanto copiava: aí não tira nada
        const st = (await db.ref(`${base}/itens/${id}/status`).get()).val()
        if (!FECHADO.includes(st)) continue
        await db.ref().update(p.tirar)
        conta.guardados++
      }
      // guardados que voltaram a ficar abertos
      const marcados = (await db.ref(`${base}/itens`).orderByChild('arquivado/em').startAt(1).get()).val() || {}
      for (const [id, item] of Object.entries(marcados)) {
        if (FECHADO.includes(item.status)) continue
        const noArquivo = (await db.ref(`${base}/arquivo/${id}`).get()).val()
        const mud = planejarDevolver({ base, id, item, noArquivo })
        if (mud) { await db.ref().update(mud); conta.devolvidos++ }
      }
    }
  }
  return conta
}

module.exports = { ARQUIVO_DIAS, CAMPOS, fechadoEm, planejarGuardar, passos, copiaConfere, planejarDevolver, rodar }
