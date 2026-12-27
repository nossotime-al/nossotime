/*
 * Demanda resolvida não cobra mais (dono 27/12): "o caso fecha e não fica mostrando para ninguém... não se manda
 * mensagem mais para cobrar nada". Um aviso que cobra (cobrança, prazo, lembrete) sobre um cartão que já foi
 * resolvido, rejeitado ou cancelado não sai no celular nem no WhatsApp (função avisoPush em index.js).
 * A notícia do fechamento ("Resolvido: X") e o retorno da cobrança continuam saindo.
 */
const FECHADO = ['resolvido', 'rejeitado', 'cancelado']
/** Título de aviso que pede ação de quem recebe. Ç não é letra para o \b do JavaScript, por isso o fim é ":", espaço ou nada. */
const COBRA = /^(?:COBRANÇA|Cobrança|Prazo|Lembrete)(?=[:\s]|$)/i
const ehCobranca = (titulo) => COBRA.test(String(titulo || ''))
async function cobraDemandaFechada(db, inst, org, aviso) {
  if (!aviso || !aviso.item || !ehCobranca(aviso.titulo)) return false
  const st = (await db.ref(`instituicoes/${inst}/orgaos/${aviso.item_org || org}/itens/${aviso.item}/status`).get()).val()
  return FECHADO.includes(st)
}
module.exports = { cobraDemandaFechada, ehCobranca, FECHADO }
