// B2-13: testa no emulador o comando direto do topo nas secretarias (mesmo preparo de testar-regras-marcar.mjs).
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update } from 'firebase/database'
const ns = 't'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  instituicoes: { mcz: { config: { gabinete_org: 'gab' }, gabinete: { pref: true, gp: true }, orgaos: {
    gab: { membros: { pref: { nome: 'P', tipo: 'prefeito', ativo: true }, gp: { nome: 'G', tipo: 'gabinete_prefeito', ativo: true } } },
    semed: { membros: { sec: { nome: 'S', tipo: 'secretario', ativo: true }, serv: { nome: 'V', tipo: 'setor', ativo: true } } },
    sms: { membros: { sec2: { nome: 'S2', tipo: 'secretario', ativo: true } } },
  } } } }) })
const I = (criador, parts) => ({ titulo: 't', tipo: 'comando', nivel: 'normal', formato: 'simples', criador, prazo: 1, status: 'aberto', participantes: Object.fromEntries(parts.map((u) => [u, { nome: u, papel: 'destino' }])) })
let n = 0, falhas = 0
async function caso(nome, quem, mud, esperado) {
  const d = app('a' + n++, quem)
  const ok = await update(ref(d), mud).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'gravou' : 'negado')
}
const S = 'instituicoes/mcz/orgaos/semed'
const comando = (quem, id, parts) => ({ [`${S}/itens/${id}`]: I(quem, parts), ...Object.fromEntries(parts.map((u) => [`${S}/caixa/${u}/${id}`, 1])), [`${S}/avisos/${parts[0]}/a${id}`]: { titulo: 'Novo Comando: t', em: 1 }, [`instituicoes/mcz/comandos_enviados/${quem}/${id}`]: { org: 'semed', titulo: 't', em: 1 } })
await caso('gabinete do prefeito manda comando direto ao secretário da SEMED', 'gp', comando('gp', 'c1', ['sec']), true)
await caso('prefeito manda comando direto a servidor da SEMED', 'pref', comando('pref', 'c2', ['serv', 'sec']), true)
await caso('prefeito cobra no próprio comando', 'pref', { [`${S}/itens/c2/ultima_cobranca`]: 5 }, true)
await caso('gabinete do prefeito mexe no comando do prefeito', 'gp', { [`${S}/itens/c2/ultima_cobranca`]: 6 }, true) // B2-16: o topo comenta e cobra em qualquer comando da secretaria
await caso('secretário da Saúde cria comando na SEMED', 'sec2', comando('sec2', 'c3', ['serv']), false)
await caso('gabinete do prefeito marca o prefeito', 'gp', comando('gp', 'c4', ['pref']), false)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
