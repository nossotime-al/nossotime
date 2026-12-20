/*
 * Mapa da gestão, Saneamento (20/12): água e esgoto pela rede pública, pelo SINISA (Ministério das Cidades).
 * As planilhas anuais vêm em .rar (www.gov.br/cidades, resultados-sinisa/{ano}: PlanilhasAgua.rar ~21 MB e
 * PlanilhasEsgotamentoSanitrio.rar ~10 MB). O robô de arquivos baixa, abre o .rar (node-unrar-js, sem programa
 * externo), pega o zip "Base Municipal", lê a planilha de indicadores pelos códigos (IAG..., IES...) e apaga.
 * Prefeitura: a cidade. Governo: média simples das cidades que responderam e as cidades com menos rede.
 */
const AdmZip = require('adm-zip')
const { baixarLerApagar } = require('./robo-arquivos')
const { lerXlsx } = require('./inep')

const BASE = 'https://www.gov.br/cidades/pt-br/acesso-a-informacao/acoes-e-programas/saneamento/sinisa/resultados-sinisa'
const PARTES = {
  agua: {
    link: /planilhas?_?agua.*\.rar$/i, chave: 'IAG0001',
    indicadores: [
      ['agua_total', 'IAG0001', 'População com água da rede', '%'],
      ['agua_urbana', 'IAG0002', 'População urbana com água da rede', '%'],
      ['agua_rural', 'IAG0003', 'População rural com água da rede', '%'],
      ['perdas', 'IAG2013', 'Água perdida na distribuição', '%'],
      ['consumo_por_pessoa', 'IAG2006', 'Consumo de água por pessoa', 'litros por dia'],
      ['intermitencia', 'IAG3007', 'Casas atingidas por falta de água intermitente', '%'],
      ['reclamacoes', 'IAG3008', 'Reclamações de falta de água e vazamento por ligação', 'por ligação'],
      ['tarifa_agua', 'IFA1001', 'Tarifa média da água', 'R$ por m³'],
    ],
  },
  esgoto: {
    link: /esgot.*\.rar$/i, chave: 'IES0001',
    indicadores: [
      ['esgoto_total', 'IES0001', 'População com rede de esgoto', '%'],
      ['esgoto_urbana', 'IES0002', 'População urbana com rede de esgoto', '%'],
      ['esgoto_tratado_domicilios', 'IES0007', 'Casas com esgoto coletado e tratado', '%'],
      ['tratado_do_coletado', 'IES2004', 'Esgoto tratado do que é coletado', '%'],
      ['tratado_da_agua', 'IES2003', 'Esgoto tratado em relação à água consumida', '%'],
    ],
  },
}
const num = (v) => { if (v == null || v === '' || v === 'null') return null; const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null }

/** Links dos .rar de água e de esgoto na página do ano. */
function acharRars(html, pagina) {
  const links = [...String(html).matchAll(/href="([^"]+\.rar)"/gi)].map((x) => new URL(x[1], pagina + '/').href)
  return { agua: links.find((u) => PARTES.agua.link.test(u)) || null, esgoto: links.find((u) => PARTES.esgoto.link.test(u)) || null }
}

/** Linhas da planilha → { código IBGE: { nome, prestador, indicadores } } (colunas pelo código do SINISA). */
function lerPlanilha(linhas, parte) {
  const { chave, indicadores } = PARTES[parte]
  const i = linhas.findIndex((r) => (r || []).some((c) => String(c || '').trim() === chave))
  if (i < 0) throw new Error(`A planilha do SINISA mudou (sem o código ${chave})`)
  const cab = linhas[i].map((c) => String(c || '').trim())
  const col = { ibge: cab.findIndex((c) => /^cod_?IBGE$/i.test(c)), nome: cab.findIndex((c) => /^Munic[íi]pio$/i.test(c)), prestador: cab.indexOf('CAD0006') }
  if (col.ibge < 0) col.ibge = 0
  if (col.nome < 0) col.nome = 2
  const cods = Object.fromEntries(indicadores.map(([k, c]) => [k, cab.indexOf(c)]))
  const saida = {}
  for (const r of linhas.slice(i + 1)) {
    const cod = String(r?.[col.ibge] ?? '').trim()
    if (!/^\d{7}$/.test(cod)) continue
    const o = { codigo: cod, nome: String(r[col.nome] || '').trim() }
    if (col.prestador >= 0) o[`prestador_${parte}`] = String(r[col.prestador] || '').replace(/\s*\|\s*|\s{2,}/g, ' e ').trim()
    for (const [k] of indicadores) o[k] = cods[k] >= 0 ? num(r[cods[k]]) : null
    saida[cod] = o
  }
  return saida
}

/** Abre o .rar, acha o zip da base municipal e lê a planilha de indicadores das cidades do estado. */
async function lerRar(buf, parte, uf) {
  const { createExtractorFromData } = require('node-unrar-js')
  const ex = await createExtractorFromData({ data: Uint8Array.from(buf).buffer })
  const nome = [...ex.getFileList().fileHeaders].map((h) => h.name).find((n) => /base municipal/i.test(n) && /\.zip$/i.test(n))
  if (!nome) throw new Error('O .rar do SINISA não tem o zip da base municipal')
  const arq = [...ex.extract({ files: [nome] }).files][0]
  const z = new AdmZip(Buffer.from(arq.extraction))
  const e = z.getEntries().find((x) => /indicadores.*\.xlsx$/i.test(x.entryName))
  if (!e) throw new Error('O zip do SINISA não tem a planilha de indicadores')
  const linhas = lerXlsx(e.getData(), (r) => (r || []).some((c) => String(c || '').startsWith(uf)))
  return Object.values(lerPlanilha(linhas, parte)).filter((c) => c.codigo.startsWith(uf))
}

const media = (lista, k) => { const v = lista.map((c) => c[k]).filter((x) => x != null); return v.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 100) / 100 : null }

async function coletarAguaEsgoto(lugar, { buscar = fetch, hoje = new Date() } = {}) {
  const estado = lugar.tipo === 'estado'
  const uf = String(lugar.codigo).slice(0, 2)
  let achado = null
  for (const ano of [hoje.getFullYear() + 1, hoje.getFullYear(), hoje.getFullYear() - 1]) {
    const pagina = `${BASE}/${ano}`
    try {
      const r = await buscar(pagina, { signal: AbortSignal.timeout(60000) })
      if (!r.ok) continue
      const l = acharRars(await r.text(), pagina)
      if (l.agua || l.esgoto) { achado = { ...l, ano }; break }
    } catch { /* tenta o ano anterior */ }
  }
  if (!achado) throw new Error('Não achei as planilhas de água e esgoto do SINISA no site do Ministério das Cidades')
  const porCidade = {}
  const partes = []
  for (const parte of ['agua', 'esgoto']) {
    if (!achado[parte]) continue
    const lista = await baixarLerApagar({ fonte: `sinisa_${parte}`, url: achado[parte], buscar, tentativas: 4, ler: (buf) => lerRar(buf, parte, uf), resumo: (x) => `${x.length} cidades do estado` })
    for (const c of lista) porCidade[c.codigo] = { ...(porCidade[c.codigo] || {}), ...c }
    partes.push(parte)
  }
  const indicadores = partes.flatMap((p) => PARTES[p].indicadores.map(([k, , nome, un]) => ({ id: k, nome, unidade: un, parte: p })))
  const base = {
    fonte: 'Ministério das Cidades · SINISA, água e esgoto', ano: achado.ano - 1, indicadores, local: estado ? 'estado' : 'cidade',
    periodo_rotulo: `ano de ${achado.ano - 1} (SINISA ${achado.ano}) · ${lugar.nome}`,
    aviso: 'Números que as empresas de água e esgoto e a prefeitura informam ao Ministério das Cidades uma vez por ano. "Rede de esgoto" conta só quem está ligado à rede coletora; fossa não entra. Cidade que não respondeu fica sem número.',
  }
  const cidades = Object.values(porCidade)
  if (!estado) {
    const c = porCidade[String(lugar.codigo)]
    if (!c) throw new Error('A cidade não está nas planilhas do SINISA')
    return { ...base, valor: c.esgoto_total ?? null, unidade: '% da população com rede de esgoto', ...c }
  }
  const resumo = Object.fromEntries(indicadores.map((i) => [i.id, media(cidades, i.id)]))
  const menos = (k) => cidades.filter((c) => c[k] != null).sort((a, b) => a[k] - b[k]).slice(0, 15).map((c) => ({ codigo: c.codigo, nome: c.nome, valor: c[k] }))
  return {
    ...base, valor: resumo.esgoto_total, unidade: '% da população com rede de esgoto (média simples das cidades)', ...resumo,
    cidades_agua: cidades.filter((c) => c.agua_total != null).length, cidades_esgoto: cidades.filter((c) => c.esgoto_total != null).length,
    menos_esgoto: menos('esgoto_total'), menos_agua: menos('agua_total'),
  }
}

module.exports = { coletarAguaEsgoto, lerPlanilha, acharRars, PARTES }
