/*
 * Trava das Metas da Prefeitura (sugestão 22, 14/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-metas.mjs"
 * Prefeito, Gabinete do Prefeito e o dono põem metas de todas as pastas; o Secretário só da pasta dele; ninguém apaga.
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, get, set, update, remove } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  instituicoes: { mcz: { config: { gabinete_org: 'gab' }, nucleos: { sec: { org: 'semed' }, sms: { org: 'sms' }, gsec: { org: 'semed' }, ex: { org: 'semed' } }, orgaos: {
    gab: { membros: { pref: { nome: 'P', tipo: 'prefeito', ativo: true }, gp: { nome: 'G', tipo: 'gabinete_prefeito', ativo: true } } },
    semed: { membros: { sec: { nome: 'S', tipo: 'secretario', ativo: true }, gsec: { nome: 'GS', tipo: 'gabinete', ativo: true }, serv: { nome: 'V', tipo: 'setor', ativo: true }, ex: { nome: 'E', tipo: 'secretario', ativo: false } } },
    sms: { membros: { sms: { nome: 'M', tipo: 'secretario', ativo: true } } },
  } } } }) })
const M = (id) => `instituicoes_extensoes/mcz/metas/${id}`
const meta = (por, org, x = {}) => ({ meta: 6, ate: 2027, base: 5, desde: 1, por, em: 2, ...(org ? { org } : {}), ...x })
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  const d = app('a' + n++, quem)
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'leu/gravou' : 'negado')
}
await caso('prefeito põe meta do IDEB', 'pref', (d) => set(ref(d, M('ideb_iniciais')), meta('pref')), true)
// dono 27/12: "Só chefes criam, com exceção das super secretárias": o Gabinete do Prefeito deixou de pôr meta
await caso('Gabinete do Prefeito põe meta de vacina', 'gp', (d) => set(ref(d, M('vacina_triplice')), meta('gp')), false)
await caso('prefeito põe meta de vacina', 'pref', (d) => set(ref(d, M('vacina_triplice')), meta('pref')), true)
await caso('servidor lê as metas', 'serv', (d) => get(ref(d, 'instituicoes_extensoes/mcz/metas')), true)
await caso('secretário de Educação põe meta da pasta dele', 'sec', (d) => set(ref(d, M('abandono')), meta('sec', 'semed')), true)
await caso('secretário de Educação muda a meta da pasta dele', 'sec', (d) => set(ref(d, M('abandono')), meta('sec', 'semed', { meta: 1.5 })), true)
await caso('secretário da Saúde mexe na meta da Educação', 'sms', (d) => set(ref(d, M('abandono')), meta('sms', 'sms')), false)
await caso('secretário de Educação mexe na meta que o prefeito pôs', 'sec', (d) => set(ref(d, M('ideb_iniciais')), meta('sec', 'semed')), false)
await caso('secretário põe meta em nome de outra secretaria', 'sec', (d) => set(ref(d, M('aprovacao')), meta('sec', 'sms')), false)
await caso('Gabinete do Secretário põe meta', 'gsec', (d) => set(ref(d, M('aprovacao')), meta('gsec', 'semed')), false)
await caso('servidor põe meta', 'serv', (d) => set(ref(d, M('aprovacao')), meta('serv', 'semed')), false)
await caso('secretário desligado põe meta', 'ex', (d) => set(ref(d, M('aprovacao')), meta('ex', 'semed')), false)
await caso('meta em nome de outra pessoa', 'pref', (d) => set(ref(d, M('reprovacao')), meta('gp')), false)
await caso('meta sem prazo', 'pref', (d) => set(ref(d, M('reprovacao')), { meta: 3, base: 5, desde: 1, por: 'pref', em: 2 }), false)
await caso('meta com prazo absurdo', 'pref', (d) => set(ref(d, M('reprovacao')), meta('pref', null, { ate: 2099 })), false)
await caso('meta com campo estranho', 'pref', (d) => set(ref(d, M('reprovacao')), meta('pref', null, { x: 1 })), false)
await caso('id de meta estranho', 'pref', (d) => set(ref(d, M('IDEB-1')), meta('pref')), false)
await caso('prefeito apaga uma meta', 'pref', (d) => remove(ref(d, M('ideb_iniciais'))), false)
await caso('secretário apaga a meta dele', 'sec', (d) => remove(ref(d, M('abandono'))), false)
await caso('secretário tira a meta dele (fica guardada)', 'sec', (d) => set(ref(d, M('abandono')), meta('sec', 'semed', { tirada_em: 3 })), true)
await caso('prefeito tira a meta que ele pôs', 'pref', (d) => set(ref(d, M('ideb_iniciais')), meta('pref', null, { tirada_em: 4 })), true)
await caso('prefeito apaga só o valor da meta', 'pref', (d) => update(ref(d, M('vacina_triplice')), { meta: null }), false)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
