/*
 * Só leitura: o que está na lista "para conferir" dos Diários, por tipo de título (para ensinar o leitor). Roda à mão em
 * "Robôs no Google Cloud", acao=sondar-diarios. O registro do GitHub é público: números viram 9 e só sai o que está em volta
 * dos rótulos, sem nome de pessoa.
 */
const admin = require('firebase-admin')
const URL_BANCO = 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com'
const PALAVRAS = /^(EXTRATO|S[ÚU]MULA|D[OAE]S?|CONTRATO|CONTRATUAL|CONTRATOS|TERMO|ADITIVO|ADITIVOS|APOSTILAMENTO|DISPENSA|INEXIGIBILIDADE|LICITA[ÇC][ÃA]O|CONV[ÊE]NIO|FOMENTO|COLABORA[ÇC][ÃA]O|COOPERA[ÇC][ÃA]O|T[ÉE]CNICA|ATA|REGISTRO|PRE[ÇC]OS?|CONTRATA[ÇC][ÃA]O|DIRETA|RESCIS[ÃA]O|RATIFICA[ÇC][ÃA]O|LOCA[ÇC][ÃA]O|DISTRATO|PRORROGA[ÇC][ÃA]O|PORTARIA|DECIS[ÃA]O|PROCESSO|ADMINISTRATIVO|N[º°O.]*|PARTES?|CONTRATANTES?|CONTRATAD[OA]S?|OBJETO|VALOR|VIG[ÊE]NCIA|EMPRESA|FORNECEDOR(?:A|ES)?|BENEFICI[ÁA]RI[OA]S?|CREDENCIAMENTO|CREDENCIAD[OA]S?|CNPJ|CPF|FUNDAMENTO|LEGAL|PRIMEIRO|SEGUNDO|TERCEIRO|QUARTO|QUINTO|SEXTO|SIGNAT[ÁA]RIOS?|INTERESSAD[OA]S?|CONVENENTES?|CONCEDENTE|LOCADOR[A]?|LOCAT[ÁA]RI[OA]|EDITAL|AVISO|RESULTADO|HOMOLOGA[ÇC][ÃA]O|PREG[ÃA]O|ELETR[ÔO]NICO|NOTA|EMPENHO|ORDEM|SERVI[ÇC]OS?|FORNECIMENTO|COMPRA|DATA|ASSINATURA|PRAZO|LTDA|EIRELI|EPP|ME|S\/A|SELECIONAD[OA]|PRESTADOR|PRESTADORA|PERMISS[ÃA]O|CESS[ÃA]O|USO|ACORDO|ADES[ÃA]O|TEMPOR[ÁA]RI[OA]|DETERMINADO|R\$|SERVIDOR(?:A|ES)?|PROFESSOR(?:A|ES)?)[:.,;\-–]*$/i
const molde = (t, n) => String(t || '').split(/\s+/).slice(0, n).map((w) => (PALAVRAS.test(w) ? w.toUpperCase() : /\d/.test(w) ? '9' : '_')).join(' ').replace(/(_ ?)+/g, '_ ').replace(/(9 ?)+/g, '9 ').trim()
const conta = (l) => { const m = new Map(); for (const k of l) m.set(k, (m.get(k) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]) }
;(async () => {
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: URL_BANCO })
  const db = admin.database()
  for (const [inst, c, eds] of [['governo-de-alagoas', 'diario/edicoes', (v) => Object.values(v)], ['prefeitura-maceio', 'diario_municipio/dias', (v) => Object.values(v).flatMap((d) => Object.values(d.edicoes || {}))]]) {
    const l = eds((await db.ref(`pentefino_cache/${inst}/${c}`).get()).val() || {}).flatMap((e) => Object.values(e.conferir || {}))
    console.log(`== ${inst}: ${l.length}`)
    for (const [k, n] of conta(l.map((x) => x.motivo))) console.log(`motivo ${n}: ${k}`)
    for (const [k, n] of conta(l.map((x) => molde(x.trecho, 6))).slice(0, 45)) console.log(`${n} | ${k}`)
    console.log('-- por dentro')
    for (const [k, n] of conta(l.map((x) => molde(x.trecho, 28))).slice(0, 25)) console.log(`${n} | ${k}`)
  }
  process.exit(0)
})().catch((x) => { console.error(String(x.message || x).slice(0, 300)); process.exit(1) })
