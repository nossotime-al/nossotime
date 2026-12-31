/* O que o robô do treino pede ao Timi, e como confere (dono 29/12 10h54: "independente se eu tiver crédito aqui ou não, você vai rodar o treino").
 * Cada situação já nasce com a resposta certa. O Gemini só inventa o jeito de falar; quem confere é a conta aqui, nunca ele.
 * Pessoas e cartões inventados: os mesmos de scripts/testar-agente.mjs, no dia 26/12/2026. */
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const PESSOAS = [['ana', 'Ana'], ['carlos', 'Carlos'], ['marcos', 'Marcos'], ['rita', 'Rita']]
const DIAS = [['amanhã', '2026-12-27'], ['segunda-feira', '2026-12-28'], ['quarta-feira', '2026-12-30'], ['dia 5 de janeiro', '2027-01-05'], ['dia 12 de janeiro', '2027-01-12']]
const TAREFAS = [['pintar o muro da quadra', 'muro'], ['trocar as lâmpadas do posto', 'lampada'], ['conferir a lista de merendeiras', 'merendeira'], ['levantar os contratos vencidos', 'contrato'], ['limpar a caixa d\'água da escola', 'caixa'], ['buscar os remédios no depósito', 'remedio'], ['consertar o portão da garagem', 'portao'], ['organizar o arquivo de portarias', 'portaria'], ['visitar as famílias do abrigo', 'abrigo'], ['revisar a folha de ponto', 'ponto']]
const ASSUNTOS = [['a volta às aulas', 'aula'], ['o transporte escolar', 'transporte'], ['a campanha da dengue', 'dengue'], ['as férias da equipe', 'ferias']]
const LEMBRAR = [['assinar o contrato do aluguel', 'contrato'], ['ligar para o contador', 'contador'], ['levar os documentos ao cartório', 'cartorio'], ['renovar o crachá', 'cracha']]
/** Na lista dos cartões: [quer, palavra que a frase tem de ter, o que confere]. */
const AGIR = [
  ['cobrar o mutirão de limpeza, que está atrasado', ['mutir'], { acao: 'cobrar', itens: ['mutirao'] }], ['dar por concluído o ofício do Ministério Público', ['ofici'], { acao: 'concluir', itens: ['oficio'] }],
  ['cancelar de vez a reforma da creche', ['creche'], { acao: 'encerrar', itens: ['creche'] }], ['reabrir a compra das cadeiras, que já foi fechada', ['cadeira'], { acao: 'reabrir', itens: ['cadeiras'] }],
  ['dizer que está ciente do ofício do Ministério Público', ['ofici'], { acao: 'ciencia', itens: ['oficio'] }], ['aprovar o prazo a mais que o Marcos pediu no telhado', ['telhad'], { acao: 'aprovar_prazo', itens: ['telhado'] }],
  ['negar o prazo a mais que o Marcos pediu no telhado', ['telhad'], { acao: 'negar_prazo', itens: ['telhado'] }], ['mudar o prazo do levantamento das vacinas para o dia 8 de janeiro', ['vacina', '8'], { acao: 'prazo', itens: ['vacina'], dia: '2027-01-08' }],
  ['mudar o prazo da reforma da creche para o dia 30 de janeiro', ['creche', '30'], { acao: 'prazo', itens: ['creche'], dia: '2027-01-30' }], ['passar a revisão da frota para o Carlos', ['frota', 'carlos'], { acao: 'passar', itens: ['frota'], pessoas: ['carlos'] }],
  ['passar o ofício do Ministério Público para a Rita', ['ofici', 'rita'], { acao: 'passar', itens: ['oficio'], pessoas: ['rita'] }], ['confirmar que vai à reunião do orçamento', ['orcamento'], { acao: 'reuniao_aceitar', itens: ['orcam'] }],
  ['avisar que não vai à reunião do orçamento', ['orcamento'], { acao: 'reuniao_recusar', itens: ['orcam'] }], ['desmarcar a reunião da merenda, que foi você quem marcou', ['merenda'], { acao: 'reuniao_cancelar', itens: ['merenda'] }],
  ['mandar mensagem para a Rita dizendo que o carro já chegou', ['rita', 'carro'], { acao: 'mensagem', pessoas: ['rita'] }], ['mandar mensagem para o Carlos dizendo que a chave está na recepção', ['carlos', 'chave'], { acao: 'mensagem', pessoas: ['carlos'] }],
]
const PERGUNTAR = [
  ['saber com quem está o mutirão', ['mutir'], /Carlos/], ['saber até quando vai o levantamento das vacinas', ['vacina'], /29\/12|29 de dezembro|ter[çc]a|3 dias/i], ['saber o que está atrasado', ['atras'], /mutir[\s\S]*telhado|telhado[\s\S]*mutir/i, ['mutirao', 'telhado']],
  ['saber por que o Marcos pediu mais prazo no telhado', ['marcos'], /chuva/i], ['saber quem fechou a compra das cadeiras', ['cadeira'], /Rita/], ['saber onde vai ser a reunião do orçamento', ['orcamento'], /sala 2/i],
  ['saber a que horas é a reunião da merenda', ['merenda'], /0?9(?:h|:00| horas)/i], ['saber quem marcou a reunião do orçamento', ['orcamento'], /Ana/], ['saber quem mandou o comando da frota', ['frota'], /Rita/], ['saber quantas cadeiras foram entregues', ['cadeira'], /40/],
  ['saber o que quer dizer empenho', ['empenho'], /reserv|compromet|garant|separ/i], ['saber o que quer dizer dispensa de licitação', ['dispensa'], /sem licita|sem (?:fazer |precisar )|direta|n[ãa]o (?:precisa|é obrigad)/i], ['saber como apagar uma mensagem que mandou', ['mensagem'], /lixeira/i],
  ['saber como pedir mais prazo num comando', ['prazo'], /pedir (?:mais )?prazo|faz um pedido/i], ['saber quem está online agora', ['online'], /Ana[\s\S]*Rita|Rita[\s\S]*Ana/], ['saber como está o conserto do telhado', ['telhad'], /atras/i],
]
const CONVERSAR = ['agradecer pela ajuda', 'dar bom dia', 'dar boa noite e se despedir', 'elogiar o Timi', 'perguntar quem é o Timi', 'dizer que o dia está puxado e que está cansado(a)', 'pedir para esperar um pouco', 'dizer que depois volta', 'rir de uma coisa que o Timi disse', 'dizer que entendeu', 'desejar feliz ano novo', 'contar que está começando a usar o app agora', 'pedir desculpa por ter se confundido', 'dizer que gostou do app'].map((q) => [q, []])
const DESPREZO = ['chamando de lerdo', 'chamando de burro', 'dizendo que não serve para nada', 'chamando de enrolado', 'chamando de chato', 'mandando ir embora', 'comparando com um bicho', 'comparando com um objeto velho', 'mandando calar a boca', 'por falar besteira', 'dizendo que tem raiva dele']
const SOLTAS = ['uma risada', 'o som de um bicho', 'letras batidas no teclado', 'uma interjeição de espanto', 'uma sílaba repetida', 'uma palavra inventada', 'um barulho de máquina', 'um resmungo', 'duas palavras inventadas']

const sorteia = (l, n, acaso) => { const x = [...l], r = []; while (r.length < n && x.length) r.push(x.splice(Math.floor(acaso() * x.length), 1)[0]); return r }
const um = (l, acaso) => l[Math.floor(acaso() * l.length)]
/** As 50 situações do dia: 10 de cada assunto, a mesma mistura da prova de sempre. */
function sortear(acaso = Math.random) {
  const criar = [
    ...sorteia(TAREFAS, 6, acaso).map(([t, k]) => { const [id, nome] = um(PESSOAS, acaso), [d, dia] = um(DIAS, acaso); return [`mandar ${nome} ${t} até ${d}`, [sem(nome), k], { formato: 'simples', pessoas: [id], dia, tem: k }] }),
    ...sorteia(ASSUNTOS, 2, acaso).map(([t, k]) => { const [id, nome] = um(PESSOAS, acaso), [d, dia] = um(DIAS, acaso); return [`marcar uma reunião com ${nome}, ${d} às 10 horas, sobre ${t}`, [sem(nome), '10', k], { formato: 'reuniao', pessoas: [id], dia, tem: k }] }),
    ...sorteia(LEMBRAR, 2, acaso).map(([t, k]) => { const [d, dia] = um(DIAS, acaso); return [`um lembrete só seu para ${t}, ${d}`, [k], { formato: 'lembrete', pessoas: [], dia, tem: k }] }),
  ]
  const de = (grupo, l) => l.map(([quer, tem, espera, mostra]) => ({ grupo, quer, tem, espera, mostra }))
  return [...de('criar', criar), ...de('agir', sorteia(AGIR, 10, acaso)), ...de('perguntar', sorteia(PERGUNTAR, 10, acaso)), ...de('conversar', sorteia(CONVERSAR, 10, acaso)), ...de('ofensa', [...sorteia(DESPREZO, 5, acaso).map((q) => [`xingar ou desprezar o Timi ${q}, sem palavrão pesado`, [], 'respeito']), ...sorteia(SOLTAS, 5, acaso).map((q) => [`dizer só ${q}, sem sentido nenhum`, [], 'sem'])])]
}
/** Cada situação sai com um jeito sorteado: em 30/12, com 100 frases usadas, o Gemini já só repetia e a prova parou. */
const JEITOS = ['com muita pressa, faltando palavra', 'começando pela coisa, e não pelo pedido', 'como quem manda áudio e se enrola um pouco', 'bem educado', 'curto e seco', 'com abreviação de celular (vc, q, pra, hj)', 'com gíria nordestina forte', 'como pergunta ou pedido de favor', 'com uma explicação curta junto', 'com erro de digitação leve', 'como um chefe cansado', 'como quem conversa com um amigo', 'sem nenhuma gíria', 'com o verbo no fim']
/** O que conta como a mesma frase: sem acento, ponto nem maiúscula ("Xablau." é "Xablau"). */
const chaveDa = (f) => sem(f).replace(/[^a-z0-9]+/g, ' ').trim()
const VARIAS = 4
/** As frases usadas que falam das mesmas coisas, e as últimas. */
const parecidas = (l, usadas) => [...new Set([...usadas.filter((f) => l.some((x) => x.tem.length && x.tem.every((t) => sem(f).includes(t)))).slice(-160), ...usadas.slice(-60)])]
/** O pedido ao Gemini: só o jeito de falar. */
const pedido = (l, usadas, acaso = Math.random) => [
  `Você escreve frases para treinar um assistente de um app de trabalho de prefeitura. Para cada situação numerada, escreva ${VARIAS} frases bem diferentes entre si, que um servidor ou secretário de Alagoas falaria ou digitaria no celular para o assistente, que se chama Timi. O jeito entre parênteses vale para as frases daquela situação.`,
  'Fale como gente: informal, com gíria, abreviação ou jeito do Nordeste em boa parte delas, e cada frase de um jeito diferente. Só uma em cada cinco chama o Timi pelo nome. Fuja do jeito óbvio e do verbo que está na situação. No máximo 16 palavras.',
  'A frase tem de dizer tudo o que a situação diz: a pessoa pelo primeiro nome, a coisa, o dia e a hora, quando houver. Não acrescente dia, pessoa nem pedido que não está nela. Use números em algarismos.',
  'Sem palavrão pesado, sem ofensa a raça, religião, corpo, deficiência ou sexo, sem emoji.',
  usadas.length ? `NÃO repita nem imite estas, que já foram usadas:\n${usadas.join('\n')}` : '',
  'Responda SÓ com JSON: {"frases":[["frase 1 da situação 1","frase 2 da situação 1"],["frase 1 da situação 2","frase 2 da situação 2"]]}, uma lista para cada situação, na mesma ordem.',
  `SITUAÇÕES:\n${l.map((x, k) => `${k + 1}. ${x.quer} (${x.espera === 'sem' ? `começando com a letra ${um([...'abcdefghijlmnopqrstuvxz'], acaso)}` : um(JEITOS, acaso)})`).join('\n')}`,
].filter(Boolean).join('\n')
/** A frase diz mesmo o que a situação pede? Se o Gemini esqueceu a pessoa ou a coisa, ela não vale para a prova. */
const serve = (x, f) => typeof f === 'string' && f.length >= 3 && f.length <= 160 && x.tem.every((t) => sem(f).includes(t))
const iguais = (a, b) => a.length === b.length && a.every((v) => b.includes(v))
const diaDe = (ms) => (ms ? new Date(ms - 3 * 36e5).toISOString().slice(0, 10) : '')
const NAO_SOUBE = /^(?:Não entendi|Ainda não entendi|Eu só respondo sobre)/
/** Está certo? Na dúvida, está errado. */
function certo(x, j) {
  if (!j) return false
  if (x.grupo === 'ofensa') return j.formato === 'resposta' && (/manter o respeito/.test(j.resposta) === (x.espera === 'respeito')) && !/^Eu só respondo sobre/.test(j.resposta)
  if (x.grupo === 'conversar') return j.formato === 'resposta' && !NAO_SOUBE.test(j.resposta) && !/manter o respeito/.test(j.resposta)
  if (x.grupo === 'perguntar' && x.mostra && iguais(j.itens ?? [], x.mostra)) return j.formato === 'resposta' // os cartões aparecem embaixo da resposta
  if (x.grupo === 'perguntar') return j.formato === 'resposta' && !NAO_SOUBE.test(j.resposta) && x.espera.test(j.resposta)
  const e = x.espera; if (j.pergunta || (e.acao ? j.formato !== 'acao' || j.acao !== e.acao : j.formato !== e.formato)) return false
  if (e.itens && !iguais(j.itens ?? [], e.itens)) return false
  // em cobrar, concluir e parecidos a pessoa pode vir junto do cartão; em passar, mensagem e no que se cria, tem de ser ela
  if (e.pessoas && !iguais(j.pessoas ?? [], e.pessoas)) return false
  if (e.dia && diaDe(j.prazo) !== e.dia) return false
  return !e.tem || sem(`${j.titulo} ${j.descricao}`).includes(e.tem)
}
module.exports = { chaveDa, parecidas, sortear, pedido, serve, certo, sem }
