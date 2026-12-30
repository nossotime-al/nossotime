/*
 * Só leitura: o miolo das publicações dos Diários, por tipo de título, para ensinar o leitor. Roda à mão em "Robôs no Google
 * Cloud", acao=sondar-diarios. O registro do GitHub é público: número vira 9 e só aparece a palavra que se repete em muitas
 * publicações do mesmo tipo (o modelo do texto); nome de pessoa e de empresa vira _.
 */
const admin = require('firebase-admin')
const { arquivoNoBalde } = require('./diario-textos')
const limpa = (w) => (/\d/.test(w) ? '9' : w)
const { lerEdicao, contratosDoDiario } = require('./pente-fino-diario')
;(async () => {
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
  const balde = admin.storage().bucket('timeoperacao-eb6d2-robo')
  await Promise.all(['al', 'maceio'].map(async (d) => {
    const [fs] = await balde.getFiles({ prefix: `diario-textos/${d}/` })
    // só dez/2025 para cá
    const ids = fs.map((f) => f.name.split('/').pop().replace('.txt.gz', '')).filter((id) => (d === 'al' ? Number(id) >= 51173 : id >= '2025-12-01')).sort()
    const ex = [], conf = []
    for (let i = 0; i < ids.length; i += 12) await Promise.all(ids.slice(i, i + 12).map(async (id) => { const r = lerEdicao((await arquivoNoBalde(d, balde).ler(id)) || '', 1500); ex.push(...r.extratos); conf.push(...r.conferir) }))
    const n = (f) => ex.filter(f).length, tipos = {}; for (const e of ex) tipos[e.tipo] = (tipos[e.tipo] || 0) + 1
    console.log(`== ${d}: ${ids.length} edições, ${ex.length} extratos ${JSON.stringify(tipos)}, ${conf.length} para conferir, ${contratosDoDiario({ ok: true, extratos: ex, fiscais: [] }).length} contratos`)
    console.log(`com número ${n((e) => e.numero)}, com CNPJ ${n((e) => e.cnpj)}, com valor ${n((e) => e.valor)}, com objeto ${n((e) => e.objeto)}; nome parece empresa ${n((e) => /LTDA|EIRELI|EPP|\bME\b|S\.?\/?A\b|ASSOCIA|INSTITUT|COOPERATIV|FUNDA/i.test(e.contratada))}; nome com mais de 90 letras ${n((e) => e.contratada.length > 90)}; nome de órgão ${n((e) => /MUNIC[ÍI]PIO|SECRETARIA|ESTADO DE/i.test(e.contratada))}`)
    // os alertas de contrato que o pente-fino daria com a leitura guardada hoje e com esta
    const { comprasDoPortal } = require('./pente-fino-portal')
    const c = (await admin.database().ref(d === 'al' ? 'pentefino_cache/governo-de-alagoas/diario/edicoes' : 'pentefino_cache/prefeitura-maceio/diario_municipio/dias').get()).val() || {}
    const antes = (d === 'al' ? Object.values(c) : Object.values(c).flatMap((x) => Object.values(x.edicoes || {}))).flatMap((e) => Object.values(e.extratos || {}))
    let festas = []
    for (const [q, l] of [['antes', antes], ['agora', ex]]) {
      const cs = contratosDoDiario({ ok: true, extratos: l, fiscais: [] }), a = {}
      const r = comprasDoPortal({ ok: true, contratos: cs, link: '', pagos: {} }, d === 'al' ? { tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL' } : { tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, {})
      for (const x of r.compras) for (const f of x.extra) a[f.nome] = (a[f.nome] || 0) + 1
      if (q === 'agora') festas = r.compras.filter((x) => x.extra.some((f) => /Festa/.test(f.nome))).map((x) => `${x.sec_nome} | ${x.objeto}`)
      console.log(`alertas ${q}: ${cs.length} contratos, soma ${Math.round(cs.reduce((t, x) => t + x.valor, 0) / 1e6)} mi, maior ${Math.round(Math.max(0, ...cs.map((x) => x.valor)) / 1e6)} mi, ${Object.entries(a).map(([k, v]) => `${k}=${v}`).join(', ')}`)
    }
    // publicação repetida (republicada por erro) somando duas vezes no mesmo contrato, e os grupos de compra picada
    const vis = new Map(); let rep = 0, repV = 0
    for (const e of ex) { if (!e.valor || !e.numero) continue; const k = `${e.numero}|${e.contratada}|${e.tipo}|${e.valor}`; if (vis.has(k)) { rep++; repV += e.valor } vis.set(k, 1) }
    console.log(`repetidas: ${rep} publicações, ${Math.round(repV / 1e6)} mi`)
    const cs = contratosDoDiario({ ok: true, extratos: ex, fiscais: [] }), porCod = new Map(cs.map((x) => [String(x.cod), x]))
    const r2 = comprasDoPortal({ ok: true, contratos: cs, link: '', pagos: {} }, d === 'al' ? { tipo: 'estado', codigo: '27', nome: 'Alagoas', uf: 'AL' } : { tipo: 'municipio', codigo: '2704302', nome: 'Maceió', uf: 'AL' }, {})
    const pic = r2.compras.filter((x) => x.extra.some((f) => /picada/i.test(f.nome)))
    const palavras = new Map(); for (const e of ex) for (const w of new Set(e.objeto.split(' '))) palavras.set(w, (palavras.get(w) || 0) + 1)
    console.log(`-- picada: ${pic.length}, cod repetido ${cs.length - porCod.size}`)
    for (const x of pic) { const g = [x.id.slice(7), ...(x.juntos || [])].map((c) => porCod.get(c)).filter(Boolean); console.log(`${g.length} | ${String(g[0].orgao).slice(0, 60)} | ${g.map((c) => `${c.numero || 's/n'}=${Math.round(c.valor)}@${(c.assinado || '').slice(5)}`).slice(0, 6).join(' ')} | ${g[0].objeto.split(' ').map((w) => (palavras.get(w) >= 8 ? w : '_')).join(' ').slice(0, 170)}`) }
  }))
  process.exit(0)
})().catch((x) => { console.error(String(x.message || x).slice(0, 300)); process.exit(1) })
