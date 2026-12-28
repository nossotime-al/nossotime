// Dono 27/12 22h28 a 22h32: quem está abaixo acha o chefe na busca, mas não manda tarefa, comando nem reunião para ele, e no chat
// só responde depois que o chefe manda mensagem, até 3 vezes por mensagem dele. Testa no emulador (mesmo preparo de testar-regras-marcar.mjs).
import { readFileSync } from 'node:fs'
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, serverTimestamp, update } from 'firebase/database'
const ns = 't'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
// as regras de verdade (geradas por scripts/regras.mjs) entram no banco de teste antes de tudo
await fetch(`http://localhost:9000/.settings/rules.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: readFileSync(new URL('../firebase/database.rules.json', import.meta.url), 'utf8') })
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  instituicoes: { mcz: { config: { gabinete_org: 'gab' }, gabinete: { pref: true, vice: true, gp: true }, orgaos: {
    gab: { membros: { pref: { nome: 'P', tipo: 'prefeito', ativo: true }, vice: { nome: 'V', tipo: 'vice_prefeito', ativo: true }, gp: { nome: 'G', tipo: 'gabinete_prefeito', ativo: true } } },
    semed: { membros: { sec: { nome: 'S', tipo: 'secretario', ativo: true }, gs: { nome: 'GS', tipo: 'gabinete', ativo: true }, serv: { nome: 'V', tipo: 'setor', ativo: true }, serv2: { nome: 'V2', tipo: 'setor', ativo: true } } },
  } } } }) })
const par = (a, b) => [a, b].sort().join('_'), S = 'instituicoes/mcz/orgaos/semed/', G = 'instituicoes/mcz/orgaos/gab/'
let n = 0, falhas = 0
async function caso(nome, quem, valores, esperado) {
  const d = app('a' + n++, quem)
  const ok = await update(ref(d), valores).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'gravou' : 'negado')
}
// cred: { uid: respostas }; abre: o chefe abre a janela de 24 horas (desde = hora do servidor)
const msg = (org, de, para, cred = {}, abre = false, desde = serverTimestamp()) => { n++; const p = par(de, para); return { [`${org}chats/${p}/msgs/m${n}`]: { de, texto: 'oi', em: 1 }, ...Object.fromEntries(Object.entries(cred).map(([u, v]) => [`${org}chats/${p}/creditos/${u}`, v])), ...(abre ? Object.fromEntries(Object.keys(cred).map((u) => [`${org}chats/${p}/desde/${u}`, desde])) : {}) } }
const dono = (caminho, valor) => fetch(`http://localhost:9000/${caminho}.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(valor) })
const reu = (criador, convidados) => { n++; return { [`${S}reunioes/r${n}`]: { assunto: 'a', criador, quando: 9e12, status: 'agendada', participantes: Object.fromEntries(convidados.map((u) => [u, { nome: u, status: 'convidado' }])) } } }

// chat
await caso('servidor não começa conversa com o secretário', 'serv', msg(S, 'serv', 'sec'), false)
await caso('servidor não se dá respostas sozinho', 'serv', msg(S, 'serv', 'sec', { serv: 3 }), false)
await caso('secretário manda mensagem e abre 3 respostas por 24 horas', 'sec', msg(S, 'sec', 'serv', { serv: 3 }, true), true)
await caso('servidor responde gastando 1 (sobram 2)', 'serv', msg(S, 'serv', 'sec', { serv: 2 }), true)
await caso('servidor não responde sem gastar', 'serv', msg(S, 'serv', 'sec'), false)
await caso('servidor não gasta 2 de uma vez', 'serv', msg(S, 'serv', 'sec', { serv: 0 }), false)
await caso('servidor não aumenta as próprias respostas', 'serv', { [`${S}chats/${par('serv', 'sec')}/creditos/serv`]: 3 }, false)
await caso('servidor responde de novo (sobra 1)', 'serv', msg(S, 'serv', 'sec', { serv: 1 }), true)
await caso('servidor usa a terceira resposta', 'serv', msg(S, 'serv', 'sec', { serv: 0 }), true)
await caso('acabaram: a quarta resposta é negada', 'serv', msg(S, 'serv', 'sec', { serv: -1 }), false)
await caso('nova mensagem do secretário abre mais 3', 'sec', msg(S, 'sec', 'serv', { serv: 3 }, true), true)
await caso('servidor volta a responder', 'serv', msg(S, 'serv', 'sec', { serv: 2 }), true)
// dono 27/12 23h01: 24 horas, contadas da última mensagem do chefe
await caso('secretário não põe a janela no passado', 'sec', msg(S, 'sec', 'serv', { serv: 3 }, true, 5), false)
await caso('servidor não mexe na hora da janela', 'serv', { [`${S}chats/${par('serv', 'sec')}/desde/serv`]: serverTimestamp() }, false)
await dono(`${S}chats/${par('serv', 'sec')}/desde/serv`, Date.now() - 86400000 - 60000)
await caso('passaram as 24 horas: a resposta que sobrou não vale mais', 'serv', msg(S, 'serv', 'sec', { serv: 1 }), false)
await caso('nova mensagem do chefe recomeça as 24 horas com 3', 'sec', msg(S, 'sec', 'serv', { serv: 3 }, true), true)
await caso('servidor responde de novo dentro das 24 horas', 'serv', msg(S, 'serv', 'sec', { serv: 2 }), true)
// dono 27/12 23h05, o exemplo dele passo a passo (conversa nova entre gabinete do secretário e secretário)
const E = (cred, abre) => msg(S, abre ? 'sec' : 'gs', abre ? 'gs' : 'sec', cred, abre)
await caso('manhã: o secretário escreve e abre 3', 'sec', E({ gs: 3 }, true), true)
await caso('manhã: resposta 1 (sobram 2)', 'gs', E({ gs: 2 }), true)
await caso('manhã: resposta 2 (sobra 1)', 'gs', E({ gs: 1 }), true)
await caso('manhã: resposta 3 (zerou)', 'gs', E({ gs: 0 }), true)
await caso('manhã: zerou, a quarta é negada', 'gs', E({ gs: -1 }), false)
await caso('tarde: o secretário escreve de novo e volta a 3', 'sec', E({ gs: 3 }, true), true)
await caso('tarde: gasta a primeira', 'gs', E({ gs: 2 }), true)
await caso('tarde: gasta a segunda', 'gs', E({ gs: 1 }), true)
await caso('tarde: gasta a terceira', 'gs', E({ gs: 0 }), true)
await caso('noite: o secretário escreve e abre mais 3', 'sec', E({ gs: 3 }, true), true)
await caso('não soma: o saldo nunca passa de 3', 'sec', E({ gs: 6 }, true), false)
await caso('amanhã de manhã: escreve de novo, continua 3 (não vira 6)', 'sec', E({ gs: 3 }, true), true)
await caso('amanhã de manhã: responde (sobram 2)', 'gs', E({ gs: 2 }), true)
await caso('amanhã de manhã: responde de novo (sobra 1, como ele gastou 2)', 'gs', E({ gs: 1 }), true)
await caso('amanhã à tarde: escreve de novo e volta a 3', 'sec', E({ gs: 3 }, true), true)
await caso('amanhã à tarde: responde de novo (sobram 2)', 'gs', E({ gs: 2 }), true)
await caso('servidor conversa à vontade com servidor', 'serv', msg(S, 'serv', 'serv2'), true)
await caso('gabinete do prefeito não começa com o prefeito', 'gp', msg(G, 'gp', 'pref'), false)
await caso('prefeito abre respostas para o gabinete dele', 'pref', msg(G, 'pref', 'gp', { gp: 3 }, true), true)
await caso('gabinete do prefeito responde ao prefeito gastando 1', 'gp', msg(G, 'gp', 'pref', { gp: 2 }), true)
// reunião: quem marca é o chefe para o subordinado
await caso('servidor não convida o secretário para reunião', 'serv', reu('serv', ['sec']), false)
await caso('gabinete do secretário não convida o secretário', 'gs', reu('gs', ['sec']), false)
await caso('servidor não convida o prefeito', 'serv', reu('serv', ['pref']), false)
await caso('servidor convida servidor', 'serv', reu('serv', ['serv2']), true)
await caso('secretário convida a equipe', 'sec', reu('sec', ['serv', 'gs']), true)
// tarefa e comando: o banco já recusava, continua recusando
await caso('servidor não manda tarefa ao secretário', 'serv', { [`${S}itens/i1`]: { titulo: 't', tipo: 'chamado', nivel: 'normal', formato: 'simples', criador: 'serv', prazo: 1, status: 'aberto', participantes: { sec: { nome: 'S', papel: 'destino' } } } }, false)
await caso('secretário manda comando ao servidor', 'sec', { [`${S}itens/i2`]: { titulo: 't', tipo: 'comando', nivel: 'normal', formato: 'simples', criador: 'sec', prazo: 1, status: 'aberto', participantes: { serv: { nome: 'V', papel: 'destino' } } } }, true)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
