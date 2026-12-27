import { buscarNoTermo } from '../../termo/termo-app'
import { base } from './ler'

/*
 * "Quais as regras?" (dono 27/12 17h52) e "coloque o Timi pra decorar eles e memorizar" (19h04): o Timi responde sobre as regras, o
 * termo de uso, a privacidade e as permissões pelo próprio termo em vigor (src/termo/termo.json). Não há texto repetido aqui:
 * mudou o termo, muda a resposta. A busca fica em src/termo/termo-app.ts (buscarNoTermo); scripts/trava-termo.mjs testa as perguntas.
 */
const limpa = (t: string) => base(t).replace(/[?!.,;:"]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:e|timi|oi|ola|ei|entao|por favor|bom dia|boa tarde|boa noite|me (?:diz|diga|fala|fale|conta|conte|explica|explique|mostra|mostre))[ ,]+)+/, '')
/** null = a fala não é sobre as regras, o termo ou os dados. Só vale para pergunta curta, para não roubar pedido de trabalho. */
// só pergunta ("quem vê o meu chat?") ou o nome solto ("regras"); "quero que o João confira os rastreadores" é pedido de trabalho
const PERGUNTA = /^(?:quem|qual|quais|como|onde|por ?que|pra que|para que|o que|que|quanto|quando|voces?|vcs?|o (?:app|sistema|nosso time|termo|chefe|adm|administrador|dono|suporte|google)|as regras|a (?:lgpd|meta|reuniao|minha|lixeira)|os meus|e a|e o|posso|pode|podem|tem|existe|isso|meus?|minhas?|vao|vai|fica|ficam|sera|e verdade|quero (?:saber|entender|ler|ver o termo|excluir|apagar|deletar)|nao quero (?:receber|que)|como (?:apago|excluo))\b/
const SOLTO = /^(?:regras?|regras? de uso|termos?(?: de uso)?|privacidade|politica de privacidade|lgpd|permiss(?:ao|oes)|meus dados)$/
export function sobreOTermo(dito: string): { resposta: string; abrir: string } | null {
  const b = limpa(dito)
  if (!b || b.split(' ').length > 16) return null
  if (!/\?\s*$/.test(dito.trim()) && !PERGUNTA.test(b) && !SOLTO.test(b)) return null
  const r = buscarNoTermo(b, 'nossotime')
  return r ? { resposta: r.resposta, abrir: r.abrir } : null
}
