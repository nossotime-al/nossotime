import { get, ref, set } from 'firebase/database'
import { AJUDA } from './ajuda'
import { caminho, db } from './firebase'
import { ehNucleo, type Tipo } from './modelo'

/*
 * Primeiro uso (dono 26/12 22h21 e 22h28): "a pessoa não entende o aplicativo, os botões, então não adianta só ter o Timi com um botão único
 * sem a pessoa entender cada função". O Timi explica primeiro o que é cada coisa e depois acende cada botão de verdade.
 * Os textos dos botões são os mesmos do "?" (src/lib/ajuda.ts): mudou lá, muda aqui.
 */
export type Conceito = { nome: string; frase: string; exemplo: string; detalhes: string[] }
/** Só na conversa com o Timi, para chefes e gabinetes (dono 27/12 2h10). */
export const GESTAO: Conceito = { nome: 'Dados, metas e pente-fino', frase: 'O número de hoje, na conversa.', exemplo: '"Como está a dengue?", "Quais metas atrasam?", "Como está o pente-fino?"', detalhes: ['Eu leio na hora e digo de onde veio e a data.', 'O pente-fino só abre com a senha de 6 dígitos e a resposta some em 12 minutos.'] }
const COMANDO: Conceito = { nome: 'Comando', frase: 'Uma entrega com prazo e responsável.', exemplo: 'Levantar o estoque de vacinas até sexta, às 18h.', detalhes: ['Você diz o que quer e até quando.', 'A pessoa recebe na hora e avisa que viu.', 'O app acompanha até resolver.'] }
const MONITORAMENTO: Conceito = { nome: 'Monitoramento', frase: 'Um trabalho dividido em etapas.', exemplo: 'Reforma da escola: telhado, pintura e entrega.', detalhes: ['Cada etapa tem quem cuida dela.', 'Quem recebe conclui com uma foto ou uma frase.', 'Você vê o que andou e o que parou.'] }
const REUNIAO: Conceito = { nome: 'Reunião', frase: 'Pauta, participantes e o que ficou combinado.', exemplo: 'Volta às aulas, segunda, às 9h, na sala 2.', detalhes: ['Cada um recebe o convite e responde.', 'O que foi decidido fica na ata.', 'Uma decisão pode virar comando.'] }
const LEMBRETE: Conceito = { nome: 'Lembrete', frase: 'Uma anotação de trabalho só sua.', exemplo: 'Ligar para a Secretaria de Obras na terça.', detalhes: ['Ninguém é marcado.', 'Só você vê.', 'Serve para não esquecer.'] }
export const conceitosDe = (t?: Tipo): Conceito[] => ehNucleo(t)
  ? [COMANDO, MONITORAMENTO, { nome: 'Obra', frase: 'Um monitoramento com local e fotos.', exemplo: 'Creche do Benedito Bentes: fundação, paredes e cobertura.', detalhes: ['Mostra onde fica.', 'As fotos provam cada etapa.', 'O prazo aparece em cada uma.'] }, REUNIAO, LEMBRETE]
  : [{ ...COMANDO, frase: 'O pedido do chefe, com prazo.', detalhes: ['Chega para você na hora.', 'Toque em ciência para ele saber que você viu.', 'Quando terminar, conclua no próprio comando.'] },
    { nome: 'Tarefa', frase: 'O trabalho do dia a dia, com prazo.', exemplo: 'Organizar o arquivo até quinta.', detalhes: ['Tem um responsável.', 'Dá para comentar e anexar foto.', 'Fica guardada no histórico.'] }, MONITORAMENTO, REUNIAO, LEMBRETE]

/** Cada parada da visita: onde está o botão (data-visita) e o texto do "?" dele. Botão que não existe naquela tela é pulado. */
export type Parada = { alvo: string; nome: string; texto: string }
export const PARADAS: Parada[] = [
  { alvo: 'painel', nome: 'Painel', texto: 'A sua tela principal. Aqui aparece primeiro o que precisa de você.' },
  { alvo: 'paginas', nome: 'Páginas', texto: AJUDA.painel },
  { alvo: 'demandas', nome: 'Demandas', texto: AJUDA.demandas },
  { alvo: 'secretarias', nome: 'Secretarias', texto: AJUDA.secretarias },
  { alvo: 'criar', nome: 'Timi', texto: AJUDA.timi },
  { alvo: 'reunioes', nome: 'Reuniões', texto: AJUDA.reunioes },
  { alvo: 'chat', nome: 'Chat', texto: AJUDA.chat },
  { alvo: 'anotacoes', nome: 'Minhas anotações', texto: AJUDA['an-minhas-anotacoes'] },
  { alvo: 'layout', nome: 'Layout', texto: 'Muda o jeito da tela. As informações e os botões continuam os mesmos.' },
  { alvo: 'sino', nome: 'Avisos', texto: AJUDA.sino },
  { alvo: 'atualizar', nome: 'Atualizar', texto: 'Traz a versão mais nova do app.' },
  { alvo: 'menu', nome: 'Menu', texto: 'O resto do app fica aqui: Configurações, Suporte e as outras telas. No celular, as suas anotações e os seus lembretes também. Para rever esta visita, toque em Conhecer o app.' },
  { alvo: 'ajuda', nome: 'O ponto de interrogação', texto: 'Ficou em dúvida em um botão? Toque no "?" ao lado dele e leia o que ele faz.' },
]
/** As paradas desta tela. Nos layouts em tela cheia não há barra: quem abre Demandas e Chat é o Timi, e a parada dele diz isso; Reuniões está no menu. */
export function paradasDaqui(): Parada[] {
  const l = PARADAS.filter((p) => acharAlvo(p.alvo)), semBarra = !l.some((p) => p.alvo === 'demandas')
  return l.map((p) => (p.alvo === 'criar' && semBarra ? { ...p, texto: `${p.texto} Ele também abre as Demandas e o Chat: é só pedir.` } : p))
}
/** O elemento da parada que está à vista agora (o mesmo botão pode existir na barra de baixo e na do lado). */
export function acharAlvo(alvo: string): HTMLElement | null {
  const sel = alvo === 'paginas' ? '[data-visita="paginas"], .ini-seq' : alvo === 'ajuda' ? '.app .aj-b, .ini .aj-b' : `[data-visita="${alvo}"]`
  for (const el of document.querySelectorAll<HTMLElement>(sel)) {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    if (r.width > 4 && r.height > 4 && x > 0 && y > 0 && x < innerWidth && y < innerHeight && getComputedStyle(el).visibility !== 'hidden') return el
  }
  return null
}

const chave = (uid: string) => 'nt_conheceu:' + uid
const guardar = (uid: string) => { try { localStorage.setItem(chave(uid), '1') } catch { /* sem armazenamento */ } }
/** Fica na conta (contatos/{uid}, que a própria pessoa grava) e no aparelho: quem já viu não vê de novo em outro aparelho. */
export async function jaConheceu(uid: string): Promise<boolean> {
  try { if (localStorage.getItem(chave(uid))) return true } catch { /* sem armazenamento */ }
  const s = await get(ref(db, caminho('contatos', uid, 'conheceu_app'))).catch(() => null)
  if (!s) return true // sem resposta do banco: não atrapalha quem já usa
  if (s.exists()) guardar(uid)
  return s.exists()
}
export function marcarConheceu(uid: string) {
  guardar(uid)
  void set(ref(db, caminho('contatos', uid, 'conheceu_app')), Date.now()).catch(() => undefined)
}
const EVENTO = 'nt-conhecer'
export const reverPrimeiroUso = () => dispatchEvent(new Event(EVENTO))
export const aoPedirPrimeiroUso = (f: () => void) => { addEventListener(EVENTO, f); return () => removeEventListener(EVENTO, f) }
