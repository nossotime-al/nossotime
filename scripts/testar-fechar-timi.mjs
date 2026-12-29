// Dono 27/12: "Isso é um comando que tem que ser fechado com anexo e comentário... o Timi só pede pra escrever". O Timi fecha do jeito da tela:
// o mesmo nome, o mesmo texto obrigatório e o mesmo anexo. No aviso de prazo, oferece fechar e pedir mais prazo, com a hora do prazo (não a do aviso).
// Meta e projeto do Plano da gestão o Timi não fecha ("é coisa de gestão, em tela grande"). Não toca no banco. Rodar: node scripts/testar-fechar-timi.mjs
import { readFileSync } from 'node:fs'
import { acoes } from './agente-carregar.mjs'
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')
const D = 864e5, AGORA = Date.now()
const eu = { id: 'jp', nome: 'Jose Paulao', tipo: 'setor', ativo: true }, lia = { id: 'lia', nome: 'Lia Melo', tipo: 'secretario', ativo: true }
const item = (id, mais = {}) => ({ id, titulo: `Comando ${id}`, tipo: 'comando', formato: 'simples', nivel: 'normal', status: 'andamento', criado_em: AGORA - 2 * D, prazo: AGORA + 5 * 36e5, criador: 'lia', criador_nome: 'Lia Melo',
  participantes: { jp: { nome: eu.nome, papel: 'destino', em: 0 } }, responsavel: 'jp', responsavel_nome: eu.nome, responsaveis: { jp: eu.nome }, ...mais })
const itens = [item('c'), item('p', { participantes: { jp: { nome: eu.nome, papel: 'destino', em: 0 }, ana: { nome: 'Ana', papel: 'destino', em: 0 } }, responsavel: 'ana', responsavel_nome: 'Ana', responsaveis: { ana: 'Ana' } }),
  item('m', { formato: 'monitoramento', criador: 'jp', participantes: {} , responsavel: undefined, responsaveis: undefined }), item('pl', { formato: 'monitoramento', criador: 'jp', plano: { pid: 'x', programa: 'y', inicio: AGORA - D } }), item('ps', { plano: { pid: 'x', programa: 'y', inicio: AGORA - D } })]
const vida = { eu, itens, reunioes: [], membros: [eu, lia], abertos: [], online: new Set(), conversas: [], avisos: [], fixados: [], ferias: {} }
const age = { eu, vida, veTudo: false, adm: false, possiveis: [], nomeTipo: 'Comando', arquivos: [], ir() {}, criar: async () => '' }
const acao = (a, id) => ({ formato: 'acao', transcricao: '', resposta: '', acao: a, itens: [id], pessoas: [], titulo: '', descricao: '', prazo: 0, nivel: 'normal', local: '', valor: '' })
const falhas = [], confere = (nome, ok, veio) => { if (!ok) falhas.push(`${nome} | veio: ${JSON.stringify(veio)}`) }
const ficha = (a, id, quem = age) => acoes.fichaDaAcao(acao(a, id), quem), campos = (f) => typeof f === 'string' ? f : f.campos.map((c) => `${c.k}:${c.nome}${c.opcional ? '?' : ''}`).join()
let f = ficha('concluir', 'c')
confere('comando com responsável: Fechar como resolvido, botão Fechar, como na tela', f.nome === 'Fechar como resolvido' && f.botao === 'Fechar' && campos(f) === 'texto:Como foi resolvido,anexo:Anexo?', f.nome + ' ' + campos(f))
f = ficha('concluir', 'p')
confere('colega no comando: Concluir minha parte, justificativa e foto', f.nome === 'Concluir minha parte' && campos(f) === 'texto:Justificativa,anexo:Foto?', f.nome + ' ' + campos(f))
f = ficha('concluir', 'm', { ...age, veTudo: true })
confere('monitoramento: Concluir o monitoramento, com anexo', f.nome === 'Concluir o monitoramento' && campos(f) === 'texto:Como foi resolvido,anexo:Anexo?', typeof f === 'string' ? f : f.nome + ' ' + campos(f))
f = ficha('registrar', 'm', { ...age, veTudo: true })
confere('registrar o que foi feito: com anexo, como na tela', campos(f) === 'texto:O que foi feito,anexo:Anexo?', campos(f))
for (const a of ['concluir', 'encerrar', 'excluir']) for (const id of ['pl', 'ps']) { const x = ficha(a, id, { ...age, veTudo: true, adm: true }); confere(`Plano da gestão (${id}): o Timi não faz ${a}, só aponta a tela grande`, typeof x === 'string' && x.includes(acoes.NO_PLANO), x) }
const nomes = (n) => acoes.respostasDoAviso(n, vida, false, false).map((r) => `${r.nome}:${r.acao.acao}`).join()
confere('aviso de prazo comigo: Fechar agora, Pedir mais prazo e Comentar', nomes({ item: 'c', prazo: true }) === 'Fechar agora:concluir,Pedir mais prazo:prazo,Comentar:comentar', nomes({ item: 'c', prazo: true }))
confere('aviso de prazo, colega: Concluir minha parte', nomes({ item: 'p', prazo: true }).startsWith('Concluir minha parte:concluir'), nomes({ item: 'p', prazo: true }))
confere('aviso de prazo do Plano: não oferece fechar', !/concluir/.test(nomes({ item: 'ps', prazo: true })), nomes({ item: 'ps', prazo: true }))
confere('outro aviso continua como era: ciência e Responder', nomes({ item: 'c' }) === 'Dar ciência:ciencia,Responder:comentar', nomes({ item: 'c' }))
// dono 27/12 18h44: "quando eu mando um comando para a pessoa, a responsabilidade é dela": quem mandou cobra ou comenta, não fecha
const chefe = { id: 'gab', nome: 'Gabi', tipo: 'gabinete', ativo: true }
// 'md' vence daqui a um minuto: é hoje, a qualquer hora que o teste rode
const mandado = item('md', { criador: 'gab', criador_nome: 'Gabi', prazo: AGORA + 6e4 }), semResp = item('sr', { criador: 'gab', responsavel: undefined, responsaveis: undefined }), meu = item('mm', { criador: 'gab', participantes: undefined, responsavel: undefined, responsaveis: undefined })
const vidaC = { ...vida, eu: chefe, itens: [mandado, semResp, meu], membros: [eu, chefe] }, ageC = { ...age, eu: chefe, vida: vidaC }
const { fechaOComando, hojeOuAtrasado } = (await import('./agente-carregar.mjs')).modelo
const M = Date.UTC(2026, 11, 27, 15)
confere('cobrar no dia do prazo e depois, não antes', hojeOuAtrasado({ prazo: M + 3 * 36e5 }, M) && hojeOuAtrasado({ prazo: M - 864e5 }, M) && !hojeOuAtrasado({ prazo: M + 864e5 }, M))
confere('quem mandou não fecha o comando do responsável', !fechaOComando(mandado, 'gab') && fechaOComando(mandado, 'jp'))
confere('sem responsável: fecha quem foi marcado, não quem mandou', !fechaOComando(semResp, 'gab') && fechaOComando(semResp, 'jp'))
confere('o comando que ficou com quem mandou ele mesmo fecha', fechaOComando(meu, 'gab'))
confere('quem só acompanha não fecha', !fechaOComando(item('ac', { responsavel: undefined, responsaveis: undefined, participantes: { jp: { nome: 'J', papel: 'acompanha', em: 0 } } }), 'jp'))
for (const quem of [ageC, { ...ageC, veTudo: true, adm: true }]) { const x = ficha('concluir', 'md', quem); confere(`Timi: quem mandou não fecha${quem.veTudo ? ' (nem sendo chefe ou ADM)' : ''}`, typeof x === 'string' && /quem fecha é quem recebeu o comando; você pode cobrar ou comentar/.test(x), x) }
const nomesC = (n) => acoes.respostasDoAviso(n, vidaC, false, false).map((r) => `${r.nome}:${r.acao.acao}`).join()
confere('aviso de prazo para quem mandou: Cobrar e Comentar, sem Fechar', nomesC({ item: 'md', prazo: true }) === 'Cobrar:cobrar,Comentar:comentar', nomesC({ item: 'md', prazo: true }))
// dono 29/12: "quando você manda a cobrança aquele cartão não sai e ainda fica como se tivesse ainda pra cobrar... cobrado 8 vezes". TRAVA: cobrou, saiu
{
  const { notificacoes: N } = await import('./agente-carregar.mjs')
  const hojeE = new Date(AGORA).toLocaleDateString('en-CA', { timeZone: 'America/Maceio' }), ontemE = new Date(AGORA - D).toLocaleDateString('en-CA', { timeZone: 'America/Maceio' }), amanhaE = new Date(AGORA + D).toLocaleDateString('en-CA', { timeZone: 'America/Maceio' })
  const cob = (uid, em) => ({ cobrancas: { c1: { uid, nome: uid, texto: 'Cadê?', em, n: 1, para: { jp: eu.nome } } } })
  const ve = (i, id, quem = chefe, tudo = false) => { const v = { ...vidaC, eu: quem, itens: [i] }, n = { id, item: i.id, prazo: true }, r = acoes.respostasDoAviso(n, v, tudo, false); return { sai: acoes.avisoCobrado(n, v, tudo, false), espera: acoes.esperaResposta(r), nomes: r.map((x) => x.nome).join() } }
  const idDe = (e) => `prazo-md-${e}`, ok = (nome, x, sai) => confere(nome, x.sai === sai && x.espera === !sai && /Cobrar/.test(x.nomes) === !sai, x)
  ok('ainda não cobrou: o cartão fica com Cobrar', ve(mandado, idDe(hojeE)), false)
  ok('cobrou hoje: o cartão sai, sem Cobrar e fora do "sem resposta"', ve({ ...mandado, ...cob('gab', AGORA) }, idDe(hojeE)), true)
  ok('cobrou hoje, sendo chefe que vê tudo: sai também', ve({ ...mandado, ...cob('gab', AGORA) }, idDe(hojeE), chefe, true), true)
  ok('cartão de ontem, cobrado hoje: sai', ve({ ...mandado, prazo: AGORA - D, ...cob('gab', AGORA) }, idDe(ontemE)), true)
  ok('cobrou num dia antes do aviso: o cartão novo aparece', ve({ ...mandado, ...cob('gab', AGORA) }, idDe(amanhaE)), false)
  ok('quem cobrou foi outra pessoa: o cartão continua para esta', ve({ ...mandado, ...cob('outro', AGORA) }, idDe(hojeE)), false)
  const antiga = { ...mandado, registros: { r1: { uid: 'gab', nome: 'Gabi', em: AGORA, tipo: 'cobranca', texto: 'Cadê?' } } }
  ok('cobrança que só está no histórico também vale', ve(antiga, idDe(hojeE)), true)
  const pediu = ve({ ...mandado, ...cob('gab', AGORA), pedido_prazo: { uid: 'jp', nome: eu.nome, para: AGORA + 3 * D, em: AGORA } }, idDe(hojeE))
  confere('cobrou e a pessoa pediu mais prazo: o cartão volta, para decidir', !pediu.sai && /Aprovar prazo/.test(pediu.nomes), pediu)
  const recebeu = ve({ ...mandado, ...cob('gab', AGORA) }, idDe(hojeE), eu)
  confere('para quem foi cobrado o cartão fica, com Responder', !recebeu.sai && recebeu.nomes === 'Responder', recebeu)
  const sino = (i) => N.prazosDeHoje([{ ...i, prazo: AGORA }], 'gab')[0]?.lido
  confere('sino e número: cobrou hoje, conta como lido; sem cobrar, não', sino({ ...mandado, ...cob('gab', AGORA) }) === true && sino(mandado) === false && N.prazosDeHoje([{ ...mandado, prazo: AGORA, ...cob('gab', AGORA) }], 'jp')[0]?.lido === false)
  const cvC = ler('src/telas/ComandoVoz.tsx')
  confere('a conversa do Timi tira o cartão já cobrado e não conta de novo', /: semCobrados\(falas\)\}/.test(cvC) && /semCobrados = [^\n]*!avisoCobrado\(f\.aviso/.test(cvC) && /const novos = [^\n]*!avisoCobrado\(n, timi/.test(cvC))
  confere('o balão do Timi não oferece cobrar de novo no mesmo dia', /const cobra = [^\n]*!cobreiDesde\(i, s\.eu\.id, agora\)/.test(ler('src/lib/assessorTimi.ts')))
}
confere('na tela do comando: quem fecha segue fechaOComando, e o banco tem a mesma regra', /i\.formato === 'simples' \? fechaOComando\(i, eu\.id\)/.test(ler('src/telas/ItemTela.tsx')) && /i\.formato === 'simples' \? fechaOComando\(i, eu\.id\)/.test(ler('src/lib/acoesTimi.ts')) && /Nem chefe nem ADM fecham o comando de outra pessoa/.test(ler('scripts/regras.mjs')) && /testar-regras-responsavel\.mjs/.test(ler('.github/workflows/central-robos.yml')))
// o anexo escolhido no formulário vai junto ao fechar, e a tela mostra o campo
const at = ler('src/lib/acoesTimi.ts'), cv = ler('src/telas/ComandoVoz.tsx'), tm = ler('src/telas/fone/Timi.tsx')
confere('o anexo do formulário chega no fechamento', /fazer: async \(v, arquivos\) => \{ const cc = arquivos \? \{ \.\.\.c, arquivos \} : c;/.test(at) && /await def\.faz\(x\.i, v, x\.d, cc\)/.test(at) && /fi\.fazer\(v, arquivos\)/.test(cv))
confere('o formulário do Timi mostra o anexo', /c\.tipo === 'anexo' \? \(mudarArquivos \? <EscolherArquivos arquivos=\{arquivos\} mudar=\{mudarArquivos\} \/>/.test(tm) && /<ConversaTimi arquivos=\{arquivos\} mudarArquivos=\{mudarDoFormulario\}/.test(cv))
// dono 28/12 ("Faltando opção de anexo"): "Montei para você conferir" no celular também deixa anexar, e o arquivo vai no envio
const montou = (formato) => ({ formato, transcricao: '', titulo: 'Levantar o estoque', descricao: '', pessoas: ['lia'], responsavel: 'lia', prazo: AGORA + 2 * D, nivel: 'normal', local: '', duvida: '' })
let enviado = null; const noCelular = { ...age, celular: true, possiveis: [lia], criar: async (e) => { enviado = e; return 'novo' } }
for (const [formato, nome] of [['simples', 'comando'], ['lembrete', 'lembrete']]) {
  const x = acoes.fichaDeCriar(montou(formato), noCelular), l = x.campos.find((c) => c.tipo === 'anexo')
  confere(`conferir o ${nome} no celular: linha Anexo, opcional, dizendo Foto ou PDF`, l?.nome === 'Anexo' && l.opcional && l.vazio === 'Foto ou PDF', campos(x))
}
const novoComando = acoes.fichaDeCriar(montou('simples'), noCelular), foto = { name: 'foto.jpg' }
await novoComando.fazer(Object.fromEntries(novoComando.campos.map((c) => [c.k, c.valor])), [foto])
confere('o anexo escolhido ao conferir vai junto no comando', enviado?.arquivos?.length === 1 && enviado.arquivos[0] === foto, enviado)
confere('o botão do anexo no formulário aparece com a cor do texto do balão', /\.arquivos\.arquivos > \.btn \{[^}]*color:var\(--fo-3\)/.test(ler('src/telas/fone/timi.css')))
confere('sem anexo, o comando segue podendo ser enviado', acoes.faltaNaFicha(novoComando, Object.fromEntries(novoComando.campos.map((c) => [c.k, c.valor]))) === '')
confere('a tela do celular liga o anexo ao conferir', /criar: \(e\) => criarEnviar\(e, true\), celular: !doLado \}/.test(ler('src/telas/NovoItem.tsx')) && /celular: timi!\.celular,/.test(cv) && /c\.vazio \?\? 'Sem'/.test(tm))
confere('com anexo no formulário, "muda para sexta" continua mexendo nele, e Não descarta o arquivo', /novos = ficha \? arquivos\.filter\(\(f\) => !doFormulario\.current\.has\(f\)\) : arquivos/.test(cv) && /desistir=\{\(\) => \{ setFicha\(null\); setArquivos\(\[\]\)/.test(cv))
confere('aviso de prazo diz a hora do prazo, não a do aviso', /const quandoDiz = \(n: Notificacao\) => \{ const p = n\.prazo \?/.test(cv) && /quandoDiz\(n\)/.test(cv) && !/conta = [^\n]*chegouEm\(n\.em\)/.test(cv) && /a\.prazo \? 'hoje' : quando\(a\.em\)/.test(ler('src/lib/timi.ts')))
confere('o Timi sabe: fechar é concluir, e meta e Plano não fecha', /Metas e projetos do Plano da gestão: você avisa como estão, mas não fecha/.test(ler('functions/timi.js')))
console.log(falhas.length ? falhas.map((x) => 'FALHOU ' + x).join('\n') : 'O Timi fecha como a tela, e não fecha meta nem Plano.')
if (falhas.length) process.exit(1)
