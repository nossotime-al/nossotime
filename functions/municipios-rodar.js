/*
 * Roda o robô dos municípios (municipios.js) dentro do job de São Paulo, com MUNICIPIOS=1 (coleta-sp.sh). Quem chama é a
 * rotina do Google (gcp/rotina.sh), à 1h da manhã de Maceió. FONTES=a,b roda só essas. Fora do Brasil não coleta nada.
 */
if (!process.env.CLOUD_RUN_JOB && process.env.FORA_DO_BRASIL !== '1') { console.log('A coleta dos municípios roda só no Google de São Paulo (dentro do Brasil).'); process.exit(1) }
// antes de abrir as fontes: o arquivo grande serve a todas as cidades (lote.js), e o SISVAN espera todas pedirem
process.env.COLETA_LOTE = '1'
process.env.SISVAN_JUNTAR_MS = process.env.SISVAN_JUNTAR_MS || '90000'
const admin = require('firebase-admin')
const URL_BANCO = 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com'
if (process.env.FIREBASE_CONTA) admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: URL_BANCO })
else admin.initializeApp({ credential: admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: URL_BANCO })
const { FONTES, fecharFilhos } = require('./coleta')
const { rodarMunicipios } = require('./municipios')
process.on('uncaughtException', (x) => console.error(`erro solto de uma fonte (continua): ${String((x && x.stack) || x).slice(0, 400)}`))
process.on('unhandledRejection', (x) => console.error(`promessa sem tratamento (continua): ${String((x && x.message) || x).slice(0, 300)}`))
const t0 = Date.now(), PRAZO_MIN = Number(process.env.MUNICIPIOS_PRAZO_MIN || 75)
const so = String(process.env.FONTES || '').split(',').filter(Boolean)
const fim = (cod) => { fecharFilhos(); console.log(`Municípios: terminou em ${Math.round((Date.now() - t0) / 60e3)} min.`); process.exit(cod) }
// o job é cortado em 90 minutos: se algo pendurar, fecha antes, com o que já gravou
setTimeout(() => { console.log('Municípios: chegou perto do limite do job e fechou.'); fim(0) }, (PRAZO_MIN + 11) * 60e3)
rodarMunicipios({ db: () => admin.database(), ate: t0 + PRAZO_MIN * 60e3, ...(so.length ? { fontes: FONTES.filter((f) => so.includes(f.id)) } : {}) })
  .then(() => fim(0), (x) => { console.error(x); fim(1) })
