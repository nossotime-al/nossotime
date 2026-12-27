/* Trava do Muse no Criar (dono 26/12: "o Muse da Meta fica no lugar do Criar... vamos continuar com a IA do Gemini para o que já faz").
 * Sem banco e sem internet. Confere: só o Criar usa o Muse; fala vira texto pelo Gemini antes; PDF e foto vão no formato da Meta;
 * se o Muse falhar o Gemini monta; sem a chave tudo segue no Gemini; nunca o modelo que treina com os dados do cliente; o gasto entra no limite.
 * Rodar: node functions/testar-muse.js */
const assert = require('assert')
const fs = require('fs')
const path = require('path')
const Module = require('module')

const banco = new Map()
const ref = (p) => ({
  get: async () => ({ val: () => banco.get(p) ?? null, exists: () => banco.has(p) }),
  set: async (v) => { banco.set(p, v) },
  child: (c) => ref(`${p}/${c}`),
  transaction: async (f) => { banco.set(p, f(banco.get(p) ?? null)) },
})
const falsos = {
  'firebase-admin': { initializeApp: () => undefined, apps: [1], database: Object.assign(() => ({ ref }), { ServerValue: {} }), auth: () => ({}) },
  '@google-cloud/functions-framework': { http: () => undefined, cloudEvent: () => undefined },
  'adm-zip': function AdmZip() {},
  yauzl: {},
  '@anthropic-ai/sdk': function Anthropic() { return {} },
}
const carregar = Module._load
Module._load = function (pedido, ...resto) { return Object.prototype.hasOwnProperty.call(falsos, pedido) ? falsos[pedido] : carregar.call(this, pedido, ...resto) }

const resposta = { transcricao: 'fala', formato: 'simples', pessoas: ['p1', 'intruso'], responsavel: 'p1', titulo: 'Levantar o estoque', descricao: 'x', prazo: '2099-01-10T18:00', data_dita: true, nivel: 'normal', prioridade: 'normal', local: '', link: '', duvida: '', pergunta: '' }
let pedidos = [], museCai = false, museCorta = false
global.fetch = async (url, op) => {
  if (url.startsWith('https://olinda.bcb.gov.br/')) return { ok: true, json: async () => ({ value: [{ cotacaoVenda: 5, dataHoraCotacao: '2026-12-24' }] }) }
  const corpo = JSON.parse(op.body)
  const quem = url.startsWith('https://api.meta.ai/') ? 'muse' : 'gemini'
  pedidos.push({ quem, corpo, op })
  if (quem === 'muse') {
    if (museCai) return { ok: false, status: 503, json: async () => ({ error: { message: 'fora do ar' } }) }
    return { ok: true, json: async () => ({ choices: [{ finish_reason: museCorta ? 'length' : 'stop', message: { content: JSON.stringify(resposta) } }], usage: { prompt_tokens: 1000, completion_tokens: 100, prompt_tokens_details: { cached_tokens: 400 } } }) }
  }
  const transcrever = /Transcreva em português/.test(op.body)
  return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: transcrever ? 'para a Ana, levantar o estoque' : JSON.stringify(resposta) }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } }) }
}
process.env.GEMINI_CHAVE = 'g'
process.env.MUSE_CHAVE = 'm'
process.env.MUSE_MODELO = 'muse-spark-1.3-contributor' // mesmo que alguém configure, não pode ser usado
const semLog = console.error
console.error = () => undefined

;(async () => {
  const { comLimite } = require('./ia')
  const { comandoVoz } = require('./comandoVoz')
  const u = { email: 'bene.jr84@gmail.com', email_verified: true, uid: 'x' }
  const criar = async (corpo) => { pedidos = []; const r = await comandoVoz({ u, inst: 'maceio', org: 'o1', corpo: { pessoas: [{ id: 'p1', nome: 'Ana' }], ...corpo }, comLimite }); return [r, pedidos.map((p) => p.quem).join(',')] }

  // dono 27/12 0h54: a Meta fica desligada até o comando dele. Sem valor e com o valor antigo, nenhum pedido vai para ela
  for (const v of [null, 'muse', 'gemini']) { banco.set('orgaos/o1/config/ia_modelo/timi', v); assert.ok(!/muse/.test((await criar({ texto: 'Ana, levantar o estoque' }))[1]), `a IA da Meta atendeu desligada (${v})`) }
  banco.clear(); banco.set('orgaos/o1/config/ia_modelo/timi', 'meta')
  // a coleta das 6h guarda o dólar do dia e o gasto do Timi lê do banco
  await require('./dolar').guardarDolar({ ref })
  assert.strictEqual(banco.get('coleta_status/dolar').venda, 5, 'o dólar do dia não foi guardado')
  let [r, ordem] = await criar({ texto: 'Ana, levantar o estoque' })
  assert.strictEqual(ordem, 'muse', 'o Criar deixou de usar o Muse')
  assert.deepStrictEqual(r.pessoas, ['p1'], 'o Muse escolheu gente fora da lista')
  const c = pedidos[0].corpo
  assert.strictEqual(c.model, 'muse-ember-1.1', 'modelo que treina com os dados do cliente, ou mais caro que o combinado (dono 27/12: o mais barato)')
  assert.strictEqual(pedidos[0].op.headers.Authorization, 'Bearer m')
  assert.ok(c.response_format.json_schema.strict && c.max_tokens > 2500, 'resposta sem formato fixo ou sem folga para o raciocínio')
  const mes = [...banco.entries()].find(([k]) => /^instituicoes_extensoes\/maceio\/consumo_ia\/meses\/[\d-]+$/.test(k))[1]
  // dono 27/12: "conforme a minha conta": 600 novos, 400 repetidos e 100 de saída, no dólar do dia (5) com o IOF
  assert.ok(Math.abs(mes.timi.dolares - 0.0000778) < 1e-9 && Math.abs(mes.timi.reais - 0.000403) < 1e-9, 'o gasto do Timi não bate com a conta da Meta: ' + JSON.stringify(mes.timi))
  assert.ok(mes.por_ia.muse.chamadas === 1 && mes.reais > 0 && mes.orgs.o1.muse > 0, 'o gasto do Muse não entrou no limite do cliente')

  ;[r, ordem] = await criar({ audio: { mime: 'audio/webm', b64: 'AAAA' }, fotos: [{ mime: 'image/jpeg', b64: 'BBBB' }], documentos: [{ mime: 'application/pdf', b64: 'CCCC', nome: 'oficio.pdf' }] })
  assert.strictEqual(ordem, 'gemini,muse', 'a fala tem que virar texto antes de ir ao Muse')
  const partes = pedidos[1].corpo.messages[0].content
  assert.ok(partes.some((p) => p.type === 'text' && p.text.includes('para a Ana, levantar o estoque')), 'a fala não chegou ao Muse')
  assert.ok(partes.some((p) => p.type === 'image_url' && p.image_url.url === 'data:image/jpeg;base64,BBBB'), 'a foto não chegou ao Muse')
  assert.ok(partes.some((p) => p.type === 'file' && p.file.file_data === 'data:application/pdf;base64,CCCC'), 'o PDF não chegou ao Muse')

  museCai = true
  ;[r, ordem] = await criar({ audio: { mime: 'audio/webm', b64: 'AAAA' } })
  assert.ok(ordem === 'gemini,muse,gemini' && r.titulo === 'Levantar o estoque', 'com o Muse fora do ar o Gemini tem que montar')
  assert.ok(!/inline_data/.test(JSON.stringify(pedidos[2].corpo)), 'pagou a leitura do áudio duas vezes')
  museCai = false; museCorta = true
  ;[r, ordem] = await criar({ texto: 'oi' })
  assert.strictEqual(ordem, 'muse,gemini', 'resposta cortada do Muse foi aceita')
  assert.ok([...banco.values()].some((v) => v?.timi && Math.abs(v.timi.dolares / 0.0000778 - Math.round(v.timi.dolares / 0.0000778)) < 1e-3 && v.por_ia.muse.chamadas === Math.round(v.timi.dolares / 0.0000778)), 'a resposta cortada, que a Meta cobra, ficou fora da conta')
  museCorta = false

  pedidos = []
  for (const parte of ['analise', 'reuniao', 'auditoria', 'vistoria', undefined]) await comLimite('maceio', 'pergunta', 100, true, { org: 'o1', parte })
  assert.ok(pedidos.length === 5 && pedidos.every((p) => p.quem === 'gemini'), 'o Muse entrou no que é do Gemini')

  // Timi (dono 26/12): responde com o Muse, só aponta para cartões que a pessoa vê, e quem não é gabinete nem chefe só pergunta
  const timi = { cargo: 'Compras', ajuda: 'cobrar: manda uma cobrança', itens: [{ id: 'a1', titulo: 'Mutirão', com: 'Marcos', prazo: 'amanhã', situacao: 'em dia' }] }
  Object.assign(resposta, { formato: 'resposta', resposta: 'Estes estão com o Marcos.', itens: ['a1', 'de-outro'], abrir: 'site-de-fora' })
  ;[r, ordem] = await criar({ texto: 'o que está com o Marcos?', timi })
  assert.ok(ordem === 'muse' && r.formato === 'resposta' && r.resposta.startsWith('Estes'), 'o Timi não respondeu pelo Muse')
  assert.deepStrictEqual([r.itens, r.abrir], [['a1'], ''], 'o Timi apontou para cartão ou tela fora da lista')
  assert.ok(!('pessoas' in r) && pedidos[0].corpo.response_format.json_schema.schema.required.includes('resposta'), 'a resposta veio misturada com um comando')
  const base = 'instituicoes/maceio/orgaos/o1/membros/s1', setor = { uid: 's1' }
  const daEquipe = async (corpo) => { pedidos = []; return comandoVoz({ u: setor, inst: 'maceio', org: 'o1', corpo: { pessoas: [{ id: 'p1', nome: 'Ana' }], ...corpo }, comLimite }).catch((e) => e) }
  assert.strictEqual((await daEquipe({ texto: 'oi', timi })).codigo, 403, 'quem não é do órgão falou com o Timi')
  banco.set(base, { ativo: true, tipo: 'setor' })
  // dono 27/12 21h33: o Timi tomou o lugar do botão de voz e o Servidor(a) usa tudo o que ele faz, sem exceção: monta tarefa, reunião e lembrete
  Object.assign(resposta, { formato: 'simples', titulo: 'Levantar o estoque', pessoas: ['p1'], responsavel: 'p1', resposta: '', abrir: '' })
  r = await daEquipe({ texto: 'Ana, levantar o estoque até sexta', timi })
  assert.ok(r.formato === 'simples' && r.pessoas?.[0] === 'p1' && r.titulo === 'Levantar o estoque', 'Servidor(a) não conseguiu montar uma tarefa com o Timi')
  assert.deepStrictEqual(pedidos[0].corpo.response_format.json_schema.schema.properties.formato.enum, ['simples', 'monitoramento', 'obra', 'reuniao', 'lembrete', 'resposta', 'acao'], 'o Timi do Servidor(a) não pode montar tudo')
  for (const formato of ['reuniao', 'lembrete', 'monitoramento']) {
    resposta.formato = formato
    assert.strictEqual((await daEquipe({ texto: 'monta', timi })).formato, formato, `Servidor(a) não conseguiu montar ${formato} com o Timi`)
  }
  resposta.formato = 'obra'
  assert.strictEqual((await daEquipe({ texto: 'obra da creche', timi })).formato, 'simples', 'obra é só de chefe: o Servidor(a) montou obra')
  Object.assign(resposta, { formato: 'simples', titulo: undefined, pessoas: undefined, responsavel: undefined })
  assert.strictEqual((await daEquipe({ texto: 'crie' })).codigo, 403, 'o comando por voz antigo, sem o Timi, abriu para o Servidor(a)')
  // dono 26/12 23h26: ele prepara a ação; só ação conhecida, em cartão, reunião e pessoa da lista
  Object.assign(resposta, { formato: 'acao', acao: 'cobrar', itens: ['a1', 'de-outro'], pessoas: ['p1', 'px'], descricao: 'Preciso disso hoje.', valor: 'cor:<b>', resposta: 'Preparei.' })
  r = await daEquipe({ texto: 'cobra o Marcos', timi })
  assert.deepStrictEqual([r.formato, r.acao, r.itens, r.pessoas, r.valor], ['acao', 'cobrar', ['a1'], ['p1'], ''], 'a ação do Timi saiu da lista')
  resposta.acao = 'reuniao_aceitar'
  assert.strictEqual((await daEquipe({ texto: 'aceita', timi })).formato, 'resposta', 'ação de reunião usou o id de um cartão')
  resposta.acao = 'apagar_tudo'
  assert.strictEqual((await daEquipe({ texto: 'apaga', timi })).formato, 'resposta', 'ação desconhecida passou')
  Object.assign(resposta, { acao: 'configurar', valor: 'cor:esmeralda' })
  assert.strictEqual((await daEquipe({ texto: 'muda a cor', timi })).valor, 'cor:esmeralda')
  // custo do Timi por dia, pessoa e órgão, para o quadro do Time ADM; a chave por cliente desliga o Muse
  const doMes = () => [...banco.entries()].find(([k]) => /^instituicoes_extensoes\/maceio\/consumo_ia\/meses\/[\d-]+$/.test(k))[1].timi
  const antesDele = doMes().pessoas.s1.chamadas
  await daEquipe({ texto: 'oi', timi })
  const m = doMes()
  assert.ok(m.pessoas.s1.chamadas === antesDele + 1 && m.pessoas.s1.org === 'o1' && m.orgs.o1.chamadas === m.chamadas && Object.keys(m.dias).every((d) => /^d\d\d$/.test(d)) && m.reais > 0, 'o custo do Timi não ficou guardado por dia, pessoa e órgão')
  // dono 27/12: o agente de regras é o titular. Com a Meta desligada nenhuma IA monta por ele; a fala só vira texto
  const { museLigado } = require('./ia')
  const doAgente = async (corpo) => { pedidos = []; return comandoVoz({ u: setor, inst: 'maceio', org: 'o1', corpo: { pessoas: [{ id: 'p1', nome: 'Ana' }], timi, agente: true, ...corpo }, comLimite, museLigado }) }
  banco.set('orgaos/o1/config/ia_modelo/timi', null)
  assert.ok((await doAgente({ texto: 'algo solto' })).formato === 'desligado' && !pedidos.length, 'com a Meta desligada alguma IA respondeu no lugar do agente de regras')
  const ouviu = await doAgente({ audio: { mime: 'audio/webm', b64: 'AAAA' } })
  assert.ok(ouviu.formato === 'ouvi' && ouviu.transcricao === 'para a Ana, levantar o estoque' && pedidos.length === 1 && pedidos[0].quem === 'gemini', 'a fala tem que voltar escrita para o agente de regras')
  banco.set('orgaos/o1/config/ia_modelo/timi', 'meta')
  await doAgente({ texto: 'algo solto' })
  assert.ok(pedidos.length === 1 && pedidos[0].quem === 'muse', 'ligada no Time ADM, a Meta tem que entrar no que o agente não entendeu')
  banco.set('orgaos/o1/config/ia_modelo/timi', 'gemini')
  await daEquipe({ texto: 'oi', timi })
  assert.ok(pedidos.length === 1 && pedidos[0].quem === 'gemini', 'cliente com o Muse desligado ainda usou o Muse')
  banco.set('orgaos/o1/config/ia_modelo/timi', null)
  banco.set(base, { ativo: false, tipo: 'setor' })
  assert.strictEqual((await daEquipe({ texto: 'oi', timi })).codigo, 403, 'pessoa desativada falou com o Timi')
  Object.assign(resposta, { formato: 'simples', resposta: undefined, itens: undefined, abrir: undefined, acao: undefined, valor: undefined })

  delete process.env.MUSE_CHAVE
  ;[r, ordem] = await criar({ texto: 'oi' })
  assert.strictEqual(ordem, 'gemini', 'sem a chave do Muse o Criar tem que seguir no Gemini')

  const raiz = path.join(__dirname, '..')
  const semChave = ['publicar-firebase', 'ia-em-dia', 'publicar-funcoes-senha'].filter((f) => !/MUSE_CHAVE: \$\{\{ secrets\.MUSE_CHAVE \}\}/.test(fs.readFileSync(path.join(raiz, '.github/workflows', f + '.yml'), 'utf8')))
  assert.deepStrictEqual(semChave, [], 'publicar por aqui apagaria a chave do Muse')
  assert.ok(/deploy ia [\s\S]{0,400}MUSE_CHAVE=\$\{MUSE_CHAVE:-\}/.test(fs.readFileSync(path.join(__dirname, 'publicar-acoes.sh'), 'utf8')), 'a função ia perdeu a chave do Muse')
  console.log('ok   Muse no Criar e no Timi: só ele, com o Gemini de reserva, gasto no limite e sem treinar com os dados do cliente')
  process.exit(0)
})().catch((e) => { console.error = semLog; console.error('FALHA', e.message); process.exit(1) })
