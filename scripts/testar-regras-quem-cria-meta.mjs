/*
 * Trava "só os chefes criam meta" (dono 27/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-quem-cria-meta.mjs"
 * Dono: "Só quem coloca meta é os chefes e na página específica" e "Só chefes criam, com exceção das super secretárias".
 * Meta nova (planos/{pid}): Secretário, Prefeito/Governador, Vice, a super secretaria (Secretário e Gabinete dela) e o dono.
 * Gabinete do Prefeito, gabinete da secretaria, assessoria e servidor não criam. A meta que já existe segue com a equipe dela.
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const m = (tipo) => ({ nome: tipo, tipo, ativo: true })
const r = await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  instituicoes: { al: { config: { gabinete_org: 'gab', governanca_org: 'gov' }, orgaos: {
    gab: { membros: { gov1: m('prefeito'), vice: m('vice_prefeito'), gp: m('gabinete_prefeito') } },
    gov: { membros: { sgov: m('secretario'), ggov: m('gabinete') } },
    sms: { membros: { sec: m('secretario'), gsec: m('gabinete'), ass: m('assessoria'), serv: m('setor'), gov1: m('prefeito'), gp: m('gabinete_prefeito'), sgov: m('secretario'), ggov: m('gabinete') },
      planos: { velha: { objetivo: 'Reduzir a fila de cirurgias', prazo: 9e12, estado: 'valendo', por: 'sec', em: 1 } } },
  } } } }) })
if (!r.ok) { console.log('ERRO ao montar o banco de teste', r.status); process.exit(1) }
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  const d = app('a' + n++, quem)
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'gravou' : 'negado')
}
const P = (pid) => `instituicoes/al/orgaos/sms/planos/${pid}`
const nova = (quem, pid) => (d) => update(ref(d, P(pid)), { objetivo: 'Vacinar 95% das crianças', prazo: 9e12, por: quem, em: 2, estado: 'valendo' })
await caso('secretário cria meta', 'sec', nova('sec', 'm1'), true)
await caso('governador cria meta', 'gov1', nova('gov1', 'm2'), true)
await caso('secretário da super secretaria cria meta', 'sgov', nova('sgov', 'm3'), true)
await caso('gabinete da super secretaria cria meta', 'ggov', nova('ggov', 'm4'), true)
await caso('gabinete do governador cria meta', 'gp', nova('gp', 'm5'), false)
await caso('gabinete da secretaria cria meta', 'gsec', nova('gsec', 'm6'), false)
await caso('assessoria cria meta', 'ass', nova('ass', 'm7'), false)
await caso('servidor cria meta', 'serv', nova('serv', 'm8'), false)
await caso('gabinete da secretaria monta a meta que já existe', 'gsec', (d) => update(ref(d, P('velha')), { 'programas/p1': { nome: 'Mutirão', ordem: 1 } }), true)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
