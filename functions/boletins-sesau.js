/*
 * Boletins da Secretaria de Saúde do estado (dono 19/12: "crie um ambiente, baixe, leia e coloque no site").
 * Não há API: os números saem em PDF. O robô de arquivos (robo-arquivos.js) baixa o boletim mais novo, lê a 1ª página
 * (o resumo) e apaga o PDF. Os números são do ESTADO (os mapas por cidade do boletim são imagem, não dá para ler).
 *
 * Alagoas (SESAU-AL, https://www.saude.al.gov.br/boletins/), conferido nos boletins de 2026:
 *  - Informe das arboviroses (Nº 7, SE 01–24): por doença (dengue, chikungunya, zika) casos prováveis, variação sobre as
 *    4 semanas anteriores, óbitos (zika: gestantes), incidência por 100 mil, casos das duas últimas quadras de semanas
 *    e o estágio operacional do plano estadual (Normalidade, Mobilização, Alerta...).
 *  - Informe dos vírus respiratórios (Nº 8, SE 01 a 35): covid (casos, incidência, óbitos, letalidade, períodos),
 *    painel viral do laboratório (% positivo por vírus), SRAG (casos e óbitos, predomínio por vírus) e sentinela de
 *    síndrome gripal.
 * A página do site lista do mais velho para o mais novo: o mais novo sai da pasta de envio (/uploads/AAAA/MM/) e do número.
 *
 * Outro estado: acrescentar em BOLETINS_UF a página e os padrões dos nomes dos arquivos (regra de clonar cliente).
 */
const { baixarLerApagar, pedacosDoPdf, baixar } = require('./robo-arquivos')
const mapas = require('./mapas-pdf')

const BOLETINS_UF = {
  AL: {
    orgao: 'SESAU-AL',
    uf_codigo: '27',
    pagina: 'https://www.saude.al.gov.br/boletins/',
    tipos: {
      arboviroses: /INFORME[\W_]*(DAS[\W_]*)?ARBOVIROSES/i,
      respiratorios: /INFORME[\W_]*V(I|Í|%C3%8D|%C3%AD)RUS[\W_]*RESPIRAT/i,
    },
  },
}

const semAc = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
/** "3.042" → 3042; "20,4%" → 20.4; "-25,0%" → -25; outro texto → null */
function num(s) {
  const t = String(s || '').replace(/\s/g, '').replace(/%$/, '')
  if (!/^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$/.test(t)) return null
  return Number(t.replace(/\./g, '').replace(',', '.'))
}
const ehNum = (s) => num(s) != null

/* ------------------------------------------------------------------ achar o boletim mais novo */
/** Links dos PDFs de cada tipo, o mais novo primeiro (pasta de envio, depois número do boletim). */
function acharBoletins(html, uf = 'AL') {
  const cfg = BOLETINS_UF[uf]
  if (!cfg) return {}
  const links = [...new Set([...String(html).matchAll(/href=["']([^"']+\.pdf)["']/gi)].map((m) => m[1]))]
  const saida = {}
  for (const [tipo, re] of Object.entries(cfg.tipos)) {
    const l = links.filter((u) => re.test(u)).map((url) => {
      const p = url.match(/\/uploads\/(\d{4})\/(\d{2})\//)
      const nome = decodeURIComponent(url.split('/').pop())
      const depois = nome.split(re)[nome.split(re).length - 1] || ''
      const n = (depois.match(/\d+/) || [])[0]
      return { url, envio: p ? Number(p[1]) * 100 + Number(p[2]) : 0, numero: n ? Number(n) : 0 }
    })
    l.sort((a, b) => b.envio - a.envio || b.numero - a.numero)
    saida[tipo] = l
  }
  return saida
}

/* ------------------------------------------------------------------ ler a página do resumo */
/** Junta os pedaços da mesma altura (3 pontos de folga) em linhas, de cima para baixo. */
function linhas(pedacos) {
  const porY = new Map()
  for (const p of pedacos) {
    const y = Math.round(p.y / 3) * 3
    if (!porY.has(y)) porY.set(y, [])
    porY.get(y).push(p)
  }
  return [...porY.keys()].sort((a, b) => b - a).map((y) => ({ y, itens: porY.get(y).sort((a, b) => a.x - b.x) }))
}
const textoLinha = (l) => l.itens.map((i) => i.s).join(' ')
/** O pedaço com "%" mais perto do nome, do lado pedido, na mesma altura (6 pontos de folga). */
function pctAoLado(pedacos, nome, lado) {
  const c = pedacos.filter((p) => /%$/.test(p.s) && ehNum(p.s) && Math.abs(p.y - nome.y) <= 6 && (lado === 'esq' ? p.x < nome.x : p.x > nome.x))
  c.sort((a, b) => Math.abs(a.x - nome.x) - Math.abs(b.x - nome.x))
  return c.length ? num(c[0].s) : null
}
function cabecalho(pedacos) {
  const tudo = linhas(pedacos).map(textoLinha).join('\n')
  const n = tudo.match(/N[º°o]\s*(\d{1,3})/)
  const se = tudo.match(/SE\s*(\d{1,2})\s*(?:[–\-]|a)\s*(\d{1,2})\s*(?:\||\/)\s*(\d{4})/)
  const tab = tudo.match(/tabulados em (\d{1,2} de [a-zç]+ de \d{4})/i)
  return { numero: n ? Number(n[1]) : null, se_de: se ? Number(se[1]) : null, se_ate: se ? Number(se[2]) : null, ano: se ? Number(se[3]) : null, tabulado_em: tab ? tab[1] : null }
}

const DOENCAS_ARBO = [['dengue', 'Dengue'], ['chikungunya', 'Chikungunya'], ['zika', 'Zika']]
const ESTAGIOS = /^(normalidade|mobiliza|alerta|emerg|crise|risco|resposta|atencao)/

/** Resumo do informe das arboviroses (1ª página). */
function lerArboviroses(pedacos) {
  const p1 = pedacos.filter((p) => p.pagina === 1)
  const ls = linhas(p1)
  const cab = cabecalho(p1)
  const iEstagio = ls.findIndex((l) => /estagio operacional/.test(semAc(textoLinha(l))))
  const corpo = iEstagio >= 0 ? ls.slice(0, iEstagio) : ls
  const inicios = DOENCAS_ARBO.map(([id, nome]) => ({ id, nome, i: corpo.findIndex((l) => l.itens.length === 1 && semAc(l.itens[0].s) === semAc(nome)) })).filter((d) => d.i >= 0)
  const doencas = []
  inicios.forEach((d, k) => {
    const bloco = corpo.slice(d.i + 1, k + 1 < inicios.length ? inicios[k + 1].i : corpo.length)
    const periodos = []
    let kpi = null, rotulos = ''
    for (let j = 0; j < bloco.length; j++) {
      const l = bloco[j]
      const t = textoLinha(l)
      const m = t.match(/^SE\s*(\d{1,2})\s*a\s*(\d{1,2})\s+([\d.]+)$/)
      if (m) { periodos.push({ rotulo: `semanas ${Number(m[1])} a ${Number(m[2])}`, casos: num(m[3]) }); continue }
      if (!kpi && l.itens.length === 4 && l.itens.every((i) => ehNum(i.s))) { kpi = l.itens.map((i) => num(i.s)); rotulos = semAc(bloco.slice(j + 1, j + 3).map(textoLinha).join(' ')) }
    }
    if (!kpi) return
    const gest = /gestante/.test(rotulos)
    doencas.push({ id: d.id, nome: d.nome, casos: kpi[0], variacao: kpi[1], obitos: gest ? null : kpi[2], gestantes: gest ? kpi[2] : null, incidencia: kpi[3], periodos })
  })
  // estágio operacional: nomes das doenças numa fileira, situação na fileira de baixo, na mesma ordem
  if (iEstagio >= 0) {
    const yE = ls[iEstagio].y
    const abaixo = p1.filter((p) => p.y < yE && p.y > yE - 140)
    const nomes = abaixo.filter((p) => DOENCAS_ARBO.some(([, n]) => semAc(n) === semAc(p.s))).sort((a, b) => a.x - b.x)
    const situ = abaixo.filter((p) => ESTAGIOS.test(semAc(p.s))).sort((a, b) => a.x - b.x)
    if (nomes.length && nomes.length === situ.length) nomes.forEach((nm, i) => { const d = doencas.find((x) => semAc(x.nome) === semAc(nm.s)); if (d) d.estagio = situ[i].s })
  }
  if (!doencas.find((d) => d.id === 'dengue')) throw new Error('O informe das arboviroses mudou de formato: não achei os casos de dengue')
  return { ...cab, doencas }
}

const VIRUS = ['SARS-CoV-2', 'Influenza A', 'Influenza B', 'VSR', 'Metapneumovírus', 'Rinovírus', 'Adenovírus', 'Bocavírus', 'Parainfluenza', 'OVR']
const nomeVirus = (s) => VIRUS.find((v) => semAc(s).replace(/\*+$/, '').trim() === semAc(v)) || null

/** Resumo do informe dos vírus respiratórios (1ª página). */
function lerRespiratorios(pedacos) {
  const p1 = pedacos.filter((p) => p.pagina === 1)
  const ls = linhas(p1)
  const cab = cabecalho(p1)
  const tudo = ls.map(textoLinha).join('\n')
  const se = tudo.match(/SE\s*(\d{1,2})\s*a\s*(\d{1,2})\s*\/\s*(\d{4})/)
  if (se) Object.assign(cab, { se_de: Number(se[1]), se_ate: Number(se[2]), ano: Number(se[3]) })
  const yDe = (re) => { const l = ls.find((x) => re.test(semAc(textoLinha(x)))); return l ? l.y : null }
  const yLab = yDe(/vigilancia laboratorial/), ySrag = ls.find((l) => l.itens.some((i) => i.s === 'SRAG'))?.y ?? null, ySent = yDe(/vigilancia sentinela/)
  const entre = (de, ate) => p1.filter((p) => (de == null || p.y < de) && (ate == null || p.y > ate))
  const linhasEntre = (de, ate) => ls.filter((l) => (de == null || l.y < de) && (ate == null || l.y > ate))

  // covid: a 1ª linha só de números (4) do alto da página; períodos: 4 rótulos "SE a a b" e a linha de números logo abaixo
  const topo = linhasEntre(null, yLab)
  const kpi = topo.find((l) => l.itens.length === 4 && l.itens.every((i) => ehNum(i.s)))
  const iPer = topo.findIndex((l) => l.itens.length === 4 && l.itens.every((i) => /^SE\s*\d+\s*a\s*\d+$/.test(i.s)))
  const perNums = iPer >= 0 ? topo.slice(iPer + 1).find((l) => l.itens.length === 4 && l.itens.every((i) => ehNum(i.s))) : null
  const var1 = topo.find((l) => l.itens.length === 1 && /%$/.test(l.itens[0].s) && ehNum(l.itens[0].s))
  if (!kpi) throw new Error('O informe dos vírus respiratórios mudou de formato: não achei os casos de covid')
  const k = kpi.itens.map((i) => num(i.s))
  const rot = iPer >= 0 ? topo[iPer].itens.map((i) => i.s.replace(/^SE\s*(\d+)\s*a\s*(\d+)$/, (_, a, b) => `semanas ${Number(a)} a ${Number(b)}`)) : []
  const covid = { casos: k[0], incidencia: k[1], obitos: k[2], letalidade: k[3], variacao: var1 ? num(var1.itens[0].s) : null,
    periodos: perNums ? [0, 1].map((i) => ({ rotulo: rot[i], casos: num(perNums.itens[i].s), obitos: num(perNums.itens[i + 2].s) })) : [] }

  // laboratório: % positivo à esquerda do nome de cada vírus
  const lab = entre(yLab, ySrag)
  const mesLab = (tudo.match(/painel viral \/\s*([a-zç]+ de \d{4})/i) || [])[1] || null
  const exames = lab.filter((p) => ehNum(p.s) && !/%$/.test(p.s) && p.x < 160).map((p) => num(p.s))[0] ?? null
  const positivos = lab.map((p) => ({ p, nome: nomeVirus(p.s) })).filter((x) => x.nome).map(({ p, nome }) => ({ nome, pct: pctAoLado(lab, p, 'esq') })).filter((x) => x.pct != null)

  // SRAG: casos e óbitos do ano, depois as últimas semanas e o predomínio (casos à esquerda, óbitos à direita)
  const srag = entre(ySrag, ySent)
  const sragLs = linhasEntre(ySrag != null ? ySrag + 6 : null, ySent)
  const tot = sragLs.find((l) => l.itens.length === 2 && l.itens.every((i) => ehNum(i.s)))
  const rec = sragLs.find((l) => l.itens.filter((i) => ehNum(i.s)).length === 4 && /casos/i.test(textoLinha(l)))
  const recRot = (tudo.match(/Casos (SE \d+ a \d+)/) || [])[1]
  const meio = p1.length ? (Math.max(...p1.map((p) => p.x)) + Math.min(...p1.map((p) => p.x))) / 2 : 300
  const predom = (esq) => srag.filter((p) => /^SRAG por /.test(p.s) && (esq ? p.x < meio : p.x >= meio))
    .map((p) => ({ nome: p.s.replace(/^SRAG por /, '').replace(/\*+$/, ''), pct: pctAoLado(srag, p, 'esq') })).filter((x) => x.pct != null)
  const rn = rec ? rec.itens.filter((i) => ehNum(i.s)).map((i) => num(i.s)) : null
  const sragD = { casos: tot ? num(tot.itens[0].s) : null, obitos: tot ? num(tot.itens[1].s) : null,
    recente: rn ? { rotulo: recRot ? recRot.replace(/SE (\d+) a (\d+)/, (_, a, b) => `semanas ${Number(a)} a ${Number(b)}`) : null, casos: rn[0], casos_com_virus: rn[1], obitos: rn[2], obitos_com_virus: rn[3] } : null,
    predominio_casos: predom(true), predominio_obitos: predom(false) }

  // sentinela da síndrome gripal: % à direita do nome do vírus
  const sent = entre(ySent, null)
  const totalSent = sent.filter((p) => ehNum(p.s) && !/%$/.test(p.s) && num(p.s) > 31).map((p) => num(p.s))[0] ?? null
  const virusSent = sent.map((p) => ({ p, nome: nomeVirus(p.s) })).filter((x) => x.nome).map(({ p, nome }) => ({ nome, pct: pctAoLado(sent, p, 'dir') })).filter((x) => x.pct != null)

  return { ...cab, covid, laboratorio: { mes: mesLab, exames, positivos }, srag: sragD, sentinela: { total: totalSent, virus: virusSent } }
}

/* ------------------------------------------------------------------ mapas por cidade */
// Mapa de incidência das últimas 4 semanas (Figura 3 de cada doença): a mesma legenda de 4 faixas em dengue,
// chikungunya e zika (conferido no Nº 7 de 2026). A legenda é conferida pela cor das caixinhas antes de ler.
const FAIXAS_INCIDENCIA = ['até 0,0', '0,1 a 99,9', '100 a 299,9', '300 ou mais']
const CORES_INCIDENCIA = [[255, 255, 255], [190, 212, 125], [255, 253, 140], [255, 125, 125]]
const perto = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 60
/**
 * Lê os mapas de incidência por cidade (dono 19/12: "o robô não consegue tirar print e separar por cidade?").
 * Devolve { dengue: { faixas, cidades: { codigoIbge: faixa } }, ... } com as doenças que deu para ler.
 */
async function lerMapasArbo(buf, malha) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await getDocument({ data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: false, verbosity: 0 }).promise
  const saida = {}
  const erros = []
  for (let pg = 2; pg <= Math.min(doc.numPages, 6); pg++) {
    const tc = await (await doc.getPage(pg)).getTextContent()
    // a doença da página: o título com o nome sozinho, o mais alto da página
    const titulo = tc.items.filter((i) => DOENCAS_ARBO.some(([, n]) => semAc(n) === semAc(String(i.str).trim()))).sort((a, b) => b.transform[5] - a.transform[5])[0]
    const doenca = titulo && DOENCAS_ARBO.find(([, n]) => semAc(n) === semAc(String(titulo.str).trim()))
    if (!doenca || saida[doenca[0]]) continue
    for (const img of await mapas.imagensDaPagina(doc, pg)) {
      const cores = mapas.legenda(img)
      if (cores.length !== CORES_INCIDENCIA.length || !cores.every((c, i) => perto(c, CORES_INCIDENCIA[i]))) continue
      try {
        const r = mapas.lerMapa(img, malha, FAIXAS_INCIDENCIA)
        saida[doenca[0]] = { faixas: FAIXAS_INCIDENCIA, cidades: Object.fromEntries(r.cidades.map((c) => [c.codigo, c.faixa])), acerto: r.nota }
      } catch (x) { erros.push(`${doenca[1]}: ${x.message}`) }
      break
    }
  }
  if (erros.length) saida.erros = erros
  return saida
}

/* ------------------------------------------------------------------ coleta */
// a página e os PDFs são do estado: baixados uma vez por rodada (servem à prefeitura e ao governo)
let cache = null
async function boletinsDoEstado(uf, antigo, buscar = fetch) {
  const cfg = BOLETINS_UF[uf]
  // o site corta a conexão de vez em quando: o robô tenta 8 vezes
  const html = (await baixar(cfg.pagina, { tentativas: 8, prazoMs: 60000, buscar }).catch((x) => { throw new Error(`O site da ${cfg.orgao} não abriu: ${x.message}`) })).toString('utf8')
  const achados = acharBoletins(html, uf)
  const saida = { orgao: cfg.orgao, pagina: cfg.pagina }
  // malha das cidades do estado (IBGE) para ler os mapas; sem ela, o boletim é lido sem os mapas
  const malha = await mapas.malhaDoEstado(cfg.uf_codigo, buscar).catch(() => null)
  const leitores = {
    arboviroses: async (buf) => {
      const d = lerArboviroses(await pedacosDoPdf(buf, { paginas: 1 }))
      if (malha) {
        const m = await lerMapasArbo(buf, malha).catch((x) => ({ erros: [x.message] }))
        if (m.erros) { d.aviso_mapas = `Mapa por cidade não lido: ${m.erros.join('; ')}`; delete m.erros }
        if (Object.keys(m).length) d.mapas = m
      }
      return d
    },
    respiratorios: async (buf) => lerRespiratorios(await pedacosDoPdf(buf, { paginas: 1 })),
  }
  const erros = []
  const ordem = (d) => (d && d.ano ? d.ano * 100 + (d.se_ate || 0) : 0)
  for (const tipo of Object.keys(leitores)) {
    const ja = antigo && antigo[tipo]
    // a pasta de envio nem sempre segue a ordem dos boletins (o site reenvia antigos): lê os 3 mais novos que ainda
    // não foram lidos e fica com o de semana mais recente. PDF já lido não é baixado de novo.
    const vistos = new Set([...(ja && ja.vistos) || [], ...(ja && ja.url ? [ja.url] : [])])
    const novos = (achados[tipo] || []).slice(0, 3).filter((c) => !vistos.has(c.url))
    if (!(achados[tipo] || []).length) erros.push(`não achei o informe de ${tipo} no site`)
    let melhor = ja || null
    for (const c of novos) {
      try {
        const lido = await baixarLerApagar({ fonte: `boletins_sesau_${tipo}`, url: c.url, buscar,
          ler: (buf) => leitores[tipo](buf),
          resumo: (d) => `Nº ${d.numero ?? '?'} · semanas ${d.se_de ?? '?'} a ${d.se_ate ?? '?'} de ${d.ano ?? '?'}` })
        vistos.add(c.url)
        // nunca troca um boletim mais novo por um mais velho
        if (ordem(lido) > ordem(melhor)) melhor = { ...lido, url: c.url }
      } catch (x) { erros.push(`${tipo}: ${x.message}`) }
    }
    if (melhor) saida[tipo] = { ...melhor, vistos: [...vistos].slice(-30) }
  }
  if (!saida.arboviroses && !saida.respiratorios) throw new Error(erros.join('; ') || 'Nenhum boletim lido')
  if (erros.length) saida.aviso = `Parte do boletim não foi lida agora (${erros.join('; ')}). Fica o último lido.`
  return saida
}

const rotuloSE = (d, nome) => (d && d.se_ate && d.ano ? `${nome}: até a semana ${d.se_ate} de ${d.ano}` : null)

async function coletarBoletinsSesau(lugar, { antigo, buscar } = {}) {
  const uf = lugar.uf
  if (!BOLETINS_UF[uf]) throw new Error(`Ainda não há robô para os boletins da saúde de ${uf}`)
  if (!cache || cache.uf !== uf || Date.now() - cache.em > 3600e3) cache = { uf, em: Date.now(), p: boletinsDoEstado(uf, antigo, buscar) }
  let d
  try { d = await cache.p } catch (x) { cache = null; throw x }
  const dengue = d.arboviroses && d.arboviroses.doencas.find((x) => x.id === 'dengue')
  // nomes das cidades que aparecem nos mapas nas faixas mais altas (a tela do Governador lista essas)
  const ms = (d.arboviroses && d.arboviroses.mapas) || {}
  const codigos = new Set(Object.values(ms).flatMap((m) => Object.entries(m.cidades || {}).filter(([, f]) => f >= 2).map(([c]) => c)))
  if (codigos.size) {
    const lista = await require('./federal').cidadesDaUf(uf).catch(() => [])
    d.nomes_cidades = Object.fromEntries(lista.filter((c) => codigos.has(c.codigo)).map((c) => [c.codigo, c.nome]))
  }
  return {
    ...d,
    valor: dengue ? dengue.casos : d.respiratorios ? d.respiratorios.covid.casos : null,
    unidade: dengue ? 'casos prováveis de dengue no estado' : 'casos de covid no estado',
    periodo_rotulo: [rotuloSE(d.arboviroses, 'arboviroses'), rotuloSE(d.respiratorios, 'vírus respiratórios')].filter(Boolean).join('; ') || null,
    estadual: true,
    fonte: `${d.orgao} (boletins em PDF lidos pelo robô)`,
  }
}

module.exports = { lerMapasArbo, FAIXAS_INCIDENCIA, coletarBoletinsSesau, acharBoletins, lerArboviroses, lerRespiratorios, linhas, num, BOLETINS_UF, _limparCache: () => { cache = null } }
