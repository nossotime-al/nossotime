/*
 * Texto dos Diários Oficiais guardado e relido (dono 29/12: "guarde o texto de cada diário", "Quero zero custos pra tudo",
 * "Não gostei dessa notícia que ele pula quando não entende").
 *
 * Onde fica: no balde dos robôs (gs://timeoperacao-eb6d2-robo/diario-textos/<diário>/<edição>.txt.gz), fechado, nos Estados
 * Unidos (us-central1), dentro dos 5 GB grátis por mês do Google. Só o texto, compactado, nunca o PDF. LIMITE_BYTES para
 * antes de encostar no grátis.
 *
 * Quem relê: um serviço de fundo DENTRO da rodada do pente-fino que já existe, enquanto ela espera o PNCP e os portais.
 * Quando a rodada acaba, ele para e continua na próxima. Não cria robô, despertador nem job.
 *  1) edição já lida que ainda não tem o texto guardado ou foi lida por uma versão antiga do leitor (VERSAO_LEITOR):
 *     usa o texto guardado; se não há, baixa uma vez, guarda e lê de novo. Melhorou o leitor? Some 1 na versão e tudo é relido;
 *  2) as edições de antes de dez/2025, até 2020, só para o arquivo (não entram na Mesa nem viram alerta), têm rodada própria,
 *     todo dia às 8h e às 16h, até concluir: diarios-antigos.js.
 */
const zlib = require('zlib')
const crypto = require('crypto')
const BALDE = 'timeoperacao-eb6d2-robo'
const PASTA = 'diario-textos'
const LIMITE_BYTES = 3e9
const DESDE = '2020-01-01'
const VAZIAS_MAX = 400 // tantas edições seguidas sem arquivo: o site não tem mais antigas
const MEM_MAX = 1200 // MB: o job do pente-fino tem 3 GiB e a análise do fim da rodada chega a 1,4 GB
const DIA_MS = 864e5
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const memoriaMb = () => Math.round(process.memoryUsage().rss / 1048576)
const limpo = (x) => JSON.parse(JSON.stringify(x))

/** Arquivo dos textos no balde. ler devolve null quando não há; gravar devolve o tamanho guardado. */
function arquivoNoBalde(diario, balde) {
  const b = balde || require('firebase-admin').storage().bucket(BALDE)
  const f = (id) => b.file(`${PASTA}/${diario}/${id}.txt.gz`)
  return {
    async ler(id) {
      try { const [buf] = await f(id).download({ decompress: false }); return zlib.gunzipSync(buf).toString('utf8') } catch (e) { if (e && e.code === 404) return null; throw e }
    },
    async gravar(id, texto) {
      const buf = zlib.gzipSync(Buffer.from(String(texto), 'utf8'), { level: 9 })
      await f(id).save(buf, { resumable: false, contentType: 'application/gzip' })
      return buf.length
    },
  }
}
/** Nome do texto de uma edição do Diário do Município (o endereço do PDF é o que identifica a edição). */
const idDaUrl = (dia, url) => `${dia}-${crypto.createHash('sha1').update(String(url)).digest('hex').slice(0, 10)}`
const diaDeMaceio = (ms) => new Date(ms - 3 * 3600e3).toISOString().slice(0, 10)
/** Já procurou edição nova hoje, e deu certo? (dono 29/12: "só uma vez por dia"; se falhou, a próxima rodada tenta) */
const jaViuHoje = (cache, agora = Date.now()) => Boolean(cache && cache.visto_em) && diaDeMaceio(cache.visto_em) === diaDeMaceio(agora)

/**
 * O serviço de fundo. fonte = { pendentes(): [{ id, pegar(), gravar(leitura) }], antigos?: { proximo(estado), ... } }.
 * estado = { bytes, antigos: {...} } guardado por salvarEstado. Nunca lança.
 */
async function relerDeFundo({ nome, arquivo, versao, lerEdicao, lerTexto, pendentes, antigos, estado = {}, salvarEstado = async () => {}, parar = () => false, pausa = 800, memMax = MEM_MAX, _mem = memoriaMb }) {
  const e = { bytes: Number(estado.bytes) || 0, textos: Number(estado.textos) || 0, antigos: { ...(estado.antigos || {}) } }
  let relidas = 0, baixadas = 0, falhas = 0, antigas = 0, motivo = ''
  const erros = [] // as que não abriram, com o motivo do site
  const anotar = (id, x) => { falhas++; if (erros.length < 5) erros.push(`${id}: ${String((x && x.message) || x).slice(0, 80)}`) }
  const deve = () => { if (parar()) return false; if (_mem() > memMax) { motivo = 'memória'; return false } if (falhas >= 5) { motivo = 'o site falhou 5 vezes'; return false } return true }
  const guardar = async (id, tx) => {
    if (e.bytes >= LIMITE_BYTES) { motivo = 'limite do espaço grátis'; return false }
    e.bytes += await arquivo.gravar(id, tx); e.textos++
    return true
  }
  try {
    for (const p of pendentes) {
      if (!deve()) break
      try {
        let tx = p.tem_texto ? await arquivo.ler(p.id) : null
        let guardado = tx !== null
        if (tx === null) { tx = await lerTexto(await p.pegar()); baixadas++; guardado = await guardar(p.id, tx); await espera(pausa) }
        await p.gravar({ ...lerEdicao(tx), v: versao, ...(guardado ? { txt: true } : {}) })
        relidas++
        if (relidas % 10 === 0) await salvarEstado(limpo(e))
      } catch (x) { anotar(p.id, x) }
    }
    // edição que não abre não segura o arquivo das antigas; volta na próxima rodada
    const terminou = relidas + falhas >= pendentes.length
    // a que falha 3 vezes não trava as outras: fica anotada em puladas e é tentada de novo no fim. Três seguidas assim é o
    // site fora do ar: volta para onde estava e continua na próxima vez, sem anotar nada
    const guardarAchadas = async (r) => { for (const a of r.achadas) { await guardar(a.id, await lerTexto(a.buf)); antigas++ } }
    let bom = limpo(e.antigos), naMesma = 0, puladasSeguidas = 0
    while (antigos && terminou && !e.antigos.acabou && !e.antigos.fim && e.bytes < LIMITE_BYTES && deve()) {
      try {
        const r = await antigos(e.antigos) // { achadas: [{ id, buf }], estado } ou null quando acabou
        if (!r) { e.antigos.acabou = true; break }
        await guardarAchadas(r)
        const vazias = r.achadas.length ? 0 : (Number(e.antigos.vazias) || 0) + 1
        e.antigos = { ...e.antigos, ...r.estado, vazias, n: (Number(e.antigos.n) || 0) + r.achadas.length }
        if (vazias >= VAZIAS_MAX) { e.antigos.acabou = true; e.antigos.sem_mais = true }
        bom = limpo(e.antigos); naMesma = 0; puladasSeguidas = 0
        await salvarEstado(limpo(e))
      } catch {
        if (++naMesma >= 3) {
          naMesma = 0
          if (++puladasSeguidas >= 3) { e.antigos = bom; motivo = 'o site não abriu'; break }
          const r = await antigos({ ...e.antigos, pular: true })
          e.antigos = { ...e.antigos, ...(r ? r.estado : {}), puladas: [...(e.antigos.puladas || []), { id: e.antigos.id || 0, dia: e.antigos.dia || '', vezes: 0 }] }
        }
      }
      await espera(pausa)
    }
    if (antigos && e.antigos.acabou && !e.antigos.fim) {
      const ficam = []
      for (const p of e.antigos.puladas || []) {
        if (p.vezes >= 3 || !deve()) { ficam.push(p); continue }
        try { const r = await antigos({ id: p.id, dia: p.dia }); if (r) { await guardarAchadas(r); e.antigos.n = (Number(e.antigos.n) || 0) + r.achadas.length } } catch { ficam.push({ ...p, vezes: p.vezes + 1 }) }
        await espera(pausa)
      }
      e.antigos.puladas = ficam
      if (ficam.every((p) => p.vezes >= 3)) e.antigos.fim = true
    }
    await salvarEstado(limpo(e))
  } catch (x) { motivo = String((x && x.message) || x).slice(0, 100) }
  console.log(`[pente_fino] ${nome}, textos: ${relidas} de ${pendentes.length} edições relidas (${baixadas} baixadas), ${antigas} de antes de dez/2025, ${e.textos} textos guardados em ${Math.round(e.bytes / 1e6)} MB${e.antigos.dia ? `, arquivo até ${e.antigos.dia}` : ''}${e.antigos.fim ? ' (concluído)' : ''}${(e.antigos.puladas || []).length ? `, ${e.antigos.puladas.length} antigas não abriram` : ''}${falhas ? `, ${falhas} falhas (${erros.join('; ')})` : ''}${motivo ? `, parou: ${motivo}` : ''}`)
  return { relidas, baixadas, antigas, falhas, estado: e }
}

module.exports = { BALDE, PASTA, LIMITE_BYTES, DESDE, VAZIAS_MAX, DIA_MS, arquivoNoBalde, idDaUrl, jaViuHoje, relerDeFundo }
