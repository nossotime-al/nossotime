import type { Unsubscribe } from 'firebase/database'
import { escutarAbertos, type Aberto } from './abertos'
import { escutarAnotacoes, type Anotacao } from './anotacoes'
import { anotacoesLivres } from './anotacoesSenha'
import { escutarConversas, escutarFerias, escutarItensDoChefe, type Conversa } from './dados'
import type { Ferias } from './ferias'
import { escutarFixados, type Fixado } from './fixados'
import { ORG } from './firebase'
import { euTopo, type Item, type Membro, type Reuniao } from './modelo'
import { escutarNotificacoes, semPendenciaDoFechado, type Notificacao } from './notificacoes'
import type { VidaTimi } from './timi'

/** Só a primeira leitura de uma escuta. Se demorar ou não puder ler, segue sem ela: o Timi responde com o resto. */
function uma<T>(escuta: (f: (v: T) => void) => Unsubscribe, vazio: T): Promise<T> {
  return new Promise((ok) => {
    let parar: Unsubscribe | undefined, fim = false
    const pronto = (v: T) => { if (fim) return; fim = true; clearTimeout(t); ok(v); parar?.() }
    const t = setTimeout(() => pronto(vazio), 3000)
    try { parar = escuta(pronto); if (fim) parar() } catch { pronto(vazio) }
  })
}
export type BaseTimi = { eu: Membro; itens: Item[]; reunioes: Reuniao[]; membros: Membro[]; online: Set<string>; secretarias: { org: string; nome: string }[] }
/** Junta o que é da pessoa na hora da pergunta: o que o app já tem aberto e o que mora em outras telas. */
export async function vidaAgora(b: BaseTimi): Promise<VidaTimi> {
  const uid = b.eu.id, fora = euTopo(b.eu) ? b.secretarias.filter((s) => s.org !== ORG) : []
  // Minhas anotações: na tela grande só com a senha dada há menos de 2 minutos (dono 27/12 22h51); trancadas, nem se leem
  const livres = anotacoesLivres()
  const [abertos, anotacoes, conversas, avisos, fixados, ferias, itensFora, conversasFora] = await Promise.all([
    uma<Aberto[]>((f) => escutarAbertos(uid, f), []), livres ? uma<Anotacao[]>((f) => escutarAnotacoes(uid, f), []) : Promise.resolve([] as Anotacao[]), uma<Conversa[]>((f) => escutarConversas(uid, f), []), uma<Notificacao[]>((f) => escutarNotificacoes(uid, f), []),
    uma<Fixado[]>((f) => escutarFixados(f), []), uma<Record<string, Ferias>>((f) => escutarFerias(f), {}),
    Promise.all(fora.map((s) => uma<Item[]>((f) => escutarItensDoChefe(uid, [s], f), []))), Promise.all(fora.map((s) => uma<Conversa[]>((f) => escutarConversas(uid, f, s.org), []))),
  ])
  const itens = [...b.itens, ...itensFora.flat()]
  // dono 27/12: demanda resolvida não aparece mais como pendente nem como cobrança para o Timi
  return { eu: b.eu, reunioes: b.reunioes, membros: b.membros, online: b.online, itens, abertos, anotacoes, anotacoesTrancadas: !livres, avisos: semPendenciaDoFechado(avisos, itens), fixados, ferias, conversas: [...conversas, ...conversasFora.flat()] }
}
