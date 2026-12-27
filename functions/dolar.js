/* Dólar oficial do dia (PTAX, Banco Central), para o gasto do Timi no Time ADM bater com a conta da Meta (dono 27/12 0h17).
 * Roda só no motor da coleta, em São Paulo, e fica em coleta_status/dolar. Quem calcula o gasto (ia.js) só lê do banco. */
const URL_PTAX = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@i,dataFinalCotacao=@f)'

async function guardarDolar(db, agora = Date.now()) {
  const dia = (t) => { const [a, m, d] = new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Maceio' }).split('-'); return `'${m}-${d}-${a}'` }
  // 8 dias para trás: fim de semana e feriado não têm cotação, vale a última
  const r = await fetch(`${URL_PTAX}?@i=${dia(agora - 8 * 864e5)}&@f=${dia(agora)}&$top=1&$orderby=dataHoraCotacao%20desc&$format=json&$select=cotacaoVenda,dataHoraCotacao`, { signal: AbortSignal.timeout(15000) })
  const x = (await r.json())?.value?.[0], venda = Number(x?.cotacaoVenda)
  if (!(venda > 2 && venda < 20)) throw new Error('cotação do dólar não veio')
  await db.ref('coleta_status/dolar').set({ venda, cotado_em: String(x.dataHoraCotacao || ''), em: agora })
  return venda
}

module.exports = { guardarDolar }
