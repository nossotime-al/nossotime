/*
 * Trava do substituto nas férias (sugestão 7, 14/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node functions/testar-ferias.js"
 * Roda a função do servidor de verdade (feriasCaixa) contra o banco de teste e confere: durante as férias o comando chega
 * também ao substituto (participante, caixa, histórico e aviso); fora das férias, comando fechado, comando de quem
 * está de férias, ou substituto já no comando, nada muda; dois substitutos que se cobrem não entram em laço.
 */
process.env.FIREBASE_DATABASE_EMULATOR_HOST ||= '127.0.0.1:9000'
const admin = require('firebase-admin')
admin.initializeApp({ projectId: 'demo-trava', databaseURL: 'http://127.0.0.1:9000?ns=demo-trava-default-rtdb' })
const { feriasCaixa } = require('./ferias')
const D = 864e5
const falhas = []
const ver = (nome, ok) => { console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}`); if (!ok) falhas.push(nome) }
const base = 'instituicoes/i/orgaos/o'
const evento = (uid, id) => ({ ref: `${base}/caixa/${uid}/${id}`, data: { delta: Date.now() } })
;(async () => {
  const db = admin.database()
  const agora = Date.now()
  const item = (criador, parts, status = 'aberto') => ({ tipo: 'comando', nivel: 'urgente', formato: 'simples', titulo: 'Conferir merenda', criador, criador_nome: criador, status, prazo: agora + 3 * D,
    participantes: Object.fromEntries(parts.map((u) => [u, { nome: u === 'pedro' ? 'Pedro Lima' : u, papel: 'destino', adicionado_por: criador, em: 1 }])) })
  await db.ref().set({ instituicoes: { i: { orgaos: { o: {
    membros: { ana: { ativo: true, nome: 'Ana' }, pedro: { ativo: true, nome: 'Pedro Lima' }, maria: { ativo: true, nome: 'Maria Souza' }, luis: { ativo: false, nome: 'Luís' }, joao: { ativo: true, nome: 'João' } },
    ferias: {
      pedro: { de: agora - D, ate: agora + 5 * D, substituto: 'maria', substituto_nome: 'Maria Souza', por: 'pedro', em: 1 },
      bia: { de: agora + 2 * D, ate: agora + 9 * D, substituto: 'maria', substituto_nome: 'Maria Souza', por: 'bia', em: 1 },
      caio: { de: agora - 9 * D, ate: agora - D, substituto: 'maria', substituto_nome: 'Maria Souza', por: 'caio', em: 1 },
      dani: { de: agora - D, ate: agora + D, substituto: 'luis', substituto_nome: 'Luís', por: 'dani', em: 1 },
      // João e Maria se cobrem: o comando para João vai a Maria, e Maria também está de férias com João no lugar
      joao: { de: agora - D, ate: agora + D, substituto: 'maria', substituto_nome: 'Maria Souza', por: 'joao', em: 1 },
      maria: { de: agora - D, ate: agora + D, substituto: 'joao', substituto_nome: 'João', por: 'maria', em: 1 },
    },
    itens: { c1: item('ana', ['pedro']), c2: item('ana', ['bia']), c3: item('ana', ['caio']), c4: item('ana', ['pedro'], 'resolvido'),
      c5: item('pedro', ['ana']), c6: item('ana', ['pedro', 'maria']), c7: item('ana', ['dani']), c8: item('maria', ['pedro']), c9: item('ana', ['joao']) },
  } } } } })
  for (const [u, id] of [['pedro', 'c1'], ['bia', 'c2'], ['caio', 'c3'], ['pedro', 'c4'], ['pedro', 'c5'], ['pedro', 'c6'], ['dani', 'c7'], ['pedro', 'c8'], ['joao', 'c9']]) {
    await db.ref(`${base}/caixa/${u}/${id}`).set(agora)
    await feriasCaixa(evento(u, id))
  }
  await feriasCaixa(evento('pedro', 'c1')) // o mesmo evento duas vezes não duplica
  await feriasCaixa(evento('maria', 'c9')) // a entrada da Maria dispara de novo: João já está, para aí
  const o = (await db.ref(base).get()).val()
  const parte = o.itens.c1.participantes.maria
  ver('de férias: Maria entra no comando do Pedro com o mesmo papel', !!parte && parte.papel === 'destino' && parte.substitui === 'pedro' && parte.adicionado_por === 'sistema')
  ver('de férias: o comando entra na caixa da Maria', !!o.caixa.maria?.c1)
  const regs = Object.values(o.itens.c1.registros || {}).filter((r) => r.tipo === 'substituto')
  ver('de férias: fica um registro só no histórico', regs.length === 1 && /Maria Souza recebe este comando no lugar de Pedro Lima/.test(regs[0].texto))
  const avisos = Object.values(o.avisos?.maria || {}).filter((a) => a.item === 'c1')
  ver('de férias: Maria recebe um aviso, urgente', avisos.length === 1 && avisos[0].urgente === true && /No lugar de Pedro/.test(avisos[0].titulo))
  ver('férias que ainda vão começar: nada muda', !o.itens.c2.participantes.maria && !o.caixa.maria?.c2)
  ver('férias que já acabaram: nada muda', !o.itens.c3.participantes.maria)
  ver('comando já resolvido: nada muda', !o.itens.c4.participantes.maria)
  ver('comando que o próprio Pedro mandou: nada muda', !o.itens.c5.participantes.maria)
  ver('Maria já estava no comando: não entra duas vezes', Object.keys(o.itens.c6.participantes).length === 2 && !o.itens.c6.registros)
  ver('substituto desativado: nada muda', !o.itens.c7.participantes.luis)
  ver('Maria mandou o comando: não vira substituta do próprio pedido', !o.itens.c8.participantes.maria?.substitui)
  ver('quem se cobre não entra em laço (João → Maria e para)', !!o.itens.c9.participantes.maria && Object.keys(o.itens.c9.participantes).length === 2 && Object.values(o.itens.c9.registros || {}).length === 1)
  if (falhas.length) { console.log(`${falhas.length} FALHA(S)`); process.exit(1) }
  console.log('tudo certo'); process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
