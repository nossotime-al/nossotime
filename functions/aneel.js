/*
 * Mapa da gestão, Obras e cidade (21/12): falta de luz, pelos indicadores de continuidade da ANEEL (dados abertos).
 * DEC = horas sem luz por consumidor; FEC = quantas vezes a luz caiu por consumidor. A ANEEL publica um zip (~124 MB,
 * CSV de ~900 MB) com o valor de cada MÊS para cada conjunto de unidades consumidoras (bairros/regiões) de cada
 * distribuidora. O robô lê em fluxo, guarda só a distribuidora do estado do cliente e as médias das principais
 * distribuidoras do país (para comparar). Valor da distribuidora no mês = média dos conjuntos pesada pelo número de
 * consumidores; no ano = soma dos 12 meses (conferido: Equatorial AL 2025 DEC 13,85 h, FEC 5,43).
 * A ANEEL não mede por cidade: a prefeitura vê a distribuidora do estado e os conjuntos (bairros/regiões) dela.
 */
const readline = require('readline')
const CKAN = 'https://dadosabertos.aneel.gov.br/api/3/action/package_show?id=indicadores-coletivos-de-continuidade-dec-e-fec'
const RESERVA = 'https://dadosabertos.aneel.gov.br/dataset/d5f0712e-62f6-4736-8dff-9991f10758a7/resource/4493985c-baea-429c-9df5-3030422c71d7/download/indicadores-continuidade-coletivos-2020-2029.zip'
const LEITURA = 1

/** Principal distribuidora de cada estado (sigla usada pela ANEEL). */
const DISTRIBUIDORAS = {
  AC: 'EAC', AL: 'EQUATORIAL AL', AM: 'Âmbar Amazonas', AP: 'CEA', BA: 'COELBA', CE: 'ENEL CE', DF: 'Neoenergia Brasília',
  ES: 'EDP ES', GO: 'EQUATORIAL GO', MA: 'EQUATORIAL MA', MG: 'CEMIG-D', MS: 'EMS', MT: 'EMT', PA: 'EQUATORIAL PA',
  PB: 'EPB', PE: 'Neoenergia PE', PI: 'EQUATORIAL PI', PR: 'COPEL-DIS', RJ: 'LIGHT SESA', RN: 'COSERN', RO: 'ERO',
  RR: 'Âmbar Roraima', RS: 'CEEE-D', SC: 'CELESC', SE: 'ESE', SP: 'ELETROPAULO', TO: 'ETO',
}
const UF_DA = Object.fromEntries(Object.entries(DISTRIBUIDORAS).map(([uf, d]) => [d, uf]))
const num = (t) => { const n = Number(String(t || '').replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : null }
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100)
const titulo = (t) => String(t || '').toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (m) => m.toLowerCase()).replace(/\b(Ii|Iii|Iv|Vi|Vii)\b/g, (m) => m.toUpperCase())

/** Link do zip pelo catálogo da ANEEL; se o catálogo falhar, o link conhecido. */
async function arquivo() {
  const r = await fetch(CKAN, { signal: AbortSignal.timeout(60000) }).catch(() => null)
  const j = r && r.ok ? await r.json().catch(() => null) : null
  // o da década mais nova: "indicadores-continuidade-coletivos-2020-2029.zip" (fora compensação e limite)
  const dec = (x) => Number((String(x.url || '').match(/coletivos-(\d{4})-\d{4}\.zip(\?|$)/i) || [])[1]) || 0
  const rs = ((j && j.result && j.result.resources) || []).filter((x) => dec(x) && !/compensa/i.test(x.url))
  rs.sort((a, b) => dec(b) - dec(a))
  return rs[0] ? { url: rs[0].url, alterado: rs[0].last_modified || rs[0].metadata_modified || '' } : { url: RESERVA, alterado: '' }
}

/**
 * Lê as linhas do CSV. Devolve { conj: Map(chave conjunto -> {nome, meses: Map(per -> {DEC,FEC,NumCon})}) da
 * distribuidora alvo, dist: Map(distribuidora principal -> Map(per -> [decN, fecN, N])), ultimo }.
 */
async function ler(linhas, alvo, anoMin) {
  let ix = null
  const conj = new Map()
  const porDist = new Map() // dist -> Map(conjunto|per -> {DEC,FEC,NumCon})
  for await (const bruta of linhas) {
    if (!bruta) continue
    const c = bruta.replace(/^\uFEFF/, '').split(';').map((x) => x.replace(/^"|"$/g, ''))
    if (!ix) {
      const p = (n) => c.indexOf(n)
      ix = { id: p('IdeConjUndConsumidoras'), nome: p('DscConjUndConsumidoras'), ag: p('SigAgente'), ind: p('SigIndicador'), ano: p('AnoIndice'), mes: p('NumPeriodoIndice'), val: p('VlrIndiceEnviado') }
      if (Object.values(ix).some((i) => i < 0)) throw new Error(`colunas da ANEEL não reconhecidas: ${bruta.slice(0, 160)}`)
      continue
    }
    const ind = c[ix.ind]
    if (ind !== 'DEC' && ind !== 'FEC' && ind !== 'NumCon') continue
    const ano = Number(c[ix.ano]), mes = Number(c[ix.mes])
    if (!(ano >= anoMin) || !(mes >= 1 && mes <= 12)) continue
    const ag = String(c[ix.ag] || '').trim()
    if (!UF_DA[ag]) continue
    const v = num(c[ix.val])
    if (v == null) continue
    const per = ano * 100 + mes
    if (!porDist.has(ag)) porDist.set(ag, new Map())
    const k = `${c[ix.id]}|${per}`
    const m = porDist.get(ag)
    if (!m.has(k)) m.set(k, {})
    m.get(k)[ind] = v
    if (ag === alvo) {
      if (!conj.has(c[ix.id])) conj.set(c[ix.id], { nome: c[ix.nome], meses: new Map() })
      conj.get(c[ix.id]).meses.set(per, m.get(k))
    }
  }
  if (!ix) throw new Error('o arquivo da ANEEL veio vazio')
  // soma pesada por distribuidora e mês
  const dist = new Map()
  for (const [ag, m] of porDist) {
    const s = new Map()
    for (const [k, x] of m) {
      if (x.NumCon == null || x.DEC == null || x.FEC == null || !x.NumCon) continue
      const per = Number(k.split('|')[1])
      const t = s.get(per) || [0, 0, 0]
      t[0] += x.DEC * x.NumCon; t[1] += x.FEC * x.NumCon; t[2] += x.NumCon
      s.set(per, t)
    }
    dist.set(ag, s)
  }
  return { conj, dist }
}

const meses12 = (fim) => { const out = []; let a = Math.floor(fim / 100), m = fim % 100; for (let i = 0; i < 12; i++) { out.push(a * 100 + m); m--; if (!m) { m = 12; a-- } } return out }
/** DEC e FEC somados em 12 meses (null se faltar mês). */
function soma12(s, pers) {
  let d = 0, f = 0
  for (const p of pers) { const t = s.get(p); if (!t || !t[2]) return null; d += t[0] / t[2]; f += t[1] / t[2] }
  return { dec: r2(d), fec: r2(f) }
}

/** Resume a leitura para a distribuidora alvo. */
function resumir({ conj, dist }, alvo) {
  const s = dist.get(alvo)
  if (!s || !s.size) throw new Error(`a ANEEL não trouxe dados da ${alvo}`)
  const ultimo = Math.max(...s.keys())
  const ult12 = meses12(ultimo)
  const anoFech = ultimo % 100 === 12 ? Math.floor(ultimo / 100) : Math.floor(ultimo / 100) - 1
  const doAno = (ano) => meses12(ano * 100 + 12)
  const ranking = (pers) => [...dist.entries()].map(([ag, x]) => ({ distribuidora: ag, uf: UF_DA[ag], ...soma12(x, pers) })).filter((x) => x.dec != null).sort((a, b) => a.dec - b.dec)
  const rk = ranking(doAno(anoFech))
  const pos = rk.findIndex((x) => x.distribuidora === alvo)
  const serie = []
  for (let a = anoFech; a >= anoFech - 5; a--) { const v = soma12(s, doAno(a)); if (v) serie.unshift({ ano: a, ...v }) }
  // conjuntos (bairros/regiões) nos últimos 12 meses
  const lista = []
  for (const [id, x] of conj) {
    let d = 0, f = 0, n = 0, ok = true
    for (const p of ult12) { const v = x.meses.get(p); if (!v || v.DEC == null || v.FEC == null) { ok = false; break } d += v.DEC; f += v.FEC; n = v.NumCon != null ? v.NumCon : n }
    if (ok) lista.push({ id, nome: titulo(x.nome), dec: r2(d), fec: r2(f), consumidores: n })
  }
  lista.sort((a, b) => b.dec - a.dec)
  const mesAtual = s.get(ultimo)
  return {
    distribuidora: alvo,
    ultimo: { ano: Math.floor(ultimo / 100), mes: ultimo % 100 },
    consumidores: mesAtual ? Math.round(mesAtual[2]) : null,
    doze_meses: soma12(s, ult12),
    doze_antes: soma12(s, ult12.map((p) => p - 100)),
    ano: anoFech,
    no_ano: soma12(s, doAno(anoFech)),
    posicao: pos >= 0 ? pos + 1 : null,
    de: rk.length,
    melhor: rk[0] || null,
    pior: rk[rk.length - 1] || null,
    media_brasil: rk.length ? { dec: r2(rk.reduce((t, x) => t + x.dec, 0) / rk.length), fec: r2(rk.reduce((t, x) => t + x.fec, 0) / rk.length) } : null,
    ranking: rk.map(({ distribuidora, uf, dec, fec }) => ({ distribuidora, uf, dec, fec })),
    serie,
    conjuntos_total: lista.length,
    conjuntos: lista.slice(0, 200),
  }
}

let linhasDe = async function* (url) { const s = await require('./pni').fluxoCsv({ url }); yield* readline.createInterface({ input: s.setEncoding('utf8'), crlfDelay: Infinity }) }
let arquivoDe = arquivo
function _paraTeste({ linhas, link } = {}) { if (linhas) linhasDe = linhas; if (link) arquivoDe = link }
const lidos = new Map()

async function coletarAneel(lugar, { antigo } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const alvo = DISTRIBUIDORAS[lugar.uf]
  if (!alvo) throw new Error(`distribuidora de ${lugar.uf} não cadastrada`)
  const a = await arquivoDe()
  const chave = `${a.url}|${a.alterado}`
  // o resumo não depende da cidade: reaproveita quando o arquivo não mudou
  if (antigo && antigo.arquivo === chave && antigo.leitura === LEITURA && antigo.distribuidora === alvo && a.alterado) return { ...antigo }
  const anoMin = new Date().getFullYear() - 7
  const k = `${chave}|${alvo}`
  // 21/12: a ANEEL respondeu 502 uma vez na atualização geral; tenta 3 vezes antes de desistir
  const lerComTentativas = async () => {
    for (let t = 1; ; t++) {
      try { return await ler(linhasDe(a.url), alvo, anoMin) } catch (x) {
        if (t >= 3 || /colunas da ANEEL/.test(x.message)) throw new Error(String(x.message).replace(/arquivo do PNI/, 'arquivo da ANEEL'))
        await new Promise((ok) => setTimeout(ok, 15000 * t))
      }
    }
  }
  if (!lidos.has(k)) { lidos.set(k, lerComTentativas()); setTimeout(() => lidos.delete(k), 30 * 60e3).unref() }
  const lido = await lidos.get(k).catch((x) => { lidos.delete(k); throw x })
  const r = resumir(lido, alvo)
  return {
    valor: r.doze_meses ? r.doze_meses.dec : null,
    unidade: 'horas',
    fonte: 'ANEEL, indicadores de continuidade (DEC e FEC)',
    arquivo: chave,
    leitura: LEITURA,
    estado: lugar.uf,
    periodo_rotulo: `12 meses até ${String(r.ultimo.mes).padStart(2, '0')}/${r.ultimo.ano}`, rotulo: `Falta de luz em ${lugar.uf} (${alvo})`,
    aviso: lugar.tipo === 'municipio' ? 'A ANEEL mede por distribuidora e por conjunto de bairros/regiões, não por cidade. Aqui está a distribuidora do estado e os conjuntos dela.' : null,
    ...r,
  }
}

module.exports = { coletarAneel, ler, resumir, soma12, meses12, titulo, DISTRIBUIDORAS, _paraTeste }
