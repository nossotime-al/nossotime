/*
 * Trava do robô das repetições (sugestão 3, 14/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node functions/testar-repeticoes.js"
 * Confere: cria um só cartão novo na hora certa (mesmo com duas rodadas ao mesmo tempo), passa a regra para ele e
 * não cria mais nada até a próxima data; cartão cancelado só perde a regra.
 */
process.env.FIREBASE_DATABASE_EMULATOR_HOST ||= '127.0.0.1:9000'
const admin = require('firebase-admin')
admin.initializeApp({ projectId: 'demo-trava', databaseURL: 'http://127.0.0.1:9000?ns=demo-trava' })
const { rodar } = require('./repeticoes')
const D = 864e5
const falhas = []
const ver = (nome, ok) => { console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}`); if (!ok) falhas.push(nome) }
;(async () => {
  const db = admin.database()
  // as regras de verdade (com o índice repetir/proxima): sem o índice o banco recusa a busca do robô
  const regras = require('fs').readFileSync(require('path').join(__dirname, '../firebase/database.rules.json'), 'utf8')
  const r = await fetch('http://127.0.0.1:9000/.settings/rules.json?ns=demo-trava', { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: regras })
  ver('regras carregadas', r.ok)
  const agora = Date.UTC(2026, 11, 15, 12)
  const prazo = Date.UTC(2026, 11, 17, 20)
  const base = 'instituicoes/i/orgaos/o'
  const item = (status, proxima) => ({ tipo: 'comando', nivel: 'normal', formato: 'simples', titulo: 'Teste', criador: 'c1', criador_nome: 'Ana', status, prazo,
    participantes: { d1: { nome: 'Bia', papel: 'destino' } }, responsaveis: { d1: 'Bia' }, repetir: { freq: 'semana', antecedencia: 3 * D, proxima } })
  await db.ref().set({
    timeadm: { clientes: { a: { id: 'i' } } },
    instituicoes: { i: { config: { orgaos: { o: true } }, orgaos: { o: { membros: { c1: { ativo: true } }, itens: {
      v1: item('aberto', agora - 1000), v2: item('cancelado', agora - 1000), v3: item('aberto', agora + 5 * D), v4: { ...item('aberto', 0), titulo: 'sem repetir', repetir: null } } } } } },
  })
  const [a, b] = await Promise.all([rodar(agora), rodar(agora)])
  const itens = (await db.ref(`${base}/itens`).get()).val()
  const novos = Object.entries(itens).filter(([, x]) => x.repeticao_anterior)
  ver('duas rodadas juntas criam um só cartão', a.criados + b.criados === 1 && novos.length === 1)
  const [nid, n] = novos[0] || []
  ver('o novo é do v1, com o prazo da semana seguinte', !!n && n.repeticao_anterior === 'v1' && n.prazo === prazo + 7 * D && n.status === 'aberto')
  ver('a regra saiu do v1 e foi para o novo', !itens.v1.repetir && !!n && n.repetir.proxima === prazo + 14 * D - 3 * D && !n.repetir.pego)
  ver('cancelado só perde a regra', !itens.v2.repetir && novos.every(([, x]) => x.repeticao_anterior !== 'v2'))
  ver('antes da hora fica como está', !!itens.v3.repetir && itens.v3.repetir.proxima === agora + 5 * D)
  ver('caixa e aviso de quem recebe', !!nid && (await db.ref(`${base}/caixa/d1/${nid}`).get()).exists() && Object.values((await db.ref(`${base}/avisos/d1`).get()).val() || {}).some((v) => v.item === nid))
  const c = await rodar(agora + 1000)
  ver('nada novo até a próxima data', c.criados === 0 && c.parados === 0)
  const d = await rodar(prazo + 14 * D - 3 * D)
  ver('na data seguinte cria o terceiro', d.criados === 2) // o novo e o v3 (cuja hora também chegou)
  await admin.app().delete()
  if (falhas.length) { console.error(`\n${falhas.length} conferência(s) do robô das repetições falharam.`); process.exit(1) }
  console.log('\nRobô das repetições conferido.')
})().catch((x) => { console.error(x); process.exit(1) })
