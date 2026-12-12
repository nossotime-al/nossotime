/*
 * Alertas dos recursos federais (pedido do dono 11/12). Mesmas regras do alertas.js: só compara coleta com coleta
 * (a primeira coleta não gera alerta), e cada alerta tem uma ref fixa para nunca repetir.
 *  - transferencias_federais: dinheiro novo da União num ministério, nos dois meses mais novos (o Portal publica com atraso);
 *  - convenios_federais: dinheiro liberado num convênio, e convênio que entra nos últimos 30 dias de prazo (prestação de contas).
 */
const AREA = {
  saude: ['saude', 'Saúde'], educacao: ['educacao', 'Educação'], assistencia: ['assistencia-social', 'Assistência Social'], outras: ['todas', 'Todas as áreas'],
}
const ORIGEM = { saude: 'Ministério da Saúde', educacao: 'Ministério da Educação', assistencia: 'Ministério do Desenvolvimento e Assistência Social', outras: 'Governo Federal' }

/** Para quem foi o dinheiro: o próprio cliente ("Maceió", "Governo do Estado de Alagoas"). */
const paraQuem = (novo) => String(novo.rotulo || '').replace(/^Transferências da União para (o )?/, '')
/** Campos do convênio que o aviso mostra (dono 12/12: quem recebe, onde, para quê, valor, fim). */
const doConvenio = (c) => ({ convenente: c.convenente || '', onde: c.onde || '', objeto: String(c.objeto || '').replace(/\s+/g, ' ').trim().slice(0, 140), valor_total: c.valor || 0, liberado: c.liberado || 0, fim: c.fim || '', numero: c.numero })

function transferencias_federais(antigo, novo) {
  const out = []
  for (const [k, m] of Object.entries(novo.ministerios || {})) {
    const velha = new Map(((((antigo.ministerios || {})[k]) || {}).serie || []).map((x) => [x.mes, x.valor || 0]))
    for (const s of (m.serie || []).slice(-2)) {
      const diff = (s.valor || 0) - (velha.get(s.mes) || 0)
      if (diff > 0.5) {
        const [area, area_nome] = AREA[k] || AREA.outras
        out.push({ tipo: 'transferencia', titulo: `Dinheiro da União · ${m.nome} · ${s.mes_rotulo || s.mes}`, origem: ORIGEM[k] || m.origem || 'Governo Federal', area, area_nome, valor: diff, para: paraQuem(novo), ref: `uniao-${k}-${s.mes}-${Math.round(s.valor)}` })
      }
    }
  }
  return out
}

function convenios_federais(antigo, novo) {
  const out = []
  const velhos = new Map((antigo.lista || []).map((c) => [c.numero, c]))
  const jaAvisado = new Set((antigo.terminando || []).filter((c) => c.dias != null && c.dias <= 30).map((c) => c.numero))
  for (const c of novo.lista || []) {
    if (!c.numero) continue
    const [area, area_nome] = AREA[c.ministerio] || AREA.outras
    const v = velhos.get(c.numero)
    const diff = (c.liberado || 0) - ((v && v.liberado) || 0)
    if (v && diff > 0.5) out.push({ tipo: 'convenio', titulo: `Convênio ${c.numero}: dinheiro liberado`, origem: c.orgao || 'Governo Federal', area, area_nome, valor: diff, texto: String(c.objeto || '').slice(0, 140), ...doConvenio(c), ref: `convenio-${c.numero}-${Math.round(c.liberado)}` })
  }
  for (const c of novo.terminando || []) {
    if (!c.numero || c.dias == null || c.dias > 30 || c.dias < 0 || jaAvisado.has(c.numero)) continue
    const [area, area_nome] = AREA[c.ministerio] || AREA.outras
    out.push({ tipo: 'prazo_convenio', titulo: `Convênio ${c.numero} termina em ${c.dias} dias`, origem: c.orgao || 'Governo Federal', area, area_nome, valor: c.valor || 0, texto: 'Prazo da vigência; confira a prestação de contas.', ...doConvenio(c), ref: `prazo-${c.numero}-${c.fim}` })
  }
  return out
}

module.exports = { transferencias_federais, convenios_federais }
