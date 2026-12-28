import { base } from './ler'

/*
 * Senha dita ao Timi (fotos do dono, 27/12 23h22): "Guarde essa senha 12345" e "É uma senha!" ficavam sem resposta. O Timi não guarda senha
 * em lugar nenhum: nem na conversa, nem em anotação, comando ou lembrete. A tela cobre o que foi escrito antes de guardar a fala.
 * "A senha do wi-fi está com a Rita", "como troco a senha?" e "me lembra de trocar a senha" não dizem senha nenhuma e seguem o caminho normal.
 */
const S = '(?:senhas?|password|pin)'
/** O que vem entre "senha" e ela: "a senha nova do wi-fi da sala 2 é". */
const DONA = '(?: (?:nova|antiga|atual|certa|dele|dela|minha|sua|aqui|ai|agora|wi-?fi|wifi|(?:d[aeo]s?|pr[ao]|para|n[ao]) (?:meu |minha |a |o )?[a-z][\\w.-]*(?: \\d{1,2}(?! ?\\d))?)){0,4}'
/** Só os 6 dígitos que o app chama pelo nome, hora, dia e ano não são senha. */
const semNumeroComum = (b: string) => b.replace(/\b\d{1,2} (?:digitos|numeros|letras|caracteres|etapas|vezes|dias?|horas?|minutos?|semanas?|mes(?:es)?|pessoas?)\b/g, ' ').replace(/\b(?:as |ate )?\d{1,2}(?:h\d{0,2}|:\d\d)\b/g, ' ').replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, ' ').replace(/\b(?:em|de|ate|dia) (?:20[2-4]\d|\d{1,2})\b/g, ' ')
const arruma = (t: string) => semNumeroComum(base(t)).replace(/["'“”]/g, '').replace(/\s+/g, ' ').trim()
/** Um pedaço com número: "1235", "1 2 3 4", "maria@2020". */
const CODIGO = '(?:(?=[^\\s]{0,30}\\d)[^\\s?]{3,}|\\d(?:[ .-]\\d){2,})'
const DITA = new RegExp(`\\b${S}${DONA}(?: ?[:=,-]| (?:e|eh|sera|seria|ficou|fica|virou|mudou para|mudou pra|para|pra|por|como))? ?${CODIGO}`)
const ANTES = new RegExp(`(?:^| )${CODIGO},? (?:e|eh) (?:a |uma |o )?(?:minha |nossa |nova )?${S}\\b`)
/** Sem número: "minha senha é flamengo", "senha: flamengo". Adjetivo e lugar não são senha ("a senha é fraca", "a senha é com a Rita"). */
const COMUM = '(?:muito|bem|tao|mais|fraca|forte|boa|ruim|dificil|facil|antiga|nova|velha|curta|longa|errada|certa|invalida|incorreta|secreta|segura|obrigatoria|necessaria|importante|pessoal|unica|igual|diferente|a|o|as|os|da|de|do|com|para|pra|por|em|na|no|que|qual|essa|esta|esse|este|aquela|uma?|minha|sua|nao|sim|so|segredo|trocar|mudar|como|quem|onde)'
const PALAVRA = new RegExp(`(?:^| )(?:a |minha |nossa )+${S}${DONA} (?:e|eh) (?!${COMUM}\\b)[^\\s?]{3,}[ .!]*$|^${S}${DONA} ?[:=] ?(?!${COMUM}\\b)[^\\s?]{3,}[ .!]*$`)
/** "guarda essa senha", "pode anotar minha senha?", "salva a senha do banco". */
const GUARDAR = new RegExp(`^(?:(?:oi|ola|timi|por favor|pfv|entao|e|ei)[ ,]+){0,3}(?:(?:voce |vc |tu )?(?:pode|podia|poderia|consegue|da para|da pra|sabe|quero|queria|preciso|quero que|queria que)(?: (?:voce|vc|tu))? )?(?:me )?(?:guard|salv|memoriz|decor|grav|anot|registr|armazen)\\w*(?: (?:ai|aqui|isso|para mim|pra mim|que|por favor|nas minhas anotacoes|na memoria)){0,3}[ :,]+(?:(?:a|as|o|ess[ae]s?|est[ae]s?|minhas?|nossas?|uma|umas|sua|outra|nova) ){0,3}${S}\\b`)
const COM_QUEM = new RegExp(`\\b${S}\\b.* (?:esta|ta|ficou|fica|e|eh) (?:com|na|no|guardad[ao]|em)\\b|\\b${S}\\b.* (?:mudou|muda|vence|venceu|vai mudar|expira|expirou|precisa)\\b`)
/** Resposta curta ao Timi: "É uma senha!", "isso é a minha senha". */
const EH_SENHA = new RegExp(`^(?:nao,? )?(?:(?:isso|isto|ess[ae]|est[ae]|ai|aqui)(?: ai| aqui)? )?(?:e|eh|era) (?:(?:a|uma|minha|nossa|so) ){0,2}${S}(?: (?:do|da|de) [\\w -]{2,30})?[ .!]*$`)
const RECUSOU = /^Eu não guardo senhas/
const SO_CODIGO = new RegExp(`^(?:e |eh |guarda |anota )?${CODIGO}[ .!]*$`)

/** Há uma senha escrita aqui, ou um pedido para guardar uma? `ultima` é a última fala do Timi: depois da recusa, "12345" sozinho é a senha de novo. */
export function falaDeSenha(dito: string, ultima = ''): 'dita' | 'pedido' | null {
  const b = arruma(dito); if (!b) return null
  if (RECUSOU.test(ultima) && SO_CODIGO.test(b)) return 'dita'
  if (!new RegExp(`\\b${S}\\b`).test(b)) return null
  if (DITA.test(b) || ANTES.test(b) || PALAVRA.test(b)) return 'dita'
  if (GUARDAR.test(b) && !COM_QUEM.test(b)) return new RegExp(`${S}${DONA} [^\\s]`).test(b) || /\d{3}/.test(b) ? 'dita' : 'pedido'
  return EH_SENHA.test(b) ? 'pedido' : null
}
export const respostaDaSenha = (q: 'dita' | 'pedido') => q === 'dita' ? 'Eu não guardo senhas, para a sua segurança. Cobri o que você escreveu, e ela não ficou salva aqui.' : 'Eu não guardo senhas, para a sua segurança. Posso anotar com quem ela está, se ajudar.'
/** O que a conversa mostra e guarda no lugar da fala: a senha nunca aparece, nem um pedaço. */
export const cobreSenha = (dito: string, ultima = '') => falaDeSenha(dito, ultima) === 'dita' ? 'Senha ••••••' : dito
