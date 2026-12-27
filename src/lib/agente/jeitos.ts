import { base } from './ler'

/*
 * Os outros jeitos de dizer a mesma coisa (dono 27/12 2h03: "corrija e trave todas as falhas"). Cada linha troca a frase falada por uma que
 * as regras já entendem; assim o que cada pedido faz continua escrito em um lugar só (regras.ts).
 */
type Jeito = [RegExp, (g: (n: number) => string, m: RegExpExecArray) => string | null]

/** Escrita de celular: "q", "vc", "hj", "p/". */
export const semAbreviar = (t: string) => t.replace(/(^|[\s,])(q|vc|vcs|hj|amh|tb|tbm|pq|msg|qdo|qnd|qto|obg|blz|dps|cmg|ngm|td|tds)(?=$|[\s,.!?])/gi, (_, a: string, w: string) => a + ({ q: 'que', vc: 'você', vcs: 'vocês', hj: 'hoje', amh: 'amanhã', tb: 'também', tbm: 'também', pq: 'porque', msg: 'mensagem', qdo: 'quando', qnd: 'quando', qto: 'quanto', obg: 'obrigado', blz: 'beleza', dps: 'depois', cmg: 'comigo', ngm: 'ninguém', td: 'tudo', tds: 'todos' } as Record<string, string>)[w.toLowerCase()]).replace(/(^|\s)p\/\s*/gi, '$1para ').replace(/(^|\s)c\/\s*/gi, '$1com ')
  // "Ana, por favor, mande a lista": a gentileza não entra no assunto
  .replace(/(?<=\S)[\s,]+(?:por (?:favor|gentileza)|se (?:puder|poss[ií]vel)|quando (?:puder|der))(?=$|[\s,.!?])/gi, '').replace(/^,\s*/, '')

const NIVEL: Record<string, string> = { alta: 'urgente', urgente: 'urgente', maxima: 'urgente', media: 'media', normal: 'normal', baixa: 'normal' }
const VERBO = /^(?:[a-z]{2,}(?:ar|er|ir)|que|para|pra)\b/
/** Valem antes das regras: a frase seria entendida como outra coisa. */
export const PRIMEIRO: Jeito[] = [
  [/^(?:mand|envi|escrev)\w* (?:para|pra|pro|ao) ([^:]{2,40}):\s*(.+)$/, (g) => (VERBO.test(base(g(2))) || /\b(?:ate|amanha|hoje)\b/.test(base(g(2))) ? null : `manda mensagem para ${g(1)}: ${g(2)}`)],
  [/^(?:mud|troc|alter|coloc|bot|poe|deix|sob|baix)\w* (?:a )?(?:prioridade|urgencia|nivel) (?:do|da|dos|das|de) (.+?) (?:para|pra|como|em) (alta|urgente|maxima|media|normal|baixa)[.!]?$/, (g, m) => `muda ${g(1)} para ${NIVEL[m[2]]}`],
  [/^(?:o |a |os |as )?([a-z].{2,60}?) (?:agora |ja )?(?:e|eh|virou|ficou|passou a ser) (?:agora |muito )?urgente[.!]?$/, (g, m) => (/^(?:o que|que|quem|qual|isso|quando|como)\b/.test(m[1]) ? null : `muda ${g(1)} para urgente`)],
  [/^(?:pec?|ped|mand)\w* (?:para|pra|pro|ao) (.+?) que (?:ela|ele|elas|eles) (.+)$/, (g) => `quero que ${g(1)} ${g(2)}`],
]
/** Só quando as regras não entenderam. */
const PERIODO = '(?:hoje|ontem|amanha|depois de amanha|(?:n?ess[ea]|n?est[ea]|na) semana|(?:na |a )?semana que vem|(?:na |a )?semana passada|segunda|terca|quarta|quinta|sexta|sabado|domingo|dia \\d{1,2})'
export const DEPOIS: Jeito[] = [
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
