// Chamada de voz e vídeo (dono, 13/12): testa no emulador quem pode ligar, atender, ler e mexer em cada chamada.
// Trava: a chamada do chat é privada (nem o Time ADM lê), só quem já está nas conversas liga, só a equipe do Time ADM
// atende o suporte e só uma pessoa fica com cada chamada. Rodar: firebase emulators:exec --only database "node scripts/testar-regras-chamadas.mjs"
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, get, ref, remove, set, update } from 'firebase/database'
const ns = 't'
let n = 0
const app = (sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, 'a' + n++); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const regras = (await import('node:fs')).readFileSync(new URL('../firebase/database.rules.json', import.meta.url), 'utf8')
await fetch(`http://localhost:9000/.settings/rules.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: regras })
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  timeadm_admins: { adm1: { nome: 'A1', ativo: true, desde: 1 }, adm2: { nome: 'A2', ativo: true, desde: 1 } },
  suporte: { cli: { de: 'cli', status: 'aberto', atualizado_em: 1 } },
  instituicoes: { mcz: { orgaos: { semed: { conversas: { a: { a_b: { outro: 'b', nome: 'B', ultimo: 'oi', em: 1, lida: true } }, b: { a_b: { outro: 'a', nome: 'A', ultimo: 'oi', em: 1, lida: false } } } } } } },
}) })

let falhas = 0
const ok = (p) => p.then(() => true, () => false)
async function caso(nome, p, esperado) {
  const r = await p
  if (r !== esperado) falhas++
  console.log(r === esperado ? 'OK ' : 'ERRO', nome, '→', r ? 'deixou' : 'negou')
}
const sdp = { type: 'offer', sdp: 'v=0', n: 0 }
const chat = (de, para, par = 'a_b') => ({ de, de_nome: de.toUpperCase(), para, para_nome: para, origem: 'chat', tipo: 'video', status: 'chamando', criada_em: { '.sv': 'timestamp' }, inst: 'mcz', org: 'semed', par, oferta: sdp })
const sup = (de, para) => ({ de, de_nome: de, para, origem: 'suporte', tipo: 'voz', status: 'chamando', criada_em: { '.sv': 'timestamp' }, oferta: sdp })

// ---- chat
await caso('A liga para B no chat (conversa existe)', ok(set(ref(app('a'), 'chamadas/c1'), chat('a', 'b'))), true)
await caso('A liga para C no chat (sem conversa)', ok(set(ref(app('a'), 'chamadas/c2'), chat('a', 'c', 'a_c'))), false)
await caso('A cria chamada em nome de B', ok(set(ref(app('a'), 'chamadas/c3'), chat('b', 'a'))), false)
await caso('A liga para ela mesma', ok(set(ref(app('a'), 'chamadas/c4'), chat('a', 'a'))), false)
await caso('B lê a chamada (é para ela)', ok(get(ref(app('b'), 'chamadas/c1'))), true)
await caso('C lê a chamada dos outros', ok(get(ref(app('c'), 'chamadas/c1'))), false)
await caso('Time ADM lê chamada do chat (privada)', ok(get(ref(app('adm1'), 'chamadas/c1'))), false)
await caso('B atende (resposta e status)', ok(update(ref(app('b'), 'chamadas/c1'), { status: 'atendida', resposta: { type: 'answer', sdp: 'v=0', n: 0 }, aparelho: 'x1' })), true)
await caso('B tenta trocar quem ligou', ok(update(ref(app('b'), 'chamadas/c1'), { de: 'b' })), false)
await caso('B tenta passar a chamada para outra pessoa', ok(update(ref(app('b'), 'chamadas/c1'), { para: 'c' })), false)
await caso('C mexe na chamada dos outros', ok(update(ref(app('c'), 'chamadas/c1'), { status: 'encerrada' })), false)
await caso('Campo que não existe', ok(update(ref(app('a'), 'chamadas/c1'), { qualquer: 1 })), false)
await caso('Combinação gigante (mais de 20 mil letras)', ok(update(ref(app('a'), 'chamadas/c1'), { oferta: { type: 'offer', sdp: 'x'.repeat(20001), n: 1 } })), false)
await caso('Candidato de rede de quem ligou', ok(set(ref(app('a'), 'chamadas/c1/ice_de/k1'), { c: '{"candidate":"x"}' })), true)
await caso('A apaga a chamada inteira', ok(remove(ref(app('a'), 'chamadas/c1'))), false)
// ---- aviso de que está tocando
await caso('A avisa B da chamada dela', ok(set(ref(app('a'), 'chamadas_para/b/c1'), { de: 'a', de_nome: 'A', tipo: 'video', origem: 'chat', em: 1 })), true)
await caso('C avisa B usando a chamada de A', ok(set(ref(app('c'), 'chamadas_para/b/c1'), { de: 'c', de_nome: 'C', tipo: 'video', origem: 'chat', em: 1 })), false)
await caso('A avisa C de uma chamada que é para B', ok(set(ref(app('a'), 'chamadas_para/c/c1'), { de: 'a', de_nome: 'A', tipo: 'video', origem: 'chat', em: 1 })), false)
await caso('B lê os próprios avisos', ok(get(ref(app('b'), 'chamadas_para/b'))), true)
await caso('A lê os avisos de B', ok(get(ref(app('a'), 'chamadas_para/b'))), false)
await caso('B apaga o próprio aviso', ok(remove(ref(app('b'), 'chamadas_para/b/c1'))), true)
// ---- suporte
await caso('Cliente liga para o suporte', ok(set(ref(app('cli'), 'chamadas/s1'), sup('cli', 'suporte'))), true)
await caso('Cliente liga direto para alguém do Time ADM', ok(set(ref(app('cli'), 'chamadas/s2'), sup('cli', 'adm1'))), false)
await caso('Cliente põe o toque para a equipe', ok(set(ref(app('cli'), 'suporte_chamando/cli'), { chamada: 's1', tipo: 'voz', de_nome: 'Cli', app: 'Nosso Time', orgao: 'semed', em: 1 })), true)
await caso('Outra pessoa põe toque com a chamada do cliente', ok(set(ref(app('c'), 'suporte_chamando/c'), { chamada: 's1', tipo: 'voz', de_nome: 'C', em: 1 })), false)
await caso('Time ADM vê quem está ligando', ok(get(ref(app('adm1'), 'suporte_chamando'))), true)
await caso('Qualquer pessoa vê quem está ligando', ok(get(ref(app('c'), 'suporte_chamando'))), false)
await caso('Time ADM lê a chamada do suporte', ok(get(ref(app('adm1'), 'chamadas/s1'))), true)
await caso('Pessoa de fora "atende" o suporte', ok(update(ref(app('c'), 'chamadas/s1'), { para: 'c', status: 'atendida' })), false)
await caso('Time ADM 1 atende o suporte', ok(update(ref(app('adm1'), 'chamadas/s1'), { para: 'adm1', status: 'atendida', aparelho: 'x' })), true)
await caso('Time ADM 2 tenta atender a mesma chamada', ok(update(ref(app('adm2'), 'chamadas/s1'), { para: 'adm2', status: 'atendida' })), false)
await caso('Time ADM apaga o toque atendido', ok(remove(ref(app('adm1'), 'suporte_chamando/cli'))), true)
await caso('Time ADM liga para o cliente (tem conversa no suporte)', ok(set(ref(app('adm1'), 'chamadas/s3'), sup('adm1', 'cli'))), true)
await caso('Time ADM liga para quem não tem conversa no suporte', ok(set(ref(app('adm1'), 'chamadas/s4'), sup('adm1', 'zzz'))), false)
await caso('Pessoa comum liga para outra pelo "suporte"', ok(set(ref(app('a'), 'chamadas/s5'), sup('a', 'b'))), false)

// ---- contador de gastos (servidor da Cloudflare)
const uso = (b, app = 'NT') => ({ b, em: { '.sv': 'timestamp' }, app })
await caso('A anota o uso da própria chamada', ok(set(ref(app('a'), 'chamadas_uso/2026-12/a_c1'), uso(1234))), true)
await caso('A anota de novo por cima (não muda o que foi anotado)', ok(set(ref(app('a'), 'chamadas_uso/2026-12/a_c1'), uso(1))), false)
await caso('A anota em nome de B', ok(set(ref(app('a'), 'chamadas_uso/2026-12/b_c1'), uso(10))), false)
await caso('A anota número absurdo', ok(set(ref(app('a'), 'chamadas_uso/2026-12/a_c9'), uso(9e12))), false)
await caso('A anota em mês inventado', ok(set(ref(app('a'), 'chamadas_uso/xx/a_c8'), uso(10))), false)
await caso('A lê o contador', ok(get(ref(app('a'), 'chamadas_uso'))), false)
await caso('Time ADM lê o contador', ok(get(ref(app('adm1'), 'chamadas_uso'))), true)
await caso('A mexe na soma do mês', ok(set(ref(app('a'), 'chamadas_uso_total/2026-12/b'), 0)), false)
await caso('A muda o teto do mês', ok(set(ref(app('a'), 'chamadas_config/limite_gb'), 99999)), false)
await caso('Time ADM muda o teto do mês', ok(set(ref(app('adm1'), 'chamadas_config/limite_gb'), 1000)), true)
await caso('Teto negativo', ok(set(ref(app('adm1'), 'chamadas_config/limite_gb'), -1)), false)

console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
