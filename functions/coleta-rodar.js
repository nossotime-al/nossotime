/*
 * Roda o motor de coleta (coleta.js) fora das funções HTTP. Dois lugares (11/12):
 *  - Google Cloud Run em São Paulo (job coleta-dados-sp, publicar-coleta-sp.sh): o principal, de segunda a sexta, menos feriado, às 6h de Maceió (dia-de-coleta.js).
 *    Os sites de vacinação (PNI), nutrição (SISVAN) e o portal de Alagoas só abrem de endereço do Brasil.
 *    Lá não precisa de chave: usa a conta-robô do projeto. Quem chama é a rotina dos robôs (gcp/rotina.sh) às 6h.
 *  - GitHub Actions (.github/workflows/coleta-dados.yml): reserva. Se a de São Paulo já rodou nas últimas 20 horas,
 *    para na hora (gasta ~1 minuto do GitHub); se não rodou, faz a coleta inteira. Precisa do segredo FIREBASE_CONTA.
 * Uso: node functions/coleta-rodar.js [inst]   (RESERVA=1: modo reserva)
 */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
const URL_BANCO = 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com'
if (conta) admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: URL_BANCO })
else if (process.env.CLOUD_RUN_JOB || process.env.K_SERVICE) admin.initializeApp({ credential: admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: URL_BANCO })
else { console.log('Falta o segredo FIREBASE_CONTA: coleta não rodou.'); process.exit(1) }
const { rodada, FONTES, instituicaoDe, EM_CURSO, RESUMOS, fecharFilhos } = require('./coleta')
// 20/12 (dono: "não deixe nenhuma coleta derrubar o resto da coleta inteira durante a coleta"):
//  - no job de São Paulo, cada fonte de arquivo grande roda em processo separado (coleta-filho.js): se estourar a memória,
//    só ela falha e as outras seguem;
//  - erro solto de uma fonte (download que quebra fora do lugar esperado) é registrado e a coleta continua;
//  - perto do limite do job (90 min), a coleta fecha com o que já terminou, grava a rodada e faz a conferência,
//    em vez de ser cortada sem registro.
if (process.env.CLOUD_RUN_JOB && process.env.COLETA_ISOLAR === undefined) process.env.COLETA_ISOLAR = '1'
process.on('uncaughtException', (x) => console.error(`erro solto de uma fonte (a coleta continua): ${String((x && x.stack) || x).slice(0, 500)}`))
process.on('unhandledRejection', (x) => console.error(`promessa sem tratamento de uma fonte (a coleta continua): ${String((x && x.message) || x).slice(0, 300)}`))
const PRAZO_MIN = Number(process.env.COLETA_PRAZO_MIN || 84)
// Dono 12/12: a conferência roda sozinha no fim de cada coleta e só avisa o dono quando acha problema
const { conferirColeta } = require('./conferencia-coleta')
const { avisarDono } = require('./dono-aviso')
const { semColeta, primeiroDesde, tempoDeColeta } = require('./dia-de-coleta')
const extras = []
const ONDE = process.env.CLOUD_RUN_JOB ? 'google-sao-paulo' : 'github'
// 16/12: a coleta só roda dentro do Brasil (job de São Paulo). Fora dele, só com FORA_DO_BRASIL=1 escrito à mão.
if (!process.env.CLOUD_RUN_JOB && process.env.SO_DECIDIR !== '1' && process.env.FORA_DO_BRASIL !== '1') {
  console.log('A coleta roda só no Google de São Paulo (dentro do Brasil). Use o workflow "Coleta de dados públicos", que pede a coleta lá.')
  process.exit(1)
}
const instPedida = process.argv[2] || process.env.INST || ''
// 21/12: robô próprio (ex.: pente-fino dos contratos): FONTES sem cliente roda só essas fontes em TODOS os clientes,
// sem mexer na marca da coleta geral nem na conferência dela
// 28/12: vale para qualquer fonte pedida sem cliente (o tempo roda sozinho no fim de semana e no feriado)
const soRobo = !instPedida && String(process.env.FONTES || '').split(',').some((f) => FONTES.some((x) => x.id === f))
const inst = instPedida
const t0 = Date.now()
;(async () => {
  const marca = admin.database().ref('coleta_status/ultima_rodada')
  if (process.env.RESERVA === '1' && !inst) {
    // 28/12 (dono): fim de semana e feriado não têm coleta, nem pela reserva
    if (semColeta()) { console.log(`Hoje não tem coleta (${semColeta()}). Reserva do GitHub não precisa rodar.`); process.exit(0) }
    const u = (await marca.get()).val()
    // 15/12: o horário do GitHub atrasa muito (a reserva das 7h chegou a rodar às 4h da madrugada do dia seguinte, antes da
    // coleta das 6h). Com 20 horas, ela achava que o Google tinha parado quando não tinha. Agora: 26 horas (um dia + folga).
    if (u && u.onde !== 'github' && tempoDeColeta(u.em, Date.now()) < 26 * 3600e3) {
      console.log(`A coleta de São Paulo já rodou às ${new Date(u.em).toISOString()} (${u.minutos} min). Reserva do GitHub não precisa rodar.`)
      process.exit(0)
    }
    // 16/12 (dono: "nenhum dado vai deixar de rodar dentro do Brasil"): a reserva não coleta daqui (Estados Unidos);
    // ela pede a coleta ao Google de São Paulo (passo seguinte do coleta-dados.yml) e avisa o dono.
    if (process.env.SO_DECIDIR === '1') {
      console.log('A coleta de São Paulo não rodou nas últimas 26 horas: a reserva pede a coleta em São Paulo.')
      if (process.env.GITHUB_OUTPUT) require('fs').appendFileSync(process.env.GITHUB_OUTPUT, 'precisa=1\n')
      process.exit(0)
    }
    console.log('A coleta de São Paulo não rodou nas últimas 26 horas: a reserva do GitHub faz a coleta.')
    extras.push(`a coleta das 6h em São Paulo não rodou nas últimas 26 horas${u && u.em ? ` (a última foi em ${new Date(u.em).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })})` : ''}; a reserva do GitHub fez a coleta, mas sem os sites que só abrem do Brasil (vacinação, nutrição e portal de Alagoas)`)
  }
  console.log(`Coleta começou (${ONDE}): cada fonte aparece aqui assim que termina.`)
  // 20/12: memória e fontes rodando a cada 15 s (a coleta morreu sem memória em 19/12; acha a fonte culpada)
  setInterval(() => {
    const mb = Math.round(process.memoryUsage().rss / 1e6)
    const agoraM = Date.now()
    console.log(`memória: ${mb} MB · rodando: ${[...EM_CURSO].map(([k, t]) => `${k} (${Math.round((agoraM - t) / 1000)}s)`).join(', ') || 'nada'}`)
  }, 15000).unref()
  // 15/12 (dono): o vigia de hora em hora (vigia-coleta.js) vê se a coleta começou e não terminou
  if (!inst && !soRobo) await admin.database().ref('coleta_status/em_andamento').set({ em: t0, onde: ONDE }).catch(() => undefined)
  // SISVAN (arquivo de 4,6 GB, sai uma vez por ano): só no primeiro dia de coleta da semana (era domingo; o dono tirou o fim de semana em 28/12), para o gasto do mês ficar no grátis
  // (no máximo 4 rodadas de 1 hora). Nunca na reserva do GitHub. SISVAN_HOJE=1 força.
  const comSisvan = process.env.SISVAN_HOJE === '1' || (ONDE !== 'github' && primeiroDesde(1))
  if (!comSisvan) console.log('Nutrição (SISVAN) fica para o primeiro dia de coleta da semana: o último dado continua na tela.')
  // 19/12: botão Atualizar com arquivo grande (functions/coleta.js pedirJobBrasil): só as fontes pedidas, daquele cliente
  const so = String(process.env.FONTES || '').split(',').filter((f) => FONTES.some((x) => x.id === f))
  let prazo
  const fimDoPrazo = new Promise((ok) => { prazo = setTimeout(() => ok('prazo'), Math.max(1, PRAZO_MIN * 60e3 - (Date.now() - t0))) })
  const trabalho = so.length && inst ? require('./coleta').coletarFonteAgora(inst, so).then((x) => [x])
    : soRobo ? rodada('', { fontes: FONTES.filter((f) => so.includes(f.id)), comRoboProprio: true })
    : rodada(inst, comSisvan ? undefined : { fontes: FONTES.filter((f) => f.id !== 'sisvan') })
  // 28/12: no primeiro dia de coleta da semana e na quarta o robô dos municípios vai de carona, só enquanto esta coleta roda (municipios-carona.js)
  const carona = !inst && !soRobo && process.env.CLOUD_RUN_JOB ? require('./municipios-carona') : null
  const municipios = carona && carona.diaDaCarona() ? carona.comecar({ emCurso: () => [...EM_CURSO.keys()].map((k) => k.split(' ').pop()) }) : null
  let r
  try { r = await Promise.race([trabalho, fimDoPrazo]) } finally { if (municipios) municipios.parar() }
  clearTimeout(prazo)
  if (r === 'prazo') {
    const faltaram = [...EM_CURSO.keys()]
    console.log(`A coleta chegou a ${PRAZO_MIN} min (o job para em 90): fecha com o que terminou. Não terminaram: ${faltaram.join(', ') || 'nada'}`)
    r = [...RESUMOS.values()].map((x) => ({ ...x, falhou: [...x.falhou, ...faltaram.filter((k) => k.startsWith(`${x.inst} `)).map((k) => `${k.slice(x.inst.length + 1)}: não terminou antes do limite do job; ficou o último dado bom`)] }))
    extras.push(`a coleta chegou perto do limite de 90 minutos e fechou com o que já tinha terminado (${faltaram.length} fonte(s) ficaram com o último dado bom)`)
  }
  fecharFilhos()
  for (const x of r) console.log(`${x.inst}: ok [${x.ok.join(', ')}]${x.falhou.length ? ' · falhou: ' + x.falhou.join(' | ') : ''}`)
  const minutos = Math.round((Date.now() - t0) / 60000)
  console.log(`Coleta terminou em ${minutos} min.`)
  if (soRobo) {
    await admin.database().ref(`coleta_status/robos/${so.join('_')}`).set({ em: Date.now(), minutos, ok: r.reduce((n, x) => n + x.ok.length, 0), falhou: r.reduce((n, x) => n + x.falhou.length, 0) }).catch(() => undefined)
  } else if (!inst) {
    await marca.set({ em: Date.now(), onde: ONDE, minutos }).catch(() => undefined)
    // 15/12: guarda também por lugar, para o vigia saber se a principal (Google) rodou mesmo quando a reserva rodou
    await admin.database().ref(`coleta_status/por_onde/${ONDE}`).set({ em: Date.now(), minutos }).catch(() => undefined)
    await admin.database().ref('coleta_status/em_andamento').remove().catch(() => undefined)
  }
  // conferência automática (só na coleta inteira, não quando roda um cliente à mão nem um robô próprio)
  if (!inst && !soRobo) {
    await conferirColeta({ db: () => admin.database(), resultados: r, desde: t0, FONTES, instituicaoDe, avisar: avisarDono, extras })
      .catch((x) => console.log(`Conferência não terminou: ${String(x.message || x).slice(0, 200)}`))
  }
  // process.exit: uma fonte que passou do limite pode ter deixado um download pendurado; não espera por ele
  process.exit(0)
})().catch(async (x) => {
  console.error(x)
  // a coleta parou no meio: o dono fica sabendo sem ninguém precisar olhar
  if (!inst) await admin.database().ref('coleta_status/em_andamento').remove().catch(() => undefined)
  if (!inst) await avisarDono('A coleta de dados de hoje parou no meio', `Erro: ${String(x.message || x).slice(0, 300)}. O painel continua com os últimos dados bons.`, 'conferencia-coleta').catch(() => undefined)
  process.exit(1)
})
