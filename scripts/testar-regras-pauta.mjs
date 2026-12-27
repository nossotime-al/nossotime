// Dono 27/12: quem faz a ata preenche a pauta, passa a missão ou pede substituição; ninguém mais faz isso por ela. Rodar:
// firebase emulators:exec --only database "node scripts/testar-regras-pauta.mjs"
import { readFileSync } from 'node:fs'
import { initializeApp } from 'firebase/app'
import { connectDatabaseEmulator, getDatabase, ref, set, update } from 'firebase/database'
const ns = 'pauta', B = 'instituicoes/i1/orgaos/o1', dona = { Authorization: 'Bearer owner' }
const por = (c, v) => fetch(`http://localhost:9000/${c}.json?ns=${ns}`, { method: 'PUT', headers: dona, body: JSON.stringify(v) })
await fetch(`http://localhost:9000/.settings/rules.json?ns=${ns}`, { method: 'PUT', headers: dona, body: readFileSync(new URL('../firebase/database.rules.json', import.meta.url), 'utf8') })
const semear = async (extra = {}) => { await por(`${B}/membros`, { chefe: { nome: 'Chefe', tipo: 'secretario', ativo: true }, jose: { nome: 'José', tipo: 'setor', ativo: true }, ana: { nome: 'Ana', tipo: 'setor', ativo: true }, bia: { nome: 'Bia', tipo: 'setor', ativo: true }, saiu: { nome: 'Saiu', tipo: 'setor', ativo: false } })
  await por(`${B}/reunioes/r`, { assunto: 'Meta', criador: 'chefe', quando: 1, status: 'agendada', ata_de: { id: 'jose', nome: 'José' }, participantes: { jose: { nome: 'José', status: 'participando' }, bia: { nome: 'Bia', status: 'convidado' } }, ...extra }) }
let n = 0, falhas = 0
const app = (sub) => { const d = getDatabase(initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, 'p' + n++)); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, user_id: sub } }); return d }
const db = { jose: app('jose'), bia: app('bia'), chefe: app('chefe') }, em = (q, c = '') => ref(db[q], `${B}/reunioes/r${c}`)
const caso = async (nome, p, esperado) => { const r = await p.then(() => true, () => false); if (r !== esperado) falhas++; console.log(r === esperado ? 'OK ' : 'ERRO', nome, '→', r ? 'deixou' : 'negou') }
const passar = (id) => ({ ata_de: { id, nome: 'X' }, ata_troca: null, [`participantes/${id}`]: { nome: 'X', status: 'participando' }, 'participantes/jose': { nome: 'José', status: 'participando' } })
await semear()
await caso('José preenche a pauta', set(em('jose', '/assuntos'), [{ t: 'Um', ponto: 'Decidir', quem: 'Ana' }]), true)
await caso('Bia mexe na pauta', set(em('bia', '/assuntos'), [{ t: 'Outro' }]), false)
await caso('Texto que não é texto na pauta', set(em('jose', '/assuntos'), [{ t: 7 }]), false)
await caso('José muda o dia da reunião', set(em('jose', '/quando'), 9), false)
await caso('José pede substituição', set(em('jose', '/ata_troca'), { id: 'jose', nome: 'José', em: 1, motivo: 'Férias.' }), true)
await caso('Bia pede substituição no lugar do José', set(em('bia', '/ata_troca'), { id: 'jose', nome: 'José', em: 1 }), false)
await caso('José põe outra pessoa na reunião sem passar a ata', set(em('jose', '/participantes/ana'), { nome: 'Ana', status: 'participando' }), false)
await caso('José aceita no lugar da Bia', set(em('jose', '/participantes/bia'), { nome: 'Bia', status: 'participando' }), false)
await caso('José deixa a ata sem ninguém', set(em('jose', '/ata_de'), null), false)
await caso('José passa para quem saiu da equipe', update(em('jose'), passar('saiu')), false)
await caso('Bia pega a ata para ela', update(em('bia'), { ata_de: { id: 'bia', nome: 'Bia' } }), false)
await caso('José passa para a Ana', update(em('jose'), passar('ana')), true)
await caso('Depois de passar, José não mexe mais na pauta', set(em('jose', '/assuntos'), [{ t: 'Um' }]), false)
await semear({ status: 'encerrada', ata: { texto: 'x' } })
await caso('Reunião encerrada: a pauta fica como estava', set(em('jose', '/assuntos'), [{ t: 'Um' }]), false)
await caso('Quem chamou escolhe outra pessoa', update(em('chefe'), { ata_de: { id: 'ana', nome: 'Ana' }, ata_troca: null, 'participantes/ana': { nome: 'Ana', status: 'participando' } }), true)
if (falhas) { console.error(`\n${falhas} caso(s) com erro nas regras da pauta.`); process.exit(1) }
console.log('\nRegras da pauta e de quem faz a ata: tudo certo.'); process.exit(0)
