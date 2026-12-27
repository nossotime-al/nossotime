/*
 * Comando ou Tarefa que se repete (sugestão 3, 14/12). Roda sozinho de hora em hora na rotina do Google Cloud
 * (gcp/rotina.sh), sem ninguém mandar. Quando chega a hora (repetir.proxima), cria o próximo cartão com as mesmas
 * pessoas, o mesmo responsável e o prazo seguinte, e passa a regra para ele. O cartão antigo fica como está.
 * Para de repetir quando: alguém tocou em "Parar de repetir" (apaga repetir), o comando foi cancelado/rejeitado
 * ou o próximo prazo passa do "até".
 * A conta das datas é a mesma de src/lib/repeticao.ts (a trava confere as duas).
 */
const admin = require('firebase-admin')
const { instituicaoDe } = require('./coleta')

const FUSO = 3 * 3600e3
const DIA = 864e5
/** k-ésima repetição depois do prazo. Mês sem o dia (31 em abril) usa o último dia do mês. Horário de Maceió. */
function proximo(prazo, freq, k) {
  if (freq === 'semana') return prazo + k * 7 * DIA
  const d = new Date(prazo - FUSO)
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + k
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return Date.UTC(y, m, Math.min(d.getUTCDate(), ultimo), d.getUTCHours(), d.getUTCMinutes()) + FUSO
}
const PARADO = ['cancelado', 'rejeitado']
const COPIAR = ['tipo', 'nivel', 'formato', 'titulo', 'descricao', 'local', 'medida', 'pct_parte', 'responsaveis', 'responsavel', 'responsavel_nome',
  'criador', 'criador_nome', 'criador_assinatura', 'monitores', 'radar',
  // sugestão 9 (14/12): o próximo cartão leva os mesmos assuntos
  'assuntos']

/**
 * Decide o que gravar para um cartão (sem tocar no banco). Devolve null quando ainda não é hora.
 * base = instituicoes/{inst}/orgaos/{org}; novoId e chave(): ids gerados pelo banco; criadorNoOrgao: quem mandou é deste órgão.
 */
function planejar({ base, inst, org, id, item, agora, novoId, chave, criadorNoOrgao }) {
  const r = item && item.repetir
  if (!r || !r.proxima || r.proxima > agora) return null
  // dono 27/12: monitoramento e obra viraram meta; um que se repetia não gera outro (fica como está até o dono decidir)
  if (item.formato !== 'simples') return null
  const fim = { [`${base}/itens/${id}/repetir`]: null }
  if (PARADO.includes(item.status) || !['semana', 'mes'].includes(r.freq)) return { mud: fim, criado: null, motivo: 'parado' }
  // o prazo seguinte depois do prazo deste cartão (pula os que já passaram, se o robô ficou parado)
  let k = 1, prazo = proximo(item.prazo, r.freq, 1)
  const ant = Math.max(0, Math.min(Number(r.antecedencia) || 0, (r.freq === 'semana' ? 6 : 27) * DIA))
  while (prazo - ant < agora - 2 * DIA && k < 400) { k++; prazo = proximo(item.prazo, r.freq, k) }
  if (r.ate && prazo > r.ate) return { mud: fim, criado: null, motivo: 'fim' }
  const novo = { criado_em: agora, atualizado_em: agora, status: 'aberto', prazo, repeticao_anterior: id }
  for (const c of COPIAR) if (item[c] != null) novo[c] = item[c]
  // sugestão 7: quem entrou só como substituto nas férias não vai para a próxima (se ainda forem férias, o servidor põe de novo)
  const destinos = Object.entries(item.participantes || {}).filter(([, p]) => p && p.papel === 'destino' && !p.substitui).map(([u, p]) => [u, p.nome])
  novo.participantes = Object.fromEntries(destinos.map(([u, nome]) => [u, { nome, papel: 'destino', adicionado_por: item.criador, em: agora }]))
  if (item.formato !== 'simples' && item.medida !== 'entrega') novo.progresso = 0
  // sugestão 5 (14/12): o próximo monitoramento leva os mesmos cartões e etapas, todos por fazer (as provas ficam no anterior)
  if (item.formato !== 'simples' && item.etapas && item.etapas.cartoes) {
    const cartoes = {}
    for (const [cid, c] of Object.entries(item.etapas.cartoes)) {
      if (!c || typeof c.titulo !== 'string') continue
      const etapas = {}
      for (const [eid, e] of Object.entries(c.etapas || {})) if (e && typeof e.texto === 'string') etapas[eid] = { texto: e.texto, ordem: Number(e.ordem) || 0 }
      cartoes[cid] = { titulo: c.titulo, ordem: Number(c.ordem) || 0, etapas }
    }
    novo.etapas = { cartoes, ia: { estado: 'pronto', em: agora, ...(item.etapas.ia && item.etapas.ia.modelo ? { modelo: item.etapas.ia.modelo } : {}) } }
  }
  const seguinte = proximo(prazo, r.freq, 1)
  novo.repetir = { freq: r.freq, ...(r.ate ? { ate: r.ate } : {}), antecedencia: ant, proxima: seguinte - ant }
  const mud = { ...fim, [`${base}/itens/${novoId}`]: novo }
  if (criadorNoOrgao) mud[`${base}/caixa/${item.criador}/${novoId}`] = agora
  else mud[`instituicoes/${inst}/comandos_enviados/${item.criador}/${novoId}`] = { org, titulo: item.titulo, em: agora }
  const urgente = item.nivel === 'urgente'
  const titulo = urgente ? `URGENTE: ${item.titulo}` : `${item.tipo === 'comando' ? 'Novo Comando' : 'Nova Tarefa'}: ${item.titulo}`
  for (const [u] of destinos) {
    mud[`${base}/caixa/${u}/${novoId}`] = agora
    mud[`instituicoes/${inst}/visualizacoes/${u}/${novoId}`] = { item_id: novoId, de_nome: item.criador_nome, texto: item.titulo, em: agora }
    mud[`${base}/avisos/${u}/${chave()}`] = { titulo, texto: `${item.criador_nome} (repete ${r.freq === 'semana' ? 'toda semana' : 'todo mês'})`, item: novoId, ...(urgente ? { urgente: true } : {}), em: agora }
  }
  return { mud, criado: novoId, motivo: 'criado' }
}

async function rodar(agora = Date.now()) {
  const db = admin.database()
  const clientes = Object.values((await db.ref('timeadm/clientes').get()).val() || {}).filter((c) => c && c.id && c.status !== 'suspenso')
  const insts = [...new Set(clientes.map(instituicaoDe))]
  const conta = { criados: 0, parados: 0 }
  for (const inst of insts) {
    const orgs = Object.keys((await db.ref(`instituicoes/${inst}/config/orgaos`).get()).val() || {})
    const gab = (await db.ref(`instituicoes/${inst}/config/gabinete_org`).get()).val()
    if (gab && !orgs.includes(gab)) orgs.push(gab)
    for (const org of orgs) {
      const base = `instituicoes/${inst}/orgaos/${org}`
      const itens = (await db.ref(`${base}/itens`).orderByChild('repetir/proxima').startAt(1).endAt(agora).get()).val() || {}
      for (const [id, item] of Object.entries(itens)) {
        // pega o cartão antes de criar (se duas rodadas se cruzarem, só uma cria)
        // (a primeira chamada da transação pode vir vazia antes de ler o banco: devolver null faz ela ler e tentar de novo;
        // uma marca de mais de 1 hora é de uma rodada que caiu no meio e pode ser retomada)
        // (se outra rodada gravar o mesmo cartão no meio, a transação é desfeita com erro: aí a outra já cuidou dele)
        let t
        try {
          t = await db.ref(`${base}/itens/${id}/repetir`).transaction((r) => (r === null ? null
            : r && r.proxima && r.proxima <= agora && !(r.pego > agora - 3600e3) ? { ...r, pego: agora } : undefined))
        } catch { continue }
        if (!t.committed || !t.snapshot.val() || t.snapshot.val().pego !== agora) continue
        const criadorNoOrgao = (await db.ref(`${base}/membros/${item.criador}/ativo`).get()).exists()
        const p = planejar({ base, inst, org, id, item: { ...item, repetir: t.snapshot.val() }, agora, novoId: db.ref(`${base}/itens`).push().key, chave: () => db.ref().push().key, criadorNoOrgao })
        if (!p) { await db.ref(`${base}/itens/${id}/repetir/pego`).remove(); continue }
        try { await db.ref().update(p.mud) } catch (x) { await db.ref(`${base}/itens/${id}/repetir/pego`).remove(); throw x }
        if (p.criado) conta.criados++; else conta.parados++
      }
    }
  }
  return conta
}

module.exports = { proximo, planejar, rodar }
