/*
 * Robô de arquivos (dono 19/12: "tudo que ele não conseguir coletar, ele baixa no ambiente e lê e joga no site, depois
 * pra não deixar o ambiente muito carregado ele apaga o que não é mais útil" / "o ambiente pode ser dentro do Time ADM" /
 * "não só esse dado, todo dado que tiver dificuldades").
 *
 * Para fonte que não tem API (só PDF ou planilha no site do governo):
 *  1) baixa o arquivo para uma pasta própria do robô (no disco da coleta, no Brasil);
 *  2) entrega o arquivo para o leitor da fonte, que tira os números;
 *  3) APAGA o arquivo, deu certo ou não (só os números lidos ficam no banco);
 *  4) anota no registro do Time ADM (timeadm/robo_arquivos): qual arquivo, de onde, tamanho, se leu, o que leu e quando apagou.
 * Arquivo que sobrar de uma rodada que caiu no meio é apagado na próxima (limparPasta).
 *
 * Uso numa fonte nova: await baixarLerApagar({ fonte: 'minha_fonte', url, ler: async (buf) => ({ ...números }) })
 */
const fs = require('fs')
const os = require('os')
const path = require('path')
const { emLote, umaPorLote } = require('./lote')

const PASTA = path.join(os.tmpdir(), 'robo-arquivos')
const MAX_REGISTRO = 200
const LIMITE_BYTES = 150 * 1024 * 1024 // 20/12: a cobertura do MapBiomas por cidade já tem 78 MB

function banco() {
  try {
    const admin = require('firebase-admin')
    return admin.apps && admin.apps.length ? admin.database() : null
  } catch { return null }
}

/** Anota no registro do Time ADM. Nunca derruba a coleta. */
async function anotar(item) {
  const db = banco()
  if (!db || emLote()) return // no lote dos municípios o mesmo arquivo serve a todos: 102 anotações iguais encheriam o registro
  try {
    await db.ref('timeadm/robo_arquivos/registro').push(item)
    await db.ref(`timeadm/robo_arquivos/fontes/${item.fonte}`).set(item)
    const s = await db.ref('timeadm/robo_arquivos/registro').orderByKey().get()
    const chaves = Object.keys(s.val() || {})
    if (chaves.length > MAX_REGISTRO) {
      const u = {}
      for (const k of chaves.slice(0, chaves.length - MAX_REGISTRO)) u[k] = null
      await db.ref('timeadm/robo_arquivos/registro').update(u)
    }
  } catch { /* registro é só para acompanhar */ }
}

/** Apaga o que sobrou de rodadas anteriores (mais de 1 hora). Devolve quantos apagou. */
function limparPasta(agora = Date.now()) {
  let n = 0
  try {
    for (const nome of fs.readdirSync(PASTA)) {
      const p = path.join(PASTA, nome)
      try { if (agora - fs.statSync(p).mtimeMs > 3600e3) { fs.unlinkSync(p); n++ } } catch { /* já foi */ }
    }
  } catch { /* pasta ainda não existe */ }
  return n
}

const nomeDoArquivo = (url) => decodeURIComponent(String(url).split('?')[0].split('/').pop() || 'arquivo').replace(/[^\w.\-]+/g, '_').slice(-120)

async function baixar(url, { tentativas = 3, prazoMs = 120000, buscar = fetch } = {}) {
  let erro
  for (let i = 0; i < tentativas; i++) {
    try {
      const r = await buscar(url, { signal: AbortSignal.timeout(prazoMs), headers: { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' } })
      if (!r.ok) throw new Error(`O site respondeu ${r.status}`)
      const buf = Buffer.from(await r.arrayBuffer())
      if (buf.length > LIMITE_BYTES) throw new Error('Arquivo grande demais para o robô')
      return buf
    } catch (x) { erro = x; if (i < tentativas - 1) await new Promise((ok) => setTimeout(ok, 2000 + 1000 * i)) }
  }
  throw erro
}

/**
 * Baixa, lê e apaga. ler(buf, caminho) devolve os números; resumo(numeros) é o texto curto que vai para o registro.
 * Devolve o que o leitor devolveu. O arquivo nunca fica no disco depois daqui.
 */
async function baixarLerApagar({ fonte, url, ler, resumo, buscar, tentativas = 8 }) {
  limparPasta()
  fs.mkdirSync(PASTA, { recursive: true })
  const arquivo = nomeDoArquivo(url)
  const caminho = path.join(PASTA, `${Date.now()}-${arquivo}`)
  const item = { fonte, arquivo, url, baixado_em: null, bytes: 0, lido: false, apagado_em: null }
  try {
    const buf = await umaPorLote(url, () => baixar(url, { buscar, tentativas }))
    fs.writeFileSync(caminho, buf)
    item.baixado_em = Date.now()
    item.bytes = buf.length
    const numeros = await ler(buf, caminho)
    item.lido = true
    if (resumo) { try { item.resumo = String(resumo(numeros)).slice(0, 300) } catch { /* sem resumo */ } }
    return numeros
  } catch (x) {
    item.erro = String(x.message || x).slice(0, 300)
    throw x
  } finally {
    try { fs.unlinkSync(caminho) } catch { /* não chegou a gravar */ }
    item.apagado_em = Date.now()
    item.apagado = !fs.existsSync(caminho)
    await anotar(item)
  }
}

/** Texto do PDF com posição de cada pedaço: [{ pagina, s, x, y }] (y cresce para cima, como no PDF). */
async function pedacosDoPdf(buf, { paginas } = {}) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await getDocument({ data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: false, verbosity: 0 }).promise
  const saida = []
  const ate = Math.min(doc.numPages, paginas || doc.numPages)
  for (let i = 1; i <= ate; i++) {
    const tc = await (await doc.getPage(i)).getTextContent()
    for (const it of tc.items) {
      const s = String(it.str || '').replace(/\s+/g, ' ').trim()
      if (s) saida.push({ pagina: i, s, x: it.transform[4], y: it.transform[5] })
    }
  }
  await Promise.resolve(doc.cleanup && doc.cleanup()).catch(() => undefined)
  return saida
}

module.exports = { baixarLerApagar, baixar, limparPasta, pedacosDoPdf, nomeDoArquivo, PASTA, _paraTeste: { anotar, baixar } }
