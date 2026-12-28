import { base } from './ler'

/*
 * Os outros jeitos de dizer a mesma coisa (dono 27/12 2h03: "corrija e trave todas as falhas"). Cada linha troca a frase falada por uma que
 * as regras já entendem; assim o que cada pedido faz continua escrito em um lugar só (regras.ts).
 */
type Jeito = [RegExp, (g: (n: number) => string, m: RegExpExecArray) => string | null]

/** Escrita de celular: "q", "vc", "hj", "p/". */
export const semAbreviar = (t: string) => t.replace(/(^|[\s,])(q|n|vc|vcs|hj|amh|tb|tbm|pq|msg|qdo|qnd|qto|obg|blz|dps|cmg|ngm|td|tds)(?=$|[\s,.!?])/gi, (_, a: string, w: string) => a + ({ q: 'que', n: 'não', vc: 'você', vcs: 'vocês', hj: 'hoje', amh: 'amanhã', tb: 'também', tbm: 'também', pq: 'porque', msg: 'mensagem', qdo: 'quando', qnd: 'quando', qto: 'quanto', obg: 'obrigado', blz: 'beleza', dps: 'depois', cmg: 'comigo', ngm: 'ninguém', td: 'tudo', tds: 'todos' } as Record<string, string>)[w.toLowerCase()]).replace(/(^|\s)p\/\s*/gi, '$1para ').replace(/(^|\s)c\/\s*/gi, '$1com ')
  .replace(/((?:ped|fal|mand|diz|pass)\p{L}*) p (?=\p{L})/giu, '$1 para ')
  // "marca aí", "reunião de 1 hora", "no meu gabinete": não mudam o pedido
  .replace(/^((?:marc|agend|cri|faz|anot|cobr|mand|p[õo]e|bot)\p{L}*) a[íi](?=\s)/iu, '$1').replace(/(reuni[ãa]o) (?:de|com) (?:\d+|uma|duas|meia) (?:horas?|minutos?|min)(?=\s)/i, '$1').replace(/\b(n[oa]) (?:meu|minha|nosso|nossa) (?=gabinete|sala|secretaria)/gi, '$1 ')
  // "Ana, por favor, mande a lista": a gentileza não entra no assunto
  .replace(/(?<=\S)[\s,]+(?:por (?:favor|gentileza)|se (?:puder|poss[ií]vel)|quando (?:puder|der))(?=$|[\s,.!?])/gi, '').replace(/^,\s*/, '')

const NIVEL: Record<string, string> = { alta: 'urgente', urgente: 'urgente', maxima: 'urgente', media: 'media', normal: 'normal', baixa: 'normal' }
/** "separando", "enviasse", "tampa": a forma que o assunto usa, "separar", "enviar", "tampar". */
const inf = (v: string) => v.replace(/ndo$/i, 'r').replace(/sse[m]?$/i, 'r').replace(/a$/i, 'ar')
const PEDIR = '(?:ped|solicit|quero|precis|gostaria|queria)'
const VERBO = /^(?:[a-z]{2,}(?:ar|er|ir)|que|para|pra)\b/
/** Valem antes das regras: a frase seria entendida como outra coisa. */
export const PRIMEIRO: Jeito[] = [
  // dos 500 pedidos (dono 27/12 13h03)
  [/^(?:(?:cri|faz|fac|anot|abr)\w* )?(?:uma )?tarefa (?:para|pra) mim\s*[:,]?\s*(.+)$/, (g) => `me lembra de ${g(1)}`], [/^(?:eu )?(?:preciso|tenho que) (?:me )?lembrar d[aeo] (.+)$/, (g) => `me lembra de ${g(1)}`],
  [/^(?:bot|coloc|poe|anot)\w* na minha agenda (?:para |pra )?(?:[oa] )?(?!reuniao)(.+)$/, (g) => `me lembra de ${g(1)}`],
  [/^(?:ped|cobr|quer)\w* (?:uma )?(?:posicao|retorno|resposta) d([oa]s?) (.+?)(?: (?:para|pra|pro|ao) (?:o |a )?[a-z]+(?: [a-z]+)?)?[.!]?$/, (g) => `cobra ${g(1)} ${g(2)}`], [/^d[ae]r? uma cobrada n([oa]) (.+)$/, (g) => `cobra ${g(1)} ${g(2)}`],
  [/^(aceit|aprov|autoriz)\w* o (?:mais )?prazo que (?:o |a )?([a-z]+(?: [a-z]+)?) pediu[.!]?$/, (g) => `aprova o prazo do ${g(2)}`],
  [/^(?:[oa]s? )?(.+?) nao (?:acabou|terminou|ficou pront[oa]|foi resolvid[oa]),? (?:(?:pode )?reabr[aei]r?)[.!]?$/, (g) => `reabre ${g(1)}`],
  [/^(?:o |a )?[a-z]+(?: [a-z]+)? nao (?:vai |esta |ta )?(?:da|dar|dando|consegue dar) conta d([oa]s?) (.+?)[,.] (?:passa|manda|deixa) (?:para|pra|pro|com) (.+)$/, (g) => `passa ${g(1)} ${g(2)} para ${g(3)}`],
  [/^(?:respond|escrev)\w* n([oa]) (.+?) que (.+)$/, (g) => `comenta n${g(1)} ${g(2)} que ${g(3)}`], [/^(?:eu )?preciso de (mais \d+ (?:dias?|semanas?)) (?:para|pra|n[oa]) (?:[oa] )?(.+)$/, (g) => `pede ${g(1)} para ${g(2)}`],
  // o que é da pessoa, de outros jeitos (dono 27/12 12h46)
  [/^quem (?:ainda )?(?:nao (?:fez|entregou|concluiu|terminou|cumpriu)|atrasou|(?:esta|ta) (?:com|em) atraso)(?: (?:o |a |ainda|nada|tarefa|comando|parte|dele|dela|que |eu |mandei|pedi)*)?[\s?!.]*$/, () => 'quem está atrasado?'],
  [/^(?:o )?que (?:foi que )?(?:eu )?(?:mandei|pedi) (?:e|que) (?:ainda )?(?:nao|ninguem) (?:fizeram|fez|foi feito|entregaram|entregou|cumpriram|concluiram)[\s?!.]*$/, () => 'o que mandei que está atrasado?'],
  [/^(?:(?:qual|o que) )?(?:e |esta |ta )?(?:o |a )?(?:mais antig[oa]|parad[oa] ha mais tempo)[\s?!.]*$/, () => 'qual o mais atrasado?'],
  [/^(?:o )?que (?:(?:ainda )?nao foi (?:feito|entregue|concluido|resolvido)|ficou (?:pra|para) tras|(?:esta|ta) (?:parado|ficando (?:pra|para) tras))(?: (?:pra|para) mim)?[\s?!.]*$/, () => 'o que está atrasado?'],
  [/^(?:o )?que (?:(?:esta|ta) (?:vencendo|perto de vencer|pra vencer|para vencer)|vai vencer)(?: (?:pra|para) mim)?[\s?!.]*$/, () => 'o que vence essa semana?'],
  [/^(?:o )?que (?:eu )?(?:fiz|terminei|entreguei) (hoje|ontem|essa semana)[\s?!.]*$/, (g) => `o que eu concluí ${g(1)}?`],
  [/^(?:(?:me )?mostr[ae] )?(?:o )?que (?:(?:eu )?(?:devo|recebi|tenho que resolver)|chegou (?:pra|para) mim|(?:esta|ta) comigo)[\s?!.]*$/, (_, m) => (/^(?:o )?que (?:esta|ta) comigo/.test(m[0]) ? null : 'o que está comigo?')],
  [/^(?:o )?que (?:eu )?(?:ja )?(?:mandei|enviei)[\s?!.]*$/, () => 'quais comandos eu mandei?'],
  [/^(?:o )?que (?:chegou|(?:eu )?recebi) (?:(?:pra|para) mim )?(hoje|ontem|essa semana)[\s?!.]*$/, (g) => `o que aconteceu ${g(1)}?`],
  [/^tem (?:algo|alguma coisa|coisa|algum comando) (?:pra|para) (?:eu |mim )?(?:resolver|fazer|responder|ver)[\s?!.]*$/, () => 'o que está comigo?'],
  // um dia de trabalho (dono 27/12 12h39: "se imagine um usuário")
  [/^(?:cheguei agora[, ]*)?(?:o )?que (?:mudou|chegou|teve|aconteceu enquanto .*)(?: de novo)?(?: (?:desde ontem|aqui|no fim de semana))*[\s?.!]*$|^(?:tem |chegou )(?:algum )?(?:trabalho|servico|pedido|coisa)s?(?: nov[oa]s?)?(?: (?:para|pra) mim)?[\s?.!]*$/, () => 'novidades'],
  [/^(?:(?:o )?que eu (?:faco|resolvo|olho|vejo) (?:primeiro|antes)|por onde (?:eu )?comeco(?: hoje| o dia)?|(?:eu )?estou em dia|quant[oa]s (?:tarefas|comandos|coisas) (?:me )?faltam?|(?:o )?que (?:me )?falta (?:fazer|para mim|hoje)?|(?:o )?que (?:eu )?(?:deixo|posso deixar) para amanha)[\s?.!]*$/, () => 'minhas pendências'],
  [/\bpegando fogo\b/, () => 'o que está urgente'], [/^(?:a )?que horas? (?:e|eh|sera|tem) (?:a )?(?:minha )?(?:primeira |proxima )?reuniao[\s?.!]*$|^(?:a )?(?:minha )?reuniao (?:e|eh|vai ser) (?:onde|que horas|quando|em que lugar)[\s?.!]*$|^onde (?:e|eh|vai ser) (?:a )?(?:minha )?reuniao[\s?.!]*$/, () => 'qual a minha próxima reunião'],
  [/^(?:sera que )?(?:a equipe|a pessoa|ela|ele|eles|elas|todo mundo|todos)(?: ja)? (?:viu|viram|leu|leram|recebeu|receberam)(?: (?:o que (?:eu )?mandei|(?:o |os |meu |meus )*comandos?))?[\s?.!]*$/, () => 'quem não deu ciência?'],
  [/^quem (?:esta|ta) (?:com (?:muita coisa|mais coisa|mais trabalho|muito trabalho)|(?:mais )?(?:sobrecarregad[oa]|cheio|apertad[oa]))[\s?.!]*$/, () => 'quem está mais ocupado?'], [/^(?:o |a )?([a-z]+(?: [a-z]+)?) (?:esta|ta) (?:muito )?(?:sobrecarregad[oa]|com muita coisa|chei[oa]|apertad[oa])[\s?.!]*$/, (g) => `o que está com ${g(1)}?`],
  [/^(?:o )?que ficou (?:pendente|para tras|sem fazer|faltando)(?: (?:da |de |na )?(?:semana passada|ontem|semana|mes passado))?[\s?.!]*$/, () => 'o que está atrasado?'], [/^quant[oa]s dias (?:o |a )?([a-z]+) (?:quer|pediu|pede)(?: a| de)? mais[\s?.!]*$/, () => 'o que eu preciso decidir?'],
  [/^(?:o )?que (?:ja )?(?:foi feito|fizeram|terminaram|concluiram) (hoje|(?:nest[ea]|ness[ea]|est[ea]|ess[ea]) (?:semana|mes))[\s?.!]*$/, (g) => `o que foi concluído ${g(1)}`], [/^(?:a )?que horas? vence[\s?.!]*$/, () => 'o que vence hoje?'],
  [/^(?:eu )?nao (?:estou |to )?(?:ach(?:o|ei|ando)|encontr(?:o|ei|ando)) (?:o |a )?(?:comando|tarefa|demanda) d[aeo] (.+?)[\s?.!]*$/, (g) => `como está ${g(1)}?`], [/^(?:muito )?(?:obrigad[oa]|valeu|brigad[oa])[, ]+(?:ate|bom|boa|tchau|fui)\b.*$|^(?:tchau|ate (?:amanha|logo|mais|segunda))[\s.!]*$/, () => 'obrigado'],
  [/^cheguei agora[, ]+((?:o )?que .+)$/, (g) => g(1)],
  // das 500 perguntas (dono 27/12)
  [/^(?:alguem|quem) (?:ja )?me cobrou[\s?.!]*$/, () => 'quais cobranças eu recebi'],   [/^(?:tem|ha|teve) (?:alguma |algo |alguma coisa )?(?:novidade|nov[oa])s?[\s?.!]*$/, () => 'novidades'], [/^(?:o )?que (?:e|eh|esta) (?:o )?mais urgente(?: agora| hoje| comigo)?[\s?.!]*$/, () => 'o que está urgente'],
  [/^(?:o )?que (?:eu )?(?:ja )?mandei[\s?.!]*$/, () => 'comandos que mandei'], [/^(?:o )?que (?:(?:eu )?(?:ainda )?nao dei|(?:me )?falta dar|(?:eu )?(?:preciso|tenho que) dar) ciencia[\s?.!]*$/, () => 'o que está sem ciência comigo'],
  [/^(?:o )?que (?:eu )?(?:ja )?(?:conclui|resolvi|terminei|entreguei|fiz)( (?:hoje|ontem|(?:nest[ea]|ness[ea]|est[ea]|ess[ea]) (?:semana|mes)))?[\s?.!]*$/, (g) => `o que foi concluído comigo${g(1)}`],
  [/^(?:anot|registr|lanc)\w* (?:ai )?(?:um |uma )?(?:comando|tarefa|pedido)\s*[:,-]\s*([a-z]+) (?:vai |tem que |precisa |deve )(.+)$/, (g) => `${g(1)}, ${g(2)}`],
  [/^([a-z]+(?: [a-z]+)?), (?:e |eh )?(?:urgentissimo|muito urgente|super urgente|urgente|importante)\s*[,:]\s*(.+)$/, (g) => `${g(1)}, ${g(2)}, urgente`],
  [/^(?:fala|diz|pede|avisa|lembra)\w* (?:para |pra |pro |ao |a |o )(?:o |a )?([a-z]+) (?:para |pra |de )?nao (?:se )?esquecer de (.+)$/, (g) => `${g(1)}, ${g(2)}`],
  [new RegExp(`^${PEDIR}\\w* que (?:alguem|uma pessoa) (.+)$`), (g) => `cria um comando para ${g(1)}`],
  [/^(acompanh\w*|monitor\w*) (?:bem )?de perto (.+)$/, (g) => `${g(1)} ${g(2)}`],
  [/^(.*\b(?:monitoramento|obra|comando)\b.*?),? (?:com )?(?:o |a )?responsavel:? (?:e |eh |sera )?(?:o |a )?([a-z]+)\b(.*)$/, (g) => (/responsavel/.test(base(g(1))) || /^(?:do|da|por|pel)/.test(base(g(2))) ? null : `${g(1)} com ${g(2)}${g(3)}`)],
  [/^(.*\b(?:para|pra|com) (?:o |a )?[a-z]+ e (?:o |a )?[a-z]+) (?:junt[oa]s|os dois|as duas)\b(.*)$/, (g) => `${g(1)}${g(2)}`],
  [/^([a-z]+(?: [a-z]+)?), me (?:mand|envi|pass|tra(?:z|g)|entreg)[a-z]* (.+)$/, (g) => `${g(1)}, enviar ${g(2)}`],
  [/^(?:fala|avisa|diz|manda|comunica)\w* (?:para |pra |a |ao )?(?:todo mundo|todos|toda a equipe|a equipe(?: toda)?|o time(?: todo)?|geral)\b.*$/, () => 'avisa todo mundo'],
  [/^(?:mand|envi|pass|d)\w* (?:um |uma )?(?:aviso|alerta|comunicado|bilhete|toque) (?:para|pra|pro|ao) (.+)$/, (g) => `manda mensagem para ${g(1)}`],
  [/^([a-z]+(?: [a-z]+)?), (?:(?:quero|preciso d)\w* )?((?:a |o |as |os |uma? )?(?:lista|relatorio|planilha|levantamento|resumo|fotos?|numeros|balanco|parecer|copia) .+)$/, (g) => (/\?\s*$/.test(g(2)) ? null : `${g(1)}, enviar ${g(2)}`)],
  [/^(?:diz|diga|fal[ae]|ped|pec|avis|mand)\w* (?:para |pra |pro |ao |a |o )(?:o |a )?([a-z]+) (?:para |pra |que )?(?:e (?:para|pra) )?me (?:ligar|chamar|procurar|responder|liga|ligue|chame|procure|responda)\b[.!]?$/, (g) => `manda mensagem para ${g(1)}: Me ligue, por favor.`],
  [/^(?:mand|envi|escrev)\w* (?:para|pra|pro|ao) ([^:]{2,40}):\s*(.+)$/, (g) => (VERBO.test(base(g(2))) || /\b(?:ate|amanha|hoje)\b/.test(base(g(2))) ? null : `manda mensagem para ${g(1)}: ${g(2)}`)],
  [/^(?:mud|troc|alter|coloc|bot|poe|deix|sob|baix)\w* (?:a )?(?:prioridade|urgencia|nivel) (?:do|da|dos|das|de) (.+?) (?:para|pra|como|em) (alta|urgente|maxima|media|normal|baixa)[.!]?$/, (g, m) => `muda ${g(1)} para ${NIVEL[m[2]]}`],
  [/^(?:o |a |os |as )?([a-z].{2,60}?) (?:agora |ja )?(?:e|eh|virou|ficou|passou a ser) (?:agora |muito )?urgente[.!]?$/, (g, m) => (/^(?:o que|que|quem|qual|isso|quando|como)\b/.test(m[1]) ? null : `muda ${g(1)} para urgente`)],
  [/^(?:pec?|ped|mand)\w* (?:para|pra|pro|ao) (.+?) que (?:ela|ele|elas|eles) (.+)$/, (g) => `quero que ${g(1)} ${g(2)}`],
  [/^quem (?:(?:tem|esta com|ta com) mais atrasos?|(?:e|eh|esta|ta) (?:o |a )?mais (?:enrolad|devagar|lent|apertad)[oa]?)(?: (?:da|na|do) (?:equipe|time|secretaria|turma))?[\s?!.]*$/, () => 'quem está mais atrasado?'],
  [/^(?:(?:qual )?(?:o |a )?(?:minha |meu )?(?:tarefa|comando|demanda|coisa)|qual (?:a |o )?(?:minha |meu )?(?:tarefa|comando|demanda)) mais (?:apertad|urgente|proxim|corrid|em cima)[oa]?[\s?!.]*$/, () => 'qual comando vence primeiro'],
  [/^(?:eu )?(?:estou|to|tou) (?:devendo|em falta|em debito)(?: (?:alguma coisa|algo|nada|com alguem))?[\s?!.]*$/, () => 'o que está comigo?'],
  // rodada de 27/12 19h: o que a pessoa mandaria como tarefa sem querer
  [/^(?:mand|envi)\w* (?:a |as |uma |umas )?fotos? d([oa]s?) (.+?) (?:para o |pra o |pro |para a |pra |para )(?:meu |minha )?(?:chefe|chefia|secretari[oa]|gabinete)[.!]?$/, (g) => `comenta n${g(1)} ${g(2)}`],
  // rodada de 27/12 13h
  [/^((?:eu )?(?:ja )?(?:fiz|terminei|finalizei|conclui|acabei|resolvi|entreguei)\b.+?),? (?:e )?(?:(?:ja )?pode (?:dar )?(?:baixa|baixar|fechar|encerrar|concluir|conferir)|manda (?:para|pra) conferir|da baixa)[.!]?$/, (g) => g(1)],
  [/^(?:ja )?(?:pode |podem )?(?:da|dar|de) (?:por |como )(encerrad|concluid|finalizad|resolvid|terminad)[oa]s? (.+)$/, (g, m) => `${m[1] === 'encerrad' ? 'encerra' : 'conclui'} ${g(2)}`],
  [/^(?:ped|pec|grit)\w* (?:socorro|reforco|uma forca|uma mao) (.+)$/, (g) => `pede apoio ${g(1)}`],
  [/^(?:(?:anot|escrev|marc)\w*|deix\w* (?:registrado|anotado|escrito)) (?:ai |la )?(n[oa]s? (?!(?:agenda|calendario|lembrete|papel|caderno)\b).+? que .+)$/, (g) => `comenta ${g(1)}`],
]
/** Só quando as regras não entenderam. */
const PERIODO = '(?:hoje|ontem|amanha|depois de amanha|(?:n?ess[ea]|n?est[ea]|na) semana|(?:na |a )?semana que vem|(?:na |a )?semana passada|segunda|terca|quarta|quinta|sexta|sabado|domingo|dia \\d{1,2})'
export const DEPOIS: Jeito[] = [
  // rodada de 27/12 19h: perguntas sobre pessoas, cartões, prazos e reuniões
  [/^quant[oa]s (?:comandos|tarefas|coisas|demandas) (?:o |a )?([a-z]+) (?:(?:esta|ta) )?(?:tem|segurando|carregando|tocando|cuidando|com ele|com ela)[\s?!.]*$/, (g) => `o que está com ${g(1)}?`],
  [/^(?:o |a |os |as )?(.+?) (?:ja )?(?:foi|foram|esta|estao|ta|tao) (?:mesmo )?(?:resolvid|concluid|feit|entregue|terminad|finalizad|fechad)[oa]?s?\s*\?+$/, (g) => `como está ${g(1)}`],
  [/^(?:faz|ha|tem) quanto tempo (?:que )?(?:o |a |os |as )?(.+?) (?:esta|ta|estao|tao|foi|anda|nao)\b.*$/, (g) => `como está ${g(1)}`],
  [/^quant[oa]s ([a-z]+) (?:ja )?(?:chegaram|foram (?:entregues|compradas|comprados|feitas|feitos)|faltam|entregaram|compraram)[\s?!.]*$/, (g) => `como está ${g(1)}`],
  [/^(?:que|em que|qual) dia (?:e que )?(?:vence|vencem|acaba|termina|e o prazo d[oea]s?|e para entregar) (?:o |a |os |as )?(.+)$/, (g) => `qual o prazo da ${g(1)}`],
  [/^(?:ate quando|quanto tempo|ate que dia) (?:eu )?(?:tenho|temos|posso|da) (?:para|pra) (?:entregar|terminar|fazer|concluir|fechar|resolver|responder) (?:o |a |os |as )?(.+)$/, (g) => `qual o prazo da ${g(1)}`],
  [/^quanto (?:tempo )?falta (?:para|pra) (?:acabar|vencer|terminar|estourar) (?:o prazo d[oa]s? |o |a |os |as )?(.+)$/, (g) => `qual o prazo da ${g(1)}`],
  [/^(?:com quem (?:e|eh|vai ser)|quem (?:vai estar|estara|participa)(?: n| d)?) ?[oa]? ?(reuniao .+)$/, (g) => `quem vai na ${g(1)}`],
  [/^(?:o |a )?[a-z]+ (?:ja )?(?:aceitou|confirmou|recusou|vai|respondeu)(?: o convite d| n)? ?[oa]? (reuniao .+)$/, (g) => `quem vai na ${g(1)}`],
  [/^quem (?:esta|ta|estao|tao) (?:conectad[oa]s?|logad[oa]s?|ativ[oa]s?|no app|usando o app)(?: (?:agora|hoje|aqui))?[\s?!.]*$/, () => 'quem está online'],
  [/^(?:o |a )?([a-z]+) (?:ja )?(?:leu|viu|abriu|recebeu) (?:o |a )?(?:comando|tarefa|demanda) d[oa]s? .+$/, (g) => `${g(1)} viu o comando?`],
  [/^(?:me )?(?:da|de|passa|mostra|quero|faz) (?:um |uma |o |a )?(?:panorama|resumo|situacao|geral|balanco|retrato) (?:d[ae]s? |n[ao]s? )obras?[\s?!.]*$/, () => 'quais as obras'],
  [/^quem (?:foi que )?(?:me )?(?:passou|repassou|deu|jogou|botou) (?:para mim |pra mim )?(?:o |a |os |as )(.+?)(?: (?:para|pra) mim)?[\s?!.]*$/, (g) => `quem mandou ${g(1)}`],
  [/^(?:eu )?(?:preciso|quero|queria|necessito) (?:de )?mais ((?:\d{1,2}|uma?|dois|duas|tres|quatro|cinco|seis|sete|oito|dez|quinze) (?:dias?|semanas?)) ((?:n[oa]s?|para [oa]|pra) .+)$/, (g) => `dá mais ${g(1)} ${g(2)}`],
  [/^(?!.*\breuniao\b)(?:o |a |os |as )?(.+?) (?:vai|vao) (?:atrasar|demorar)(?:,? (?:por causa d[oea]s?|porque|pois|por conta d[oea]s?) (.+?))?[.!]?$/, (g, m) => /^\p{Lu}\p{L}+$/u.test(g(1)) ? null : `pede mais prazo no ${g(1)}${m[2] ? ` porque vai atrasar ${/por (?:causa|conta)/.test(m[0]) ? 'por causa de' : 'porque'} ${g(2)}` : ''}`],
  // rodada de 27/12 13h: cobrar, prazo, ciência, concluir, passar, apoio, reunião, som e férias
  [/^(?:cobr\w*|apert\w*|pression\w*|(?:da|dar|de) (?:um )?aperto) (?:n?[oa] )?[a-z]+ por causa d[oea]s? (.+)$/, (g) => `cobra ${g(1)}`],
  [/^(?:o |a )?[a-z]+ (?:sumiu com|(?:esta|ta) enrolando com|enrolou com|nao (?:me )?(?:entregou|mandou|fez|deu)|esqueceu d[oea]) (?:o |a |os |as )?(.+?),? (?:e )?cobr\w*(?: (?:ai|isso|ele|ela|dele|dela))*[.!]?$/, (g) => `cobra ${g(1)}`],
  [/^(?:me ajud\w* a |quero |preciso |vamos )?cobr\w* (?:de )?(?:quem|todos que|o povo que|o pessoal que) (?:esta|ta|estao|tao) (?:me )?(?:devendo|atrasad[oa]s?|em atraso|em falta)[.!]?$/, () => 'cobra todos os atrasados'],
  [/^(?:lig|toc|solt)\w* (?:a |o |uma? )?(?:sirene|alarme|buzina|grito) .*\b(?:atrasad[oa]s?|devendo|em atraso)[.!]?$/, () => 'cobra todos os atrasados'],
  [/^(?:pergunt)\w* (?:para |pra |pro |ao |a )(?:o |a )?([a-z]+) ((?:em que pe|a quantas|cade)\b.+)$/, (g) => `manda mensagem para ${g(1)}: ${g(2).replace(/[.?!]*$/, '?')}`],
  [/^(?:jog|empurr|estic|estend|alarg|prolong|pass|lev|pux|adiant|antecip)\w* o prazo (d[oa]s? .+?) (?:para |pra |ate )(.+)$/, (g) => `muda o prazo ${g(1)} para ${g(2)}`],
  [/^(?:estic|estend|alarg|prolong|empurr|jog|pass)\w* (?:para |pra |ate )(.+?) o prazo (d[oa]s? .+)$/, (g) => `muda o prazo ${g(2)} para ${g(1)}`],
  [/^(?!.*\breuniao\b)(?:o |a |os |as )?(.+?) (?:precisa|precisam|necessita|vai precisar|vao precisar) de mais ((?:\d{1,2}|uma?|dois|duas|tres|cinco|dez|quinze) (?:dias?|semanas?))[.!]?$/, (g) => `dá mais prazo de ${g(2)} para ${g(1)}`],
  [/^(?!.*\breuniao\b)(?:pux|adiant|antecip|traz)\w* (?:o |a |os |as )?(.+?) (?:para|pra) (.+)$/, (g) => `muda o prazo do ${g(1)} para ${g(2)}`],
  [/^(?:(?:beleza|ok|certo|ta|ta bom|pronto)[, ]+)?(?:(?:eu )?(?:estou|to|tou|fico) ciente|(?:ja )?(?:vi|visto|li|recebi|recebido))(?: d?n?[oa]s?)? (.+)$/, (g) => (/^\p{Lu}/u.test(g(1)) || /\b(?:hoje|ontem|anteontem)\b/.test(base(g(1))) ? null : `dá ciência no ${g(1)}`)],
  [/^(?:eu )?(?:ja )?(?:finalizei|terminei|conclui|resolvi|entreguei|acabei(?: com)?|encerrei) (?!.*\breuniao\b)(.+?) (?:hoje|ontem|agora|anteontem)(?: (?:de|a|pela|bem|noite|manha|tarde|cedo|pouco|mesmo)){0,4}[.!]?$/, (g) => `conclui ${g(1)}`],
  [/^(?:arquiv(?:a|ar|e)|engavet(?:a|ar|e)) (.+)$/, (g) => `encerra ${g(1)}`],
  [/^(?:eu )?nao (?:quero|preciso) (?:mais )?(?:saber )?(?:mais )?d[oa]s? (.+?),? (?:pode )?(?:encerr|cancel|arquiv)\w*[.!]?$/, (g) => `encerra ${g(1)}`],
  [/^(?:bot|coloc|poe|deix)\w* (?:o |a )?([a-z]+) no lugar d[oa] [a-z]+ (?:n[oa]s?|em) (.+)$/, (g) => `passa ${g(2)} para ${g(1)}`],
  [/^(?:o |a |os |as )?(.+?) (?:agora (?:e|eh|fica|vai ficar|esta) (?:com|d[oa])|(?:passa|vai) a ser d[oa]) (?:o |a )?([a-z]+)[.!]?$/, (g) => `passa ${g(1)} para ${g(2)}`],
  [/^tir\w* (?:o |a |os |as )?(.+?) de mim,? (?:e )?(?:da|de|passa|manda|entrega|joga|bota|coloca|deixa) (?:para |pra |pro |ao |com )(.+)$/, (g) => `passa ${g(1)} para ${g(2)}`],
  [/^(?:eu )?(?:preciso|precisamos|quero|necessito)(?: de)?(?: um| uma)? (?:reforco|ajuda|socorro|apoio|mao|forca) ((?:n[oa]s?|em|com [oa]) .+)$/, (g) => `pede apoio ${g(1)}`],
  [/^(?:junt|reun)\w* (?:com )?(.+?) (?:para|pra) (?:falar|conversar|tratar|discutir|resolver|ver) (?:d[oea]s? |sobre (?:o |a )?)?(.+)$/, (g, m) => (/^junt/.test(m[0]) && !/ e |\b(?:hoje|amanha|segunda|terca|quarta|quinta|sexta|dia \d+|as \d+)\b/.test(m[1]) ? null : `marca uma reunião com ${g(1)} sobre ${g(2)}`)],
  [/^(?:um |uma )?(?:cafe|almoco|papo|conversa|encontro|visita) com (.+ (?:hoje|amanha|segunda|terca|quarta|quinta|sexta|sabado|dia \d+|as \d+|\d+ ?h)\b.*)$/, (g) => `marca uma reunião com ${g(1)}`],
  [/^nao vai (?:mais )?(?:dar|ter|rolar|acontecer|haver)\b.*?\b(reuniao(?: .+?)?)(?:,? (?:entao )?(?:pode )?(?:cancel|desmarc)\w*)?[.!]?$/, (g) => `cancela a ${g(1)}`],
  [/^(?:(?:eu )?nao aguento(?: mais)?|chega d[eo]|para (?:com )?(?:de|o|esse)|tir\w*|sem|acab\w* com)(?: o| esse| este| mais| tanto)* (?:barulho|som|zoada|apito|toque)(?: (?:d|n)?(?:esse|este|desse|deste|do|no|neste|nesse) (?:aplicativo|app|celular))?[.!]?$/, () => 'desliga o som'],
  [/^(?:eu )?(?:enjoei d|cansei d|nao gost\w+ d|odeio )(?:a|ess[ea]|est[ea]) cor(?: do (?:app|aplicativo))?(?:[, ]+(?:e )?(?:bot|coloc|poe|mud|troc|quer)\w*(?: (?:a|o|para|pra))* ([a-z]+))?[.!]?$/, (g) => `muda a cor${g(1) ? ` para ${g(1)}` : ''}`],
  [/^(?:eu )?(?:estou|to|tou|fico|vou (?:estar|ficar)) de folga (?=.*\d)(.+)$/, (g) => `marca férias ${g(1)}`],
  [/^(?:eu )?(?:viajo|saio|vou viajar|vou sair)(?: de ferias)? (?:no )?dia (\d{1,2}) e (?:so )?volto (?:no )?dia (\d{1,2})\b(.*)$/, (g) => `marca férias de ${g(1)} a ${Number(g(2)) > 1 ? Number(g(2)) - 1 : g(2)}${g(3)}`],
  [/^(?:as )?(?:minhas )?ferias (?:ja )?(?:acabaram|terminaram)\b.*$/, () => 'voltei de férias'],
  [/^((?:o |a )?[a-z]+) (?:precisa|tem que|deve|vai) ([a-z]{3,}a) (.+)$/, (g) => `${g(1)}, ${inf(g(2))} ${g(3)}`],
  [/^(?:quero|preciso d[oea]?|queria) (?:o |a )?([a-z]+) ([a-z]{2,}ndo) (.+)$/, (g) => `${g(1)}, ${inf(g(2))} ${g(3)}`],
  [/^(?:eu )?(?:gostaria|queria|seria bom|era bom|seria otimo) (?:que|se) (?:o |a )?([a-z]+) ([a-z]{2,}ssem?) (.+)$/, (g) => `${g(1)}, ${inf(g(2))} ${g(3)}`],
  [/^(?:bot|coloc|poe|anot)\w* (?:ai )?(?:para|pra|pro) (?:o |a )?([a-z]+)\s*[:,]\s*(.+)$/, (g) => `${g(1)}, ${g(2)}`],
  [/^(?:para|pra|pro) (?:o |a )?([a-z]+)\s*[:,]\s*(.+)$/, (g) => `${g(1)}, ${g(2)}`],
  [/^(?:faz|faca|fazer|cri|mand)\w* (?:um |uma )?(?:pedido|solicitacao|ordem) (?:para|pra|pro|ao) (.+)$/, (g) => `cria um comando para ${g(1)}`],
  [/^(?:eu )?(?:preciso|quero|precisamos) d[oa] ([a-z]+) (n[oa]s? .+)$/, (g) => `${g(1)}, estar ${g(2)}`],
  [/^(?:ve|veja|ver|olha|confere) (?:ai )?se (?:o |a )?([a-z]+) (?:consegue|pode|resolve|arruma) (.+)$/, (g) => `${g(1)}, ${/^[a-z]+(?:ar|er|ir)\b/.test(base(g(2))) ? '' : 'conseguir '}${g(2)}`],
  [/^(?:que tal|e se|bem que|sera que) (?:o |a )?([a-z]+) (?:podia |pudesse )?([a-z]{2,}(?:ar|er|ir)\b.+)$/, (g) => `${g(1)}, ${g(2)}`],
  [/^(?:bot|coloc|poe|deix)\w* (?:o |a )?([a-z]+) (?:como )?responsavel (?:por|pel[oa]|d[oa]) (.+)$/, (g) => `${g(1)}, ${/^[a-z]+(?:ar|er|ir)\b/.test(base(g(2))) ? '' : 'cuidar de '}${g(2)}`],
  [/^(?:comec|inici|cadastr|lanc|abr|registr|inclu)\w* (?:um |uma |o |a )?(?:novo |nova )?(monitoramento|obra|comando|tarefa) (?:sobre |para |d[oea] )?(.+)$/, (g, m) => `cria ${/^(?:obra|tarefa)$/.test(m[1]) ? 'uma' : 'um'} ${m[1]} de ${g(2)}`],
  [/^(?:bora|vamos|vamo|simbora) (.+)$/, (g) => g(1)],
  [/^((?:marc|agend|cri|faz)\w*) ai (.+)$/, (g) => `${g(1)} ${g(2)}`],
  [/^(.*\breuniao) (?:de |com )?(?:\d+|uma|duas|meia) (?:horas?|minutos?|min)(?: e meia)?(?= com| para| pra| sobre| amanha| hoje)(.*)$/, (g) => `${g(1)}${g(2)}`],
  [/^(?:marc\w* )?(?:uma )?reuniao (?:extraordinaria|urgente|rapida|geral|de emergencia|emergencial) (.+)$/, (g) => `marca uma reunião ${g(1).replace(/^com todos\b/i, 'com todo mundo')}`],
  [/^(marc\w* (?:com|uma reuniao com) .+?) (?:entao|agora|ai)\b (.+)$/, (g) => `${g(1)} ${g(2)}`],
  [/^nao (?:me )?deix\w* eu esquecer (?:d[oea]s? )?(.+)$/, (g) => `me lembra de ${g(1)}`],
  [/^me (?:avis|lembr)\w* (.{3,20}?) (?:de|que) (.+)$/, (g) => `me lembra de ${g(2)} ${g(1)}`],
  [/^lembr\w* (.{3,20}?) de ([a-z]+(?:ar|er|ir)\b.*)$/, (g) => `me lembra de ${g(2)} ${g(1)}`],
  [/^(?:eu )?(?:quero|preciso|queria|gostaria de) ser (?:lembrad[oa]|avisad[oa]) (?:de |que )?(.+)$/, (g) => `me lembra de ${g(1)}`],
  [/^marc\w* (?:o |a )?([a-z]+) (?:para|pra) (?:uma? )?(?:visita|vistoria|conversa|reuniao|encontro) (.+)$/, (g) => `marca uma reunião com ${g(1)} ${g(2)}`],
  [/^(?:eu )?(?:estou|to|tou) precisando (?:de )?falar com (.+?)(?: urgente| com urgencia| logo| agora)?[.!]?$/, (g) => `fala com ${g(1)}`],
  [/^nao (?:me )?(?:esquec\w*|deix\w* esquecer)(?: d[oea]s?| de)? (.+)$/, (g) => `me lembra de ${g(1)}`],
  [/^(?:jog|empurr|coloc|bot|poe|deix|pass|mud|adi)\w* (?:o |a )?(.+?) (?:para|pra) ((?:o )?(?:dia \d+|segunda|terca|quarta|quinta|sexta|sabado|amanha|semana que vem|proxima semana|\d{1,2}\/\d+).*)$/, (g) => `muda o prazo do ${g(1)} para ${g(2)}`],
  [/^(?:deix)\w* (?:o |a )?(.+?) (?:para|pra) la[.!]?$/, (g) => `cancela ${g(1)}`],
  [/^(hoje|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|essa semana) (?:eu )?(?:tem|tenho) (?:o )?que[\s?]*$/, (g) => `o que eu tenho ${g(1)}?`],
  [/^(?:refaz|refaca|repete|manda de novo|envia de novo|reenvia|faz de novo) (?:a |uma )?cobranca (?:d[oa]s?|para o|para a|pro|pra) (.+)$/, (g) => `cobra ${g(1)}`],
  [/^(?:quero|queria|preciso|vou) (?:ver|encontrar|receber|atender|conversar com|sentar com|me reunir com|reunir com) (?:o |a )?(.+ (?:hoje|amanha|segunda|terca|quarta|quinta|sexta|sabado|dia \d+|as \d+).*)$/, (g) => `marca uma reunião com ${g(1)}`],
  [/^(?:aument|sub|elev)\w* (?:a )?(?:urgencia|prioridade) (?:d[oa]s?) (.+)$/, (g) => `deixa ${g(1)} como urgente`],
  [/^(?:abaix|diminu|baix|reduz)\w* (?:a )?(?:urgencia|prioridade) (?:d[oa]s?) (.+)$/, (g) => `deixa ${g(1)} como normal`],
  [/^(?:por ?que )?(?:o |a |os |as )?(.+?) (?:atrasou|parou|nao andou|demorou|nao saiu)(?: por ?que)?[\s?]*$/, (g) => `como está ${g(1)}`],
  [/^(?:quem|o que|quais) (?:que )?(?:eu )?(?:tenho que|tenho de|tenho para|preciso|devo|posso|da para|falta) cobrar[\s?]*$/, () => 'o que está atrasado'],
  [/^(?:o |a )?([a-z]+) (?:ja )?(?:aceitou|recebeu|leu|abriu|deu ciencia n[oa]) (?:o |a |os |as )?(?:comandos?|tarefas?)?[\s?]*$/, (g) => `${g(1)} viu o comando?`],
  [/^(?:desist|abandon|larg|suspend)\w* (?:d[oa]s? |o |a )?(.+)$/, (g) => `cancela ${g(1)}`],
  [/^(?:troc|substitu)\w* (?:o |a )?([a-z]+) (?:pel[oa]|por|para o|para a) ([a-z]+) (?:n[oa]s?|em) (.+)$/, (g) => `passa ${g(3)} para ${g(2)}`],
  [/^(?:eu )?(?:ja )?(?:fiz|entregamos|terminamos|concluimos|resolvemos|fizemos)(?: tudo)?(?: d?[oa]s?)? (.+)$/, (g) => `conclui ${g(1)}`],
  [/^(remarc|desmarc|adi|cancel|antecip|confirm|aceit|recus)\w* a d[oa]s? (.+)$/, (g, m) => `${{ remarc: 'remarca', desmarc: 'desmarca', adi: 'adia', cancel: 'cancela', antecip: 'antecipa', confirm: 'confirma', aceit: 'aceita', recus: 'recusa' }[m[1]]} a reunião ${g(2)}`],
  [/^(?:quero saber se |sera que |sabe se )(?:o |a )?([a-z]+) (?:esta|ta) (?:trabalhando|online|ai|conectad[oa]|ativ[oa]|disponivel)[\s?]*$/, (g) => `${g(1)} está online?`],
  [/^(?:quero saber|me diz|me fala|sabe|sera que) (?!d[oea]s? )(?:se |como |que )?(.{6,})$/, (g) => g(1).replace(/[\s?]*$/, '?')],
  [/^quem (?:cuida|responde|e responsavel|e o dono|toma conta|ficou) (?:d[oa]s?|pel[oa]s?|com (?:o|a)) (.+)$/, (g) => `quem está com ${g(1)}`],
  [/^(cobr\w* (?!.* e (?:diz|diga|fala|avisa)).+?),? (?:com urgencia|urgente|agora|ja|hoje)[.!]?$/, (g) => `${g(1)} dizendo que é urgente`],
  [/^(?:eu )?(?:estou|to|tou) (?:esperando|aguardando) (?:o |a )?([a-z]+) ([a-z]+(?:ar|er|ir)) (?:o |a |os |as )?(.+)$/, (g) => `como está ${g(3)}`],
  [/^(?:a |o )?(reuniao .+?) (?:foi |esta |ta |ja )*(?:confirmada|marcada|de pe|certa|aceita)[\s?]*$/, (g) => `quem vai na ${g(1)}`],
  [/^(?:mand|cri|faz|fac|envi)\w* (?:um )?lembrete (?:para|pra|pro|ao) (?:o |a )?([a-z]+) (.+)$/, (g) => `${g(1)}, ${g(2)}`],
  [/^quantos dias (?:faltam?|tem|restam?) (?:para|pra|ate) (?:o |a )?(.+)$/, (g) => `qual o prazo da ${g(1)}`],
  [/^(?:dispens|rejeit|declin)\w* (?:a |o convite d[ea] )?(reuniao .+)$/, (g) => `recusa a ${g(1)}`],
  [/^(?:coloc|bot|poe|deix|jog|empurr|pass)\w* (?:para|pra) ((?:o )?(?:dia \d+|segunda|terca|quarta|quinta|sexta|sabado|amanha|semana que vem)) (?:o |a )(.+)$/, (g) => `muda o prazo do ${g(2)} para ${g(1)}`],
  [/^(?:o que|quais|quem) (?:venceu|venceram|passou do prazo|estourou)\b.*$/, () => 'o que está atrasado'],
  [/^(?:bot|coloc|poe|adicion|acrescent|inser)\w* (?:o |a )?(.+?) (?:n[ao]|para a|pra) (reuniao .+)$/, (g) => `convida ${g(1)} para a ${g(2)}`],
  [/^(?:bot|coloc|poe|adicion|acrescent|inser)\w* (?:o |a )?(.+?) n(essa|esta|a) reuniao$/, (g) => `convida ${g(1)} para a reunião`],
  [/^(?:comand|orient|encarreg|mand)\w* (?:o |a )?([a-z]+) (?:a |de |para |pra )?((?:ir|dar|ver|ler|por|[a-z]{2,}(?:ar|er|ir))\b.*)$/, (g) => `${g(1)}, ${g(2)}`],
  [/^(?:aprov|autoriz|liber)\w* (?:tudo|todos|todas)(?: os pedidos| os prazos)?[.!]?$/, () => 'aprova o prazo de todos'],
  [/^(?:a |essa |esta |minha )*semana (?:esta|ta|vai ser|e) (?:puxada|cheia|corrida|pesada|tranquila|livre)[\s?!.]*$/, () => 'resumo da semana'],
  [/^(?:o |a |os |as )?(.+?) (?:esta|ta|estao|tao) (?:andando|indo|caminhando|avancando|parad[oa]s?|em dia|no prazo|atrasad[oa]s?|pront[oa]s?)\s*\?+$/, (g) => `como está ${g(1)}`],
  [/^(?:o |a )?([a-z]+) (?:ja )?(?:entregou|terminou|concluiu|fez|acabou|resolveu|comecou|respondeu) (?:o |a |os |as )?(.+?)\s*\?+$/, (g) => `como está ${g(2)}`],
  [/^(?:eu )?(?:preciso|quero|necessito)(?: de| do| da)? (?:o |a )?(.+?) (?:pront[oa]|resolvid[oa]|feit[oa]|entregue)s? (?:para |pra |ate )?((?:hoje|amanha|segunda|terca|quarta|quinta|sexta|dia \d+).*)$/, (g) => `cobra ${g(1)} dizendo que preciso pronto ${g(2)}`],
  [/^quem (?:ainda )?nao (?:me )?(?:respondeu|deu retorno|deu ciencia|viu|abriu)[\s?]*$/, () => 'quem ainda não deu ciência?'],
  [/^(neg|recus|nao (?:aprov|aceit|autoriz|liber))\w*(?: (?:o |mais )?prazo( d[oa]s? .+?)?)?, (.+)$/, (g) => `nega o prazo${g(2)} porque ${g(3)}`],
  [/^nao (?:aprov|aceit|autoriz|liber)\w* (?:o |mais )?prazo(.*)$/, (g) => `nega o prazo${g(1)}`],
  [/^(?:o |a |os |as )?(.+?) ja (?:terminou|acabou|saiu|chegou|foi feit[oa]|esta pront[oa]|ficou pront[oa])[\s?!.]*$/, (g) => `como está ${g(1)}`],
  [/^(?:cade|onde (?:esta|ta)|quero ver o historico d[oa]|historico d[oa]|ver o historico d[oa]) (?:o |a |os |as )?(.+)$/, (g) => `como está ${g(1)}`],
  [/^(?:mud|troc|alter)\w* o (?:lugar|local) da reuniao (.*?)(?:para|pra) (.+)$/, (g) => `muda a reunião ${g(1)}para ${g(2)}`],
  [/^(?:marc|agend)\w* (?:comigo|eu) e (?:com )?(.+)$/, (g) => `marca uma reunião com ${g(1)}`],
  [/^(?:adiant|puxa)\w* (a reuniao .+)$/, (g) => `antecipa ${g(1)}`],
  [/^(?:eu )?(?:estou|to|tou|vou ficar|ja estou) de ferias(.*)$/, (g) => `marca férias${g(1)}`],
  [/^(?:eu )?(?:volto|voltei|ja voltei|cheguei) d[ae]s? ferias\b.*$/, () => 'voltei de férias'],
  [/^(?:da|de|manda|dou) (?:os |meus )?parabens (?:para|pra|pro|ao|a) (?:o |a )?([a-z]+(?: [a-z]+)?)(?: (?:pel[oa]|por) (.+))?[.!]?$/, (g) => `manda mensagem para ${g(1)}: Parabéns${g(2) ? ` pelo trabalho: ${g(2)}` : '!'}`],
  [/^agradec\w* (?:para |pra |pro |ao |a |o )?([a-z]+)(?: (pel[oa]s? .+|por .+))?$/, (g) => `manda mensagem para ${g(1)}: Obrigado${g(2) ? ` ${g(2)}` : ''}`],
  [/^(?:eu )?((?:assino|entrego|termino|faco|resolvo|mando|concluo|envio|vejo) (?:ainda )?(?:hoje|amanha|segunda|terca|quarta|quinta|sexta|dia \d+)) (?:o |a |os |as )?(.+)$/, (g) => `comenta em ${g(2)}: ${g(1)}`],
  [/^(?:bot|coloc|poe|precis\w* de|quero) ?mais (?:gente|pessoas|alguem|ajuda|braco)s? (?:n[oa]s?|em|para o|para a) (.+)$/, (g) => `pede apoio no ${g(1)}`],
  [/^(?:o |a |os |as )?(.+?) (?:pode ficar|fica|ficou|vai ficar|passa|passou) (?:para|pra) ((?:o )?(?:dia|segunda|terca|quarta|quinta|sexta|sabado|amanha|semana|\d{1,2}\/).*)$/, (g) => `muda o prazo do ${g(1)} para ${g(2)}`],
  [/^(?:devolv|repass)\w* (?:o |a |os |as )?(.+)$/, (g) => `passa ${g(1)}`],
  [/^nao (?:e|eh) (?:comigo|meu|minha|para mim|pra mim)(?: (?:o|a|os|as))? (.+)$/, (g) => `passa ${g(1)}`],
  [/^(?:imprim|baix|ger|export)\w* .*\brelatorio\b.*$/, () => 'relatório'],
  [/^(?:uma |a |nova )?(reuniao|encontro)[\s.!]*$/, () => 'marca uma reunião'],
  [/^(?:bot|coloc|poe|quero|preciso|precis\w* d[oea])\w* (?:o |a )?([a-z]+(?: [a-z]+)?) (?:para|pra) ([a-z]+(?:ar|er|ir)\b.*)$/, (g) => `${g(1)}, ${g(2)}`],
  [/^cobr\w* (?:a )?(?:turma|galera|pessoal|equipe|time|geral)(?: toda| todo| inteir[oa])?[\s.!]*$/, () => 'cobra todo mundo'],
  [/^cobr\w* (.+?),? e (?:diz|diga|fala|avisa)\w* que (.+)$/, (g) => `cobra ${g(1)} dizendo que ${g(2)}`],
  [/^(?:faltam?|tem) quantos dias (?:para|pra|ate) (?:o |a )?(.+)$/, (g) => `qual o prazo da ${g(1)}`],
  [/^(?:mostr|ver|me mostr|quero ver)\w* (?:o |a |os |as )?(.+)$/, (g) => `como está ${g(1)}`],
  [new RegExp(`^e (?:para |pra |n[oa] )?(${PERIODO})[\\s?]*$`), (g) => `o que vence ${g(1)}`],
  [/^(?:entao |pode |melhor )*(aprov|neg|recus|autoriz)\w*(?: (?:o|a|esse|este|ele|ela|pedido|entao))*[.!]?$/, (_, m) => `${/^(?:aprov|autoriz)/.test(m[1]) ? 'aprova' : 'nega'} o prazo`],
  [/^(?:eu )?(?:estou|to|tou|tive|tenho|surgiu|deu|houve)(?: com)?(?: um| uns)? (problemas?|dificuldades?|imprevisto) (?:n[oa]s?|em|com (?:o|a)) (.+)$/, (g) => `comenta em ${g(2)}: Estou com ${g(1)}`],
  [/^(?:ja )?(?:cheg\w*|est(?:ou|a)|to|ta|fiz|fizemos|avanc\w*|atualiz\w*)(?: (?:em|a|para|uns|mais))* (\d{1,3}) ?(?:%|por cento) (?:n[oa]s?|d[oa]s?|em) (.+)$/, (g) => `comenta em ${g(2)}: Está em ${g(1)}%`],
  [/^(?:solicit|determin|orden|exij|precis|necessit)\w* que (.+)$/, (g) => `quero que ${g(1)}`],
  [/^(?:urgente|importante|prioridade)\s*[:,.!-]+\s*(.+)$/, (g) => `${g(1)}, urgente`],
  [/^(?:quero saber d[oea]s?|pergunt\w* (?:para|pra|pro|ao|a|pr[oa])(?: o| a)?) ([a-z]+(?: (?:d[ao]s? )?[a-z]+)?) ((?:quando|se|como|por que|porque|onde|quanto|qual|quem|o que|sobre)\b.+)$/, (g) => `manda mensagem para ${g(1)}: ${g(2).replace(/[.?!]*$/, '?')}`],
  [/^(?:deleg|atribu|design|encarreg)\w* (?:para|pra|pro|ao|a|o) ([a-z]+) (?:de |d)?([oa]s?) (.+)$/, (g) => `${g(1)}, cuidar d${g(2)} ${g(3)}`],
  [/^(?:deleg|atribu|design|repass|encaminh)\w* (.+) (?:para|pra|pro|ao) (.+)$/, (g) => `passa ${g(1)} para ${g(2)}`],
  [/^(?:renome\w*|mud\w* o nome) (?:d?[oa]s? )?(.+?) (?:para|pra|por) (.+)$/, (g) => `muda o nome do ${g(1)} para ${g(2)}`],
  [/^(?:eu )?(?:ja )?(?:entreguei|finalizei|acabei(?: com)?|completei|encerrei|despachei|executei)\s+(.+)$/, (g) => `conclui ${g(1)}`],
  [/^(neg|recus|aprov|aceit|autoriz|liber)\w* o pedido (d[oae]s? .+)$/, (g, m) => `${{ neg: 'nega', recus: 'nega', aprov: 'aprova', aceit: 'aprova', autoriz: 'aprova', liber: 'aprova' }[m[1]]} o prazo ${g(2)}`],
  [/^(?:cham|convid|convoc)\w* (.+?) (?:para|pra) (?:um |uma |a )?(?:conversa|reuniao|papo|encontro|cafe|bate-papo)\b(.*)$/, (g) => `marca uma reunião com ${g(1).replace(/^(?:para|pra)\s+/i, '')}${g(2)}`],
  [/^(?:eu )?confirm\w* (?:a )?(?:minha )?presenca (?:n[oa]|em|para a?|pra) ?(.*)$/, (g) => `aceita a ${/reuni/i.test(g(1)) ? '' : 'reunião '}${g(1)}`],
  [/^(?:eu )?(nao (?:vou|posso ir|posso|poderei ir|vou poder ir|consigo ir)\b[^,]*\breuniao\b[^,]*),\s*(.+)$/, (g) => `${g(1)} porque ${g(2)}`],
  [/^(?:me )?(?:lembr(?:a|e|ar)|record(?:a|e)|avis(?:a|e))(?: eu| a mim|-me)? (?:de |que |para |pra )(.+)$/, (g) => `me lembra de ${g(1)}`],
  [/^(?:o )?que (?:ainda )?(?:falta|resta|sobra|tem|preciso|devo)(?: (?:para|pra))?(?: eu| mim)?(?: (?:para|pra))? (?:fazer|resolver|entregar)(.*)$/, () => 'o que eu tenho para fazer'],
  [/^(?:par|deix|pare)\w*(?: de)? (?:acompanhar|seguir|vigiar)\b(.*)$/, (g) => `para de monitorar ${g(1)}`],
  [/^(?:deix|coloc|poe|bot|quero|mud)\w* (?:o |a |todo o )?(?:app|aplicativo|tela|sistema|tudo)(?: todo)? (?:em |de |na cor |com a cor |mais |para |pra )?([a-z]+)[.!]?$/, (g) => `muda a cor para ${g(1)}`],
  [/^(?:(?:quero|queria|vou|preciso|gostaria de|pretendo) )?(?:entrar|sair|tirar|estar|ficar|pegar)(?: de)?(?: as)?(?: minhas)? ferias\b(.*)$/, (g) => `marca férias${g(1)}`],
  [/^(?:eu )?(?:quero|queria|preciso de)(?: minhas)? ferias\b(.*)$/, (g) => `marca férias${g(1)}`],
  [/^(?:bot|coloc|poe|deix)\w* (.+?) no meu lugar(?: (?:nas|durante as)(?: minhas)? ferias)?(.*)$/, (g) => `marca férias com ${g(1)}${g(2)}`],
]
/** A frase dita de outro jeito, ou null. */
export function outroJeito(t: string, l: Jeito[]): string | null {
  const b = base(t)
  for (const [re, faz] of l) {
    const m = re.exec(b); if (!m) continue
    // onde cada pedaço está na frase original, com acento e maiúscula
    let de = m.index; const g = m.map((x, k) => { if (!k || !x) return ''; const i = b.indexOf(x, de); de = i + x.length; return t.slice(i, i + x.length) })
    const x = faz((n) => g[n] ?? '', m)
    if (x && base(x) !== b) return x.replace(/\s+/g, ' ').trim()
  }
  return null
}
