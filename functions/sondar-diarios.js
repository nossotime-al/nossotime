/*
 * Só leitura: o miolo das publicações dos Diários, por tipo de título, para ensinar o leitor. Roda à mão em "Robôs no Google
 * Cloud", acao=sondar-diarios. O registro do GitHub é público: número vira 9 e só aparece a palavra que se repete em muitas
 * publicações do mesmo tipo (o modelo do texto); nome de pessoa e de empresa vira _.
 */
const admin = require('firebase-admin')
const { arquivoNoBalde } = require('./diario-textos')
const GRUPOS = {
  al: [/^EXTRATO DE CONTRATO N/i, /^EXTRATO\s*:?\s*N\S*\s*\S+\s*PROCESSO/i, /^EXTRATO DO TERMO DE CONTRATO/i, /^EXTRATO DO \S+ TERMO ADITIVO/i, /^EXTRATO\s*:\s*N\S*\s*\S+\s*CONTRATANTE/i, /^EXTRATO DO TERMO DE FOMENTO/i, /^EXTRATO DA ATA DE REG/i, /^EXTRATO DO \S+ TERMO DE APOST/i],
  maceio: [/^S[ÚU]MULA DO \S+ TERMO ADITIVO/i, /^S[ÚU]MULA DO TERMO DO CONTRATO/i, /^S[ÚU]MULA (?:DO )?(?:\S+ )?TERMO DE APOST/i, /^S[ÚU]MULA DO TERMO DE FOMENTO/i, /^S[ÚU]MULA DO EXTRATO/i],
}
const limpa = (w) => (/\d/.test(w) ? '9' : w)
;(async () => {
  const conta = JSON.parse(process.env.FIREBASE_CONTA)
  admin.initializeApp({ credential: admin.credential.cert(conta) })
  const balde = admin.storage().bucket('timeoperacao-eb6d2-robo')
  await Promise.all(Object.keys(GRUPOS).map(async (d) => {
    const [fs] = await balde.getFiles({ prefix: `diario-textos/${d}/` })
    const ids = fs.map((f) => f.name.split('/').pop().replace('.txt.gz', '')).sort().reverse().slice(0, 260).filter((_, i) => i % 2 === 0)
    const blocos = []
    for (let i = 0; i < ids.length; i += 10) await Promise.all(ids.slice(i, i + 10).map(async (id) => {
      const t = (await arquivoNoBalde(d, balde).ler(id)) || ''
      const ini = [...t.matchAll(/(?:EXTRATO|S[ÚU]MULA)\b[^\n]{0,80}/g)].map((m) => m.index)
      ini.forEach((a, k) => blocos.push(t.slice(a, Math.min(ini[k + 1] || t.length, a + 1800)).replace(/\s+/g, ' ')))
    }))
    for (const g of GRUPOS[d]) {
      const l = blocos.filter((b) => g.test(b) && b.length > 200)
      const em = new Map()
      for (const b of l) for (const w of new Set(b.split(' ').map(limpa))) em.set(w, (em.get(w) || 0) + 1)
      const min = Math.max(8, l.length * 0.08)
      console.log(`== ${d} ${g}: ${l.length}`)
      if (l.length < 12) continue
      for (const p of [0.2, 0.5, 0.8]) console.log(`> ${l[Math.floor(l.length * p)].split(' ').map(limpa).map((w) => (em.get(w) >= min ? w : '_')).join(' ').replace(/(_ ){2,}/g, '_ ').slice(0, 1300)}`)
    }
  }))
  process.exit(0)
})().catch((x) => { console.error(String(x.message || x).slice(0, 300)); process.exit(1) })
