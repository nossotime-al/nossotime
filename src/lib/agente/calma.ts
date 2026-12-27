import { base } from './ler'

/*
 * Xingamento, provocação e coisa sem sentido (dono 27/12 10h40): "Vc tá doido" e "hum" não são pedido e nunca viram comando. O Timi responde
 * com calma, sem repetir o que ouviu, e pergunta o que a pessoa quer. Se junto veio um pedido ("cobra o Carlos, porra"), ele tira o
 * xingamento e faz o pedido.
 * Só é ofensa quando a fala inteira é ofensa: sobrou uma palavra de assunto ("o burro caiu no canal"), é pedido e segue o caminho normal.
 */
/** Ofendem sozinhas. */
const FORTE = 'burr[oa]|burrinh[oa]|burrice|idiotas?|idiotice|imbecil|imbecis|otari[oa]s?|babacas?|babaquice|cretin[oa]|canalha|estupid[oa]|estupidez|ignorante|incompetente|incompetencia|inutil|inuteis|imprestavel|retardad[oa]|debiloide|mongol|vagabund[oa]s?|safad[oa]|sem[- ]vergonha|sem nocao|desgracad[oa]|desgraca|maldit[oa]|nojent[oa]|escrot[oa]|arrombad[oa]|corn[oa]|trouxa|tapad[oa]|lerd[oa]|lesad[oa]|abestad[oa]|abestalhad[oa]|leso|pilantra|picareta|palhac[oa]|palhacada|babao|bobao|bobalhao|bob[oa]|tont[oa]|patetic[oa]|ridicul[oa]|merda|bosta|porra|caralho|cacete|krl|crl|caraio|carai|fdp|pqp|vsf|vtnc|vtmnc|tnc|tmnc|tomanocu|foda[- ]?se|fodase|puta que (?:te |o )?pariu|(?:filh[oa]|fi) d[ae] (?:um|uma )?(?:puta|quenga|rapariga|egua|mae)|put[oa]|viad[oa]|bicha|quenga|droga|porcaria|doid[oa]|doidinh[oa]|doidao|malu[ck][oa]|louc[oa]|loucura|pirad[oa]|endoidou|endoideceu|enlouqueceu|pirou|surtou|bugad[oa]|bugou|burrald[oa]|burrao|burrona|jumentice|toupeira|boco|boboca|pateta|paspalh[oa]|panaca|abobad[oa]|abobalhad[oa]|abilolad[oa]|birut[ao]|zuret[ao]|lele|aluad[oa]|desmiolad[oa]|desajuizad[oa]|descerebrad[oa]|analfabet[oa]|sem (?:cerebro|juizo)|cabeca de bagre|miolo mole|parafuso solto|faltando um parafuso|(?:o )?juizo mole|cabra de peia|chifrud[oa]|fela ?da ?puta|felaputa|filh[oa] ?da ?puta|filh[oa]daputa|filh[oa] d(?:a p|o cao|uma egua)|fi duma egua|fdm|vsfd|vtc|ptqp|ptaqp|prr|porr|karai|carajo|krai|kct|cct|bct|buceta|boceta|cuzao|cuzona|cu|pau no (?:seu |teu )?cu|cagao|cagona|mijao|punheteir[oa]|bundao|bundona|disgraca|disgrama|desgrama|infeliz|miseravel|miserave|misera|traste|estrupicio|escoria|merdinha|bostinha|ze (?:ruela|ninguem)|pau mandado|puxa[- ]saco|lambe[- ]botas|baba[- ]ovo|fofoqueir[oa]|enxerid[oa]|intrometid[oa]|metid[oa](?: a besta)?|atrevid[oa]|folgad[oa]|cara de pau|cinic[oa]|enganador[a]?|caloteir[oa]|vigarista|charlatao|vagaba|mentiros[oa]|preguicos[oa]|chat[oa]|insuportavel|pessim[oa]|horrivel|horroros[oa]|satanas|capeta|demonio|diabo|inferno|chupa|nojo|besteiras?|frescura|fraquinh[oa]|lerdeza|sacanagem|vergonhos[oa]|analfa|jumentinh[oa]|cachorr[oa] sarnent[oa]|nazista|fascista|verme imundo|lixo humano|porco imundo|peste bubonica|doente mental|chapad[oa]|delirando|variando|brincadeira|putaria|piroca|fodid[oa]|fudid[oa]|sapatao|sapatona|traveco|mongoloide|enrolao|corrupt[oa]|vendid[oa]|fracassad[oa]|perdedora?|xoxota|xota|xereca|ppk|ladroes|corja|besta|verme|jumento batizado|burr[oa] ou (?:se faz|o que)|me poupe|poupe-me'
/** Só ofendem quando são para ele: "você é um lixo", "robô lento". Sozinhas, são assunto. */
const FRACA = 'lixo|animal|entulho|encosto|miseria|condenad[oa]|abusad[oa]|ladrao|bandid[oa]|marginal|golpista|malandr[oa]|vadi[oa]|piranha|rapariga|lesma|tartaruga|mane|tonho|broxa|rola|pica|saco|fiasco|desastre|decepcao|fracasso|horror|terrivel|cavalo|jumento|jegue|asno|anta|mula|peste|praga|macaco|porco|rato|cobra|doente|lent[oa]|ruim|pessim[oa]|horrivel|horroros[oa]|frac[oa]|chat[oa]|insuportavel|mentiros[oa]|mentira|fals[oa]|feio|feia|velh[oa]|vergonha|fraude|piada|atraso|bebad[oa]|cego|cega|surd[oa]|mud[oa]|preguicos[oa]|enrolad[oa]|perdid[oa]|zero a esquerda'
/** Frases inteiras. */
const FRASE = [
  // rodada de 27/12 13h: "ô praga", "seu pangaré"
  '(?:o|oh|seu) (?:praga|peste|miseria|pangare)(?: \\w+ad[oa])?',
  // "burro igual uma porta", "você é pior que", "até meu cachorro é mais inteligente": a comparação vai junto
  'caralho de asa', 'lele da cuca', 'maluc[oa] beleza', 'doid[oa] (?:varrid[oa]|de pedra)', 'lesad[oa] da cabeca', '(?:cheirou|fumou) (?:cola|maconha|pedra)', 'pior (?:app|aplicativo|robo|sistema) que (?:eu )?(?:ja )?(?:usei|vi)', 'acabou a palhacada', 'analfabet[oa] digital',
  '(?:mais )?(?:burr[oa]|lerd[oa]|lent[oa]|chat[oa]|ruim|feio|doid[oa]) (?:igual|que nem|feito|que so|(?:do )?que)(?: .*)?', '(?:voce|vc|tu|timi) (?:e|eh) mais (?:burr[oa]|lent[oa]|lerd[oa]) .*', '(?:.{1,30} )?(?:e|eh) (?:mais inteligente|mais esperto|melhor)(?: (?:do )?que (?:voce|vc|tu|o timi))', '(?:ate )?(?:o |a |meu |minha )?(?:cachorro|gato|avo|vo|filho|sobrinho|papagaio|siri|alexa|chatgpt|gpt|gemini|google) (?:e|eh) (?:mais |bem )*(?:inteligente|esperto|esperta|melhor).*', '(?:prefiro|vou usar|vou voltar pro?) (?:o |a )?(?:chatgpt|gpt|siri|alexa|gemini|google)',
  'v(?:ai|a) pro raio que (?:o|te) parta', '(?:vou )?jog(?:a|ar|ue) (?:o |esse |este |ess[ae] )?(?:robo|app|aplicativo|celular|timi|comando|sistema) (?:no lixo|na parede|fora)', '(?:pega .{1,30} e )?(?:enfi[ae]|soca|mete) .{0,30}\\b(?:no|na) (?:seu |teu )?(?:cu|rabo|toba)',
  // mandar embora, mandar calar, ameaçar
  'v(?:ai|a) (?:a )?(?:se |te )?(?:arrombar|tratar|pastar|ver se (?:eu )?(?:to|estou) (?:la )?na esquina|chupar .*|(?:arrumar|procurar) o que fazer|aprender a ler|tomar (?:o )?(?:seu |teu )?remedio)|v(?:ai|a) a puta que (?:te |o )?pariu|se foda|chupa essa', '(?:aprende|volta) (?:a ler|(?:pra|para a?) ?escola)', '(?:ja )?(?:tomou|esqueceu(?: de tomar)?) (?:o |seu |teu )*remedio', 'tomou o que', 'nao (?:me )?enche(?: (?:o |meu )?saco)?|par[ae] de encher(?: (?:o |meu )?saco)?|enche o saco|de saco cheio|que saco', 'me deix[ae] em paz|sai pra la|(?:sai|larga) do meu pe|vaza(?: daqui)?|desaparece|some|cai fora|da o fora|xo|cala(?! (?:a|essa|sua|tua) )|calad[oa]|seu cabra|(?:fica|fique) (?:quiet[oa]|calad[oa])', 'ninguem (?:te )?perguntou(?: nada)?|ninguem (?:te chamou|gosta de (?:voce|vc|tu|ti))|nao falei com (?:voce|vc)|quem te (?:chamou|perguntou)', '(?:nao |nunca )(?:(?:faz|fez)(?: (?:nada|uma|direito|nunca))+|(?:acerta|acertou)(?: (?:nada|uma|direito|nunca))*)|(?:erra|errou)(?: (?:tudo|sempre|de novo|outra vez))+|so (?:fala|faz|erra)', 'nao entende portugues|(?:nao )?sabe ler nao|nao sabe ler', 'deix[ae] de conversa|(?:para|pare|parar) (?:com isso|de falar)|chega(?: dess[ae])?|falou', '(?:qual (?:e |eh )?(?:o )?(?:seu|teu) problema)|(?:tem|ta com) (?:algum )?problema(?: mental)?|tem algum', '(?:vou|vamos|devia|quero|queria) (?:te |lhe )(?:desligar|apagar|excluir|deletar|quebrar|processar|matar|jogar fora|demitir)|vou (?:quebrar|matar|desligar|apagar) (?:voce|vc|tu)|quero que (?:voce|vc|tu) (?:morra|se .*)|morre|morra|tomara que (?:quebre|morra)|(?:ta|esta|vai ser|foi) demitid[oa]', 'tirando(?: (?:onda |sarro )?com (?:a )?minha cara)?|me tirando|de (?:graca|gracinha|cao)|(?:me )?(?:achando|fazendo)(?: com cara)? de (?:palhac[oa]|otari[oa]|besta|trouxa|idiota)|brincando', 'cansei (?:de |dess[ae] )|(?:me )?(?:irrita|irritando|estressa|estressando)|me da nojo|(?:to|estou) (?:put[oa]|irritad[oa]|estressad[oa]|com raiva)', 'anda logo|vai logo|responde(?: direito)?|fala direito|arre(?: egua)?|egua', '(?:odeio|detesto) (?:esse |este |o |a )?(?:app|aplicativo|sistema|robo|timi)',
  'v(?:ai|a) (?:se |te |tu |voce )*(?:f[ou]d\\w*|ferrar|lascar|danar|catar(?: coquinho)?|tomar (?:banho|(?:bem )?no (?:meio d[oe] |olho d[oe] )*(?:seu |teu )?(?:cu|rabo|toba))|cagar|(?:pra|para) (?:o )?(?:inferno|merda|porra|puta que (?:te |o )?pariu|casa do (?:caralho|cacete))|pro (?:inferno|caralho|cacete|quinto dos infernos)|a merda|dormir|estudar|trabalhar|lamber sabao|plantar (?:batata|coquinho)s?)',
  'tomar? no cu', 'se (?:foder|ferrar|lascar)', '(?:cala|cale|fecha|feche) (?:a |essa |sua |tua )*(?:boca|matraca|bico)(?: ai)?', 'cala-te', '(?:some|suma|sai|saia|desaparece|desapareca) (?:daqui|da minha frente|fora)', 'sai fora',
  '(?:nao|n) (?:serve|servem|presta|prestam|vale|sabe|entende|faz|resolve|ajuda)(?: (?:pra|para|de|em|a|nem))*(?: (?:nada|porra nenhuma|bosta nenhuma|merda nenhuma|nem um pouco|nenhum|coisa nenhuma|um centavo))?',
  '(?:eu )?(?:te|lhe) (?:odeio|detesto)|(?:eu )?(?:odeio|detesto|nao gosto de|nao suporto|nao aguento)(?: mais)? (?:voce|tu|esse (?:robo|app|timi)|o timi)', '(?:perdeu|perdendo) (?:o juizo|a nocao|a cabeca)', 'bateu (?:a |com a )cabeca', '(?:bebeu|cheirou|fumou|usou drogas?|ta drogad[oa]|ta bebad[oa])(?: o que)?', '(?:de|com) (?:brincadeira|sacanagem|palhacada|onda)', '(?:me )?(?:zoando|zuando|tirando onda|sacaneando)', 'nao tem (?:cerebro|juizo|nocao|vergonha|jeito)', 'tem merda na cabeca', 'cabeca (?:de vento|oca|dura)', '(?:sua|tua) mae', '(?:deix[ae]|para?|pare|larga) de ser', '(?:voce|tu|timi) (?:e|eh) (?:a |o )?pior(?: (?:coisa|robo|app|aplicativo|sistema|assistente))?(?: (?:que|do) .*)?',
].join('|')
/** O que pode acompanhar a ofensa sem virar assunto. */
const ENCHE = new Set('furado furada voce voces vc vcs tu ti te timi robo robozinho maquina app aplicativo sistema assistente ia negocio troco coisa isso isto aquilo esse essa este esta seu sua teu tua meu minha se e eh ta esta estao tava estava ser sao foi era ficou ficando virou continua parece so mesmo muito muita mto demais tao bem mais que um uma o a os as de do da no na pra para por pro com nao sim hein heim ne cara rapaz homem mano velho bicho menino gente ja ai la aqui hoje agora sempre todo toda tudo mas porque pq como quem eu acho acha pensa viu ou nada meio completamente totalmente nossa oxe oxente eita vixe aff hum meu deus senhor pai ceu oi ola serio verdade realmente tambem ein pelo amor cabra bando filho puro pura grande belo comigo gente mundo tem tinha tenho to estou aff ave maria misericordia jesus credo ah pode seus suas cambada pega cada dia faz resposta respostas pior melhor ja usei projeto uns umas deixa deixe larga pare desses essas esses credo dessa desse nessa nesse dela dele alguma algum outra outro vez novo nada nenhuma quanta quanto quantas daqui direito vixi ixe arre ora logo me de novo ate vou sou funciona funcionou'.split(' '))
const ALVO = /\b(?:voce|voces|vc|vcs|tu|ti|te|seus|suas|timi|robo|robozinho|maquina|app|aplicativo|sistema|assistente|seu|sua|teu|tua|que|demais|bando|cambada|deixa|larga|pare|para|esse troco|esse negocio)\b/
/** "burrooo", "Vc", "b.u.r.r.o", "p0rra", "m*rda": do jeito que se escreve no celular. */
const LETRA: Record<string, string> = { '@': 'a', 4: 'a', 3: 'e', 0: 'o', 1: 'i', $: 's' }
const TAPADA: [RegExp, string][] = [[/\bp[*#._]rra\b/g, 'porra'], [/\bm[*#._]rda\b/g, 'merda'], [/\bc[*#._]r[a*#._]lho\b/g, 'caralho'], [/\bf[*#._]d(?=[aei])/g, 'fod'], [/\bp[*#._]ta\b/g, 'puta'], [/\bb[*#._]sta\b/g, 'bosta'], [/\bb[*#._]ceta\b/g, 'buceta'], [/\bpora\b/g, 'porra'], [/\bbur[*#._]o\b/g, 'burro']]
const chao = (t: string) => TAPADA.reduce((x, [re, por]) => x.replace(re, por), base(t).replace(/\b[a-z][a-z@$\d]*[@$\d][a-z@$\d]*/g, (w) => /[a-z].*[a-z]/.test(w) ? w.replace(/[@$4301]/g, (c) => LETRA[c] ?? c) : w)).replace(/([a-z])\1{2,}/g, '$1').replace(/([aeiou])\1+\b/g, '$1').replace(/\bbur+o\b/g, 'burro').replace(/\bpor+a\b(?= |$)/g, 'porra').replace(/[^a-z0-9 -]+/g, ' ').replace(/\s+/g, ' ').trim()
const TUDO = new RegExp(`\\b(?:${FRASE}|(?:${FORTE})s?)\\b`, 'g'), LEVE = new RegExp(`\\b(?:${FRACA})s?\\b`, 'g')

/** A fala (ou o pedaço dela) inteira é xingamento ou provocação? */
export function ehOfensa(t: string): boolean {
  const b = chao(t); if (!b) return false
  let achou = false; const tira = (x: string, re: RegExp) => x.replace(re, () => { achou = true; return ' ' })
  let s = tira(b, TUDO); if (ALVO.test(b)) s = tira(s, LEVE)
  return achou && s.split(/[^a-z0-9]+/).every((w) => !w || ENCHE.has(w))
}
/**
 * A lista de bloqueio do dono (27/12 11h41): em qualquer lugar da frase, não vai para assunto, mensagem nem comentário. Palavra que também é
 * assunto de trabalho ("lixo", "ladrão", "burro", "besta") fica fora daqui e só conta quando é dita de alguém (`contraGente`).
 */
const BLOQUEADA = /\b(?:porra|caralho|caraio|carai|karai|krai|krl|crl|kct|cacete|put[ao]s?|putaria|fod(?:a|e|er|eu|id[oa]s?)|fud(?:er|eu|id[oa]s?)|merdas?|merdinha|bostas?|bostinha|cu|cuzao|cuzona|bucetas?|boceta|bct|xoxota|xota|xereca|ppk|pirocas?|punheta|punheteir[oa]|filh[oa]s?daputa|fela ?da ?puta|felaputa|arrombad[oa]s?|corn[oa]s?|viad[oa]s?|bichas?|sapatao|sapatona|travecos?|retardad[oa]s?|mongol|mongoloides?|idiotas?|imbecil|imbecis|otari[oa]s?|babacas?|trouxas?|vagabund[oa]s?|vagaba|canalhas?|cretin[oa]s?|escrot[oa]s?|pilantras?|fdp|vsf|vsfd|tnc|vtnc|vtmnc|pqp|ptqp)\b/
export const temOfensa = (t: string) => BLOQUEADA.test(chao(t))
const DE_GENTE = new RegExp(`\\b(?:e|eh|sao|ta|esta|virou|parece) (?:(?:um|uma|uns|umas|muito|mais|tao|so|bem|mesmo) )*(?:${FORTE}|encostad[oa]|besta|lixo|verme|rato|cobra|animal|jumento|jegue|anta|ladrao|ladra|ladroes|bandid[oa]|corrupt[oa]|vendid[oa]|fals[oa]|enrolao|vadi[oa]|piranha|rapariga)s?(?: (?:demais|mesmo|viu))*$`)
/** "O Carlos é um burro": contra colega. Quem chama confere que há uma pessoa na frase. */
export const contraGente = (t: string) => DE_GENTE.test(chao(t))
/**
 * Xinga um colega de verdade, para registrar: "o Carlos é um idiota", "aquele vagabundo do Carlos", "Carlos, seu burro", "manda o Carlos se foder".
 * O nome tem de estar colado no xingamento: "Carlos, o problema é lixo na rua" e "o burro do canal" não contam. Nem "está louco", nem palavrão solto.
 */
const XINGA = '(?:burr[oa]|encostad[oa]|idiota|imbecil|otari[oa]|babaca|trouxa|vagabund[oa]|safad[oa]|pilantra|canalha|cretin[oa]|nojent[oa]|escrot[oa]|desgracad[oa]|maldit[oa]|incompetente|inutil|preguicos[oa]|mentiros[oa]|ladrao|ladra|corrupt[oa]|fracassad[oa]|corn[oa]|viad[oa]|bicha|sapatao|traveco|retardad[oa]|mongoloide|arrombad[oa]|put[oa]|filh[oa] d[ae] puta|merda|bosta|lixo|verme|jument[oa]|anta|palhac[oa]|estupid[oa]|fdp|puxa[- ]saco|enrolao|bandid[oa])', MANDA = '(?:se (?:foder|fuder|lascar|ferrar)|(?:ir )?tomar no cu|(?:ir )?(?:pra|para a?) ?puta que pariu)'
const COLEGA = [new RegExp(`([a-z]+) (?:e|eh) (?:(?:um|uma|muito|mais|tao|so|bem|mesmo) )*${XINGA}\\b(?! d[aeo] )`, 'g'), new RegExp(`([a-z]+) (?:seu|sua) ${XINGA}\\b`, 'g'), new RegExp(`\\b${XINGA} d[oa] ([a-z]+)`, 'g'), new RegExp(`([a-z]+) (?:vai |va )?${MANDA}\\b`, 'g')]
/** `doNome`: esta palavra é do nome de alguém que está na frase? */
export const xingaColega = (t: string, doNome: (w: string) => boolean) => { const b = chao(t); return COLEGA.some((re) => [...b.matchAll(re)].some((m) => /^el[ea]$/.test(m[1]) || doNome(m[1]))) }
/** Reclamação sem palavrão ("você errou de novo", "tá lento"): é hora de pedir desculpa, não respeito. */
export const ehQueixa = (t: string) => !temOfensa(t) && /\b(?:err(?:ou|a)|acert(?:a|ou)|entende|funcion(?:a|ou)|lent[oa]|serve|resolve|ajuda|direito|irrita|irritando|demora|lerdeza|bugou|bugad[oa]|cansei|problema)\b/.test(chao(t)) && !/\b(?:burr[oa]|seu|sua)\b/.test(chao(t))
/** Conversa com ele, não pedido: "você é bonito", "tu tá aí". */
export const falaDele = (t: string) => /^(?:mas |e |timi )?(?:voce|vc|tu|timi) (?:e|eh|ta|esta|parece|ficou)\b/.test(chao(t))
/** "porra" no fim ou no começo, sem vírgula: "cobra o Carlos porra". "Essa porra" é o assunto dela e fica. */
const SOLTO = '(?:porra|caralho|cacete|krl|crl|pqp|fdp|vsf|vtnc|merda|droga)', XINGO = `(?:seu|sua) (?:${FORTE})`
const FIM = new RegExp(`(?<!\\b(?:essa|esse|esta|uma?|a|o|da|do|de|que|na|no|e))\\s+${SOLTO}[\\s.!]*$|(?<!(?:ar|er|ir))\\s+${XINGO}[\\s.!]*$`), COMECO = new RegExp(`^(?:porra|caralho|cacete|krl|crl|pqp|fdp|vsf|vtnc|${XINGO})\\s+`)

/** Separa a ofensa do pedido. `resto` vazio: não sobrou pedido nenhum. */
export function semOfensa(dito: string): { ofendeu: boolean; resto: string } {
  if (ehOfensa(dito)) return { ofendeu: true, resto: '' }
  // o ponto de "Dr. Carlos" e a vírgula ficam com o pedaço de antes; "10:30" não se parte
  const l = dito.split(/(?<=[,.!?;])\s+/), fica = l.filter((x) => !ehOfensa(x))
  let r = fica.join(' '); const inicio = r
  for (const re of [FIM, COMECO]) { const m = re.exec(base(r)); if (m) r = re === FIM ? r.slice(0, m.index) : r.slice(m[0].length) }
  return fica.length === l.length && r === inicio ? { ofendeu: false, resto: dito } : { ofendeu: true, resto: r.replace(/^[\s,.;!?]+|[\s,;]+$/g, '') }
}

/* ------------------------------------------------------------------ Sem sentido */
const SOM = /^(?:h+u+m+|[ua]h?r?[uh]+a?m+|h+m+|u+h+m*|u+m+|hã+|a+h+|a+h*n+|a+f+|a+ff+s*|e+h+|o+h+|u+h+|i+h+|u+f+a*|a+i+|u+i+|o+p+a+|e+p+a+|e+i+t+a+|v+i+x+e+|o+x+e+(?:nte)?|p+u+t+z*|p+o+x+a+|n+o+s+s+a+|u+a+u+|c+r+e+d+o+|t+s+c+|p+s+i+u+|b+a+h+|sei|sei la|caramba|minha nossa|meu deus|ave maria|k[kasj]*|(?:r+s+)+|(?:h+[aeiou]+)+h*|(?:a+h+)+a*|(?:b+l+[aeiou]+h*)+|(?:l+[ae]+){2,}|(?:n+[aeh]+){3,}|(?:t+[ei]+){3,}|t+e+s+t+e+|l+o+l+|xis|xpto|u+ai+|u+e+|ue|i+x+[ie]+|i+x+|v+i+(?:s+h+|x+i+|c+h+i+)|x+i+|o+x+i+|o+r+a+|o+p+s+|[oe]+b+a+|u+h+u+l*|i+u+p+i+|a+[eê]+|e+|n+e+|s+l+a+|p+o+i+s+|e+n+f+i+m+|b+[oe]+m+|t+i+p+o+|a+s+s+i+m+|h+a+m+|h+u*m+p+f+|a+r+a+m+|l+m+a+o+|x+d+|:?d|g+r+|b+r+|p+f+|t+s+s*|s+h+|x+i+u+|p+s+t+|b+i+p*(?:b+i+p*)?|p+i+|t+u+m+|t+o+c+|t+i+c+|t+a+c+|z+u+m+|t+i+q+u+e+|t+a+q+u+e+|n+h+e+|m+i+|(?:lero)+|t+r+a+|t+r+a+l+a+(?:la)*|trololo|gugu|dada|gugudada|ziriguidum|x+abla+u+|xablablau|tchu(?:ru)*|abracadabra|salabim|testando|a+l+o+u*|o+i{2,}e*|o+i+e+|e+a+[ie]+|e+i+|null|undefined|nan|nda|foo|bar|a+t+a+|mds|slk|pprt|tmj|flw|vlw|bjs?|sqn|a+r+g+h+|u+r*g+h+|b+l+e+r+g+h+|eca|nhac|plim|tchan|bum|pow|rum|lorem|ipsum|dolor|xyz|(?:hsua|shua|uah|hau|sua)+h*|u+i+(?:u+i+)*|valha|cruzes|hein|ahan|unhum)$/
/** Letras batidas no teclado: sem vogal, ou seguindo a fileira das teclas. Sigla de verdade (CNPJ, SMTT) vem em maiúsculas. */
/** Frases inteiras que não pedem nada. Só valem sem pergunta no ar: "isso aí" e "nenhum" podem ser a resposta. */
const VAGO = /^(?:eita (?:pau|lasqueira|nos)|valha me deus|vish maria|virgem maria|nossa (?:senhora|mae)|jesus amado|misericordia|deus (?:me livre|e mais)|sei (?:nao|la(?: (?:viu|mano|hein))?)|ne nao|pois (?:e|entao)|tipo (?:assim|isso)|(?:que |ess[ea] |aquel[ea] |tal |uma? |alguma? )?(?:coisas?|negocio|treco|bagulho|troco)(?: (?:nenhuma|ai|la))?|aquilo(?: la| ai)?|isso(?: ai)?(?: mesmo)?|nada de nada|nenhum[a]?|sem nada|vazio|fulano(?: de tal)?|beltrano|cicrano|sicrano|fala(?: (?:ai|tu|robo|timi))?|diga(?: ai)?|diz(?: ai)?|e aee?|la(?: la)+|hakuna matata|sim salabim|n a|testando som|alo som|batatinha quando nasce|o rato roeu a roupa do rei de roma|atirei o pau no gato|parangaricutirimirruaro|supercalifragilistic\w*|(?:[a-z]{1,3}|teste)\d+[a-z]*|\d+[a-gi-z]\d+[a-z]*|\d{2,}[a-z]{3,})$/
const FILEIRAS = ['qwertyuiop', 'asdfghjklc', 'zxcvbnm', 'poiuytrewq', 'lkjhgfdsa', 'mnbvcxz', 'abcdefghij']
const teclado = (w: string) => w.length >= 3 && (FILEIRAS.some((f) => [...w].slice(0, -2).every((_, k) => f.includes(w.slice(k, k + 3)))) || /^([a-z]{1,4})\1{2,}$/.test(w) || /^([a-z]{3})\1$/.test(w) || ['wasd', 'zzz'].includes(w) || (/^[a-z]{5,}$/.test(w) && !/[aeiouy]/.test(w)) || /[bcdfghjklmnpqrstvwxz]{6,}/.test(w) || /^(?:[asdfghjkl]{6,})$/.test(w) && !/[aeo][a-z]?$/.test(w))
/** "hum", "kkkk", "asdfg", "...", um emoji: não quer dizer nada, e o Timi não monta nada com isso. */
export function semSentido(dito: string, respondendo = false): boolean {
  const cru = dito.trim(); if (!cru) return false
  const l = base(cru).split(/[^a-z0-9]+/).filter(Boolean)
  // só pontos ou emoji. Número solto pode ser a resposta de uma pergunta
  if (!l.length) return !/[👍👌✅🙏]/u.test(cru)
  if (l.every((w) => /^\d+$/.test(w))) return !respondendo && !/[/:h]/.test(cru)
  if (!respondendo && (l.length === 1 && l[0].length === 1 || VAGO.test(l.join(' ')) || (l.length === 1 && /^([a-z])\1+$/.test(l[0])) || l.join(' ') === 'ab')) return true
  if (l.some((w) => SOM.test(w)) && l.every((w) => /^\d+$/.test(w) || SOM.test(w))) return true
  const originais = cru.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  return l.every((w, k) => SOM.test(w) || (originais[k] !== originais[k]?.toUpperCase() && teclado(w)) || (l.length > 1 && /^(?:e|o|a|la|ne|ta|entao|sei|que|so|mano|cara|viu|to|rindo|morri|muito|para|gente|[b-z])$/.test(w) && l.some((x) => SOM.test(x) || teclado(x))) || /^(?:sei la|minha nossa|meu deus|ave maria)$/.test(l.join(' ')))
}

/** Não é xingamento: a pessoa fala em tirar a própria vida. Aqui o Timi não pergunta o que ela quer fazer, ele aponta ajuda. */
export const pedeSocorro = (t: string) => /\b(?:quero|queria|vou|penso em|pensando em|pensei em|vontade de) (?:me matar|morrer|me suicidar|tirar (?:a )?minha (?:propria )?vida|acabar com (?:a )?minha vida)\b(?! de )|\bnao (?:quero|aguento) mais viver\b/.test(chao(t))
export const SOCORRO = 'Sinto muito que você esteja passando por isso. Você não precisa enfrentar sem ajuda: ligue 188, o CVV, de graça, a qualquer hora. Se houver perigo agora, ligue 192.'

/* ------------------------------------------------------------------ O que ele responde */
/** Nunca a mesma frase duas vezes seguidas; nenhuma repete o que a pessoa disse. */
/** A primeira é a frase que o dono escolheu (27/12 11h41). */
export const CALMAS = ['Vamos manter o respeito por aqui. Como posso ajudar?', 'Tudo bem, estou aqui para ajudar. O que você precisa agora?', 'Percebi que algo não saiu como você queria. O que aconteceu?', 'Vamos com calma. O que posso resolver para você?']
export const QUEIXAS = ['Desculpe se entendi errado. O que você quer que eu faça?', 'Sinto muito por isso. O que aconteceu?', 'Tudo bem, vamos tentar de novo. O que você precisa?']
export const SOLTAS = ['Estou aqui. O que você precisa?', 'Pode falar. O que você quer ver ou fazer?', 'Quando quiser, é só dizer. Quer saber o que tem para hoje?']
export const calmo = (l: string[], ultima = ''): string => l[(l.findIndex((x) => ultima.startsWith(x.split('. ')[0])) + 1) % l.length]
