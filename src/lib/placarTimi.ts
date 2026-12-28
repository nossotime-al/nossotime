import { INST, ORG } from './firebase'
import { contarNoPlacar } from './dados'
import { ABA_ESPELHO } from './espelhoAba'

/*
 * O placar do Timi (dono 28/12 11h39: "quantas % de perguntas ele já consegue responder"). Aqui só se soma no aparelho; de tempos em tempos
 * a soma vai para o servidor (functions/timi-placar.js). Vai o número, nunca a pergunta. Sem internet, fica guardado e segue na próxima.
 */
type Somas = { sozinho: number; nao: number }
const ESPERA = 20000
const lugar = () => `timi-placar-${INST}-${ORG}`
export function lerSomas(): Somas {
  try { const s = JSON.parse(localStorage.getItem(lugar()) ?? '{}') as Partial<Somas>; return { sozinho: Number(s.sozinho) || 0, nao: Number(s.nao) || 0 } } catch { return { sozinho: 0, nao: 0 } }
}
const gravar = (s: Somas) => { try { localStorage.setItem(lugar(), JSON.stringify(s)) } catch { /* sem espaço: perde a conta, não a conversa */ } }
let relogio: ReturnType<typeof setTimeout> | undefined
export async function enviarPlacar() {
  relogio = undefined
  const s = lerSomas(); if (!s.sozinho && !s.nao) return
  // tira antes de mandar, para não contar duas vezes; se falhar, devolve
  const onde = lugar(); gravar({ sozinho: 0, nao: 0 })
  try { await contarNoPlacar(s) } catch { if (onde === lugar()) { const n = lerSomas(); gravar({ sozinho: n.sozinho + s.sozinho, nao: n.nao + s.nao }) } }
}
/** No "Entrar como" nada se conta: não é a pessoa que está usando. */
export function contaNoPlacar(como: keyof Somas) {
  if (ABA_ESPELHO) return
  const s = lerSomas(); s[como]++; gravar(s)
  relogio ??= setTimeout(() => void enviarPlacar(), ESPERA)
}
