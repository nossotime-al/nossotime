/*
 * Mapa da gestão, Habitação (20/12): Minha Casa, Minha Vida pelas bases abertas do Ministério das Cidades (página
 * "Bases de dados do Programa Minha Casa, Minha Vida" em www.gov.br/cidades, atualizada no mínimo a cada 3 meses):
 *   - view_dados_abertos_ogu_{AAAAMMDD}.zip: empreendimentos subsidiados (FAR, Entidades, Rural...), um por linha, com
 *     situação, unidades contratadas, entregues, vigentes e distratadas, valor contratado e desembolsado;
 *   - view_dados_abertos_fgts_sintetico_{AAAAMMDD}.zip: unidades financiadas com FGTS por cidade e ano.
 * O nome do arquivo muda a cada publicação: é achado na página. Robô de arquivos: baixa, lê e apaga (regra do dono).
 * CSV em latin-1, separador ";", números com ponto de milhar e vírgula decimal, código IBGE com 6 dígitos ("270.430").
 * Prefeitura: a cidade. Governo: o estado e as cidades com mais unidades.
 */
const { baixarLerApagar } = require('./robo-arquivos')

const PAGINA = 'https://www.gov.br/cidades/pt-br/acesso-a-informacao/acoes-e-programas/habitacao/programa-minha-casa-minha-vida/bases-de-dados-do-programa-minha-casa-minha-vida'
const UF_SIGLA = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA',
  31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' }
const num = (s) => { const t = String(s ?? '').replace(/"/g, '').trim(); const v = Number(t.replace(/\./g, '').replace(',', '.')); return Number.isFinite(v) ? v : 0 }
const r2 = (v) => Math.round(v * 100) / 100
const ibge6 = (s) => String(s ?? '').replace(/\D/g, '').slice(0, 6)

/** CSV ";" com aspas opcionais → objetos pelo cabeçalho. */
function lerCsv(texto) {
  const linhas = texto.split(/\r?\n/).filter((l) => l.trim())
  const partir = (l) => {
    const out = []; let cur = '', q = false
    for (const ch of l) {
      if (ch === '"') q = !q
      else if (ch === ';' && !q) { out.push(cur); cur = '' } else cur += ch
    }
    out.push(cur)
    return out.map((x) => x.trim())
  }
  const cab = partir(linhas.shift() || '')
  return linhas.map((l) => { const c = partir(l); const o = {}; cab.forEach((k, i) => { o[k] = c[i] }); return o })
}

/** Primeiro CSV de um zip, em latin-1. */
function csvDoZip(buf) {
  const yauzl = require('yauzl')
  return new Promise((ok, erro) => yauzl.fromBuffer(buf, { lazyEntries: true }, (e, z) => {
    if (e) return erro(e)
    z.on('entry', (en) => {
      if (!/\.csv$/i.test(en.fileName)) return z.readEntry()
      z.openReadStream(en, async (e2, s) => {
        if (e2) return erro(e2)
        const partes = []
        for await (const p of s) partes.push(p)
        z.close()
        ok(Buffer.concat(partes).toString('latin1'))
      })
    })
    z.on('end', () => erro(new Error('O arquivo do Minha Casa, Minha Vida veio sem planilha')))
    z.readEntry()
  }))
}

/** Endereços dos arquivos mais novos na página do Ministério. */
async function acharArquivos(buscar) {
  let html = ''
  for (let i = 0; i < 3 && !html; i++) {
    const r = await buscar(PAGINA, { signal: AbortSignal.timeout(60000) }).catch(() => null)
    if (r && r.ok) html = await r.text()
  }
  if (!html) throw new Error('A página de bases do Minha Casa, Minha Vida não abriu')
  const achar = (re) => [...html.matchAll(re)].map((m) => m[0]).sort((a, b) => (a.match(/(\d{8})\.zip/) || [])[1]?.localeCompare((b.match(/(\d{8})\.zip/) || [])[1])).pop()
  const ogu = achar(/https?:\/\/[^"'\s]+view_dados_abertos_ogu_\d{8}\.zip/g)
  const fgts = achar(/https?:\/\/[^"'\s]+view_dados_abertos_fgts_sintetico_\d{8}\.zip/g)
  if (!ogu) throw new Error('A página do Minha Casa, Minha Vida não trouxe o arquivo dos empreendimentos')
  return { ogu, fgts }
}

/** Empreendimentos (linhas do OGU) do lugar → resumo. */
function lerEmpreendimentos(rows, lugar, hoje = new Date()) {
  const estado = lugar.tipo === 'estado'
  const uf = UF_SIGLA[String(lugar.codigo).slice(0, 2)]
  const meus = rows.filter((r) => (estado ? r.txt_sigla_uf === uf : ibge6(r.cod_ibge) === String(lugar.codigo).slice(0, 6)))
  const t = { empreendimentos: 0, contratadas: 0, entregues: 0, em_obra: 0, distratadas: 0, valor_contratado: 0, desembolsado: 0, desde_2023: 0, desde_2023_uh: 0 }
  const modalidades = {}, cidades = {}, andamento = []
  for (const r of meus) {
    const uh = num(r.qtd_uh), ent = num(r.qtd_uh_entregues), vig = num(r.qtd_uh_vigentes), dis = num(r.qtd_uh_distratadas)
    const sit = String(r.txt_situacao_empreendimento || '')
    t.empreendimentos++; t.contratadas += uh; t.entregues += ent; t.distratadas += dis; t.valor_contratado += num(r.val_contratado_total); t.desembolsado += num(r.val_desembolsado)
    const ano = Number(String(r.dt_assinatura || '').slice(-4)) || null
    if (ano >= 2023) { t.desde_2023++; t.desde_2023_uh += uh }
    const mod = String(r.txt_modalidade || 'Outra').trim().toLowerCase().replace(/(^|\s)(\p{L})/gu, (x, a, b) => a + b.toUpperCase()).replace(/\bFar\b/, 'FAR').replace(/\bFnhis\b/, 'FNHIS').replace('Publica', 'Pública')
    const m = (modalidades[mod] ||= { nome: mod, uh: 0, entregues: 0 }); m.uh += uh; m.entregues += ent
    if (/n[aã]o conclu/i.test(sit)) {
      t.em_obra += Math.max(0, vig || uh - ent)
      andamento.push({ nome: r.txt_nome_empreendimento, cidade: r.txt_nome_municipio, modalidade: mod, ano, uh, entregues: ent, valor: r2(num(r.val_contratado_total)), desembolsado: r2(num(r.val_desembolsado)),
        termino: r.dt_termino_obra || null, anos: ano ? hoje.getFullYear() - ano : null })
    }
    if (estado) { const c = (cidades[r.txt_nome_municipio] ||= { nome: r.txt_nome_municipio, uh: 0, entregues: 0, em_obra: 0 }); c.uh += uh; c.entregues += ent; if (/n[aã]o conclu/i.test(sit)) c.em_obra += Math.max(0, vig || uh - ent) }
  }
  andamento.sort((a, b) => (a.ano || 9999) - (b.ano || 9999))
  return {
    ...Object.fromEntries(Object.entries(t).map(([k, v]) => [k, r2(v)])),
    nao_concluidos: andamento.length, atrasados_4_anos: andamento.filter((a) => a.anos != null && a.anos >= 4).length,
    andamento: andamento.slice(0, 40), modalidades: Object.values(modalidades).sort((a, b) => b.uh - a.uh),
    cidades: estado ? Object.values(cidades).sort((a, b) => b.uh - a.uh).slice(0, 15) : undefined,
  }
}
/** Financiados com FGTS do lugar → por ano (últimos 6). */
function lerFgts(rows, lugar) {
  const estado = lugar.tipo === 'estado'
  const uf = UF_SIGLA[String(lugar.codigo).slice(0, 2)]
  const anos = {}
  for (const r of rows) {
    if (estado ? r.txt_uf !== uf : ibge6(r.cod_ibge) !== String(lugar.codigo).slice(0, 6)) continue
    const a = Number(String(r.num_ano_financiamento).replace(/\D/g, ''))
    if (!a) continue
    const o = (anos[a] ||= { ano: a, uh: 0, valor: 0, subsidio: 0 })
    o.uh += num(r.qtd_uh_financiadas); o.valor += num(r.vlr_financiamento); o.subsidio += num(r.vlr_subsidio)
  }
  return Object.values(anos).sort((a, b) => a.ano - b.ano).slice(-6).map((o) => ({ ano: o.ano, uh: o.uh, valor: r2(o.valor), subsidio: r2(o.subsidio) }))
}

async function coletarMcmv(lugar, { buscar = fetch, hoje = new Date() } = {}) {
  const { ogu, fgts } = await acharArquivos(buscar)
  const data = (u) => { const m = String(u || '').match(/(\d{4})(\d{2})(\d{2})\.zip/); return m ? `${m[3]}/${m[2]}/${m[1]}` : null }
  const emp = await baixarLerApagar({ fonte: 'mcmv_empreendimentos', url: ogu, buscar, ler: async (buf) => lerEmpreendimentos(lerCsv(await csvDoZip(buf)), lugar, hoje),
    resumo: (x) => `${x.empreendimentos} empreendimentos, ${x.contratadas} unidades` })
  let financiadas = []
  if (fgts) {
    try { financiadas = await baixarLerApagar({ fonte: 'mcmv_fgts', url: fgts, buscar, ler: async (buf) => lerFgts(lerCsv(await csvDoZip(buf)), lugar), resumo: (x) => `${x.length} anos` }) } catch { financiadas = [] }
  }
  if (!emp.empreendimentos && !financiadas.length) throw new Error('O Minha Casa, Minha Vida não tem registro para este lugar')
  return {
    unidade: 'moradias do Minha Casa, Minha Vida subsidiado contratadas', fonte: 'Ministério das Cidades · bases abertas do Minha Casa, Minha Vida', link: PAGINA,
    local: lugar.tipo === 'estado' ? 'estado' : 'cidade', base_de: data(ogu), ...emp, valor: emp.contratadas, financiadas_fgts: financiadas,
    periodo_rotulo: `todos os contratos desde 2009, posição de ${data(ogu) || 'última publicação'} · ${lugar.nome}`,
    aviso: 'Subsidiado é a moradia paga quase toda pelo governo (faixa de renda mais baixa: FAR, Entidades, Rural). Financiado pelo FGTS é a casa comprada com financiamento e desconto. "Não concluído" é empreendimento com obra ou entrega por terminar; o arquivo não diz se a obra está parada. O Ministério atualiza a base pelo menos a cada 3 meses.',
  }
}

module.exports = { coletarMcmv, lerEmpreendimentos, lerFgts, lerCsv }
