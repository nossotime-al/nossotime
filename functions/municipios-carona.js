/*
 * A carona dos municípios (municipios.js) na coleta das 6h de São Paulo. Dono 28/12: "Não quero com esses custos não. Veja aí
 * como pode rodar com aquela outra coleta de São Paulo... uma vez por semana, 2 vezes por semana, enfim, todo dia não".
 *
 * Medido em 28/12: a coleta das 6h fica ligada de 15 a 30 minutos usando 0,4 de 8 GB, quase sempre esperando os sites. O robô
 * dos municípios usa essa espera: começa com ela, no primeiro dia de coleta da semana e na quarta (feriado empurra para o dia seguinte), e é fechado quando ela termina. O computador do
 * Google não fica ligado nem um minuto a mais por causa dele.
 * É um processo à parte, com menos prioridade e pouca memória: se faltar memória, morre ele, nunca a coleta das 6h.
 *
 * Este arquivo é dos dois lados: comecar() é chamado por coleta-rodar.js; aberto como processo, ele roda o robô.
 */
const { primeiroDesde } = require('./dia-de-coleta')
const DIAS_DA_SEMANA = [1, 3] // segunda e quarta, em Maceió
const diaDaCarona = (agora = Date.now()) => process.env.MUNICIPIOS_HOJE === '1' || DIAS_DA_SEMANA.some((d) => primeiroDesde(d, agora))

/** Abre o robô dos municípios. emCurso() = fontes que a coleta das 6h está lendo agora. Devolve { parar }. */
function comecar({ emCurso, abrir = require('child_process').fork, log = console.log }) {
  const parado = { parar() {} }
  let filho
  try {
    filho = abrir(__filename, [], { execArgv: ['--max-old-space-size=1024'], env: { ...process.env, NODE_OPTIONS: '', COLETA_LOTE: '1', COLETA_FILHO_MB: '2048' } })
  } catch (x) { log(`municípios: não começou (${x.message})`); return parado }
  const avisar = () => { try { if (filho.connected) filho.send({ emCurso: emCurso() }) } catch { /* já fechou */ } }
  filho.on('error', (x) => log(`municípios: ${x.message}`))
  filho.on('exit', (cod, sinal) => { clearInterval(t); if (cod) log(`municípios: parou sozinho (código ${cod}); a coleta das 6h continua`); else if (sinal && sinal !== 'SIGKILL') log(`municípios: parou (${sinal})`) })
  const t = setInterval(avisar, 3000); if (t.unref) t.unref()
  avisar()
  return { parar() { clearInterval(t); try { filho.kill('SIGKILL') } catch { /* já parou */ } } }
}

/** A coleta das 6h passa na frente: não disputa a mesma fonte, nem o TABNET, nem a memória dos arquivos grandes. */
function podeIr(f, pesada, emCurso, { FILAS, PESADAS }) {
  if (emCurso.includes(f.id) && f.id !== 'pni') return false
  if (FILAS[f.id] === 'tabnet' && emCurso.some((x) => FILAS[x] === 'tabnet')) return false
  // a leitura da vacinação do estado usa só 0,2 GB: não segura os outros arquivos
  return !(pesada && emCurso.some((x) => PESADAS.includes(x) && x !== 'pni'))
}

module.exports = { comecar, diaDaCarona, podeIr, DIAS_DA_SEMANA }

if (require.main === module) {
  // só existe dentro da coleta de São Paulo: sem o processo dela, não roda
  if (!process.env.CLOUD_RUN_JOB || !process.send) { console.log('O robô dos municípios só roda de carona na coleta de São Paulo.'); process.exit(1) }
  try { require('os').setPriority(10); require('fs').writeFileSync('/proc/self/oom_score_adj', '1000') } catch { /* fora do Linux */ }
  const admin = require('firebase-admin')
  const URL_BANCO = 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com'
  if (process.env.FIREBASE_CONTA) admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: URL_BANCO })
  else admin.initializeApp({ credential: admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: URL_BANCO })
  const coleta = require('./coleta')
  let emCurso = null
  process.on('message', (m) => { if (m && Array.isArray(m.emCurso)) emCurso = m.emCurso })
  process.on('disconnect', () => process.exit(0))
  process.on('uncaughtException', (x) => console.error(`municípios: erro solto (continua): ${String((x && x.stack) || x).slice(0, 300)}`))
  process.on('unhandledRejection', (x) => console.error(`municípios: promessa sem tratamento (continua): ${String((x && x.message) || x).slice(0, 200)}`))
  const esperarVez = async (f, pesada) => { while (!emCurso || !podeIr(f, pesada, emCurso, coleta)) await new Promise((ok) => setTimeout(ok, 1500)) }
  require('./municipios').rodarMunicipios({ db: () => admin.database(), esperarVez })
    .then(() => { console.log('municípios: tudo em dia.'); process.exit(0) }, (x) => { console.error(`municípios: ${x.message}`); process.exit(1) })
}
