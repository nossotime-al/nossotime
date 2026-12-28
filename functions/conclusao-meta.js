/*
 * Avisa o chefe quando uma meta já pode ser concluída (dono 27/12: "O Nosso Time avisa e o chefe confirma"): o número informado bateu,
 * os projetos terminaram ou o prazo passou. Roda junto da pergunta do dia (pergunta-projeto.js), uma vez por motivo; "Ainda não, seguir
 * medindo" cala por 30 dias. O número dos Dados públicos é conferido na própria Central, que mostra a faixa "Concluir a meta".
 * As regras são as de src/lib/conclusao.ts; scripts/travas.mjs confere que as duas dão igual.
 */
const DIA = 864e5
const valores = (o) => Object.values(o || {}).filter(Boolean)

/** 'alcancou' | 'projetos' | 'prazo' | null. itens = { id: item } dos projetos da meta. */
function motivoDe(p, itens, agora) {
  const m = p.meta, ids = valores(p.programas).flatMap((g) => Object.keys(g.itens || {})), l = ids.map((id) => itens[id]).filter(Boolean)
  // dono 28/12: o índice dos Dados públicos também é anotado (functions/indice-meta.js)
  if (m && (m.de === 'mao' || (m.de !== 'obra' && m.atual != null))) {
    const v = m.atual != null ? m.atual : m.base, desce = m.meta < m.base || (m.meta === m.base && m.sentido === 'descer')
    if (desce ? v <= m.meta : v >= m.meta) return 'alcancou'
  }
  if (l.length && l.length === ids.length && l.every((i) => i.status === 'resolvido')) return 'projetos'
  return p.prazo < agora ? 'prazo' : null
}
/** Já avisou deste motivo, ou o chefe pediu para seguir medindo há menos de 30 dias. */
function jaSabe(p, motivo, agora) {
  const a = p.adiada, v = p.aviso_conclusao
  if (a && a.motivo === motivo) return agora - a.em < 30 * DIA || Boolean(v && v.motivo === motivo && v.em > a.em)
  return Boolean(v && v.motivo === motivo)
}
const CHEFES = ['secretario', 'prefeito', 'vice_prefeito']
/** Quem conclui: o chefe que aprovou ou criou a meta; se foi a equipe dele, os chefes da pasta. */
function chefesDa(p, membros) {
  const ok = (u) => u && membros[u] && membros[u].ativo === true && CHEFES.includes(membros[u].tipo), dono = [p.aprovado_por, p.por].find(ok)
  return dono ? [dono] : Object.keys(membros).filter(ok)
}
// só sai como tarefa no WhatsApp (dono 23/12): o título é o nome da meta e o texto começa pela situação dela
const TEXTO = { alcancou: 'Meta alcançada.', projetos: 'Projetos terminados.', prazo: 'Prazo encerrado.' }
const aviso = (p, motivo, agora) => ({ titulo: String(p.objetivo || 'Meta').slice(0, 120), texto: `${TEXTO[motivo]} Confira o resultado e conclua a meta na Central, no computador.`, curto: true, em: agora })

/** O que gravar para as metas de uma pasta. planos = [{ id, ...plano }] valendo. */
function planejarConclusoes({ base, planos, itens, membros, agora, chave }) {
  const mud = {}
  for (const p of planos) {
    const motivo = motivoDe(p, itens, agora)
    if (!motivo || jaSabe(p, motivo, agora)) continue
    const l = chefesDa(p, membros)
    if (!l.length) continue
    mud[`${base}/planos/${p.id}/aviso_conclusao`] = { em: agora, motivo }
    for (const u of l) mud[`${base}/avisos/${u}/${chave()}`] = aviso(p, motivo, agora)
  }
  return mud
}
module.exports = { motivoDe, jaSabe, chefesDa, planejarConclusoes }
