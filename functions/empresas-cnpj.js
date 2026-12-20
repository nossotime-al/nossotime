/*
 * Empresas abertas, fechadas e MEI pela base aberta do CNPJ da Receita Federal (mapa da gestão, Economia, 20/12).
 * Dono 20/12 (fila combinada): "empresas abertas/fechadas/MEI pela base CNPJ da Receita (mensal, grande, coleta SP)".
 * A Receita publica todo mês uma pasta AAAA-MM no compartilhamento oficial (arquivos.receitafederal.gov.br, WebDAV público):
 *  - Estabelecimentos0..9.zip (~5 GB juntos): situação (02 ativa, 08 baixada...), data de início, CNAE, UF e município;
 *  - Simples.zip (~300 MB): quem é MEI (opção pelo MEI sem data de exclusão);
 *  - Municipios.zip: código do município da Receita (não é o do IBGE) e o nome.
 * O robô lê tudo direto da rede, em fluxo, sem guardar arquivo, e conta só o estado do cliente. Nada de CNPJ, nome ou
 * endereço fica guardado: só contagens. A pasta do mês já lida fica no cache da própria fonte (não baixa de novo).
 */
const zlib = require('zlib')
const { Readable, PassThrough } = require('stream')
const readline = require('readline')

const SHARE = 'https://arquivos.receitafederal.gov.br/public.php/dav/files/YggdBLfdninEJX9/'
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
// CNAE: divisão (2 primeiros dígitos) → seção do IBGE
const SECOES = [[1, 3, 'Agropecuária'], [5, 9, 'Indústria extrativa'], [10, 33, 'Indústria'], [35, 39, 'Energia, água e lixo'], [41, 43, 'Construção'],
  [45, 47, 'Comércio'], [49, 53, 'Transporte e correio'], [55, 56, 'Hotéis e restaurantes'], [58, 63, 'Informação e comunicação'],
  [64, 66, 'Finanças e seguros'], [68, 68, 'Imóveis'], [69, 75, 'Serviços profissionais e técnicos'], [77, 82, 'Serviços administrativos'],
  [84, 84, 'Administração pública'], [85, 85, 'Educação'], [86, 88, 'Saúde e assistência social'], [90, 93, 'Arte, cultura e esporte'],
  [94, 96, 'Outros serviços'], [97, 99, 'Outros']]
const setorDo = (cnae) => { const d = Number(String(cnae).slice(0, 2)); const s = SECOES.find(([a, b]) => d >= a && d <= b); return s ? s[2] : 'Outros' }

/** Pastas AAAA-MM do compartilhamento (PROPFIND), da mais nova para a mais velha. */
async function listar(url, buscar = fetch) {
  const r = await buscar(url, { method: 'PROPFIND', headers: { Depth: '1' }, signal: AbortSignal.timeout(60000) })
  if (!r.ok && r.status !== 207) throw new Error(`compartilhamento da Receita respondeu ${r.status}`)
  const t = await r.text()
  return [...t.matchAll(/<d:response>([\s\S]*?)<\/d:response>/g)].map((m) => {
    const href = (m[1].match(/<d:href>([^<]+)<\/d:href>/) || [])[1] || ''
    const tam = Number((m[1].match(/<d:getcontentlength>(\d+)/) || [])[1] || 0)
    return { nome: decodeURIComponent(href.replace(/\/$/, '').split('/').pop()), href, tamanho: tam }
  })
}
const pastasDoMes = (itens) => itens.map((i) => i.nome).filter((n) => /^\d{4}-\d{2}$/.test(n)).sort().reverse()
/** Pasta completa: 10 de estabelecimentos, Simples e Municípios. */
const pastaCompleta = (itens) => itens.filter((i) => /^Estabelecimentos\d\.zip$/.test(i.nome) && i.tamanho > 0).length >= 10
  && itens.some((i) => i.nome === 'Simples.zip') && itens.some((i) => i.nome === 'Municipios.zip')

/** Corpo do arquivo que retoma de onde parou se a conexão cair (pedido com Range), até 20 vezes. */
function corpoQueRetoma(url, buscar = fetch) {
  let lidos = 0, tentativas = 0, atual = null
  const saida = new PassThrough({ highWaterMark: 1 << 20 })
  async function abrir() {
    const headers = lidos ? { Range: `bytes=${lidos}-` } : {}
    const r = await buscar(url, { headers, signal: AbortSignal.timeout(50 * 60000) })
    if (lidos ? r.status !== 206 : !r.ok) throw new Error(`${url.split('/').pop()}: a Receita respondeu ${r.status}`)
    atual = Readable.fromWeb(r.body)
    atual.on('data', (p) => { lidos += p.length; if (!saida.write(p)) { atual.pause(); saida.once('drain', () => atual && atual.resume()) } })
    atual.on('end', () => saida.end())
    atual.on('error', (e) => {
      atual = null
      if (saida.destroyed) return
      if (++tentativas > 20) return saida.destroy(e)
      setTimeout(() => abrir().catch((x) => saida.destroy(x)), 2000 * Math.min(tentativas, 5))
    })
  }
  saida.on('close', () => { if (atual) atual.destroy() })
  abrir().catch((x) => saida.destroy(x))
  return saida
}

/** Linhas de texto (latin-1) do primeiro arquivo de um zip lido da rede, sem guardar o zip. */
async function linhasDoZip(url, buscar = fetch) {
  const corpo = corpoQueRetoma(url, buscar)
  const saida = new PassThrough()
  let cab = Buffer.alloc(0), pronto = false
  const aoDado = (p) => {
    cab = Buffer.concat([cab, p])
    if (cab.length < 30) return
    if (cab.readUInt32LE(0) !== 0x04034b50) { corpo.destroy(); saida.destroy(new Error('arquivo da Receita não é zip')); return }
    const ini = 30 + cab.readUInt16LE(26) + cab.readUInt16LE(28)
    if (cab.length < ini) return
    const metodo = cab.readUInt16LE(8)
    if (metodo !== 8 && metodo !== 0) { corpo.destroy(); saida.destroy(new Error('zip da Receita com compressão diferente da esperada')); return }
    pronto = true
    corpo.off('data', aoDado)
    corpo.pause()
    const destino = metodo === 8 ? zlib.createInflateRaw() : new PassThrough()
    destino.on('error', (e) => saida.destroy(e))
    destino.pipe(saida)
    destino.write(cab.subarray(ini))
    corpo.pipe(destino)
  }
  corpo.on('data', aoDado)
  corpo.on('error', (e) => saida.destroy(e))
  saida.on('close', () => { if (!corpo.destroyed) corpo.destroy() })
  corpo.on('end', () => { if (!pronto) saida.end() })
  saida.setEncoding('latin1')
  return readline.createInterface({ input: saida, crlfDelay: Infinity })
}
const partes = (l) => l.replace(/^"|"$/g, '').split('";"')

/** Contagens de um estado. linhasEst: arquivos (cada um, linhas em texto), um de cada vez; abrirSimples: abre o Simples depois. */
async function contar(uf, municipios, linhasEst, abrirSimples, { mesRef }) {
  const ano = mesRef.slice(0, 4), anoAnt = String(Number(ano) - 1)
  const cidades = {}
  const nova = () => ({ ativas: 0, matrizes: 0, mei: 0, abertas_ano: 0, fechadas_ano: 0, abertas_ano_ant: 0, fechadas_ano_ant: 0, inaptas: 0, suspensas: 0, setores: {}, abertas_mes: {}, fechadas_mes: {} })
  const ativasBasico = new Map() // cnpj_basico das matrizes ativas → código do município (para contar MEI)
  let linhas = 0
  for await (const linhasArq of linhasEst) {
    for await (const l of linhasArq) {
      if (l.indexOf(`";"${uf}";"`) < 0) continue
      const p = partes(l)
      if (p[19] !== uf) continue
      linhas++
      const mun = p[20]
      const c = (cidades[mun] ||= nova())
      const sit = p[5]
      const inicio = p[10] || ''
      const dataSit = p[6] || ''
      if (inicio.length === 8) {
        const m = inicio.slice(0, 6)
        if (inicio.startsWith(ano)) c.abertas_ano++
        else if (inicio.startsWith(anoAnt)) c.abertas_ano_ant++
        if (m >= `${anoAnt}01`) c.abertas_mes[m] = (c.abertas_mes[m] || 0) + 1
      }
      if (sit === '02') {
        c.ativas++
        if (p[3] === '1') { c.matrizes++; ativasBasico.set(p[0], mun) }
        const s = setorDo(p[11])
        c.setores[s] = (c.setores[s] || 0) + 1
      } else if (sit === '08' && dataSit.length === 8) {
        const m = dataSit.slice(0, 6)
        if (dataSit.startsWith(ano)) c.fechadas_ano++
        else if (dataSit.startsWith(anoAnt)) c.fechadas_ano_ant++
        if (m >= `${anoAnt}01`) c.fechadas_mes[m] = (c.fechadas_mes[m] || 0) + 1
      } else if (sit === '04') c.inaptas++
      else if (sit === '03') c.suspensas++
    }
  }
  if (linhas === 0) throw new Error(`base do CNPJ sem nenhum estabelecimento de ${uf} (formato mudou?)`)
  for await (const l of await abrirSimples()) {
    const p = partes(l)
    if (p[4] !== 'S' || (p[6] && p[6] !== '00000000')) continue
    const mun = ativasBasico.get(p[0])
    if (mun) cidades[mun].mei++
  }
  for (const [cod, c] of Object.entries(cidades)) c.nome = municipios.get(cod) || cod
  return cidades
}

/** Resumo de uma cidade (ou do estado inteiro) a partir das contagens. */
function resumir(cidades, lugar, { mesRef, pasta, nomes = new Map() }) {
  const ano = Number(mesRef.slice(0, 4))
  const somar = (lista) => {
    const t = { ativas: 0, matrizes: 0, mei: 0, abertas_ano: 0, fechadas_ano: 0, abertas_ano_ant: 0, fechadas_ano_ant: 0, inaptas: 0, suspensas: 0, setores: {}, abertas_mes: {}, fechadas_mes: {} }
    for (const c of lista) {
      for (const k of ['ativas', 'matrizes', 'mei', 'abertas_ano', 'fechadas_ano', 'abertas_ano_ant', 'fechadas_ano_ant', 'inaptas', 'suspensas']) t[k] += c[k]
      for (const g of ['setores', 'abertas_mes', 'fechadas_mes']) for (const [k, v] of Object.entries(c[g])) t[g][k] = (t[g][k] || 0) + v
    }
    return t
  }
  // nome da Receita vem sem acento (MACEIO): usa o nome do IBGE quando bate
  const lista = Object.entries(cidades).map(([cod, c]) => ({ cod, ...c, nome: nomes.get(semAcento(c.nome)) || c.nome }))
  let alvo
  if (lugar.tipo === 'municipio') {
    const nome = semAcento(lugar.nome)
    const daCidade = lista.filter((c) => semAcento(c.nome) === nome)
    if (!daCidade.length) throw new Error(`base do CNPJ sem a cidade ${lugar.nome} em ${lugar.uf}`)
    alvo = somar(daCidade)
  } else alvo = somar(lista)
  // meses do ano anterior em diante, até o mês da base (o mês corrente da pasta vem pela metade)
  const meses = [...new Set([...Object.keys(alvo.abertas_mes), ...Object.keys(alvo.fechadas_mes)])].filter((m) => m < mesRef.replace('-', '')).sort().slice(-13)
  const mesesIguais = meses.filter((m) => m.startsWith(String(ano))).length
  const mesmoPeriodoAnt = (g) => Object.entries(alvo[g]).filter(([m]) => m.startsWith(String(ano - 1)) && Number(m.slice(4)) <= mesesIguais).reduce((s, [, v]) => s + v, 0)
  const ranking = lista.map((c) => ({ nome: c.nome, ativas: c.ativas, mei: c.mei, abertas_ano: c.abertas_ano, fechadas_ano: c.fechadas_ano })).sort((a, b) => b.ativas - a.ativas)
  return {
    pasta,
    mes_base: mesRef,
    ano,
    ativas: alvo.ativas,
    matrizes: alvo.matrizes,
    filiais: alvo.ativas - alvo.matrizes,
    mei: alvo.mei,
    mei_pct: alvo.matrizes ? Math.round((alvo.mei / alvo.matrizes) * 1000) / 10 : null,
    inaptas: alvo.inaptas,
    suspensas: alvo.suspensas,
    abertas_ano: alvo.abertas_ano,
    fechadas_ano: alvo.fechadas_ano,
    saldo_ano: alvo.abertas_ano - alvo.fechadas_ano,
    meses_no_ano: mesesIguais,
    abertas_mesmo_periodo_ant: mesmoPeriodoAnt('abertas_mes'),
    fechadas_mesmo_periodo_ant: mesmoPeriodoAnt('fechadas_mes'),
    abertas_ano_ant: alvo.abertas_ano_ant,
    fechadas_ano_ant: alvo.fechadas_ano_ant,
    meses: meses.map((m) => ({ mes: `${m.slice(0, 4)}-${m.slice(4)}`, abertas: alvo.abertas_mes[m] || 0, fechadas: alvo.fechadas_mes[m] || 0 })),
    setores: Object.entries(alvo.setores).map(([nome, n]) => ({ nome, ativas: n })).sort((a, b) => b.ativas - a.ativas),
    cidades_uf: lugar.tipo === 'municipio' ? ranking.slice(0, 10) : ranking.slice(0, 20),
    posicao_uf: lugar.tipo === 'municipio' ? ranking.findIndex((c) => semAcento(c.nome) === semAcento(lugar.nome)) + 1 : null,
    total_cidades_uf: ranking.length,
    periodo_rotulo: `base da Receita de ${mesRef.slice(5)}/${mesRef.slice(0, 4)}; abertas e fechadas em ${ano} até o mês anterior`,
    fonte: 'Receita Federal, dados abertos do CNPJ',
    aviso: 'Contagem por estabelecimento (matriz e filiais). MEI = empresa com opção ativa pelo MEI no Simples Nacional.',
  }
}

let emCurso = null // { pasta, uf, promessa }: as duas instituições do mesmo estado usam a mesma leitura
async function coletarEmpresasCnpj(lugar, { antigo, buscar = fetch } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const raiz = await listar(SHARE, buscar)
  let pasta = null
  for (const p of pastasDoMes(raiz).slice(0, 3)) {
    const its = await listar(`${SHARE}${p}/`, buscar)
    if (pastaCompleta(its)) { pasta = p; break }
  }
  if (!pasta) throw new Error('nenhuma pasta completa do CNPJ nos últimos 3 meses')
  const chaveCache = `${pasta}_${lugar.uf}`
  const cache = antigo && antigo.cache && antigo.cache.chave === chaveCache ? antigo.cache : null
  let cidades
  if (cache && cache.cidades) cidades = cache.cidades
  else {
    if (!emCurso || emCurso.chave !== chaveCache) {
      const ler = async () => {
        const municipios = new Map()
        for await (const l of await linhasDoZip(`${SHARE}${pasta}/Municipios.zip`, buscar)) { const p = partes(l); if (p.length >= 2) municipios.set(p[0], p[1]) }
        // os 10 arquivos de estabelecimentos abrem um de cada vez: o próximo só começa a baixar quando o anterior termina
        async function* estabelecimentos() { for (let i = 0; i < 10; i++) yield await linhasDoZip(`${SHARE}${pasta}/Estabelecimentos${i}.zip`, buscar) }
        return contar(lugar.uf, municipios, estabelecimentos(), () => linhasDoZip(`${SHARE}${pasta}/Simples.zip`, buscar), { mesRef: pasta })
      }
      emCurso = { chave: chaveCache, promessa: ler() }
      emCurso.promessa.catch(() => { emCurso = null })
    }
    cidades = await emCurso.promessa
  }
  const ibge = await require('./federal').cidadesDaUf(lugar.uf).catch(() => [])
  const nomes = new Map(ibge.map((c) => [semAcento(c.nome), c.nome]))
  const r = resumir(cidades, lugar, { mesRef: pasta, pasta, nomes })
  return { ...r, cache: { chave: chaveCache, cidades } }
}

module.exports = { coletarEmpresasCnpj, linhasDoZip, contar, resumir, setorDo, pastasDoMes, pastaCompleta, listar, partes, SHARE }
