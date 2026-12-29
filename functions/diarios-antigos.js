/*
 * Só os Diários Oficiais antigos, de 2020 a nov/2025 (dono 29/12: "Deixe ele fazendo finais de semana tbm até concluir tudo,
 * somente esse que vai ler de 2020 pra cá"; "Ler 6 meses por dia tá bom"; no cartão das 17h46: "Todo dia, até terminar", com o feriado de 1º/1).
 *
 * Todo dia, às 8h e às 16h (dono: "terminar tudo dia 5 de janeiro"), até concluir, a rotina do
 * Google (gcp/rotina.sh) liga o job pequeno de São Paulo só com esta parte: guarda o texto de até 6 meses de cada diário e
 * para. É uma rodada separada (dono: "Coloque uma rodada só pra ele fazer isso diferente daquela da 6"): as das 6h, 13h e 20h não leem os antigos. Não roda o pente-fino, não mexe na Mesa e não manda alerta. Concluiu, a rotina não liga mais.
 *
 * No tempo que sobra, relê as edições de dez/2025 para cá que ainda não têm o texto guardado (ou foram lidas por um leitor
 * antigo). 29/12, 20h: a rodada do pente-fino passou a durar 3 minutos e só dava para reler 7 edições de cada vez.
 *
 * node diarios-antigos.js          lê (só no job de São Paulo)
 * node diarios-antigos.js --falta  escreve DISPARAR se ainda falta algum
 */
const textos = require('./diario-textos')
const diario = require('./pente-fino-diario')
const sigpub = require('./pente-fino-sigpub')
const PRAZO_MS = 75 * 60e3 // o job para em 90 minutos
const EM_SAO_PAULO = ['pente-fino-sp', 'coleta-dados-sp']
const DIAS_POR_VEZ = 183
const POUCAS = 10 // estas a rodada do pente-fino resolve; não vale ligar o job só por elas
const MEM_MB = 2200 // aqui não roda a análise do pente-fino; o job tem 3 GiB
const slug = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** Os diários dos clientes que ainda têm edição antiga para guardar ou edição nova para reler: [{ inst, nome, pasta, antigos, pendentes, estado }]. */
async function oQueFalta(db, insts, buscar = fetch) {
  const lista = []
  for (const inst of insts) {
    const val = async (c) => (await db.ref(c).get()).val()
    const estado = (await val(`pentefino_cache/${inst}/diario_textos`)) || {}
    const fim = Boolean(estado.antigos && estado.antigos.fim)
    if (Number(estado.bytes) >= textos.LIMITE_BYTES) continue
    const velha = Number(await val(`pentefino_cache/${inst}/diario/mais_velha_janela`)) || 0
    const cidade = slug(await val(`pentefino/${inst}/lugar/nome`))
    const gravar = (c, l) => db.ref(`pentefino_cache/${inst}/${c}`).set(JSON.parse(JSON.stringify(l)))
    let x = null
    if (velha) {
      const pegar = diario.baixarEdicao(buscar)
      x = { nome: 'Diário Oficial de Alagoas', pasta: 'al', antigos: diario.antigosDoDiario(velha, textos.DESDE, pegar),
        pendentes: diario.pendentesDoDiario((await val(`pentefino_cache/${inst}/diario/edicoes`)) || {}, { pegar, gravar: (id, l) => gravar(`diario/edicoes/${id}`, l) }) }
    } else if (sigpub.DIARIOS[cidade]) {
      x = { nome: sigpub.DIARIOS[cidade].nome, pasta: cidade, antigos: sigpub.antigosDoSigpub(cidade, textos.DESDE, buscar),
        pendentes: sigpub.pendentesDoSigpub((await val(`pentefino_cache/${inst}/diario_municipio/dias`)) || {}, { pegar: sigpub.baixarPdf(buscar), gravar: (dia, k, l) => gravar(`diario_municipio/dias/${dia}/edicoes/${k}`, l) }) }
    }
    if (x && (!fim || x.pendentes.length > POUCAS)) lista.push({ inst, estado, ...x, ...(fim ? { antigos: null } : {}) })
  }
  return lista
}
/** Até 6 meses dos antigos e, no tempo que sobrar, a releitura dos de dez/2025 para cá. */
async function lerDiario(db, x, op = {}) {
  const r = x.antigos ? await lerAntigos(db, x, op) : null
  const { ate = Date.now() + PRAZO_MS, arquivo = textos.arquivoNoBalde(x.pasta), lerTexto = diario.textoDoPdf, ...extra } = op
  if (!x.pendentes.length || Date.now() > ate) return { antigos: r, releitura: null }
  const releitura = await textos.relerDeFundo({ nome: `${x.nome} (releitura)`, arquivo, versao: diario.VERSAO_LEITOR, lerEdicao: diario.lerEdicao, lerTexto, pendentes: x.pendentes, estado: r ? r.estado : x.estado, memMax: MEM_MB,
    parar: () => Date.now() > ate, salvarEstado: (e) => db.ref(`pentefino_cache/${x.inst}/diario_textos`).update({ bytes: e.bytes, textos: e.textos }), ...extra })
  return { antigos: r, releitura }
}
/** Lê até 6 meses de um diário, ou até o prazo. */
async function lerAntigos(db, x, { ate = Date.now() + PRAZO_MS, arquivo = textos.arquivoNoBalde(x.pasta), lerTexto = diario.textoDoPdf, ...extra } = {}) {
  let dia = (x.estado.antigos && x.estado.antigos.dia) || sigpub.INICIO
  const limite = new Date(Date.parse(dia) - DIAS_POR_VEZ * textos.DIA_MS).toISOString().slice(0, 10)
  return textos.relerDeFundo({ nome: x.nome, arquivo, versao: diario.VERSAO_LEITOR, lerEdicao: diario.lerEdicao, lerTexto, pendentes: [], antigos: x.antigos, estado: x.estado, memMax: MEM_MB,
    parar: () => Date.now() > ate || dia <= limite,
    salvarEstado: async (e) => { dia = e.antigos.dia || dia; await db.ref(`pentefino_cache/${x.inst}/diario_textos`).set(e) }, ...extra })
}

module.exports = { DIAS_POR_VEZ, PRAZO_MS, POUCAS, oQueFalta, lerAntigos, lerDiario }

if (require.main === module) {
  const falta = process.argv.includes('--falta')
  // a leitura só roda dentro do Brasil (job de São Paulo); --falta só olha o banco
  if (!falta && !EM_SAO_PAULO.includes(process.env.CLOUD_RUN_JOB)) { console.log('Os diários antigos só são lidos no Google de São Paulo.'); process.exit(1) }
  const admin = require('firebase-admin')
  const URL_BANCO = 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com'
  admin.initializeApp({ credential: admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: URL_BANCO })
  ;(async () => {
    const t0 = Date.now(), db = admin.database()
    const { access_token: tok } = await admin.app().options.credential.getAccessToken()
    const r = await fetch(`${URL_BANCO}/pentefino.json?shallow=true`, { headers: { Authorization: `Bearer ${tok}` } })
    if (!r.ok) throw new Error(`banco: HTTP ${r.status}`)
    const lista = await oQueFalta(db, Object.keys((await r.json()) || {}))
    console.log(`diários antigos: ${lista.length ? `falta ${lista.map((x) => `${x.nome} (${x.antigos ? (x.estado.antigos && x.estado.antigos.dia) || 'do começo' : 'antigos concluídos'}, ${x.pendentes.length} para reler)`).join(' e ')}` : 'concluídos'}`)
    if (falta) { if (lista.length) console.log('DISPARAR'); process.exit(0) }
    await Promise.all(lista.map((x) => lerDiario(db, x, { ate: t0 + PRAZO_MS })))
    console.log(`diários antigos: terminou em ${Math.round((Date.now() - t0) / 60e3)} min`)
    process.exit(0)
  })().catch((x) => { console.error(`diários antigos: ${String((x && x.message) || x).slice(0, 300)}`); process.exit(1) })
}
