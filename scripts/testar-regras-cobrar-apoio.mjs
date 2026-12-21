// Dono 21/12: só pede (cobra) apoio de outra secretaria pelo Time em Campo quem tem a autoridade dada no Time ADM
// (Acessos > Cobrar apoio = orgaos/{org}/usuarios/{uid}/cobra_apoio) ou é ADM da secretaria de origem.
// Testa no emulador (java -jar firebase-database-emulator.jar --port 9000).
// Antes: node scripts/regras.mjs e envie firebase/database.rules.json para http://localhost:9000/.settings/rules.json?ns=t
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, set } from 'firebase/database'
const ns = 't'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x', email_verified: true } }); return d }
const cfg = { instituicao: 'mcz' }
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  orgaos: {
    semed: { config: cfg, usuarios: {
      vist: { nome: 'V', role: 'inspetor', ativo: true },
      auto: { nome: 'A', role: 'inspetor', ativo: true, cobra_apoio: true },
      adm: { nome: 'D', role: 'adm_operacao', ativo: true },
      inat: { nome: 'I', role: 'inspetor', ativo: false, cobra_apoio: true },
    }, convites: { c1: { role: 'inspetor', modulos: { inspecao: true, abrir: true, resolver: false }, expira_em: 9e15, usado: false, usado_por: 'novo' } } },
    sms: { config: cfg },
  },
  instituicoes: { mcz: { orgaos: { sms: { membros: {} } } } },
}) })
const P = (criador) => ({ titulo: 'Poda', criador, status: 'novo', prazo: 1, origem: 'timeemcampo', de_org: 'semed', de_nome: 'SEMED', criado_em: 1 })
const B = 'instituicoes/mcz/orgaos/sms/pedidos_externos/'
let n = 0, falhas = 0
async function caso(nome, quem, caminho, valor, esperado) {
  const d = app('a' + n++, quem)
  const ok = await set(ref(d, caminho), valor).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'gravou' : 'negado')
}
await caso('vistoriador SEM autoridade pede apoio', 'vist', B + 'p1', P('vist'), false)
await caso('vistoriador COM autoridade pede apoio', 'auto', B + 'p2', P('auto'), true)
await caso('ADM da secretaria pede apoio', 'adm', B + 'p3', P('adm'), true)
await caso('desativado com autoridade pede apoio', 'inat', B + 'p4', P('inat'), false)
await caso('vistoriador dá a si mesmo a autoridade', 'vist', 'orgaos/semed/usuarios/vist/cobra_apoio', true, false)
await caso('ADM da secretaria dá a autoridade', 'adm', 'orgaos/semed/usuarios/vist/cobra_apoio', true, true)
await caso('quem entra pelo convite já vem com a autoridade', 'novo', 'orgaos/semed/usuarios/novo',
  { nome: 'N', email: 'novo@x', role: 'inspetor', escopo_tela: 'inspecao', modulos: { inspecao: true, abrir: true, resolver: false }, convite: 'c1', ativo: true, cobra_apoio: true }, false)
await caso('quem entra pelo convite sem a autoridade (normal)', 'novo', 'orgaos/semed/usuarios/novo',
  { nome: 'N', email: 'novo@x', role: 'inspetor', escopo_tela: 'inspecao', modulos: { inspecao: true, abrir: true, resolver: false }, convite: 'c1', ativo: true }, true)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
