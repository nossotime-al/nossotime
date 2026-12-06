// B2-23/24: só o ADM (e o dono) cria setor; servidor nunca cria, nem no cadastro. Perfil fixo cria a lotação ao se cadastrar.
// Antes: node scripts/regras.mjs e envie firebase/database.rules.json para http://localhost:9000/.settings/rules.json?ns=t
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, set, update } from 'firebase/database'
const ns = 't'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const futuro = Date.now() + 864e5
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  instituicoes: { mcz: { config: { gabinete_org: 'gab' }, orgaos: {
    semed: {
      membros: { bia: { nome: 'Bia', tipo: 'setor', ativo: true }, gab: { nome: 'G', tipo: 'gabinete', ativo: true }, adm: { nome: 'A', tipo: 'secretario', ativo: true, adm: true } },
      setores: { rh: { nome: 'RH' } },
      convites: { h1: { tipo: 'setor', expira_em: futuro, usado: false, revogado: false, setor_id: 'rh' }, h2: { tipo: 'gabinete', expira_em: futuro, usado: false, revogado: false } },
    },
  } } } }) })
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  const d = app('a' + n++, quem)
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'gravou' : 'negado')
}
const S = 'instituicoes/mcz/orgaos/semed'
const novoSetor = (k) => ({ [`${S}/setores/${k}`]: { nome: k.toUpperCase(), criado_por: 'x', criado_em: 1 } })
await caso('ADM cria setor', 'adm', (d) => set(ref(d, `${S}/setores/obras`), { nome: 'Obras' }), true)
await caso('servidor ativo cria setor', 'bia', (d) => set(ref(d, `${S}/setores/merenda`), { nome: 'Merenda' }), false)
await caso('gabinete (não ADM) cria setor', 'gab', (d) => set(ref(d, `${S}/setores/xyz`), { nome: 'Xyz' }), false)
await caso('servidor cria setor no cadastro', 'nov1', (d) => update(ref(d), {
  [`${S}/membros/nov1`]: { nome: 'Novo', tipo: 'setor', ativo: true, convite: 'h1', setor_id: 'novo-setor', setor_nome: 'Novo setor' }, ...novoSetor('novo-setor'),
  [`${S}/convites/h1/usado`]: true, [`${S}/convites/h1/usado_por`]: 'nov1' }), false)
await caso('servidor se cadastra no setor do convite', 'nov2', (d) => update(ref(d), {
  [`${S}/membros/nov2`]: { nome: 'Novo', tipo: 'setor', ativo: true, convite: 'h1', setor_id: 'rh', setor_nome: 'RH' },
  [`${S}/convites/h1/usado`]: true, [`${S}/convites/h1/usado_por`]: 'nov2' }), true)
await caso('perfil fixo cria a lotação no cadastro', 'nov3', (d) => update(ref(d), {
  [`${S}/membros/nov3`]: { nome: 'Novo', tipo: 'gabinete', ativo: true, convite: 'h2', setor_id: 'gabinete', setor_nome: 'Gabinete' }, ...novoSetor('gabinete'),
  [`${S}/convites/h2/usado`]: true, [`${S}/convites/h2/usado_por`]: 'nov3' }), true)
console.log(falhas ? `${falhas} falha(s)` : 'Tudo certo'); process.exit(falhas ? 1 : 0)
