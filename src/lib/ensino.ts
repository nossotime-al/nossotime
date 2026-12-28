import { get, ref, update } from 'firebase/database'
import { useSyncExternalStore } from 'react'
import { AJUDA } from './ajuda'
import { caminho, db } from './firebase'
import { ehNucleo, fechado, type Item, type Tipo } from './modelo'

/*
 * O Timi ensina durante um tempo (dono 26/12 22h48: "no primeiro uso, pode ser que ele não aprenda"; 22h53: "1 e 2 juntos"). No celular e, desde 27/12 9h57, na tela grande:
 *  1) uma lição curta por dia (no Painel do celular; na tela grande quem oferece é a nuvenzinha dele), do que a pessoa ainda não usou, por 20 dias;
 *  2) na primeira vez em cada botão, o Timi diz o que ele faz antes de continuar.
 * Fica na conta (contatos/{uid}/ensino, que a própria pessoa grava) e no aparelho.
 */
export type Licao = { id: string; nome: string; texto: string; rota: string; /** botão pelo nome, ou lugar na tela */ alvo: RegExp | string; so?: 'chefe' | 'equipe'; /** o que só existe naquele aparelho */ em?: 'celular' | 'grande'; /** já usou este botão: não precisa da lição */ botao?: string }
const CENTRO = '.orb-painel .orb-giro, .orb-painel .orb-circulo'
/** O botão dele: na barra de baixo do celular ou no lugar do Criar da tela grande. */
const O_TIMI = '.dock .central, [data-timi=botao]'
export const LICOES: Licao[] = [
  { id: 'abrir', nome: 'Abrir o que pede você', texto: 'O círculo mostra o mais urgente. Toque em Abrir para ver tudo dele.', rota: '#painel', alvo: /^Abrir$/, em: 'celular' },
  { id: 'timi', nome: 'Pedir ao Timi', texto: 'Toque no Timi e fale o que precisa. Ele monta, você confere e envia.', rota: '#painel', alvo: O_TIMI }, // dono 27/12 21h33: todo perfil
  { id: 'timi-duvida', nome: 'Tirar uma dúvida', texto: 'Toque no Timi e pergunte o que quiser sobre o app.', rota: '#painel', alvo: O_TIMI, so: 'equipe' },
  { id: 'girar', nome: 'Girar o círculo', texto: 'Deslize o dedo no círculo para ver o próximo assunto.', rota: '#painel', alvo: CENTRO, em: 'celular' },
  { id: 'cobrar', nome: 'Cobrar um atraso', texto: AJUDA.cobrar, rota: 'item', alvo: /^Cobrar/, so: 'chefe', botao: 'cobrar' },
  { id: 'ciencia', nome: 'Dar ciência', texto: AJUDA.ciencia, rota: '#painel', alvo: /^Dar ciência$/, so: 'equipe', botao: 'ciencia' },
  { id: 'prazo', nome: 'Mudar um prazo', texto: AJUDA.prazo, rota: 'item', alvo: /^Dar prazo/, so: 'chefe', botao: 'prazo' },
  { id: 'concluir', nome: 'Concluir um trabalho', texto: AJUDA.concluir, rota: 'item', alvo: /^(Fechar como resolvido|Concluir o monitoramento)$/, so: 'equipe', botao: 'concluir' },
  { id: 'comentar', nome: 'Comentar', texto: AJUDA.comentar, rota: 'item', alvo: '.it-responder' },
  { id: 'lista', nome: 'Achar um comando antigo', texto: 'Em Demandas, toque em Mais. Lá ficam a busca e a lista. Ou pergunte ao Timi.', rota: '#caixa/abertos', alvo: '.dem .fo-mais', em: 'celular' },
  { id: 'layout', nome: 'Trocar o jeito da tela', texto: 'São 10 layouts. As informações e os botões continuam os mesmos.', rota: '#painel', alvo: '[data-visita=layout]', em: 'grande' },
  { id: 'paginas', nome: 'Passar as páginas', texto: AJUDA.painel, rota: '#painel', alvo: '[data-visita=paginas], .ini-seq', em: 'grande', so: 'chefe' },
  { id: 'quem', nome: 'Saber o que está com alguém', texto: 'Pergunte ao Timi: o que está com o Marcos? Ele mostra a lista.', rota: '#painel', alvo: O_TIMI },
  { id: 'reuniao', nome: 'Marcar uma reunião', texto: AJUDA.reunioes, rota: '#reunioes', alvo: /Nova reunião$/, botao: 'reuniao' },
  { id: 'historico', nome: 'Ver o que já aconteceu', texto: 'O Histórico mostra cada passo, com o nome e a hora.', rota: 'item', alvo: /^Histórico/ },
  { id: 'chat', nome: 'Conversar com a equipe', texto: AJUDA.chat, rota: '#chat', alvo: '[data-visita=chat]', em: 'grande' },
  // dono 28/12 02h17: no celular o Chat fica no Menu
  { id: 'chat', nome: 'Conversar com a equipe', texto: 'O Chat fica no Menu. ' + AJUDA.chat, rota: '#painel', alvo: '[data-visita=menu]', em: 'celular' },
  { id: 'opcoes', nome: 'Mais opções do comando', texto: 'Passar para outra pessoa, pedir apoio e gerar o relatório ficam em Mais opções.', rota: 'item', alvo: '.detalhe .fo-mais, .detalhe .ce-botoes [aria-haspopup=dialog]' },
  { id: 'sino', nome: 'Ver os avisos', texto: AJUDA.sino, rota: '#painel', alvo: '[data-visita=sino]' },
  { id: 'perfil', nome: 'Pôr a sua foto', texto: AJUDA['cfg-nome'], rota: '#ajustes', alvo: /^Meu perfil/ },
  { id: 'avisar', nome: 'Receber avisos neste aparelho', texto: AJUDA['cfg-alertas'], rota: '#ajustes', alvo: /^Notificações/ },
  { id: 'cores', nome: 'Trocar as cores', texto: AJUDA['cfg-cores'], rota: '#ajustes', alvo: /^Cores do app/ },
  { id: 'ferias', nome: 'Avisar as suas férias', texto: AJUDA['cfg-ferias'], rota: '#ajustes', alvo: /^Férias/ },
  { id: 'duas', nome: 'Proteger a sua conta', texto: AJUDA['cfg-duas'], rota: '#ajustes', alvo: /^Entrar em/ },
  { id: 'ajuda', nome: 'Usar o ponto de interrogação', texto: 'Ficou em dúvida em um botão? Toque no "?" ao lado dele.', rota: '#painel', alvo: '.orb-oi .aj-b, .app .aj-b, .ini .aj-b' },
]
export const licoesDe = (t?: Tipo, grande = false) => LICOES.filter((l) => (!l.em || (l.em === 'grande') === grande) && (!l.so || (l.so === 'chefe') === ehNucleo(t))).slice(0, 20)

/** Os botões que o Timi explica na primeira vez, pelo nome que aparece neles. O texto é o do "?". */
export const BOTOES: [string, RegExp, string, string][] = [
  ['cobrar', /^Cobrar/, 'Cobrar', AJUDA.cobrar], ['prazo', /^Dar prazo/, 'Dar prazo', AJUDA.prazo], ['ciencia', /^Dar ciência$/, 'Dar ciência', AJUDA.ciencia],
  ['concluir', /^(Fechar como resolvido|Concluir o monitoramento)$/, 'Concluir', AJUDA.concluir], ['parte', /^Concluí minha parte$/, 'Concluí minha parte', AJUDA['minha-parte']],
  ['gente', /^Passar ou pedir apoio$/, 'Passar ou pedir apoio', AJUDA.gente], ['monitorar', /^Quero monitorar$/, 'Quero monitorar', AJUDA.monitorar],
  ['encerrar', /^Encerrar sem resolver$/, 'Encerrar sem resolver', AJUDA.encerrar], ['reuniao', /^\+ Nova reunião$/, 'Nova reunião', AJUDA.reunioes], ['relatorio', /^Gerar relatório$/, 'Gerar relatório', AJUDA.relatorio],
]
export const botaoNovo = (nome: string) => BOTOES.find(([k, re]) => re.test(nome) && !estado.botoes[k])

type Estado = { ligado: boolean; licoes: Record<string, number>; botoes: Record<string, number> }
const VAZIO: Estado = { ligado: false, licoes: {}, botoes: {} }
let estado = VAZIO, uid = ''
const ouvintes = new Set<() => void>()
const chave = () => 'nt_ensino:' + uid
const por = (e: Estado) => { estado = e; try { localStorage.setItem(chave(), JSON.stringify({ licoes: e.licoes, botoes: e.botoes })) } catch { /* sem armazenamento */ } ouvintes.forEach((f) => f()) }
export const useEnsino = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }, () => estado)
const ler = (v: unknown): Pick<Estado, 'licoes' | 'botoes'> => { const x = (v ?? {}) as Partial<Estado>; return { licoes: x.licoes ?? {}, botoes: x.botoes ?? {} } }
/** Liga o ensino para esta pessoa. Sem resposta do banco, vale o que está no aparelho. */
export async function ligarEnsino(id: string) {
  uid = id
  let aqui = ler(null)
  try { aqui = ler(JSON.parse(localStorage.getItem(chave()) || '{}')) } catch { /* sem armazenamento */ }
  const s = await get(ref(db, caminho('contatos', id, 'ensino'))).catch(() => null)
  if (uid !== id) return
  const conta = ler(s?.val())
  por({ ligado: true, licoes: { ...aqui.licoes, ...conta.licoes }, botoes: { ...aqui.botoes, ...conta.botoes } })
}
export const desligarEnsino = () => { uid = ''; estado = VAZIO; ouvintes.forEach((f) => f()) }
function marcar(onde: 'licoes' | 'botoes', k: string) {
  const em = Date.now()
  por({ ...estado, [onde]: { ...estado[onde], [k]: em } })
  void update(ref(db, caminho('contatos', uid, 'ensino')), { [`${onde}/${k}`]: em }).catch(() => undefined)
}
export const aprendeuLicao = (id: string) => marcar('licoes', id)
export const viuBotao = (k: string) => marcar('botoes', k)

const dia = (n: number) => new Date(n).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })
/** A lição de hoje: uma por dia. Feita a de hoje, a próxima só vem amanhã. Botão que a pessoa já usou não vira lição. */
export function licaoDeHoje(tipo: Tipo | undefined, e: Estado, agora = Date.now(), grande = false): { licao: Licao; n: number; de: number } | null {
  if (!e.ligado || Object.values(e.licoes).some((t) => dia(t) === dia(agora))) return null
  const l = licoesDe(tipo, grande), k = l.findIndex((x) => !e.licoes[x.id] && !(x.botao && e.botoes[x.botao]))
  return k < 0 ? null : { licao: l[k], n: k + 1, de: l.length }
}
/** Onde a lição acontece. As do comando abrem um de verdade, o mais atrasado que a pessoa tem. */
export function rotaDaLicao(l: Licao, itens: Item[]): string {
  if (l.rota !== 'item') return l.rota
  const i = itens.filter((x) => !fechado(x)).sort((a, b) => a.prazo - b.prazo)[0]
  return i ? '#item/' + i.id : '#caixa/abertos'
}
export function acharDaLicao(l: Licao): HTMLElement | null {
  const todos = typeof l.alvo === 'string' ? document.querySelectorAll<HTMLElement>(l.alvo) : [...document.querySelectorAll<HTMLElement>('.app button, .app a')].filter((b) => (l.alvo as RegExp).test(nomeDoBotao(b)))
  // no comando aberto do celular o botão pode estar guardado: o Timi mostra primeiro onde fica
  return [...todos].find((b) => b.getBoundingClientRect().width > 4) ?? (l.rota === 'item' ? document.querySelector<HTMLElement>('.detalhe .fo-mais[aria-expanded=false]') : null)
}
export const nomeDoBotao = (b: HTMLElement) => (b.innerText || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()
