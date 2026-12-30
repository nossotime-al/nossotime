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
    const forma = new Map(); for (const x of conf) { const p = x.trecho.search(/CONTRATAD[AO]|E A EMPRESA|e a empresa/); if (p < 0) continue; const k = x.trecho.slice(p, p + 90).replace(/(?<=.{11})[A-ZÀ-Ú]/g, 'A').replace(/(?<=.{11})[a-zà-ú]/g, 'a').replace(/\d/g, '9').replace(/(A+|a+)/g, (w) => w[0] + w.length); forma.set(k, (forma.get(k) || 0) + 1) }
    console.log(`-- forma: ${[...forma.values()].reduce((a, b) => a + b, 0)}`); for (const [k, v] of [...forma].slice(0, 25)) console.log(`${v} | ${k}`)
    for (const [nome, l] of [['festa', festas], ['para conferir', conf.map((c) => `${c.motivo === 'título fora do padrão' ? 'T' : 'N'} ${c.trecho}`)], ['nome estranho', ex.filter((e) => e.contratada.length > 90 || /MUNIC[ÍI]PIO|SECRETARIA|ESTADO DE/i.test(e.contratada)).map((e) => e.contratada)]]) {
      const em = new Map(); for (const b of l) for (const w of new Set(b.split(' ').map(limpa))) em.set(w, (em.get(w) || 0) + 1)
      const m = new Map(); for (const b of l) { const k = b.split(' ').map(limpa).map((w) => (em.get(w) >= Math.max(5, l.length * 0.01) ? w : '_')).join(' ').replace(/(_ ){2,}/g, '_ '); const g = k.slice(0, 45); const x = m.get(g) || { n: 0, k }; x.n++; m.set(g, x) }
      console.log(`-- ${nome}: ${l.length}`)
      let i = 0
      for (const x of [...m.values()].sort((a, b) => b.n - a.n).slice(0, 28)) console.log(`${x.n} | ${x.k.slice(0, x.n > 15 && i++ < 3 ? 800 : 260)}`)
    }
  }))
  process.exit(0)
})().catch((x) => { console.error(String(x.message || x).slice(0, 300)); process.exit(1) })
