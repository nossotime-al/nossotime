import { base, diaDe, lerData, semTrechos } from './ler'

/*
 * "Qual a minha agenda terça?", "amanhã tem o que pra mim" (dono 27/12 12h09). Só vale quando TODA a frase é pergunta de agenda: se sobrar
 * uma palavra que não é daqui (um nome, um assunto, "reunião"), devolve null e as outras regras cuidam.
 */
export type PeriodoDaAgenda = { de: number; ate: number; /** "amanhã", "terça, 29/12", "esta semana" */ nome: string; /** hoje, ou sem dizer o dia: vale o resumo do dia */ hoje: boolean }

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const ddmm = (d: number) => new Date(d * 864e5).toLocaleDateString('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit' })
/** 0 = domingo */
const diaSemana = (d: number) => (d + 4) % 7
const nomeDoDia = (d: number, hoje: number) => (d === hoje ? 'hoje' : d === hoje + 1 ? 'amanhã' : `${DIAS[diaSemana(d)]}, ${ddmm(d)}`)

const AGENDA = /\b(?:agenda|agendas|compromissos?|programacao|meu dia|minha semana|meu mes)\b/
/** Pede para ver, ou pergunta o que há. Sem a palavra agenda, precisa vir com o dia. */
const TEM = /\b(?:o ?que|oq|q|alguma? coisa|algo|nada|quais|qual|como|livre|ocupad[oa]|cheio|cheia)\b/
const HA = /\b(?:tem|tenho|temos|ha|vai ter|vou ter|estou|teria|terei|tera|preciso|devo|falta|marcad[oa]s?|agendad[oa]s?|programad[oa]s?|previst[oa]s?|espera|aguarda|to|tou|fica|vai ser|sera|esta|ta|vou|faco)\b/
const FALOU_DA_AGENDA = /^(?:Amanhã|Domingo|Segunda|Terça|Quarta|Quinta|Sexta|Sábado|Esta semana|Na semana|Neste fim|Nos próximos|Este mês|No mês|Nas próximas|Em (?:janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))[^\n]*: \d|nada marcado|^Para você acompanhar: \d|^Nada para você fazer|\d (?:vencem? hoje\.|(?:atrasad\w*|em aberto|com prazo)\b)|^Reuni[^\n]* hoje:|^Nada (?:urgente|esperando|atrasad|vence|com prazo|em aberto)/
const PALAVRAS = new Set(('agenda agendas compromisso compromissos programacao minha minhas meu meus nossa nosso me mim eu pra para pro por do da de no na em ate o a os as um uma e eh que oq q qual quais como quanto quantos '
  + 'tem tenho temos ha vai ter vou teria terei tera preciso devo falta marcado marcada marcados marcadas agendado agendada agendados agendadas programado programados previsto prevista previstos espera aguarda fica ficou to tou ser sera esta ta estao '
  + 'faco fazer resolver entregar alguma algum coisa algo nada mais so ai ver mostra mostrar mostre fala fale falar diz diga dizer conta conte contar resume resumo ve olha olhada olhar confere da passa manda quero queria gostaria saber pode poderia podia voce vc '
  + 'dia timi oi ola bom boa tarde noite manha favor gentileza la aqui comigo gente todo toda inteiro inteira cheia cheio livre ocupado ocupada estou tranquila tranquilo tudo entao agora').split(' '))

/** O período que não é um dia só. */
const PERIODOS: [RegExp, (hoje: number) => [number, number, string]][] = [
  [/\b(?:n?o |a |n?a )?(?:semana que vem|proxima semana|outra semana)\b/, (h) => { const s = h + ((8 - diaSemana(h)) % 7 || 7); return [s, s + 6, 'na semana que vem'] }],
  [/\b(?:n?o |n?esse |n?este )?(?:final|fim) de semana\b/, (h) => { const x = diaSemana(h); return x === 0 ? [h, h, 'neste fim de semana'] : [h + 6 - x, h + 7 - x, 'neste fim de semana'] }],
  [/\b(?:d?a |n?a |n?d?essa |n?d?esta |minha |toda a )?semana(?: toda| inteira)?\b/, (h) => [h, h + ((7 - diaSemana(h)) % 7), 'esta semana']],
]

const QTD: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, dez: 10, quinze: 15, vinte: 20, trinta: 30, sessenta: 60, noventa: 90 }
const PROXIMOS = /\bproxim[oa]s (?:(\d{1,3}|[a-z]+) )?(dias|semanas|meses)\b|\b(?:proxima |essa |esta |nessa |nesta )?quinzena\b/
export const MES_DITO = /\b(?:(?:d|n)?[oa]s |para [oa]s |pel[oa]s )?pr[óo]xim[oa]s (?:(?:\d{1,3}|[a-zê]+) )?(?:dias|semanas|meses)\b|\b(?:(?:n|d)?a )?(?:pr[óo]xima |essa |esta |nessa |nesta )?quinzena\b|\b(?:(?:d|n)?(?:o|esse|este) |em |de |para (?:o )?|pra |pro )?(?:pr[óo]ximo m[êe]s|m[êe]s(?: que vem| atual| de [a-zç]+)?(?![a-zà-ú])|(?:janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?: de \d{4})?\b)/gi
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
/** "do mês", "próximos 15 dias", "mês que vem", "de janeiro". "3 de janeiro" é um dia, e "fim do mês" também. */
export function mesDito(b: string, agora: number): { de: number; ate: number; nome: string } | null {
  // "nos próximos 15 dias", "próximas duas semanas" (dono 27/12 12h13)
  const px = PROXIMOS.exec(b)
  if (px) {
    const u = px[2] ?? 'dias', n = !px[2] ? 15 : px[1] ? Number(px[1]) || QTD[px[1]] : u === 'dias' ? 7 : 2, h = diaDe(agora); if (!n) return null
    return { de: h, ate: h + n * (u === 'dias' ? 1 : u === 'semanas' ? 7 : 30), nome: `${u === 'semanas' ? 'nas próximas' : 'nos próximos'} ${n} ${u}`.replace(/^nos próximos 1 dias$/, 'até amanhã') }
  }
  if (/\b(?:mes passado|(?:fim|final) do mes|\d{1,2}[ºo°]? de (?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)|tod[oa]s? (?:o |os )?mes(?:es)?)\b/.test(b)) return null
  const h = new Date(diaDe(agora) * 864e5), m = h.getUTCMonth(), qual = MESES.findIndex((x) => new RegExp(`\\b(?:em|de|mes|para|pra|ate) ${x}\\b`).test(b)), prox = /\b(?:mes que vem|proximo mes)\b/.test(b)
  if (qual < 0 && !/\bmes\b/.test(b)) return null
  const n = qual >= 0 ? qual + (qual < m ? 12 : 0) : m + (prox ? 1 : 0), dia1 = (k: number) => Date.UTC(h.getUTCFullYear(), k, 1) / 864e5
  return { de: dia1(n), ate: dia1(n + 1) - 1, nome: qual >= 0 ? `em ${['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][qual]}` : prox ? 'no mês que vem' : 'este mês' }
}
/** livre: nada esperando resposta, então "essa semana" sozinho é a agenda da semana. ultima: o que o Timi acabou de responder. "E amanhã?" depois da agenda continua na agenda. */
export function perguntaDaAgenda(dito: string, agora: number, ultima = '', livre = false): PeriodoDaAgenda | null {
  // a vírgula depois do dia da semana deixa a leitura da data valer em "terça qual a minha agenda"; manhã e tarde não mudam a lista, que já traz as horas
  const b0 = base(dito).replace(/^(?:qual |que horas )?(?:e |eh )?(?:a )?(?:minha )?(?:primeira|ultima) reuniao (?=(?:de |da |na )?(?:hoje|amanha|segunda|terca|quarta|quinta|sexta)\b)/, 'minha agenda ').replace(/\b(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:[- ]feira)?(?: que vem)?\b/g, '$&,').replace(/\b(?:de|da|pela|a|na) (?:manha|tarde|noite)\b/g, ' '), hoje = diaDe(agora)
  if (/\b(?:ontem|passad[oa]s?|anteontem)\b/.test(b0)) return null
  let resto = b0, faixa: [number, number, string] | null = null
  if (!PROXIMOS.test(b0)) for (const [re, f] of PERIODOS) if (re.test(b0)) { faixa = f(hoje); resto = b0.replace(re, ' '); break }
  const mes = faixa ? null : mesDito(b0, agora); if (mes) { faixa = [Math.max(mes.de, hoje), mes.ate, mes.nome]; resto = b0.replace(MES_DITO, ' ') }
  if (!faixa) {
    const d = lerData(b0, agora, 23, true)
    if (d.vaga || d.temHora) return null
    if (d.dia !== undefined) { faixa = [d.dia, d.dia, nomeDoDia(d.dia, hoje)]; resto = base(semTrechos(b0, d.trechos)) }
  }
  const ps = resto.replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(Boolean)
  if ((!ps.length && !(faixa && ((livre && faixa[0] !== faixa[1]) || FALOU_DA_AGENDA.test(ultima) || /^\d+ vence/.test(ultima)))) || ps.some((w) => !PALAVRAS.has(w))) return null
  const agenda = AGENDA.test(b0), segue = Boolean(faixa) && /^(?:e|mas|so|entao)*$/.test(ps.join('')) && (!ps.length || FALOU_DA_AGENDA.test(ultima))
  if (/^agenda$/.test(b0.replace(/[^a-z]/g, ''))) return { de: hoje, ate: hoje, nome: 'hoje', hoje: true }
  // "abre a agenda" e "agenda" sozinhas abrem a tela Reuniões; "amanhã" sozinho pode ser o prazo de um formulário
  if (!segue && (agenda ? !faixa && !/\b(?:minha|minhas|meu|meus|qual|quais|como|tenho|tem)\b/.test(resto) : !faixa || !(TEM.test(resto) && HA.test(resto)))) return null
  const [de, ate, nome] = faixa ?? [hoje, hoje, 'hoje']
  return { de, ate, nome, hoje: de === hoje && ate === hoje }
}

const DO_CHEFE = new Set(('o a os as que oq q e eh foi qual quais quantos quantas tem alguma algum coisa algo novo nova me mim eu pra para pro por de do da no na ja mandou mandaram mandado manda pediu pediram pede passou passaram '
  + 'enviou enviaram solicitou determinou deixou quer cobrou mostra mostrar mostre fala fale diz diga ver conta conte timi hoje agora ainda fazer fizesse faca tenho recebi recebido chegou comandos comando tarefas tarefa pedidos pedido ordem ordens demandas '
  + 'chefe chefia patrao superior gestor gestora secretario secretaria prefeito prefeita governador governadora meu minha nosso nossa seu').split(' '))
/** "O que é o chefe me mandou?" (dono 27/12 12h10): 'topo' = prefeito ou governador; 'todos' = "o que me mandaram". */
export function perguntaDoQueMandaram(dito: string): 'chefe' | 'topo' | 'todos' | null {
  const b = base(dito).replace(/[^a-z0-9 ]/g, ' ').replace(/ +/g, ' ').trim(), ps = b.split(' ')
  if (!/\b(?:que|oq|q|qual|quais|tem|algo|coisa|quantos|quantas)\b/.test(b) || ps.some((w) => !DO_CHEFE.has(w))) return null
  if (/\b(?:prefeit[oa]|governador[a]?)\b/.test(b)) return 'topo'
  if (/\b(?:chefe|chefia|patrao|superior|gestor[a]?|secretario)\b|\b[ao] secretaria (?:me |quer|mand|ped)/.test(b)) return 'chefe'
  return /\b(?:me (?:mandaram|pediram|passaram|enviaram)|(?:mandaram|pediram|passaram|enviaram) (?:pra|para) mim)\b/.test(b) ? 'todos' : null
}

/** Pergunta de verdade ("quem me enviou comando?"): nunca vira comando nem recheio de um pedido (dono 27/12 12h15). "Ana, pode ver o estoque?" é pedido. */
export const ehPergunta = (dito: string) => { const b = base(dito).replace(/^(?:timi|oi|ola|e|ei|mas|entao)[ ,]+/, '').trim(); return /^(?:o ?que|oq|qual|quais|quem|de quem|com quem|quando|onde|cade|quant[oa]s?|por ?que|como (?:e que )?(?:eu |se |a gente )?(?:funciona|faco|faz|uso|usa|entro|abro|vejo|mexo|consigo|posso))\b/.test(b) || (/\?\s*$/.test(b) && /^(?:tem|tenho|sera que|alguem|como|estou|existe)\b/.test(b)) }
/** "Quem me mandou convite de reuniões?", "quem me chamou para reunião?" */
export const quemConvidou = (dito: string) => /^(?:quem|qual|quais|de quem|tem|tenho|recebi)\b.*\bconvites?\b(?: (?:de|para|pra|da|do|das|a|o)*\s*(?:reuni\w+))?|^quem (?:foi que |e que )?me (?:convid|cham|convoc)\w+(?: (?:para|pra|na|em|a|uma|as)*\s*reuni\w+)?/.test(base(dito).trim()) && !/\b(?:acesso|cadastro|servidor)\b/.test(base(dito))
/** "O que o Paulo me mandou?": o nome dito, para quando essa pessoa não está na equipe. */
export const quemMandouDito = (dito: string) => /^(?:e )?(?:(?:o )?que|oq) (?:(?:foi|e) (?:que )?)?(?:o |a )?([a-z][a-z ]{1,40}?) (?:ja )?(?:me )?(?:mandou|pediu|enviou|passou|quer)(?: de mim| (?:para|pra) (?:mim|eu fazer))?[\s?!.]*$/.exec(base(dito).trim())?.[1] ?? ''
/** "Em quais metas eu fui marcado?" (dono 27/12 12h16): é do trabalho da pessoa, não dos Dados públicos. */
export const metasComigo = (dito: string) => { const b = base(dito); return /\bmetas?\b/.test(b) && /\b(?:(?:fui|estou|to|tou|sou) (?:marcad|incluid|colocad|responsavel|envolvid|em|n)\w*|me (?:marcaram|colocaram|incluiram|botaram)|(?:esta|estao|ta|tem) comigo|comigo|no meu nome|eu (?:participo|cuido|respondo)|participo|cuido)\b/.test(b) && !/\b(?:cri|mand|cobr|marca)(?:a|e|ar)?\b/.test(b) }
