/*
 * Conferência do pente-fino depois de cada rodada (22/12, a pedido do dono e com trava): se o portal da transparência
 * de um cliente não abriu nesta rodada, ou a coleta voltou sem pagamentos, avisa o dono na hora (celular e WhatsApp),
 * com o motivo exato. Roda no GitHub logo depois do job de São Paulo (.github/workflows/pente-fino.yml).
 * O registro do GitHub é público: só escreve o nome do cliente e o motivo técnico, nunca dado de cliente.
 */
const quando = (t) => new Date(t - 3 * 3600e3).toISOString().slice(11, 16)

/** Problemas desta rodada: [{ inst, titulo, detalhe }]. vigias = { inst: { portal, diario, nome } }. */
function problemasDaRodada(vigias, desde) {
  const out = []
  for (const [inst, v] of Object.entries(vigias || {})) {
    const p = v && v.portal
    if (!p || !p.tentado_em || p.tentado_em < desde) continue
    const nome = (v.lugar && v.lugar.nome) || inst
    if (!p.ok) out.push({ inst, titulo: `Pente-fino de ${nome}: o portal da transparência não abriu`, detalhe: `Rodada das ${quando(p.tentado_em)}: ${p.motivo || p.erro || 'sem motivo'}. Fechado desde ${quando(p.fechado_desde || p.tentado_em)}. O pente-fino ficou com a última leitura boa.` })
    else if (p.por_computador_em && p.tentado_em - p.por_computador_em > 26 * 3600e3) out.push({ inst, titulo: `Pente-fino de ${nome}: o robô do seu computador não mandou a leitura do portal`, detalhe: `A última leitura do computador é de ${new Date(p.por_computador_em - 3 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')}. Confira se o computador ficou ligado na hora da rodada.` })
    else if (p.campos_mudaram) out.push({ inst, titulo: `Pente-fino de ${nome}: o portal mudou o nome dos campos dos contratos`, detalhe: `Rodada das ${quando(p.tentado_em)}: ${p.campos_mudaram}. Precisa corrigir a leitura.` })
    else if (!p.meses_pagos) out.push({ inst, titulo: `Pente-fino de ${nome}: o portal abriu mas não entregou pagamentos`, detalhe: `Rodada das ${quando(p.tentado_em)}: 0 meses de pagamentos lidos.` })
  }
  return out
}

module.exports = { problemasDaRodada }
