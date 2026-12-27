// O que o Timi diz por conta própria (dono 27/12): as situações em que fala, as em que fica calado e a que vem primeiro. Pessoas inventadas.
// Não toca no banco nem na internet. Rodar: node scripts/testar-assessor.mjs (as travas também rodam).
import { assessor } from './agente-carregar.mjs'

const D = 864e5, M = 6e4, AGORA = Date.UTC(2026, 11, 28, 11, 10) // segunda, 28/12/2026, 8h10 em Maceió
const eu = { id: 'eu', nome: 'João Exemplo', tipo: 'prefeito', ativo: true, setor_nome: '' }
const item = (id, prazo, criador, com, mais = {}) => ({ id, titulo: `Comando ${id}`, tipo: 'comando', formato: 'simples', nivel: 'normal', status: 'andamento', criado_em: AGORA - 20 * D, prazo: AGORA + prazo, criador, criador_nome: criador === 'eu' ? eu.nome : 'Lia Melo', participantes: { [com[0]]: { nome: com[1], papel: 'destino', em: 0 } }, responsavel: com[0], responsavel_nome: com[1], responsaveis: { [com[0]]: com[1] }, ...mais })
const reu = (id, min, st = 'aceito') => ({ id, assunto: `Reunião ${id}`, quando: AGORA + min * M, local: 'Sala 2', status: 'agendada', criador: 'lia', criador_nome: 'Lia Melo', participantes: { eu: { nome: eu.nome, status: st, em: 0 } } })
const MARCOS = ['m', 'Marcos Reis'], EU = ['eu', eu.nome]
const FALAS = []
const fala = (s, ditas = []) => { const x = assessor.falaDoTimi({ eu, itens: [], reunioes: [], rota: 'painel', agora: AGORA, ...s }, new Set(ditas)); FALAS.push([JSON.stringify(s).slice(0, 80), x]); return x }
const falhas = [], confere = (nome, ok, veio) => { if (!ok) falhas.push(`${nome} | veio: ${JSON.stringify(veio)}`) }
const diz = (nome, f, re, humor) => confere(nome, f && re.test(`${f.titulo} ${f.texto}`) && (!humor || f.humor === humor), f)

const atrasados = [item('a', -5 * D, 'eu', MARCOS), item('b', -D, 'eu', MARCOS)]
let f = fala({ abriu: true, itens: atrasados, reunioes: [reu('r', 80), reu('s', 300)] })
diz('ao abrir: reuniões e o pior atraso', f, /^Bom dia, João\. Hoje tem duas reuniões, a primeira às 0?9:30\. Me preocupam duas demandas atrasadas\. A pior: Comando a, 5 dias\.$/, 'ruim')
confere('ao abrir: é a abertura e leva às atrasadas', f?.abertura && f.botoes[0].ir === '#caixa/atrasados', f)
confere('ao abrir: a mesma fala não se repete', fala({ abriu: true, itens: atrasados }, [fala({ abriu: true, itens: atrasados }).id]) === null)
diz('ao abrir sem nada: fica contente', fala({ abriu: true }), /Nada atrasado e nada vence hoje/, 'bom')
diz('ao abrir com um que vence hoje', fala({ abriu: true, itens: [item('h', 5 * 36e5, 'lia', EU)] }), /Comando h vence hoje/, 'neutro')
confere('andando pelo painel, sem abrir: calado', fala({ itens: atrasados }) === null)
confere('o que é da equipe ou só acompanho não vira preocupação minha', fala({ abriu: true, itens: [item('e', -9 * D, 'lia', MARCOS), item('c', -9 * D, 'lia', MARCOS, { participantes: { eu: { nome: eu.nome, papel: 'acompanha', em: 0 }, m: { nome: 'Marcos', papel: 'destino', em: 0 } } })] })?.humor === 'bom')

f = fala({ rota: 'item', arg: 'a', itens: atrasados })
diz('atrasada que mandei: preocupa, diz com quem e que ninguém cobrou', f, /5 dias de atraso\. Está com Marcos\. Ninguém cobrou ainda\. Marcos nem confirmou que viu/, 'ruim')
confere('atrasada que mandei: oferece cobrar', f?.botoes[0]?.cobrar === 'a', f)
diz('já cobrada', fala({ rota: 'item', arg: 'a', itens: [item('a', -5 * D, 'eu', MARCOS, { cobrancas: { x: { uid: 'eu', em: AGORA - D, n: 1, para: { m: 'Marcos' } }, y: { uid: 'eu', em: AGORA - D / 2, n: 2, para: { m: 'Marcos' } } } })] }), /Você já cobrou duas vezes e continua parado/, 'ruim')
f = fala({ rota: 'item', arg: 'z', itens: [item('z', -3 * D, 'lia', EU)] })
diz('atrasada comigo', f, /Isto está com você, 3 dias atrasado\. Lia está esperando/, 'ruim'); confere('atrasada comigo: não oferece cobrar', !f?.botoes.some((b) => b.cobrar), f)
diz('vence amanhã', fala({ rota: 'item', arg: 'k', itens: [item('k', D, 'eu', MARCOS)] }), /Vence amanhã\. Está com Marcos/, 'neutro')
confere('prazo folgado: calado', fala({ rota: 'item', arg: 'k', itens: [item('k', 9 * D, 'eu', MARCOS)] }) === null)
confere('da equipe, atrasada, que não é minha: calado', fala({ rota: 'item', arg: 'e', itens: [item('e', -9 * D, 'lia', MARCOS)] }) === null)
diz('resolvida no prazo: alegra', fala({ rota: 'item', arg: 'f', itens: [item('f', D, 'eu', MARCOS, { status: 'resolvido', fechamento: { uid: 'm', nome: 'Marcos Reis', em: AGORA - 36e5, texto: '' } })] }), /Marcos fechou dentro do prazo/, 'bom')
confere('cancelada: calado', fala({ rota: 'item', arg: 'f', itens: [item('f', -D, 'eu', MARCOS, { status: 'cancelado' })] }) === null)

diz('lista: quem segura mais de uma', fala({ rota: 'caixa', itens: atrasados }), /Marcos está segurando duas demandas\. A mais antiga é Comando a/, 'ruim')
confere('lista com uma só: calado', fala({ rota: 'caixa', itens: atrasados.slice(0, 1) }) === null)
diz('reunião em 20 minutos fala em qualquer tela, antes do resto', fala({ rota: 'item', arg: 'a', itens: atrasados, reunioes: [reu('r', 20)] }), /começa em 20 minutos\. Reunião r, Sala 2/)
confere('já estou na reunião: calado', fala({ rota: 'reuniao', arg: 'r', reunioes: [reu('r', 20)] }) === null)
confere('recusei a reunião: calado', fala({ rota: 'chat', reunioes: [reu('r', 20, 'recusado')] }) === null)
diz('convite sem resposta', fala({ rota: 'reunioes', reunioes: [reu('r', 300, 'convidado')] }), /Um convite espera a sua resposta\. Lia chamou você para Reunião r, hoje/)
const aviso = (titulo, frase, mais = {}) => ({ id: 'n1', titulo, texto: 'Ana', frase, em: AGORA, tipo: 'outro', item: 'a', ...mais })
diz('chegou cobrança', fala({ rota: 'chat', avisos: [aviso('Cobrança: X', 'Ana cobrou X')] }), /Olhe isto\. Ana cobrou X\./, 'ruim')
diz('chegou coisa boa', fala({ rota: 'chat', avisos: [aviso('Resolvido: X', 'Ana concluiu X', { tipo: 'concluido' })] }), /Notícia boa\. Ana concluiu X\./, 'bom')
confere('aviso do comando que já está aberto: não repete', fala({ rota: 'item', arg: 'q', itens: [], avisos: [aviso('Cobrança: X', 'Ana cobrou X', { item: 'q' })] }) === null)
diz('mensagem nova no Chat, sem o texto', fala({ rota: 'painel', mensagens: [{ outro: 'm', nome: 'Marcos Reis', em: AGORA, ultimo: 'segredo' }] }), /^(?!.*segredo).*Mensagem nova no Chat\. De Marcos\./)
diz('duas conversas sem ler', fala({ rota: 'painel', mensagens: [{ outro: 'm', nome: 'Marcos Reis', em: AGORA }, { outro: 'l', nome: 'Lia Costa', em: AGORA - 1 }] }), /Duas conversas sem ler\. De Marcos e Lia\./)
confere('já no Chat: calado', fala({ rota: 'chat', mensagens: [{ outro: 'm', nome: 'Marcos Reis', em: AGORA }] }) === null)

// dono 27/12: "Quer que eu ajude a fechar?" sem botão de sim. Vence hoje e é comigo: só oferece o que a tela deixa fazer ali
const hoje = [item('v', 5 * 36e5, 'lia', EU)], pode = (fechar, prazo) => ({ id: 'v', fechar, prazo })
f = fala({ rota: 'item', arg: 'v', itens: hoje, podeAqui: pode(true, true) })
confere('vence hoje comigo: Fechar agora e Pedir mais prazo, de verdade', f?.titulo.startsWith('Vence hoje') && f.botoes.map((b) => `${b.nome}:${b.fazer}`).join() === 'Fechar agora:fechar,Pedir mais prazo:prazo', f)
confere('vence hoje comigo, só posso fechar: só Fechar agora', fala({ rota: 'item', arg: 'v', itens: hoje, podeAqui: pode(true, false) })?.botoes.map((b) => b.fazer).join() === 'fechar')
confere('vence hoje comigo, monitoramento: Concluir agora', fala({ rota: 'item', arg: 'v', itens: [item('v', 5 * 36e5, 'lia', EU, { formato: 'monitoramento' })], podeAqui: pode(true, false) })?.botoes[0]?.nome === 'Concluir agora')
f = fala({ rota: 'item', arg: 'v', itens: hoje, podeAqui: pode(false, false) })
confere('vence hoje comigo e não posso nada aqui: só o aviso, sem botão', f && f.texto === 'Ainda dá tempo.' && f.botoes.length === 0, f)
confere('o que a tela de outra demanda deixa fazer não vale aqui', fala({ rota: 'item', arg: 'v', itens: hoje, podeAqui: { id: 'x', fechar: true, prazo: true } })?.botoes.length === 0)
// dono 27/12 13h14: "Lembre que o timi é o assessor e avisa tudo". Pedido de etapas ou de prazo esperando resposta nunca vira "tudo em dia".
const etapas = { pedido_etapas: { uid: 'm', nome: 'Marcos Reis', em: AGORA - 36e5, etapas: { e1: { texto: 'Medir', ordem: 1 }, e2: { texto: 'Comprar', ordem: 2 }, e3: { texto: 'Pintar', ordem: 3 } } } }, maisPrazo = { pedido_prazo: { uid: 'm', nome: 'Marcos Reis', em: AGORA, de: 0, para: 0, motivo: 'chuva' } }
f = fala({ abriu: true, itens: [item('p', 9 * D, 'eu', MARCOS, etapas)] })
diz('ao abrir com pedido de etapas: conta quem pediu', f, /^(?!.*Nada atrasado).*Marcos pediu para fazer em etapas: Comando p\. Falta a sua resposta/, 'neutro'); confere('ao abrir com pedido: leva ao comando', f?.botoes[0]?.ir === '#item/p', f)
diz('ao abrir com pedido de prazo', fala({ abriu: true, itens: [item('p', 9 * D, 'eu', MARCOS, maisPrazo)] }), /Marcos pediu mais prazo: Comando p/, 'neutro')
f = fala({ abriu: true, itens: [item('p', 9 * D, 'eu', MARCOS, etapas), item('q', 9 * D, 'eu', MARCOS, maisPrazo)] })
diz('ao abrir com dois pedidos', f, /Dois pedidos esperam a sua resposta/); confere('dois pedidos: mostra na conversa', f?.botoes[0]?.pergunta === 'O que espera por mim?', f)
diz('quem pediu não ouve que falta a resposta dele', fala({ abriu: true, itens: [item('p', 9 * D, 'lia', EU, etapas)] }), /^(?!.*sua resposta).*Nada atrasado/)
diz('no comando com pedido de etapas', fala({ rota: 'item', arg: 'p', itens: [item('p', 9 * D, 'eu', MARCOS, etapas)] }), /Marcos pede para fazer em três etapas\. Começa por "Medir"/, 'neutro')
diz('no comando com pedido de prazo', fala({ rota: 'item', arg: 'p', itens: [item('p', 9 * D, 'eu', MARCOS, maisPrazo)] }), /Marcos pede mais prazo/, 'neutro')
// trava geral: nenhuma fala pergunta sem dar como responder
for (const [nome, x] of FALAS) if (x && /\?/.test(`${x.titulo} ${x.texto}`) && !x.botoes.length) falhas.push(`pergunta sem botão (${nome}) | veio: ${JSON.stringify(x)}`)

console.log(falhas.length ? falhas.map((x) => 'FALHOU ' + x).join('\n') : 'Timi puxa a conversa: todas as situações certas.')
if (falhas.length) process.exit(1)
