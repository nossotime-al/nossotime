/*
 * Trava do robô do arquivo (sugestão 10, 14/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node functions/testar-arquivo.js"
 * Confere: só o cartão fechado há mais de 90 dias fica leve; o histórico vai inteiro para o arquivo (cópia igual) e o resto
 * do cartão não muda; rodar de novo não mexe em nada; cartão guardado que foi reaberto recebe o histórico de volta.
 */
process.env.FIREBASE_DATABASE_EMULATOR_HOST ||= '127.0.0.1:9000'
const admin = require('firebase-admin')
admin.initializeApp({ projectId: 'demo-trava', databaseURL: 'http://127.0.0.1:9000?ns=demo-trava-default-rtdb' })
const { rodar } = require('./arquivo')
const D = 864e5
const falhas = []
const ver = (nome, ok) => { console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}`); if (!ok) falhas.push(nome) }
const ord = (v) => (!v || typeof v !== 'object' ? v : Array.isArray(v) ? v.map(ord) : Object.fromEntries(Object.keys(v).sort().map((k) => [k, ord(v[k])])))
// o banco devolve as chaves em ordem e sem campos vazios: compara assim
const igual = (a, b) => JSON.stringify(ord(JSON.parse(JSON.stringify(a ?? null)))) === JSON.stringify(ord(JSON.parse(JSON.stringify(b ?? null))))
;(async () => {
  const db = admin.database()
  const agora = Date.UTC(2027, 2, 30, 12)
  const base = 'instituicoes/i/orgaos/o'
  const regs = { r1: { tipo: 'comentario', texto: 'Olá', uid: 'c1', nome: 'Ana', em: agora - 120 * D }, r2: { tipo: 'entrega', texto: 'Feito', uid: 'd1', nome: 'Bia', em: agora - 110 * D, anexos: [{ url: 'https://x/f.jpg', nome: 'f.jpg' }] } }
  const cobs = { k1: { uid: 'c1', em: agora - 115 * D, para: { d1: 'Bia' } } }
  const item = (status, fechou, extra = {}) => ({ tipo: 'comando', nivel: 'normal', formato: 'simples', titulo: 'Teste', criador: 'c1', criador_nome: 'Ana', status,
    prazo: agora - 130 * D, criado_em: agora - 140 * D, atualizado_em: fechou, participantes: { d1: { nome: 'Bia', papel: 'destino' } },
    ...(status === 'resolvido' ? { fechamento: { uid: 'd1', nome: 'Bia', em: fechou, texto: 'Pronto' } } : {}),
    ...(status === 'rejeitado' ? { rejeicao: { uid: 'c1', nome: 'Ana', em: fechou, texto: 'Não' } } : {}),
    registros: regs, cobrancas: cobs, ...extra })
  const itens = {
    a1: item('resolvido', agora - 100 * D),
    a2: item('resolvido', agora - 30 * D),
    a3: item('andamento', agora - 100 * D),
    a4: item('cancelado', agora - 200 * D, { registros: null, cobrancas: null, cancelamento: { uid: 'c1', nome: 'Ana', em: agora - 200 * D, texto: 'x' } }),
    a5: item('andamento', agora - 2 * D, { registros: { r9: { tipo: 'reaberto', texto: 'Reaberto', uid: 'c1', nome: 'Ana', em: agora - 2 * D } }, cobrancas: null,
      arquivado: { em: agora - 10 * D, fechado_em: agora - 100 * D, entregas: 1 } }),
    a6: item('rejeitado', agora - 91 * D),
  }
  await db.ref().set({
    timeadm: { clientes: { a: { id: 'i' } } },
    instituicoes: { i: { config: { orgaos: { o: true } }, orgaos: { o: { membros: { c1: { ativo: true } }, itens, arquivo: { a5: { registros: regs, cobrancas: cobs, em: agora - 10 * D } } } } } },
  })
  const n = await rodar(agora)
  const depois = (await db.ref(`${base}/itens`).get()).val()
  const arq = (await db.ref(`${base}/arquivo`).get()).val() || {}
  ver('guardou o resolvido há 100 dias e o rejeitado há 91', n.guardados === 2 && !!depois.a1.arquivado && !!depois.a6.arquivado)
  ver('o cartão ficou leve (sem registros e cobranças)', !depois.a1.registros && !depois.a1.cobrancas)
  ver('a cópia no arquivo é igual ao histórico', !!arq.a1 && igual(arq.a1.registros, regs) && igual(arq.a1.cobrancas, cobs))
  const { registros: _r, cobrancas: _c, arquivado: _a, ...resto } = depois.a1
  const { registros: _r2, cobrancas: _c2, ...antes } = itens.a1
  ver('o resto do cartão não mudou (título, situação, pessoas, fechamento)', igual(Object.keys(resto).sort().map((k) => [k, resto[k]]), Object.keys(antes).sort().map((k) => [k, antes[k]])))
  ver('a marca diz quando fechou e quantas entregas', depois.a1.arquivado.fechado_em === agora - 100 * D && depois.a1.arquivado.entregas === 1 && depois.a1.arquivado.em === agora)
  ver('fechado há 30 dias fica como está', igual(depois.a2, itens.a2))
  ver('aberto fica como está', igual(depois.a3, itens.a3))
  ver('cancelado sem histórico fica como está', !depois.a4.arquivado)
  ver('guardado que foi reaberto recebe o histórico de volta', n.devolvidos === 1 && !depois.a5.arquivado && igual(Object.keys(depois.a5.registros).sort(), ['r1', 'r2', 'r9']) && igual(depois.a5.cobrancas, cobs))
  ver('nada foi apagado do banco (o cartão continua lá)', Object.keys(depois).sort().join() === 'a1,a2,a3,a4,a5,a6')
  const n2 = await rodar(agora + 1000)
  const depois2 = (await db.ref(`${base}/itens`).get()).val()
  const arq2 = (await db.ref(`${base}/arquivo`).get()).val() || {}
  ver('rodar de novo não mexe em nada', n2.guardados === 0 && n2.devolvidos === 0 && igual(depois2, depois) && igual(arq2.a1.registros, regs))
  await admin.app().delete()
  if (falhas.length) { console.error(`\n${falhas.length} conferência(s) do robô do arquivo falharam.`); process.exit(1) }
  console.log('\nRobô do arquivo conferido.')
})().catch((x) => { console.error(x); process.exit(1) })
