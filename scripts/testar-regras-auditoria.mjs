// B2-27: % por parte, % do projeto só pelo responsável e diligência de auditoria que só o chefe lê.
// Antes: node scripts/regras.mjs e envie firebase/database.rules.json para http://localhost:9000/.settings/rules.json?ns=t
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, get, set, update } from 'firebase/database'
const ns = 't'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const S = 'instituicoes/mcz/orgaos/semed'
async function semear() {
  await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
    instituicoes: { mcz: { config: { gabinete_org: 'gab' }, orgaos: { semed: {
      membros: { chefe: { nome: 'C', tipo: 'gabinete', ativo: true }, sec: { nome: 'S', tipo: 'secretario', ativo: true }, resp: { nome: 'R', tipo: 'setor', ativo: true }, outro: { nome: 'O', tipo: 'setor', ativo: true } },
      itens: { a: { titulo: 'T', tipo: 'comando', nivel: 'normal', formato: 'monitoramento', medida: 'pct', pct_parte: true, criador: 'chefe', prazo: Date.now() + 864e5, status: 'andamento', progresso: 0,
        responsaveis: { resp: 'R' }, responsavel: 'resp',
        participantes: { resp: { nome: 'R', papel: 'destino', adicionado_por: 'chefe', em: 1 }, outro: { nome: 'O', papel: 'destino', adicionado_por: 'chefe', em: 1, parte_pct: 100 } } } },
      diligencias: { a: { titulo: 'T', criador: 'chefe', responsavel: 'resp', responsavel_nome: 'R', pct_responsavel: 30, partes: { outro: { nome: 'O', pct: 100 } }, em: 1, aberta: true } },
    } } } } }) })
}
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  await semear()
  const d = app('a' + n++, quem)
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'sim' : 'negado')
}
const I = `${S}/itens/a`
await caso('participante informa a própria parte', 'outro', (d) => set(ref(d, `${I}/participantes/outro/parte_pct`), 80), true)
await caso('participante muda a parte de outra pessoa', 'outro', (d) => set(ref(d, `${I}/participantes/resp/parte_pct`), 10), false)
await caso('participante muda o % do projeto', 'outro', (d) => update(ref(d, I), { progresso: 100 }), false)
await caso('responsável define o % do projeto', 'resp', (d) => update(ref(d, I), { progresso: 30 }), true)
await caso('responsável grava a diligência', 'resp', (d) => set(ref(d, `${S}/diligencias/a`), { titulo: 'T', pct_responsavel: 30, aberta: true, em: 2 }), true)
await caso('responsável lê a diligência', 'resp', (d) => get(ref(d, `${S}/diligencias/a`)), false)
await caso('participante lê a diligência', 'outro', (d) => get(ref(d, `${S}/diligencias/a`)), false)
await caso('chefe que criou lê a diligência', 'chefe', (d) => get(ref(d, `${S}/diligencias/a`)), true)
await caso('Secretário(a) lista as diligências', 'sec', (d) => get(ref(d, `${S}/diligencias`)), true)
await caso('responsável encerra a diligência', 'resp', (d) => update(ref(d, `${S}/diligencias/a`), { aberta: false }), false)
await caso('chefe encerra a diligência', 'chefe', (d) => update(ref(d, `${S}/diligencias/a`), { aberta: false }), true)
const fechar = (uid) => (d) => update(ref(d, I), { status: 'resolvido', progresso: 100, fechamento: { uid, nome: uid, em: 1, texto: 'feito' } })
await caso('participante fecha o monitoramento', 'outro', fechar('outro'), false)
await caso('responsável fecha o monitoramento', 'resp', fechar('resp'), true)
console.log(falhas ? `${falhas} falha(s)` : 'Tudo certo'); process.exit(falhas ? 1 : 0)
