import { base } from './ler'

/*
 * Xingamento, provocação e coisa sem sentido (dono 27/12 10h40): "Vc tá doido" e "hum" não são pedido e nunca viram comando. O Timi responde
 * com calma, sem repetir o que ouviu, e pergunta o que a pessoa quer. Se junto veio um pedido ("cobra o Carlos, porra"), ele tira o
 * xingamento e faz o pedido.
 * Só é ofensa quando a fala inteira é ofensa: sobrou uma palavra de assunto ("o burro caiu no canal"), é pedido e segue o caminho normal.
 */
/** Ofendem sozinhas. */
const FORTE = 'burr[oa]|burrinh[oa]|burrice|idiotas?|idiotice|imbecil|imbecis|otari[oa]s?|babacas?|babaquice|cretin[oa]|canalha|estupid[oa]|estupidez|ignorante|incompetente|incompetencia|inutil|inuteis|imprestavel|retardad[oa]|debiloide|mongol|vagabund[oa]s?|safad[oa]|sem[- ]vergonha|sem nocao|desgracad[oa]|desgraca|maldit[oa]|nojent[oa]|escrot[oa]|arrombad[oa]|corn[oa]|trouxa|tapad[oa]|lerd[oa]|lesad[oa]|abestad[oa]|abestalhad[oa]|leso|pilantra|picareta|palhac[oa]|palhacada|babao|bobao|bobalhao|bob[oa]|tont[oa]|patetic[oa]|ridicul[oa]|merda|bosta|porra|caralho|cacete|krl|crl|caraio|carai|fdp|pqp|vsf|vtnc|vtmnc|tnc|tmnc|tomanocu|foda-?se|fodase|puta que (?:te |o )?pariu|(?:filh[oa]|fi) d[ae] (?:um|uma )?(?:puta|quenga|rapariga|egua|mae)|put[oa]|viad[oa]|bicha|quenga|droga|porcaria|doid[oa]|doidinh[oa]|doidao|malu[ck][oa]|louc[oa]|loucura|pirad[oa]|endoidou|endoideceu|enlouqueceu|pirou|surtou|bugad[oa]|bugou'
/** Só ofendem quando são para ele: "você é um lixo", "robô lento". Sozinhas, são assunto. */
const FRACA = 'lixo|animal|cavalo|jumento|jegue|asno|anta|mula|besta|peste|praga|macaco|porco|verme|rato|cobra|doente|lent[oa]|ruim|pessim[oa]|horrivel|horroros[oa]|frac[oa]|chat[oa]|insuportavel|mentiros[oa]|mentira|fals[oa]|feio|feia|velh[oa]|vergonha|fraude|piada|atraso|bebad[oa]|cego|cega|surd[oa]|mud[oa]|preguicos[oa]|enrolad[oa]|perdid[oa]|zero a esquerda'
/** Frases inteiras. */
const FRASE = [
  'v(?:ai|a) (?:se |te |tu |voce )*(?:f[ou]d\\w*|ferrar|lascar|danar|catar(?: coquinho)?|tomar (?:banho|(?:bem )?no (?:meio d[oe] (?:seu |teu |olho d[oe] (?:seu |teu )?)?)?(?:cu|rabo|toba))|cagar|(?:pra|para) (?:o )?(?:inferno|merda|puta que (?:te |o )?pariu|casa do (?:caralho|cacete))|pro (?:inferno|caralho|cacete|quinto dos infernos)|a merda|dormir|estudar|trabalhar|lamber sabao|plantar (?:batata|coquinho)s?)',
  'tomar? no cu', 'se (?:foder|ferrar|lascar)', '(?:cala|cale|fecha|feche) (?:a |essa |sua |tua )*(?:boca|matraca|bico)(?: ai)?', 'cala-te', '(?:some|suma|sai|saia|desaparece|desapareca) (?:daqui|da minha frente|fora)', 'sai fora',
  '(?:nao|n) (?:serve|servem|presta|prestam|vale|sabe|entende|faz|resolve|ajuda)(?: (?:pra|para|de|em|a|nem))*(?: (?:nada|porra nenhuma|bosta nenhuma|merda nenhuma|nem um pouco|nenhum|coisa nenhuma|um centavo))?',
  '(?:eu )?(?:te|lhe) (?:odeio|detesto)|(?:eu )?(?:odeio|detesto|nao gosto de|nao suporto|nao aguento)(?: mais)? (?:voce|tu|esse (?:robo|app|timi)|o timi)', '(?:perdeu|perdendo) (?:o juizo|a nocao|a cabeca)', 'bateu (?:a |com a )cabeca', '(?:bebeu|cheirou|fumou|usou drogas?|ta drogad[oa]|ta bebad[oa])(?: o que)?', '(?:de|com) (?:brincadeira|sacanagem|palhacada|onda)', '(?:me )?(?:zoando|zuando|tirando onda|sacaneando)', 'nao tem (?:cerebro|juizo|nocao|vergonha|jeito)', 'tem merda na cabeca', 'cabeca (?:de vento|oca|dura)', '(?:sua|tua) mae', '(?:deix[ae]|para?|pare|larga) de ser', '(?:voce|tu|timi) (?:e|eh) (?:a |o )?pior(?: (?:coisa|robo|app|aplicativo|sistema|assistente))?(?: (?:que|do) .*)?',
].join('|')
/** O que pode acompanhar a ofensa sem virar assunto. */
const ENCHE = new Set('voce voces vc vcs tu ti te timi robo robozinho maquina app aplicativo sistema assistente ia negocio troco coisa isso isto aquilo esse essa este esta seu sua teu tua meu minha se e eh ta esta estao tava estava ser sao foi era ficou ficando virou continua parece so mesmo muito muita mto demais tao bem mais que um uma o a os as de do da no na pra para por pro com nao sim hein heim ne cara rapaz homem mano velho bicho menino gente ja ai la aqui hoje agora sempre todo toda tudo mas porque pq como quem eu acho acha pensa viu ou nada meio completamente totalmente nossa oxe oxente eita vixe aff hum meu deus senhor pai ceu oi ola serio verdade realmente tambem ein pelo amor cabra bando filho puro pura grande belo comigo gente mundo'.split(' '))
const ALVO = /\b(?:voce|voces|vc|vcs|tu|ti|te|timi|robo|robozinho|maquina|app|aplicativo|sistema|assistente|seu|sua|teu|tua|que|esse troco|esse negocio)\b/
/** "burrooo", "Vc", "b.u.r.r.o", "p0rra", "m*rda": do jeito que se escreve no celular. */
const chao = (t: string) => base(t).replace(/\bp0rr/g, 'porr').replace(/\bm[*#@]rda/g, 'merda').replace(/\bp[*#@]rra/g, 'porra').replace(/\bc[*#@]ralho/g, 'caralho').replace(/([a-z])\1{2,}/g, '$1').replace(/([aeiou])\1+\b/g, '$1').replace(/\bbur+o\b/g, 'burro').replace(/\bpor+a\b(?= |$)/g, 'porra').replace(/[^a-z0-9 -]+/g, ' ').replace(/\s+/g, ' ').trim()
const TUDO = new RegExp(`\\b(?:${FRASE}|${FORTE})\\b`, 'g'), LEVE = new RegExp(`\\b(?:${FRACA})\\b`, 'g')

/** A fala (ou o pedaço dela) inteira é xingamento ou provocação? */
export function ehOfensa(t: string): boolean {
  const b = chao(t); if (!b) return false
  let achou = false; const tira = (x: string, re: RegExp) => x.replace(re, () => { achou = true; return ' ' })
  let s = tira(b, TUDO); if (ALVO.test(b)) s = tira(s, LEVE)
  return achou && s.split(/[^a-z0-9]+/).every((w) => !w || ENCHE.has(w))
}
/** Tem xingamento no meio: o Timi nunca devolve a frase entre aspas. */
export const temOfensa = (t: string) => chao(t).search(TUDO) >= 0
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
const SOM = /^(?:h+u+m+|(?:u+h*|a+h*)r?[uh]+a?m+|h+m+|u+h+m*|u+m+|hã+|a+h+|a+h*n+|a+f+|a+ff+s*|e+h+|o+h+|u+h+|i+h+|u+f+a*|a+i+|u+i+|o+p+a+|e+p+a+|e+i+t+a+|v+i+x+e+|o+x+e+(?:nte)?|p+u+t+z*|p+o+x+a+|n+o+s+s+a+|u+a+u+|c+r+e+d+o+|t+s+c+|p+s+i+u+|b+a+h+|sei|sei la|caramba|minha nossa|meu deus|ave maria|k{1,}|(?:k+a*)+|(?:r+s+)+|(?:h+[aeiu]+)+h*|(?:a+h+)+a*|(?:b+l+[aeiou]+h*)+|(?:l+[ae]+){2,}|(?:n+[aeh]+){3,}|(?:t+[ei]+){3,}|t+e+s+t+e+|l+o+l+|xis|xpto)$/
/** Letras batidas no teclado: sem vogal, ou seguindo a fileira das teclas. Sigla de verdade (CNPJ, SMTT) vem em maiúsculas. */
const FILEIRAS = ['qwertyuiop', 'asdfghjklc', 'zxcvbnm', 'poiuytrewq', 'lkjhgfdsa', 'mnbvcxz', 'abcdefghij']
const teclado = (w: string) => w.length >= 3 && (FILEIRAS.some((f) => [...w].slice(0, -2).every((_, k) => f.includes(w.slice(k, k + 3)))) || /^([a-z]{1,4})\1{2,}$/.test(w) || (w.length >= 5 && !/[aeiouy]/.test(w)) || /[bcdfghjklmnpqrstvwxz]{6,}/.test(w) || /^(?:[asdfghjkl]{6,})$/.test(w) && !/[aeo][a-z]?$/.test(w))
/** "hum", "kkkk", "asdfg", "...", um emoji: não quer dizer nada, e o Timi não monta nada com isso. */
export function semSentido(dito: string, respondendo = false): boolean {
  const cru = dito.trim(); if (!cru) return false
  const l = base(cru).split(/[^a-z0-9]+/).filter(Boolean)
  // só pontos ou emoji. Número solto pode ser a resposta de uma pergunta
  if (!l.length) return !/[👍👌✅🙏]/u.test(cru)
  if (l.every((w) => /^\d+$/.test(w))) return !respondendo && !/[/:h]/.test(cru)
  const originais = cru.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  return l.every((w, k) => SOM.test(w) || (originais[k] !== originais[k]?.toUpperCase() && teclado(w)) || (l.length > 1 && /^(?:e|o|a|la|ne|ta|entao|sei|que|so|[b-z])$/.test(w) && l.some((x) => SOM.test(x) || teclado(x))) || /^(?:sei la|minha nossa|meu deus|ave maria)$/.test(l.join(' ')))
}

/* ------------------------------------------------------------------ O que ele responde */
/** Nunca a mesma frase duas vezes seguidas; nenhuma repete o que a pessoa disse. */
export const CALMAS = ['Desculpe se entendi errado. O que você quer que eu faça?', 'Tudo bem, estou aqui para ajudar. O que você precisa agora?', 'Percebi que algo não saiu como você queria. O que aconteceu?', 'Sem problema. O que posso resolver para você?']
export const SOLTAS = ['Estou aqui. O que você precisa?', 'Pode falar. O que você quer ver ou fazer?', 'Quando quiser, é só dizer. Quer saber o que tem para hoje?']
export const calmo = (l: string[], ultima = ''): string => l[(l.findIndex((x) => ultima.startsWith(x.split('. ')[0])) + 1) % l.length]
