/*
 * Robô do SISVAN, estado nutricional (B1-18). Uma vez por semana.
 * Arquivo do ano no OpenDataSUS (espelho S3 do Ministério, que este robô alcança):
 *   https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/SISVAN/estado_nutricional/sisvan_estado_nutricional_{ANO}.zip
 * São ATENDIMENTOS ANONIMIZADOS da atenção básica (uma pessoa pode ter mais de um), não um indicador pronto.
 * O ZIP é enorme (2023: 4,6 GB, ~30 milhões de linhas): o robô lê em fluxo, direto da internet, sem gravar em disco,
 * e só conta as linhas da cidade (CO_MUNICIPIO_IBGE, 6 números) ou do estado (SG_UF).
 * Separa por faixa (crianças, adolescentes, adultos, idosos, gestantes) e por situação
 * (desnutrição/baixo peso, adequado, sobrepeso, obesidade), pelas colunas de classificação do próprio arquivo:
 *   crianças: "CRI. IMC X IDADE"; adolescentes: "ADO. IMC X IDADE"; adultos: CO_ESTADO_NUTRI_ADULTO;
 *   idosos: CO_ESTADO_NUTRI_IDOSO; gestantes: CO_ESTADO_NUTRI_IMC_SEMGEST (IMC por semana de gestação).
 * Cada ano lido fica guardado (o motor grava em .../indicadores/sisvan_anos/{ano}); só lê de novo quando o arquivo muda.
 */
const zlib = require('zlib')
const readline = require('readline')
const { Readable, Transform } = require('stream')

const S3 = 'https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/SISVAN/estado_nutricional'
const url = (ano) => `${S3}/sisvan_estado_nutricional_${ano}.zip`
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
const FAIXAS = { criancas: 'Crianças (até 10 anos)', adolescentes: 'Adolescentes', adultos: 'Adultos', idosos: 'Idosos', gestantes: 'Gestantes' }
const SITUACOES = { desnutricao: 'Desnutrição ou baixo peso', adequado: 'Peso adequado', sobrepeso: 'Sobrepeso', obesidade: 'Obesidade' }

/** Texto da classificação → situação. */
function situacao(t) {
  const s = sem(t)
  if (!s) return null
  if (/magreza|baixo peso|desnutri/.test(s)) return 'desnutricao'
  if (/obesidade/.test(s)) return 'obesidade'
  if (/sobrepeso/.test(s)) return 'sobrepeso' // inclui "risco de sobrepeso"
  if (/eutrof|adequado/.test(s)) return 'adequado'
  return null
}
/** Fase de vida (DS_FASE_VIDA / NU_FASE_VIDA) → faixa. */
function faixa(ds, nu) {
  const s = sem(ds), n = Math.floor(Number(String(nu).replace(',', '.')))
  if (/adolesc/.test(s) || n === 6) return 'adolescentes'
  if (/idoso/.test(s) || n === 8) return 'idosos'
  if (/adulto/.test(s) || n === 7) return 'adultos'
  if (/mes|ano/.test(s) || (n >= 1 && n <= 5)) return 'criancas'
  return null
}

async function arquivoExiste(ano) {
  const r = await fetch(url(ano), { method: 'HEAD', signal: AbortSignal.timeout(30000) }).catch(() => null)
  return r && r.ok ? { ano, tamanho: Number(r.headers.get('content-length')) || 0, modificado: r.headers.get('last-modified') || '' } : null
}

/** Tira o cabeçalho local do ZIP (30 bytes + nome + extra) e deixa passar só os dados comprimidos.
 *  16/12: antes o cabeçalho era lido com "for await ... break", e o break FECHAVA o download: só o primeiro pedaço
 *  do arquivo era lido, a leitura ficava parada esperando e a coleta era cortada em 60 minutos sem gravar nada
 *  (a Nutrição nunca teve dado). Agora o download inteiro passa por aqui sem ser interrompido. */
function semCabecalhoZip() {
  let cab = Buffer.alloc(0), feito = false
  return new Transform({
    transform(p, _e, cb) {
      if (feito) return cb(null, p)
      cab = Buffer.concat([cab, p])
      if (cab.length < 30) return cb()
      if (cab.readUInt32LE(0) !== 0x04034b50) return cb(new Error('o arquivo não é um ZIP'))
      if (cab.readUInt16LE(8) !== 8) return cb(new Error('ZIP com compressão diferente da esperada'))
      const ini = 30 + cab.readUInt16LE(26) + cab.readUInt16LE(28)
      if (cab.length < ini) return cb()
      feito = true
      cb(null, cab.subarray(ini))
    },
  })
}

const chaveLugar = (l) => (l.tipo === 'estado' ? `uf-${String(l.uf).toUpperCase()}` : `mun-${String(l.codigo).slice(0, 6)}`)
const tabelaVazia = () => ({ total: 0, faixas: Object.fromEntries(Object.keys(FAIXAS).map((f) => [f, { total: 0, ...Object.fromEntries(Object.keys(SITUACOES).map((s) => [s, 0])) }])), meses: {} })

/**
 * Lê o ZIP em fluxo (um arquivo CSV, comprimido com deflate) UMA vez e conta as linhas de todos os lugares pedidos
 * (16/12: antes cada cliente baixava os 4,6 GB de novo). abrir(): opcional, para os testes. */
async function lerAnoLugares(ano, lugares, { abrir } = {}) {
  const r = abrir ? await abrir(ano) : await fetch(url(ano), { signal: AbortSignal.timeout(110 * 60e3) })
  if (!r.ok) throw new Error(`arquivo ${ano} respondeu ${r.status}`)
  const corpo = r.body && typeof r.body.getReader === 'function' ? Readable.fromWeb(r.body) : r.body
  // 11/12: de fora do Brasil o arquivo vem devagar. Depois de 3 minutos, se a previsão de leitura passar do limite,
  // para na hora e fica o último dado. O vigia olha o relógio a cada 30 s, venham pedaços ou não.
  const tamanho = Number(r.headers.get('content-length')) || 0, t0 = Date.now(), maxMin = Number(process.env.SISVAN_MAX_MIN || 55)
  let lidos = 0, parou = null
  corpo.on('data', (p) => { lidos += p.length })
  const inflar = zlib.createInflateRaw()
  const linhas = readline.createInterface({ input: inflar, crlfDelay: Infinity })
  let erroFluxo = null
  const parar = (motivo) => { if (parou) return; parou = motivo; corpo.destroy(); linhas.close() } // close termina o for await (sem travar)
  const vigia = setInterval(() => {
    const min = (Date.now() - t0) / 60e3
    const previsto = lidos > 0 ? (min * tamanho) / lidos : Infinity
    if (min >= maxMin || (min >= 3 && tamanho && previsto > maxMin)) parar(`o arquivo do SISVAN de ${ano} (${(tamanho / 1e9).toFixed(1)} GB) não termina em ${maxMin} minutos; fica o último dado`)
  }, Number(process.env.SISVAN_VIGIA_MS || 30000))
  const tirar = semCabecalhoZip()
  for (const s of [corpo, tirar, inflar]) s.on('error', (x) => { erroFluxo = erroFluxo || x; parar(String(x.message || x)) })
  corpo.pipe(tirar).pipe(inflar)

  const alvos = new Map(lugares.map((l) => [chaveLugar(l), tabelaVazia()]))
  const ufs = [...alvos.keys()].filter((k) => k.startsWith('uf-')).map((k) => k.slice(3))
  const muns = [...alvos.keys()].filter((k) => k.startsWith('mun-')).map((k) => k.slice(4))
  // muitos municípios de uma vez (robô dos municípios): procura só o começo do código (o do estado), que é bem mais rápido
  const pistas = [...ufs.map((u) => `"${u}"`), ...(muns.length > 5 ? new Set(muns.map((m) => `"${m.slice(0, 2)}`)) : muns.map((m) => `"${m}"`))]
  let col = null
  const contar = (t, c, f, s, comp) => {
    t.total++
    if (/^\d{6}$/.test(comp)) t.meses[comp] = (t.meses[comp] || 0) + 1
    if (!f) return
    t.faixas[f].total++
    if (s) t.faixas[f][s]++
  }
  try {
    for await (const l of linhas) {
      if (!col) {
        const h = l.split(';').map((x) => x.replace(/"/g, '').trim())
        const i = (n) => h.indexOf(n)
        col = { mun: i('CO_MUNICIPIO_IBGE'), uf: i('SG_UF'), ds: i('DS_FASE_VIDA'), nu: i('NU_FASE_VIDA'), comp: i('NU_COMPETENCIA'),
          cri: i('CRI. IMC X IDADE'), ado: i('ADO. IMC X IDADE'), adu: i('CO_ESTADO_NUTRI_ADULTO'), ido: i('CO_ESTADO_NUTRI_IDOSO'), ges: i('CO_ESTADO_NUTRI_IMC_SEMGEST') }
        if (col.mun < 0 || col.uf < 0 || col.ds < 0) throw new Error('o arquivo mudou de colunas')
        continue
      }
      if (!pistas.some((p) => l.includes(p))) continue // atalho: só abre a linha se um dos códigos aparece nela
      const c = l.split(';').map((x) => x.replace(/"/g, ''))
      const tUf = alvos.get(`uf-${c[col.uf]}`), tMun = alvos.get(`mun-${c[col.mun]}`)
      if (!tUf && !tMun) continue
      const comp = col.comp >= 0 ? c[col.comp] : ''
      let f = faixa(c[col.ds], col.nu >= 0 ? c[col.nu] : '')
      let s = null
      if (col.ges >= 0 && c[col.ges]) { f = 'gestantes'; s = situacao(c[col.ges]) }
      else if (f === 'criancas') s = situacao(c[col.cri])
      else if (f === 'adolescentes') s = situacao(c[col.ado])
      else if (f === 'adultos') s = situacao(c[col.adu])
      else if (f === 'idosos') s = situacao(c[col.ido])
      if (tUf) contar(tUf, c, f, s, comp)
      if (tMun) contar(tMun, c, f, s, comp)
    }
  } catch (x) { if (!parou) throw x } finally { clearInterval(vigia) }
  if (parou) throw new Error(erroFluxo ? `leitura do SISVAN de ${ano} parou: ${String(erroFluxo.message || erroFluxo).slice(0, 150)}` : parou)
  if (!col) throw new Error(`o arquivo do SISVAN de ${ano} veio vazio`)
  const saida = {}
  for (const [k, t] of alvos) saida[k] = { ano, atendimentos: t.total, faixas: t.faixas, meses: Object.entries(t.meses).map(([mes, n]) => ({ mes: `${mes.slice(0, 4)}-${mes.slice(4)}`, n })).sort((a, b) => a.mes.localeCompare(b.mes)) }
  return saida
}

/* Um download para todos os clientes (16/12): os pedidos que chegam nos primeiros segundos entram na mesma leitura.
 * Quem chega depois que a leitura começou e não está nela, espera e abre outra. */
const leituras = new Map()
const JUNTAR_MS = () => Number(process.env.SISVAN_JUNTAR_MS ?? 15000)
function lerAnoJunto(ano, lugar, opcoes) {
  const k = chaveLugar(lugar)
  let atual = leituras.get(ano)
  if (!atual || (atual.comecou && !atual.lugares.has(k))) {
    const anterior = atual && atual.promessa.catch(() => undefined)
    atual = { lugares: new Map(), comecou: false }
    atual.promessa = (async () => {
      if (anterior) await anterior
      await new Promise((ok) => setTimeout(ok, JUNTAR_MS()))
      atual.comecou = true
      try { return await lerAnoLugares(ano, [...atual.lugares.values()], opcoes) } finally { if (leituras.get(ano) === atual) leituras.delete(ano) }
    })()
    leituras.set(ano, atual)
  }
  atual.lugares.set(k, lugar)
  return atual.promessa.then((r) => r[k])
}

/** Um lugar só (compatível com o uso antigo e com os testes). */
async function lerAno(ano, lugar, opcoes) { return (await lerAnoLugares(ano, [lugar], opcoes))[chaveLugar(lugar)] }

const pct = (parte, f) => { const base = Object.keys(SITUACOES).reduce((s, k) => s + (f[k] || 0), 0); return base ? Math.round(((parte || 0) / base) * 1000) / 10 : null }
/** Resumo de um ano com as porcentagens (sobre quem tem classificação). */
function resumir(a) {
  const faixas = Object.entries(a.faixas).map(([id, f]) => ({ id, nome: FAIXAS[id], total: f.total,
    ...Object.fromEntries(Object.keys(SITUACOES).map((s) => [s, f[s]])), ...Object.fromEntries(Object.keys(SITUACOES).map((s) => [`${s}_pct`, pct(f[s], f)])) }))
  return { ano: a.ano, atendimentos: a.atendimentos, faixas, meses: a.meses }
}

/**
 * anosFeitos: { ano: resumo já lido, com 'modificado' } (o motor guarda em sisvan_anos). gravarAno(ano, resumo).
 * Lê no máximo 1 arquivo por rodada: o ano mais novo (se mudou); senão o anterior (se nunca foi lido), para comparar.
 */
async function coletarSisvan(lugar, { anosFeitos = {}, gravarAno } = {}) {
  const hoje = new Date().getFullYear()
  let novo = null
  for (let a = hoje; a >= hoje - 4 && !novo; a--) novo = await arquivoExiste(a)
  if (!novo) throw new Error('O Ministério não publicou o arquivo do SISVAN dos últimos anos')
  const anos = { ...anosFeitos }
  for (const alvo of [novo, await arquivoExiste(novo.ano - 1)]) {
    if (!alvo) continue
    const ja = anos[alvo.ano]
    if (ja && ja.modificado === alvo.modificado && ja.lugar === `${lugar.tipo}-${lugar.codigo}`) continue
    const r = resumir(await lerAnoJunto(alvo.ano, lugar))
    anos[alvo.ano] = { ...r, modificado: alvo.modificado, lugar: `${lugar.tipo}-${lugar.codigo}`, lido_em: Date.now() }
    if (gravarAno) await gravarAno(alvo.ano, anos[alvo.ano])
    // 11/12: um arquivo enorme por rodada (cada um tem uns 4,6 GB). O outro ano vem na próxima rodada,
    // e assim a fonte cabe no limite de tempo e não segura a coleta das outras.
    if (anos[novo.ano]) break
  }
  const ult = anos[novo.ano]
  if (!ult) throw new Error('Não deu para ler o arquivo do SISVAN')
  const ant = anos[novo.ano - 1] || null
  const cri = (x) => x && x.faixas.find((f) => f.id === 'criancas')
  const c1 = cri(ult), c0 = cri(ant)
  const subiu = (k) => Boolean(c1 && c0 && c1.total >= 200 && c1[`${k}_pct`] != null && c0[`${k}_pct`] && c1[`${k}_pct`] >= c0[`${k}_pct`] * 1.1)
  return {
    valor: ult.atendimentos, unidade: 'atendimentos', fonte: 'OpenDataSUS · SISVAN (estado nutricional, atendimentos anonimizados)',
    local: lugar.tipo === 'estado' ? 'estado' : 'cidade',
    ano: ult.ano, ultimo: { ano: ult.ano, atendimentos: ult.atendimentos, faixas: ult.faixas, meses: ult.meses },
    anterior: ant ? { ano: ant.ano, atendimentos: ant.atendimentos, faixas: ant.faixas } : null,
    desnutricao_infantil_subiu: subiu('desnutricao'), obesidade_infantil_subiu: subiu('obesidade'),
    aviso: `Atendimentos anonimizados da atenção básica (uma pessoa pode ter mais de um), não um indicador pronto. Arquivo de ${ult.ano}, publicado pelo Ministério uma vez por ano.`,
  }
}

module.exports = { coletarSisvan, lerAno, lerAnoLugares, lerAnoJunto, semCabecalhoZip, resumir, situacao, faixa }
