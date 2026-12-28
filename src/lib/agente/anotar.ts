import { base } from './ler'

/*
 * Os jeitos de pedir as Minhas anotações (dono 27/12 23h24: "ensine a ele sobre a função anotações nova com várias palavras"): "toma nota",
 * "guarda essa ideia", "coloca no meu bloco de notas", "deixa anotado", "o que você guardou para mim?", "tem anotação sobre a quadra?".
 * Aqui só se entende o que foi dito; quem monta a anotação e responde é o regras.ts. "Anota uma tarefa" e "anota aí, Ana tem que..." não são daqui.
 */
const OI = '(?:(?:oi|ola|ei|opa|timi|(?:faz|faca|fazer) (?:o |um )?favor(?: de)?|bom dia|boa tarde|boa noite|por favor|pfv|por gentileza|entao|agora|tambem|olha|e)[ ,.!:]+){0,4}'
const QUER = '(?:(?:(?:eu|voce|vc|tu) )?(?:quero|queria|preciso|gostaria|pode|poderia|podia|consegue|da|tem|vou|vamos|precisava)(?: (?:que|de|para|pra|como|voce|vc|tu|me|por favor)){0,3} )?(?:me )?'
const JUNTO = '(?: (?:ai|aqui|isso|isto|logo|tambem|rapidinho|rapido|por gentileza|(?:para|pra) mim|por favor|com voce|(?:para|pra) (?:eu )?(?:nao (?:me )?esquecer|lembrar(?: depois)?|depois))){0,4}'
const COISA = '(?:informacao|ideia|recado|dado|nota|anotacao|coisa|coisinha|observacao|dica|detalhe|lembranca)', RAPIDA = '(?: (?:rapida|importante|nova|minha))?'
const ESSA = `(?: (?:(?:ess[ae]|est[ae]|uma?|outr[oa]|minha|mais uma) )(?:nova )?${COISA}| (?:ess[ae]|est[ae])(?=\\s*:))?`
const LUGAR = '(?:(?:n[ao]s?|em|[ao]s?) (?:minhas? |meus? )?(?:anotac(?:ao|oes)|(?:bloco|bloquinho|caderno)(?: de (?:notas|anotacoes))?|notas))'
const NOTA = '(?:anotac(?:ao|aozinha)|notinha|nota(?! fiscal| de empenho| d[ao] ))'
const FIM = '(?: (?:que|assim))?\\s*[:,-]*\\s*'
/** Verbo que já diz que é nota: "toma nota", "faz uma anotação", "deixa anotado". */
const DIRETO = `(?:tom(?:a|e|ar) nota|(?:faz|faca|fazer|cri(?:a|e|ar)|abr(?:e|ir)|inclui|insere|adiciona|registra) (?:uma |mais uma )?(?:nova )?${NOTA}|(?:deix(?:a|e|ar)|fica|ficou) (?:ai )?anotad[oa]|deix(?:a|e|ar) registrad[oa](?= que\\b))`
const GUARDA = '(?:guard|salv|memoriz|grav)(?:a|e|ar|asse)', ESCREVE = '(?:escrev(?:e|a|er)|registr(?:a|e|ar)|coloc(?:a|ar)|coloque|bot(?:a|e|ar)|poe|ponha|por|adicion(?:a|e|ar)|inclu(?:i|a|ir)|acrescent(?:a|e|ar)|jog(?:a|ar)|jogue|inser(?:e|ir)|insira|pass(?:a|e|ar))'
const ANOTA = 'anot(?:a|e|ar|asse)'
const COMECOS = [
  `${DIRETO}${JUNTO}(?: ${LUGAR})?${JUNTO}${FIM}`,
  `(?:${ANOTA}|${GUARDA}|${ESCREVE})${JUNTO}${ESSA}${JUNTO} ${LUGAR}(?! d[aeo]s? )${JUNTO}${FIM}`,
  `(?:${ANOTA}|${GUARDA})${JUNTO}${ESSA}${JUNTO}(?: que\\b\\s*[:,]?\\s*|\\s*:\\s*|[ .!?]*$)`,
  `(?:${ANOTA}|${GUARDA}) (?:para|pra) (?:eu )?nao (?:me )?esquecer${FIM}`,
  `escrev(?:e|a|er) (?:ai|aqui|(?:para|pra) mim)${JUNTO} que\\s+`,
  `(?:(?:uma |nova |outra |mais uma |minhas? ){0,2}(?:${NOTA}${RAPIDA}|notas|anotacoes|bloco de notas)|(?:para|pra) anotar)\\s*(?:[:-]\\s*| que )`,
  `(?:nao deix(?:a|e) (?:eu )?(?:perder|esquecer) (?:d?isso|d?isto)|lembr(?:a|e) d(?:isso|isto)|(?:tive|tenho) (?:uma|outra|mais uma) ideia|.{2,40}[ ,](?:${ANOTA}|(?:para|pra) anotar)(?: (?:ai|isso))?)\\s*:\\s*`,
  `(?:nova|outra|mais uma) ${NOTA}[ .!]*$`,
].map((r) => new RegExp(`^${OI}${QUER}${r}`))
/** "Coloca o telefone da gráfica nas minhas anotações": o lugar vem no fim. */
const NO_FIM = new RegExp(`^(${OI}${QUER}(?:${ANOTA}|${GUARDA}|${ESCREVE})${JUNTO} )(.+?) ${LUGAR.replace("|[ao]s?)", ')')}[ .!?]*$`)
/** "Guarda o telefone do eletricista 82 98888-0000", "salva o número do processo 77/2026": o texto é tudo o que vem depois do verbo. */
const DADO = new RegExp(`^(${OI}${QUER}${GUARDA}${JUNTO} )(?=(?:(?:o|a|os|as|ess[ae]|est[ae]) )?(?:numero|telefone|contato|endereco|placa|codigo|nome|protocolo|valor|medidas?|e-?mail|cnpj|processo|link|cep)\\b.*[\\d:@])`)
/** "Anota isso: pagar a conta amanhã" e "anota: ..." seguem a regra de sempre (com dia, vira lembrete); aqui só o que é dito com clareza. */
const DE_SEMPRE = new RegExp(`^${OI}anot(?:a|e|ar)(?: (?:ai|aqui|isso|isto|(?:para|pra) mim)){0,2}\\s*:`)
const OUTRO = /^(?:(?:um|uma|o|a|outr[oa]|nov[oa]) )*(?:comando|tarefa|demanda|lembrete|reuniao|pedido|ordem)\b/

/** O texto para guardar. '' = pediu para anotar e não disse o quê. null = não é pedido de anotação. */
export function textoParaAnotar(dito: string): string | null {
  const t = dito.trim(), b = base(t); if (DE_SEMPRE.test(b) || OUTRO.test(b)) return null
  const f = NO_FIM.exec(b); if (f && !/^(?:que|o que)\b/.test(f[2])) return t.slice(f[1].length, f[1].length + f[2].length).replace(/^(?:que|isso)\s+/i, '')
  const d = DADO.exec(b); if (d) return t.slice(d[0].length)
  for (const re of COMECOS) {
    const m = re.exec(b); if (!m) continue
    const resto = t.slice(m[0].length); if (!/ (?:que|assim)[ :,-]*$/.test(m[0]) && OUTRO.test(base(resto))) return null
    const x = /^(?:oi |timi |e )?\W*(?:voce |vc )?(?:pode|poderia|podia|consegue|da)\b/.test(b) ? resto.replace(/\?\s*$/, '') : resto
    return /[a-z0-9]/i.test(base(x)) ? x.trim() : ''
  }
  return null
}

const DELAS = /\banotac(?:ao|oes)\b|\b(?:minhas|as|de) notas\b|\bbloco de notas\b|\banotei\b|\b(?:tenho|tem|deixei|esta|ta) anotad[oa]\b|\b(?:pedi|mandei|falei|disse) (?:(?:para|pra) (?:voce |vc |tu )?)?(?:guardar|anotar|guarda|anota)\b|\b(?:guardou|anotou|guardad[oa]|tem anotado)(?: (?:ai|aqui))? (?:para|pra) mim\b|\bguardei (?:aqui|com voce|nas)\b/
/** Anotação de outra coisa: da reunião, do comando. */
const DE_OUTRO = /\b(?:anotac(?:ao|oes)|notas) (?:d[ao]s? )(?:reuniao|comando|tarefa|obra|ata|chat|equipe|time|carlos)\b|\bnotas? fisca/
const ENSINO = /^(?:e )?(?:como|o que (?:e|sao)|oque e|para que|pra que|por ?que|qual (?:a )?diferenca|onde|quem|posso|alguem|meu chefe|minha chefe|o chefe|a anotacao|as anotacoes|anotacao|e seguro)\b|\bdiferenca\b/
export type SobreAnotacoes = 'apagar' | 'mudar' | 'fixar' | 'lembrete' | 'comando' | 'mandar' | 'desistiu' | 'abrir' | 'ler'
/** O que a pessoa quer com as anotações que já tem. null = não é sobre elas, ou é para ensinar (a memória responde). */
export function sobreAnotacoes(dito: string): SobreAnotacoes | null {
  const b = base(dito).replace(new RegExp(`^${OI}${QUER}`), '').replace(/\s+/g, ' ').trim()
  if (/^(?:(?:esquece|deixa|para|nao)[ ,]+){0,2}nao (?:anota|anote|guarda|guarde)(?: (?:mais|nada|isso|nao|essa|esse))*[ .!]*$|^(?:deixa (?:pra|para) la|esquece|cancela) (?:a|essa|minha) anotacao[ .!]*$/.test(base(dito).trim())) return 'desistiu'
  if (/^nao (?:quero|precisa|vou)(?: mais)? (?:anotar|guardar)(?: (?:mais|nada|isso))*[ .!]*$/.test(base(dito).trim())) return 'desistiu'
  if (/^(?:eu )?anotei (?:errado|a coisa errada|o que nao (?:era|devia))/.test(b)) return 'mudar'
  if (!DELAS.test(b) || DE_OUTRO.test(b) || ENSINO.test(b)) return null
  if (/^(?:fix|desafix)\w*|^(?:tir|bot|coloc|deix)\w* .*\b(?:topo|em cima|fixad)/.test(b)) return 'fixar'
  if (/^(?:apag|exclu|delet|remov|limp|tir)\w*/.test(b)) return 'apagar'
  if (/^(?:transform|convert|vir|faz|cri|mont)\w* .*\blembrete\b/.test(b)) return 'lembrete'
  if (/^(?:transform|convert|vir|faz|cri|mont)\w* .*\b(?:comando|tarefa|demanda)\b/.test(b)) return 'comando'
  if (/^(?:mud|edit|corrig|corrij|alter|troc|arrum|atualiz|reescrev)\w*/.test(b)) return 'mudar'
  if (/^(?:mand|envi|compartilh|encaminh|repass)\w*/.test(b)) return 'mandar'
  if (/^(?:abr|entr)\w*/.test(b)) return 'abrir'
  return /\?\s*$|^(?:mostr|ver\b|veja|le\b|leia|ler\b|list|procur|ach|busc|pesquis|encontr|cade|tem\b|tenho|quais|qual|quant|o que|oque|que\b|diga|diz|fal|cont|lembr|resum|minhas|as minhas|tud|tod|rele|as (?:duas|tres|quatro|cinco)\b|(?:ja )?(?:eu )?anotei\b|ultimas?|a ultima|meu bloco|anotac(?:oes)?\b)/.test(b) ? 'ler' : null
}
/** O assunto procurado: "o que eu anotei sobre a quadra?" → ["quadra"]. */
const DO_PEDIDO = /\b(?:mostr\w*|ver|veja|le|leia|ler|list\w*|procur\w*|ach(?:a|e|ar|o|ou)|busc\w*|pesquis\w*|encontr\w*|cade|tem|tenho|quais|qual|quant[ao]s?|que|oque|diga|diz|fal(?:a|e|ar|ei)|cont(?:a|e|ar)|lembr\w*|resum\w*|foi|foram|sao|coisas?|ultim[ao]s?|nov[ao]s?|recentes?|primeir[ao]s?|fixad[ao]s?|topo|hoje|ontem|semana|mes|dia|anot\w*|notas?|bloco|guard\w*|pedi|mandei|disse|algo|alguma?s?|algum|duas|tres|quatro|cinco|rele|releia|antig[ao]s?|tud[oa]|tod[ao]s?|sobre|eu|voce|vc|me|mim|meus?|minhas?|aqui|ai|quero|queria|pode|esta|ta|estao|deixei|escrevi|fiz|fez|feitas?|ja|ainda|favor|por|timi|ess[ae]s?|nest[ae]|ness[ae]|dess[ae]|esta|com|para|pra|do|da|dos|das|de|no|na|nos|nas|em|os?|as?|um|uma|e|ou|assunto|quando)\b/g
export const assuntoAnotado = (b: string) => b.replace(DO_PEDIDO, ' ').split(/[^a-z0-9]+/).filter((w) => w.length > 2 || /^\d+$/.test(w))
