/*
 * Experiência premium (29/11/2026): estilos do Painel (Noite, Cartão premium, Briefing),
 * tela de Atualizar animada (Marca viva, Novidades, Destaque do dia) e o "destaque" guardado para ela.
 * Cada pessoa escolhe em Configurações; a escolha fica neste aparelho.
 */

const ler = (k: string, padrao: string) => { try { return localStorage.getItem(k) || padrao } catch { return padrao } }
const gravar = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* */ } }

export type EstiloAtualizar = 'marca' | 'novidades' | 'destaque'
export const ATUALIZAR: { id: EstiloAtualizar; nome: string; dica: string }[] = [
  { id: 'marca', nome: 'Marca viva', dica: 'o ponto dourado pula e o anel enche' },
  { id: 'novidades', nome: 'Novidades', dica: 'cartões com o que mudou e uma dica' },
  { id: 'destaque', nome: 'Destaque do dia', dica: 'um número da sua equipe e confete' },
]
export const estiloAtualizar = () => ler('nt-atualizar', 'marca') as EstiloAtualizar
export const mudarEstiloAtualizar = (v: EstiloAtualizar) => gravar('nt-atualizar', v)

/** Novidades desta versão (aparecem na tela de Atualizar "Novidades" e na "Marca viva"). */
export const NOVIDADES: { icone: string; titulo: string; texto: string }[] = [
  { icone: '📺', titulo: 'Sala de Comando nova', texto: 'Cockpit com ranking, gargalos e fotos de antes e depois.' },
  { icone: '✨', titulo: 'Painel premium', texto: 'Escolha Noite, Cartão premium ou Briefing em Configurações.' },
  { icone: '📹', titulo: 'Meus blocos', texto: 'O ADM coloca câmeras, painéis e links no painel.' },
  { icone: '💡', titulo: 'Dica', texto: 'Toque em ✍️ Cobrar para lembrar quem está atrasado.' },
]

/** Destaque da equipe, guardado pelo Painel para a tela de Atualizar "Destaque do dia". */
export type Destaque = { numero: string; rotulo: string; texto: string; nome?: string }
export function guardarDestaque(d: Destaque) { gravar('nt-destaque', JSON.stringify(d)) }
export function destaqueGuardado(): Destaque | null { try { return JSON.parse(ler('nt-destaque', 'null')) as Destaque | null } catch { return null } }

/** Letras da marca (Outfit e Inter), carregadas uma vez. */
export function carregarFontes() {
  if (typeof document === 'undefined' || document.getElementById('nt-fontes')) return
  const l = document.createElement('link'); l.id = 'nt-fontes'; l.rel = 'stylesheet'
  l.href = 'https://fonts.googleapis.com/css2?family=Outfit:wght@200;300;400;500;600;700&family=Inter:wght@400;500;600;700&display=swap'
  document.head.appendChild(l)
}
