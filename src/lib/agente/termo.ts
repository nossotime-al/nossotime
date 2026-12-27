import TERMO from '../../termo/termo.json' with { type: 'json' }
import { preencher, type Termo } from '../../termo/termo-app'
import { base } from './ler'

/*
 * "Quais as regras?" (dono 27/12 17h52, print do Timi sem resposta): o Timi responde sobre as regras, o termo de uso, a privacidade
 * e as permissões a partir do próprio termo (src/termo/termo.json). Mudou o termo, muda a resposta: não há texto repetido aqui.
 * As perguntas e respostas ficam em termo.json > perguntas; scripts/trava-termo.mjs testa cada uma.
 */
const T = TERMO as Termo
const PERGUNTAS = T.perguntas.map((p) => ({ ...p, re: new RegExp(p.se) }))
const limpa = (t: string) => base(t).replace(/[?!.,;:"]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:e|timi|oi|ola|ei|entao|por favor|bom dia|boa tarde|boa noite|me (?:diz|diga|fala|fale|conta|conte|explica|explique|mostra|mostre))[ ,]+)+/, '')

/** O texto da resposta. "regras" e "permissoes" vêm montadas do termo. */
function texto(r: string) {
  if (r === 'regras') return `As regras de uso (versão ${T.versao}):\n\n${T.regras.map((x, i) => `${i + 1}. ${preencher(x)}`).join('\n')}\n\nO termo inteiro e a privacidade estão no menu, em Termo de uso e privacidade.`
  if (r === 'permissoes') return `O app só pede acesso ao aparelho quando você toca no botão que precisa dele, e explica antes:\n\n${Object.values(T.permissoes).filter((p) => p.apps.includes('nossotime')).map((p) => `${p.nome}: ${p.para}`).join('\n')}\n\nSe você negar, só aquela função deixa de funcionar.`
  return preencher(r)
}
/** null = a fala não é sobre as regras, o termo ou os dados. Só vale para pergunta curta, para não roubar pedido de trabalho. */
export function sobreOTermo(dito: string): { resposta: string; abrir: string } | null {
  const b = limpa(dito)
  if (!b || b.split(' ').length > 14) return null
  const p = PERGUNTAS.find((x) => x.re.test(b))
  return p ? { resposta: texto(p.resposta), abrir: p.abrir ?? 'termo' } : null
}
