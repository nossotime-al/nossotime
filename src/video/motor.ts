/*
 * O motor da sala de vídeo: um estado só, que a tela lê. Quem fala com o Jitsi é jitsi.ts; aqui não há desenho.
 * Dono 27/12: a sala é do Nosso Time (cada layout com o seu modelo, no celular um só), então o Jitsi entra só com a voz e a imagem.
 */
import { useSyncExternalStore } from 'react'

export type Pessoa = { id: string; uid?: string; nome: string; eu?: boolean; video?: MediaStream | null; som?: MediaStream | null; mic: boolean; cam: boolean; /** está mostrando a tela */ tela?: MediaStream | null }
export type Recado = { k: number; nome: string; meu: boolean; texto: string; em: number }
export type Fase = 'fora' | 'entrando' | 'dentro' | 'voltando' | 'saiu'
export type Sala = { fase: Fase; erro: string; aviso: string; pessoas: Pessoa[]; /** quem fala agora */ falando: string; inicio: number; mic: boolean; cam: boolean; mostrando: boolean; recados: Recado[]; novos: number }
export type Pedido = { inst: string; org: string; id: string; mic: boolean; cam: boolean; nome: string; uid: string }
export type Ligacao = { mic: (sim: boolean) => Promise<void>; cam: (sim: boolean) => Promise<void>; tela: (sim: boolean) => Promise<void>; virar?: () => Promise<void>; recado: (t: string) => void; sair: () => Promise<void> }

const VAZIA: Sala = { fase: 'fora', erro: '', aviso: '', pessoas: [], falando: '', inicio: 0, mic: true, cam: true, mostrando: false, recados: [], novos: 0 }
let sala = VAZIA, ligacao: Ligacao | null = null, vez = 0
const ouvintes = new Set<() => void>()
export const mudar = (p: Partial<Sala> | ((s: Sala) => Partial<Sala>)) => { sala = { ...sala, ...(typeof p === 'function' ? p(sala) : p) }; ouvintes.forEach((f) => f()) }
export const lerSala = () => sala
export const useSala = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }, lerSala)
export const mudarPessoa = (id: string, p: Partial<Pessoa>) => mudar((s) => ({ pessoas: s.pessoas.map((x) => (x.id === id ? { ...x, ...p } : x)) }))
export const tirarPessoa = (id: string) => mudar((s) => ({ pessoas: s.pessoas.filter((x) => x.id !== id), falando: s.falando === id ? '' : s.falando }))
let k = 0
export const chegouRecado = (r: Omit<Recado, 'k'>) => mudar((s) => ({ recados: [...s.recados, { ...r, k: ++k }].slice(-200), novos: r.meu ? s.novos : s.novos + 1 }))
const frase = (e: unknown) => (e instanceof Error && e.message ? e.message : 'Não deu para entrar na sala agora. Tente de novo.')

/** Entrar na sala. "vivo" diz se esta entrada ainda vale: quem saiu antes de terminar não fica com a câmera ligada. */
export async function entrar(p: Pedido) {
  const minha = ++vez, vivo = () => minha === vez
  sala = { ...VAZIA, mic: p.mic, cam: p.cam, fase: 'entrando' }; mudar({})
  try {
    const { ligar } = import.meta.env.DEV && new URLSearchParams(location.search).has('emu') ? await import('./exemplo') : await import('./jitsi')
    const l = await ligar(p, vivo)
    if (!vivo()) return void l.sair()
    ligacao = l
  } catch (e) { if (vivo()) mudar({ fase: 'fora', erro: frase(e) }) }
}
export async function sair() {
  vez++; const l = ligacao; ligacao = null
  sala = { ...VAZIA, fase: 'saiu', mic: sala.mic, cam: sala.cam }; mudar({})
  await l?.sair().catch(() => undefined)
}
/** A tela da sala fechou: volta ao começo para a próxima. */
export const limpar = () => { if (sala.fase !== 'fora') void sair(); sala = VAZIA; mudar({}) }
const fazer = async (f: (l: Ligacao) => Promise<void> | undefined, falhou: string) => { if (!ligacao) return; try { await f(ligacao); mudar({ aviso: '' }) } catch (e) { if ((e as Error)?.name !== 'cancelou') mudar({ aviso: falhou }) } }
export const alternarMic = () => fazer((l) => l.mic(!sala.mic), 'Não deu para usar o microfone. Confira se ele está liberado para o Nosso Time.')
export const alternarCam = () => fazer((l) => l.cam(!sala.cam), 'Não deu para usar a câmera. Confira se ela está liberada para o Nosso Time.')
export const alternarTela = () => fazer((l) => l.tela(!sala.mostrando), 'Não deu para mostrar a tela.')
export const virarCamera = () => fazer((l) => l.virar?.(), 'Não deu para virar a câmera.')
export const mandarRecado = (t: string) => { const x = t.trim().slice(0, 1000); if (x) ligacao?.recado(x) }
export const lerRecados = () => { if (sala.novos) mudar({ novos: 0 }) }
export const podeMostrarTela = () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia)
