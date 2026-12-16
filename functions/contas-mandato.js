/*
 * Item 6 da varredura de dados públicos (dono aprovou em 16/12): contas de fim de mandato.
 * Mesma API do Siconfi (Tesouro Nacional, sem chave) que o quadro "Contas (Siconfi)" já usa, com os anexos do
 * Relatório de Gestão Fiscal que faltavam, mais a nota de capacidade de pagamento (CAPAG) do Tesouro:
 *   - RGF Anexo 02 (dívida consolidada), do último quadrimestre (ou semestre): dívida consolidada (DC), dívida líquida
 *     (DCL), receita corrente líquida (RCL), % da DCL sobre a RCL e os limites (Senado: 120% município, 200% estado).
 *     Colunas "SALDO DO EXERCÍCIO ANTERIOR" e "Até o Nº Quadrimestre"; contas pelo código (DividaConsolidada...).
 *   - RGF Anexo 05 (caixa e restos a pagar), só no último período do ano: caixa bruto, obrigações (restos a pagar
 *     processados, não processados de anos anteriores, demais), caixa líquido antes e depois dos restos a pagar do ano.
 *     É o anexo que mostra se o mandato termina com dinheiro para pagar o que deixou (LRF art. 42). Linha "Total".
 *   - CAPAG (Tesouro Transparente, CKAN, conjuntos capag-municipios e capag-estados): nota A, B, C ou D e os 3
 *     indicadores (endividamento, poupança corrente, liquidez). Nota A ou B = pode ter empréstimo com garantia da União.
 * Travas: Siconfi sem nenhum dos anexos, CAPAG sem cabeçalho ou cliente fora da planilha = erro claro; parte que
 * falhar fica com o erro dela e o resto aparece (o último dado bom fica).
 */
const SICONFI = 'https://apidatalake.tesouro.gov.br/ords/siconfi/tt'
const CKAN = 'https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id='
const LINK = 'https://siconfi.tesouro.gov.br/siconfi/pages/public/consulta_finbra_rgf/finbra_rgf_list.jsf'

let buscar = (url, op) => fetch(url, op)
let baixar = (url) => require('./rede').baixar(url, { timeout: 120000 })
let hoje = () => new Date()
/** Só para os testes. */
function _paraTeste({ fetch: f, baixar: b, agora } = {}) { if (f) buscar = f; if (b) baixar = b; if (agora) hoje = () => new Date(agora) }

const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100)

async function siconfi(caminho) {
  const out = []
  for (let offset = 0; offset < 50000; offset += 5000) {
    const r = await buscar(`${SICONFI}/${caminho}&offset=${offset}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
    if (!r.ok) throw new Error(`Siconfi respondeu ${r.status}`)
    const j = await r.json()
    out.push(...((j && j.items) || []))
    if (!j || !j.hasMore) break
  }
  return out
}
const rgf = (ano, periodicidade, periodo, anexo, esfera, ente) =>
  siconfi(`rgf?an_exercicio=${ano}&in_periodicidade=${periodicidade}&nr_periodo=${periodo}&co_tipo_demonstrativo=RGF&no_anexo=${encodeURIComponent(anexo)}&co_esfera=${esfera}&co_poder=E&id_ente=${ente}`)

/** Último RGF publicado de um anexo: quadrimestral (Q3, Q2, Q1) e, se não houver, semestral (S2, S1); ano atual e anterior. */
async function ultimoAnexo(anexo, esfera, ente, { soFimDoAno = false } = {}) {
  const ano = hoje().getFullYear()
  for (const a of [ano, ano - 1]) {
    for (const [per, nrs] of [['Q', soFimDoAno ? [3] : [3, 2, 1]], ['S', soFimDoAno ? [2] : [2, 1]]]) for (const p of nrs) {
      const itens = await rgf(a, per, p, anexo, esfera, ente)
      if (itens.length) return { ano: a, periodicidade: per, periodo: p, itens }
    }
  }
  return null
}
const rotuloPeriodo = (r) => `${r.periodo}º ${r.periodicidade === 'S' ? 'semestre' : 'quadrimestre'} de ${r.ano}`

/* ------------------------------------------------------------------ Anexo 02: dívida */
function lerDivida(r) {
  const itens = r.itens
  const atual = (i) => /^ate o/.test(sem(i.coluna))
  const anterior = (i) => /saldo do exercicio anterior/.test(sem(i.coluna))
  // a coluna do período mais novo ("Até o 3º Quadrimestre") é a de número maior
  const colAtual = [...new Set(itens.filter(atual).map((i) => i.coluna))].sort().pop()
  const valor = (cod, re, qual) => {
    const x = itens.find((i) => (i.cod_conta === cod || re.test(sem(i.conta))) && (qual === 'antes' ? anterior(i) : i.coluna === colAtual))
    return x ? Number(x.valor) : null
  }
  const pct = (cod, re, qual) => { const v = valor(cod, re, qual); return v == null ? null : r2(v <= 5 ? v * 100 : v) }
  return {
    periodo_rotulo: rotuloPeriodo(r),
    divida_consolidada: valor('DividaConsolidada', /^divida consolidada - dc/),
    divida_liquida: valor('DividaConsolidadaLiquida', /^divida consolidada liquida/),
    divida_liquida_antes: valor('DividaConsolidadaLiquida', /^divida consolidada liquida/, 'antes'),
    rcl: valor('RGF2ReceitaCorrenteLiquida', /^receita corrente liquida/),
    pct_dcl_rcl: pct('PercentualDaDCLSobreARCL', /^% da dcl sobre a rcl/),
    pct_dcl_rcl_antes: pct('PercentualDaDCLSobreARCL', /^% da dcl sobre a rcl/, 'antes'),
    limite_senado: pct('LimiteDefinidoPorResolucaoDoSenadoFederal', /^limite definido por resolucao do senado/),
    limite_alerta: pct('LimiteDeAlerta', /^limite de alerta/),
    precatorios_vencidos: valor('PrecatoriosPosterioresA05052000VencidosENaoPagos', /^precatorios posteriores .* vencidos e nao pagos/),
  }
}

/* ------------------------------------------------------------------ Anexo 05: caixa e restos a pagar */
function tipoColuna(c) {
  const t = sem(c)
  if (/caixa bruta/.test(t)) return 'bruta'
  if (/disponibilidade de caixa liquida/.test(t) && /antes da inscricao/.test(t)) return 'liquida_antes'
  if (/disponibilidade de caixa liquida/.test(t) && /apos a inscricao/.test(t)) return 'liquida_depois'
  if (/empenhados e nao liquidados do exercicio/.test(t) || /^restos a pagar empenhados e nao liquidados do exercicio/.test(t)) return 'rpnp_ano'
  if (/empenhados e nao liquidados de exercicios anteriores/.test(t)) return 'rpnp_anteriores'
  if (/de exercicios anteriores/.test(t)) return 'rpp_anteriores'
  if (/do exercicio/.test(t)) return 'rpp_ano'
  if (/demais obrigacoes/.test(t)) return 'demais'
  return null
}
function lerCaixa(r) {
  const porLinha = new Map()
  for (const i of r.itens) {
    const k = tipoColuna(i.coluna)
    if (!k) continue
    const linha = String(i.conta || '').trim()
    const o = porLinha.get(linha) || {}
    o[k] = (o[k] || 0) + Number(i.valor || 0)
    porLinha.set(linha, o)
  }
  // a linha do total: "Total dos Recursos" / "TOTAL (III) = (I + II)"; sem ela, a de maior caixa bruto
  const linhas = [...porLinha.entries()]
  const total = linhas.find(([n]) => /^total( dos recursos)?$|^total \(iii\)|^total geral/.test(sem(n)))
    || linhas.filter(([n]) => /total/.test(sem(n)) && !/vinculad/.test(sem(n))).sort((a, b) => (b[1].bruta || 0) - (a[1].bruta || 0))[0]
  if (!total) return null
  const t = total[1]
  const obrigacoes = (t.rpp_anteriores || 0) + (t.rpp_ano || 0) + (t.rpnp_anteriores || 0) + (t.demais || 0)
  const liquidaAntes = t.liquida_antes != null ? t.liquida_antes : (t.bruta || 0) - obrigacoes
  const liquidaDepois = t.liquida_depois != null ? t.liquida_depois : liquidaAntes - (t.rpnp_ano || 0)
  // fontes (vinculadas) que fecham o ano sem dinheiro para o que deixaram
  const faltam = linhas.filter(([n, v]) => n !== total[0] && !/total/.test(sem(n)) && (v.liquida_depois ?? v.liquida_antes ?? 0) < -0.5)
    .map(([n, v]) => ({ fonte: n, falta: r2(-(v.liquida_depois ?? v.liquida_antes)) })).sort((a, b) => b.falta - a.falta).slice(0, 10)
  return {
    periodo_rotulo: rotuloPeriodo(r), caixa_bruto: r2(t.bruta || 0), obrigacoes: r2(obrigacoes),
    restos_processados: r2((t.rpp_anteriores || 0) + (t.rpp_ano || 0)), restos_nao_processados_anteriores: r2(t.rpnp_anteriores || 0),
    restos_nao_processados_ano: r2(t.rpnp_ano || 0), caixa_liquido_antes: r2(liquidaAntes), caixa_liquido_depois: r2(liquidaDepois),
    fontes_sem_caixa: faltam,
  }
}

/* ------------------------------------------------------------------ CAPAG */
async function capag(lugar) {
  const conjunto = lugar.tipo === 'estado' ? 'capag-estados' : 'capag-municipios'
  const r = await buscar(`${CKAN}${conjunto}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw new Error(`Tesouro Transparente respondeu ${r.status}`)
  const j = await r.json()
  const recursos = ((j && j.result && j.result.resources) || []).filter((x) => /\.(xlsx|csv)(\?|$)/i.test(x.url || '') || /xlsx|csv/i.test(x.format || ''))
  if (!recursos.length) throw new Error('A CAPAG não tem planilha no Tesouro Transparente')
  // a data da edição está no nome ("... - 01/09/2026") ou o ano ("2025"); senão, a ordem de modificação
  const chave = (x) => { const m = String(x.name || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}${m[2]}${m[1]}` : (String(x.name || '').match(/\b(20\d{2})\b/) || [])[1] || String(x.last_modified || x.created || '') }
  const rec = recursos.sort((a, b) => chave(b).localeCompare(chave(a)))[0]
  const buf = await baixar(rec.url)
  if (!buf) throw new Error('Não consegui baixar a planilha da CAPAG')
  let linhas
  if (/\.csv(\?|$)/i.test(rec.url) || /csv/i.test(rec.format || '')) {
    const t = buf.toString('utf8').includes('�') ? buf.toString('latin1') : buf.toString('utf8')
    linhas = t.split(/\r?\n/).map((l) => l.split(';').map((c) => c.replace(/^"|"$/g, '').trim()))
  } else linhas = require('./educacao-aprendizagem').lerAba(buf)
  const i = linhas.findIndex((l) => l && l.some((c) => /capag/i.test(String(c || ''))) && l.some((c) => /ibge|^cod|^uf$|^sg_uf$/i.test(sem(c))))
  if (i < 0) throw new Error('A planilha da CAPAG mudou de formato (sem o cabeçalho com CAPAG)')
  const cab = linhas[i].map((c) => sem(c))
  const ci = (re) => cab.findIndex((c) => re.test(c))
  const iCod = ci(/ibge|^cod/), iUf = ci(/^uf$|^sg_uf$|^estado$/), iNota = cab.findIndex((c) => /^capag/.test(c) && !/ano/.test(c))
  const iInd = [1, 2, 3].map((n) => ci(new RegExp(`^indicador.?${n}$|^indicador_${n}`))), iNt = [1, 2, 3].map((n) => ci(new RegExp(`^nota.?${n}$|^nota_${n}`)))
  const iAno = ci(/^ano/)
  const minha = linhas.slice(i + 1).find((l) => l && (lugar.tipo === 'estado'
    ? (iUf >= 0 && sem(l[iUf]) === sem(lugar.uf)) || (iCod >= 0 && String(l[iCod] || '').replace(/\D/g, '') === String(lugar.codigo))
    : iCod >= 0 && String(l[iCod] || '').replace(/\D/g, '').slice(0, 6) === String(lugar.codigo).slice(0, 6)))
  if (!minha) throw new Error(`${lugar.nome} não está na planilha da CAPAG`)
  const num = (v) => { const t = String(v ?? '').replace(/%/g, '').replace(/,/g, '.').trim(); const n = Number(t); return t && Number.isFinite(n) ? n : null }
  const NOMES = ['Endividamento (dívida ÷ receita)', 'Poupança corrente (despesa ÷ receita correntes)', 'Liquidez (obrigações ÷ caixa)']
  const nota = String(minha[iNota] || '').trim().toUpperCase().replace(/^N\.?D\.?$/, 'n.d.')
  return {
    nota: nota || 'n.d.', edicao: String(rec.name || '').trim(), ano_base: iAno >= 0 ? num(minha[iAno]) : null,
    indicadores: [0, 1, 2].map((k) => ({ nome: NOMES[k], valor: iInd[k] >= 0 ? num(minha[iInd[k]]) : null, nota: iNt[k] >= 0 ? String(minha[iNt[k]] || '').trim().toUpperCase() || null : null })),
    pode_garantia: /^A|^B/.test(nota),
  }
}

/**
 * lugar = { tipo: 'municipio' | 'estado', codigo, nome, uf }.
 */
async function coletarContasMandato(lugar) {
  const esfera = lugar.tipo === 'estado' ? 'E' : 'M'
  const [div, cx, cp] = await Promise.all([
    ultimoAnexo('RGF-Anexo 02', esfera, lugar.codigo).then((r) => (r ? lerDivida(r) : { erro: 'O Siconfi não tem o Anexo 2 do RGF (dívida) deste ano nem do anterior' })).catch((x) => ({ erro: x.message })),
    ultimoAnexo('RGF-Anexo 05', esfera, lugar.codigo, { soFimDoAno: true }).then((r) => (r ? lerCaixa(r) || { erro: 'O Anexo 5 do RGF veio sem a linha do total' } : { erro: 'O Siconfi não tem o Anexo 5 do RGF (caixa e restos a pagar)' })).catch((x) => ({ erro: x.message })),
    capag(lugar).catch((x) => ({ erro: x.message })),
  ])
  const ok = (x) => x && !x.erro
  if (!ok(div) && !ok(cx) && !ok(cp)) throw new Error(`Contas de fim de mandato: ${[div.erro, cx.erro, cp.erro].join('; ')}`)
  const partes = [ok(div) ? `dívida: ${div.periodo_rotulo}` : null, ok(cx) ? `caixa e restos a pagar: ${cx.periodo_rotulo}` : null, ok(cp) && cp.ano_base ? `CAPAG: ano-base ${cp.ano_base}` : null].filter(Boolean)
  return {
    valor: ok(div) ? div.pct_dcl_rcl : null, unidade: '% da dívida líquida sobre a receita',
    divida: div, caixa: cx, capag: cp, periodo_rotulo: partes.join('; '),
    fonte: 'Tesouro Nacional (Siconfi, RGF Anexos 2 e 5, e CAPAG)', link: LINK,
    aviso: 'Números informados pelo próprio cliente ao Tesouro (Relatório de Gestão Fiscal). Caixa e restos a pagar só saem no último relatório do ano. Fim de mandato: a Lei de Responsabilidade Fiscal (art. 42) proíbe, nos últimos 8 meses, assumir despesa que não possa ser paga no mandato ou sem caixa para o que fica para o ano seguinte.',
  }
}

module.exports = { coletarContasMandato, lerDivida, lerCaixa, tipoColuna, capag, LINK, _paraTeste }
