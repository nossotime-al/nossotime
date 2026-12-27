import { AJUDA } from './ajuda'
import { assinatura, atrasado, falta, fechado, nomesResponsaveis, quando, rotuloItem, type Item, type Membro } from './modelo'

/*
 * Timi, o assessor da pessoa no celular (dono 26/12). Ele explica os botões com os textos do "?", mostra o que está no nome de alguém
 * e monta comando, reunião e lembrete; nada sai sem a pessoa tocar em Enviar. Recebe só os cartões que o app já mostra a esta pessoa.
 */
export type PedidoTimi = { ajuda: string; cargo: string; itens: { id: string; titulo: string; com: string; de: string; prazo: string; situacao: string; tipo: string }[] }
const MAX = 160
export function contextoTimi(eu: Membro, itens: Item[]): PedidoTimi {
  const agora = Date.now(), abertos = itens.filter((i) => !fechado(i)).sort((a, b) => a.prazo - b.prazo), fechados = itens.filter(fechado).sort((a, b) => b.prazo - a.prazo).slice(0, 40)
  return {
    cargo: assinatura(eu),
    ajuda: Object.entries(AJUDA).map(([k, t]) => `${k}: ${t}`).join('\n'),
    itens: [...abertos.slice(0, MAX - fechados.length), ...fechados].map((i) => ({
      id: i.id, titulo: i.titulo, tipo: rotuloItem(i), com: nomesResponsaveis(i) || Object.values(i.participantes ?? {}).map((p) => p.nome).slice(0, 4).join(', '),
      de: i.criador === eu.id ? 'a própria pessoa' : i.criador_assinatura || i.criador_nome || '', prazo: quando(i.prazo),
      situacao: fechado(i) ? i.status : (atrasado(i, agora) ? '' : 'em dia, ') + falta(i.prazo, agora) + (i.nivel === 'urgente' ? ', urgente' : ''),
    })),
  }
}
/** As telas que o Timi pode abrir (mesmas chaves de functions/timi.js). "formulario" abre o de sempre, campo por campo. */
export const TELAS_TIMI: Record<string, [string, string]> = {
  painel: ['Abrir o Painel', '#painel'], demandas: ['Abrir Demandas', '#caixa/abertos'], atrasados: ['Ver os atrasados', '#caixa/atrasados'], reunioes: ['Abrir Reuniões', '#reunioes'],
  chat: ['Abrir o Chat', '#chat'], configuracoes: ['Abrir Configurações', '#ajustes'], formulario: ['Preencher o formulário', ''],
}
/** Do "?" de um botão, ou do treino, para a conversa com o Timi. */
const PERGUNTA = 'timi_pergunta', TREINO = 'timi_treino'
const levar = (k: string) => { try { const v = sessionStorage.getItem(k) ?? ''; sessionStorage.removeItem(k); return v } catch { return '' } }
const por = (k: string, v: string) => { try { sessionStorage.setItem(k, v) } catch { /* sem armazenamento: abre a conversa vazia */ } }
export const perguntarAoTimi = (texto: string) => { por(PERGUNTA, texto); location.hash = '#novo' }
export const treinarComTimi = () => { por(TREINO, '1'); location.hash = '#novo' }
export const chegouPergunta = () => levar(PERGUNTA)
export const chegouTreino = () => levar(TREINO) === '1'

export type Fala = { de: 'eu' | 'timi'; texto: string; itens?: string[]; abrir?: string; montou?: boolean }
/** A conversa continua a mesma se a pessoa abrir um cartão e voltar. Some ao fechar o app. */
let guardada: { uid: string; falas: Fala[]; antes: string } = { uid: '', falas: [], antes: '' }
export const lerConversa = (uid: string) => (guardada.uid === uid ? guardada : { uid, falas: [], antes: '' })
export const guardarConversa = (uid: string, falas: Fala[], antes: string) => { guardada = { uid, falas, antes } }
