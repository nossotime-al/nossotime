/*
 * Estilo do aplicativo inteiro (dono 24/12 9h20 a 9h26). São quatro: o Cockpit, que é o de sempre, com as barras, os cartões e as páginas
 * como eram ("eu não pedi para tirar o que tinha"), e três novos, na pegada da Central, com todas as funções do Cockpit.
 *  - Quem não escolheu vê o Cockpit, a Central inclusive (dono 24/12 10h13: "o que era antes, continua como era antes; os layouts que a gente
 *    escolher, aí vai mudando").
 *  - Um estilo por vez (dono 24/12 9h39: "você só vê aquele estilo escolhido; hoje tá uma mistura"): o botão Layout de qualquer tela troca o
 *    aplicativo inteiro. Só a página 1 tem duas arrumações, e as duas são do mesmo estilo.
 *  - O escolhido "fica até o resto da vida; só sai quando a pessoa tira", mesmo ligando o computador de novo ou entrando em outro:
 *    fica no aparelho e na conta da pessoa (paineis/{uid}/estilo).
 */
import { useEffect, useState } from 'react'
import * as L from './layoutInicio'
import { dispositivoAgora } from './bloqueio'
import { mudarPainel, useMeuPainel } from './meuPainel'

export type Estilo = 'cockpit' | 'nascente' | 'historia' | 'numeros'
export const ESTILOS: { id: Estilo; nome: string; dica: string }[] = [
  { id: 'cockpit', nome: 'Cockpit', dica: 'As barras, os cartões e as páginas de sempre' },
  { id: 'nascente', nome: 'Nascente', dica: 'O principal no centro e o que sai dele' },
  { id: 'historia', nome: 'História', dica: 'Um assunto por vez, com o caminho dele' },
  { id: 'numeros', nome: 'Números', dica: 'Tudo grande, lado a lado' },
]
export const ESTILO_PADRAO: Estilo = 'cockpit'
export type Layouts = { inicio: L.LayoutInicio; paginas: L.LayoutPaginas; dados: L.LayoutDados; pente: L.LayoutPente; apres: L.LayoutApres; central: L.LayoutCentral }
/** O que cada tela abre em cada estilo. No Cockpit, cada uma como era antes, com a régua da Central e a apresentação de sempre. */
export const LAYOUTS_DO_ESTILO: Record<Estilo, Layouts> = {
  cockpit: { inicio: 'cartoes', paginas: 'cartoes', dados: 'pagina', pente: 'pagina', apres: 'padrao', central: 'regua' },
  nascente: { inicio: 'estrada', paginas: 'palco', dados: 'nascente', pente: 'pente', apres: 'caminho', central: 'nascente' },
  historia: { inicio: 'um', paginas: 'indice', dados: 'historia', pente: 'historia', apres: 'manchete', central: 'historia' },
  numeros: { inicio: 'origem', paginas: 'mural', dados: 'numeros', pente: 'numeros', apres: 'parede', central: 'numeros' },
}
/** As arrumações da página 1 que são de cada estilo. */
export const INICIO_DO_ESTILO: Record<Estilo, L.LayoutInicio[]> = { cockpit: ['cartoes'], nascente: ['estrada', 'palco'], historia: ['um', 'indice'], numeros: ['origem', 'mural'] }
/** As telas do estilo; do que estava guardado, só vale a arrumação da página 1 que é dele. */
export const telasDo = (e: Estilo, g?: Partial<Layouts>): Layouts => ({ ...LAYOUTS_DO_ESTILO[e], ...(g?.inicio && INICIO_DO_ESTILO[e].includes(g.inicio) ? { inicio: g.inicio } : {}) })
const CHAVE = 'nt-estilo', GUARDA = 'nt-estilo-layouts'
const EVENTOS = ['inicio', 'paginas', 'dados', 'pente', 'apres', 'central'].map((t) => 'nt-layout-' + t)
const ehEstilo = (v: unknown): v is Estilo => ESTILOS.some((e) => e.id === v)
const agora = (): Layouts => ({ inicio: L.lerLayoutInicio(), paginas: L.lerLayoutPaginas(), dados: L.lerLayoutDados(), pente: L.lerLayoutPente(), apres: L.lerLayoutApres(), central: L.lerLayoutCentral() })
const usar = (l: Layouts) => { L.escolherLayoutInicio(l.inicio); L.escolherLayoutPaginas(l.paginas); L.escolherLayoutDados(l.dados); L.escolherLayoutPente(l.pente); L.escolherLayoutApres(l.apres); L.escolherLayoutCentral(l.central) }
const guardados = (): Partial<Record<Estilo, Layouts>> => { try { return JSON.parse(localStorage.getItem(GUARDA) || '{}') as Partial<Record<Estilo, Layouts>> } catch { return {} } }

export function lerEstilo(): Estilo {
  try { const v = localStorage.getItem(CHAVE); return ehEstilo(v) ? v : ESTILO_PADRAO } catch { return ESTILO_PADRAO }
}
/** As barras, os menus e as outras telas seguem estes atributos (src/estilo-novo.css): "novo" nos três, "cockpit" no de sempre. */
export function aplicarEstilo(e: Estilo = lerEstilo()) {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.estilo = e === 'cockpit' ? 'cockpit' : 'novo'; document.documentElement.dataset.cara = e
}
/** Ao abrir o app: tela que ficou guardada com o layout de outro estilo volta para o da pessoa. O celular tem a escolha dele. */
export function abrirNoEstilo() { aplicarEstilo(); if (dispositivoAgora() !== 'celular') usar(telasDo(lerEstilo(), agora())) }
// enquanto o estilo troca as telas todas, cada troca não é uma escolha da pessoa naquela página
let trocando = false
function trocarPara(e: Estilo, l: Layouts) {
  trocando = true
  try { localStorage.setItem(CHAVE, e) } catch { /* sem armazenamento: vale só nesta visita */ }
  aplicarEstilo(e); usar(l); dispatchEvent(new CustomEvent(CHAVE, { detail: e }))
  trocando = false
}
const naConta = () => mudarPainel((c) => ({ ...c, estilo: { id: lerEstilo(), telas: agora() } }))
export function escolherEstilo(e: Estilo) {
  const antes = lerEstilo(), g = guardados()
  if (e !== antes) {
    try { localStorage.setItem(GUARDA, JSON.stringify({ ...g, [antes]: agora() })) } catch { /* sem armazenamento */ }
    trocarPara(e, telasDo(e, g[e]))
  } else trocarPara(e, telasDo(e)) // tocou no que já está: a página 1 volta ao começo do estilo
  naConta()
}
export function useEstilo(): Estilo {
  const [e, setE] = useState(lerEstilo)
  useEffect(() => { const f = (x: Event) => setE((x as CustomEvent<Estilo>).detail); addEventListener(CHAVE, f); return () => removeEventListener(CHAVE, f) }, [])
  return e
}
/** Liga a escolha à conta (uma vez, no app logado): o que está na conta vale neste aparelho, e o que a pessoa muda aqui vai para a conta. */
export function useEstiloDaConta() {
  const conta = useMeuPainel().estilo
  useEffect(() => {
    if (!conta || !ehEstilo(conta.id) || dispositivoAgora() === 'celular') return
    const l = telasDo(conta.id, conta.telas as Partial<Layouts> | undefined)
    if (conta.id !== lerEstilo() || JSON.stringify(l) !== JSON.stringify({ ...l, ...agora() })) trocarPara(conta.id, l)
  }, [conta])
  useEffect(() => {
    const f = () => { if (!trocando && dispositivoAgora() !== 'celular') naConta() }
    for (const k of EVENTOS) addEventListener(k, f)
    return () => { for (const k of EVENTOS) removeEventListener(k, f) }
  }, [])
}
