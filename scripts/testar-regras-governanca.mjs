// Super secretaria (dono, 08/12): a secretaria de governança (config/governanca_org) tem os poderes do Governador.
// Testa no emulador (java -jar firebase-database-emulator.jar --port 9000).
// Antes: node scripts/regras.mjs e envie firebase/database.rules.json para http://localhost:9000/.settings/rules.json?ns=t
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, get, set, update } from 'firebase/database'
// pacotão item 2 (21/12): namespace do emulador que carrega as regras do firebase.json (com 't' o banco ficava aberto)
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const it = (criador) => ({ titulo: 't', tipo: 'comando', nivel: 'normal', formato: 'simples', criador, prazo: 1, status: 'aberto' })
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  instituicoes: { al: { config: { gabinete_org: 'gab', governanca_org: 'gov' }, gabinete: { gover: true }, orgaos: {
    gab: { membros: { gover: { nome: 'G', tipo: 'prefeito', ativo: true } } },
    gov: { membros: { secg: { nome: 'SG', tipo: 'secretario', ativo: true }, gabg: { nome: 'GG', tipo: 'gabinete', ativo: true }, servg: { nome: 'VG', tipo: 'setor', ativo: true }, inat: { nome: 'I', tipo: 'secretario', ativo: false } } },
    saude: { membros: { secs: { nome: 'SS', tipo: 'secretario', ativo: true } }, itens: { s1: it('secs') } },
  } } } }) })
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  const d = app('a' + n++, quem)
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'leu/gravou' : 'negado')
}
const S = 'instituicoes/al/orgaos/saude'
await caso('secretário da governança se marca como quem vê todas', 'secg', (d) => set(ref(d, 'instituicoes/al/gabinete/secg'), true), true)
await caso('gabinete da governança se marca', 'gabg', (d) => set(ref(d, 'instituicoes/al/gabinete/gabg'), true), true)
await caso('servidor da governança se marca (não pode)', 'servg', (d) => set(ref(d, 'instituicoes/al/gabinete/servg'), true), false)
await caso('secretário inativo da governança se marca (não pode)', 'inat', (d) => set(ref(d, 'instituicoes/al/gabinete/inat'), true), false)
await caso('secretário de Saúde se marca (não pode)', 'secs', (d) => set(ref(d, 'instituicoes/al/gabinete/secs'), true), false)
await caso('secretário da governança lê os comandos da Saúde', 'secg', (d) => get(ref(d, S + '/itens')), true)
await caso('servidor da governança lê os comandos da Saúde (não pode)', 'servg', (d) => get(ref(d, S + '/itens')), false)
await caso('secretário da governança manda comando para a Saúde', 'secg', (d) => set(ref(d, S + '/itens/g1'), it('secg')), true)
await caso('secretário da governança cobra num comando da Saúde', 'secg', (d) => update(ref(d, S + '/itens/s1'), { 'registros/r1': { tipo: 'cobranca', texto: 'x', uid: 'secg', nome: 'SG', em: 1 }, ultima_cobranca: 1 }), true)
await caso('secretário da governança muda a config da instituição (não pode)', 'secg', (d) => set(ref(d, 'instituicoes/al/config/governanca_org'), 'saude'), false)
await caso('governador continua lendo a Saúde', 'gover', (d) => get(ref(d, S + '/itens')), true)
// dono 27/12: o topo vê as videoconferências de todas as secretarias
await caso('governador lê as reuniões da Saúde', 'gover', (d) => get(ref(d, S + '/reunioes')), true)
await caso('servidor da governança lê as reuniões da Saúde (não pode)', 'servg', (d) => get(ref(d, S + '/reunioes')), false)
// dono 27/12: quem está na sala de vídeo agora
await fetch(`http://localhost:9000/${S}/reunioes/r1.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({ assunto: 'x', criador: 'secs', quando: 1, status: 'ativa', participantes: { conv: { nome: 'C', status: 'convidado' }, pediu: { nome: 'P', status: 'pedido' } } }) })
for (const u of ['conv', 'pediu', 'outro']) await fetch(`http://localhost:9000/${S}/membros/${u}.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({ nome: u, tipo: 'setor', ativo: true }) })
const naSala = (u, x = {}) => (d) => set(ref(d, `${S}/reunioes/r1/na_sala/${u}/ap1`), { nome: u, de: 'Saúde', em: 1, ...x })
await caso('convidado se marca na sala', 'conv', naSala('conv'), true)
await caso('governador se marca na sala da Saúde', 'gover', naSala('gover'), true)
await caso('quem só pediu para participar se marca (não pode)', 'pediu', naSala('pediu'), false)
await caso('servidor não convidado se marca (não pode)', 'outro', naSala('outro'), false)
await caso('convidado marca outra pessoa (não pode)', 'conv', naSala('secs'), false)
await caso('marca com texto enorme (não pode)', 'conv', naSala('conv', { de: 'x'.repeat(99) }), false)
await caso('convidado sai da sala', 'conv', (d) => set(ref(d, `${S}/reunioes/r1/na_sala/conv/ap1`), null), true)
await caso('aparelho lê ou grava a conta de uso do vídeo (não pode)', 'gover', (d) => get(ref(d, 'video_uso')), false)
console.log(falhas ? `${falhas} falha(s)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
