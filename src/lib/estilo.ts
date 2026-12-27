/*
 * Estilo do aplicativo inteiro (dono 24/12 9h20 a 9h26). Começou com quatro: o Cockpit, que é o de sempre, com as barras, os cartões e as páginas
 * como eram ("eu não pedi para tirar o que tinha"), e três novos, na pegada da Central, com todas as funções do Cockpit.
 *  - A Central tem o layout dela, à parte: abre como sempre foi (dono 24/12 10h13: "o que era antes, continua como era antes") e trocar lá dentro
 *    não mexe no resto; ao voltar, a página está no estilo dela (dono 24/12 10h27: "não volta para o que era o aplicativo antigo, não").
 *  - Um estilo por vez (dono 24/12 9h39: "você só vê aquele estilo escolhido; hoje tá uma mistura"): o botão Layout de qualquer tela troca o
 *    aplicativo inteiro, fora a Central. Só a página 1 tem duas arrumações, e as duas são do mesmo estilo.
 *  - O escolhido "fica até o resto da vida; só sai quando a pessoa tira", mesmo ligando o computador de novo ou entrando em outro:
 *    fica no aparelho e na conta da pessoa (paineis/{uid}/estilo).
 */
import { useEffect, useState } from 'react'
import * as L from './layoutInicio'
import { dispositivoAgora } from './bloqueio'
import { mudarPainel, useMeuPainel, usePainelChegou } from './meuPainel'

export type Estilo = 'cockpit' | 'nascente' | 'historia' | 'numeros' | 'origem' | 'mural' | 'orbita' | 'degraus' | 'cidade' | 'capa'
export const ESTILOS: { id: Estilo; nome: string; dica: string }[] = [
  { id: 'cockpit', nome: 'Cockpit', dica: 'As barras, os cartões e as páginas de sempre' },
  { id: 'nascente', nome: 'Nascente', dica: 'O principal no centro e o que sai dele' },
  { id: 'historia', nome: 'História', dica: 'Um assunto por vez, com o caminho dele' },
  { id: 'numeros', nome: 'Números', dica: 'Tudo grande, lado a lado' },
  { id: 'origem', nome: 'Origem', dica: 'De onde vem cada coisa, tudo ligado' },
  { id: 'mural', nome: 'Mural', dica: 'A parede inteira em painéis cheios' },
  { id: 'orbita', nome: 'Órbita', dica: 'Um no centro, os outros em volta' },
  { id: 'degraus', nome: 'Degraus', dica: 'O principal no alto, os outros descendo' },
  { id: 'cidade', nome: 'Cidade', dica: 'Um prédio para cada assunto, com as janelas acesas' },
  { id: 'capa', nome: 'Capa', dica: 'A manchete enorme e as chamadas embaixo' },
]
export const ESTILO_PADRAO: Estilo = 'nascente'
export type Layouts = { inicio: L.LayoutInicio; paginas: L.LayoutPaginas; dados: L.LayoutDados; pente: L.LayoutPente; apres: L.LayoutApres; central: L.LayoutCentral }
type DoApp = Omit<Layouts, 'central'>
/** O que cada tela abre em cada estilo. No Cockpit, cada uma como era antes, com a régua da Central e a apresentação de sempre. */
export const LAYOUTS_DO_ESTILO: Record<Estilo, Layouts> = {
  cockpit: { inicio: 'cartoes', paginas: 'cartoes', dados: 'pagina', pente: 'pagina', apres: 'padrao', central: 'regua' },
  nascente: { inicio: 'estrada', paginas: 'palco', dados: 'nascente', pente: 'pente', apres: 'caminho', central: 'nascente' },
  historia: { inicio: 'um', paginas: 'indice', dados: 'historia', pente: 'historia', apres: 'manchete', central: 'historia' },
  numeros: { inicio: 'origem', paginas: 'mural', dados: 'numeros', pente: 'numeros', apres: 'parede', central: 'numeros' },
  origem: { inicio: 'origem', paginas: 'origem', dados: 'origem', pente: 'origem', apres: 'origem', central: 'origem' },
  mural: { inicio: 'mural', paginas: 'mural', dados: 'mural', pente: 'mural', apres: 'mural', central: 'mural' },
  orbita: { inicio: 'orbita', paginas: 'orbita', dados: 'orbita', pente: 'orbita', apres: 'orbita', central: 'orbita' },
  degraus: { inicio: 'degraus', paginas: 'degraus', dados: 'degraus', pente: 'degraus', apres: 'degraus', central: 'degraus' },
  cidade: { inicio: 'cidade', paginas: 'cidade', dados: 'cidade', pente: 'cidade', apres: 'cidade', central: 'cidade' },
  capa: { inicio: 'capa', paginas: 'capa', dados: 'capa', pente: 'capa', apres: 'capa', central: 'capa' },
}
/** As arrumações da página 1 que são de cada estilo. */
export const INICIO_DO_ESTILO: Record<Estilo, L.LayoutInicio[]> = { cockpit: ['cartoes'], nascente: ['estrada', 'palco'], historia: ['um', 'indice'], numeros: ['origem', 'mural'], origem: ['origem'], mural: ['mural'], orbita: ['orbita'], degraus: ['degraus'], cidade: ['cidade'], capa: ['capa'] }
/** As telas do estilo; do que estava guardado, só vale a arrumação da página 1 que é dele. */
export const telasDo = (e: Estilo, g?: Partial<DoApp>): DoApp => { const { central: _, ...l } = LAYOUTS_DO_ESTILO[e]; return { ...l, ...(g?.inicio && INICIO_DO_ESTILO[e].includes(g.inicio) ? { inicio: g.inicio } : {}) } }
const CHAVE = 'nt-estilo', GUARDA = 'nt-estilo-layouts', CENTRAL = 'nt-layout-central', VERSAO = 2
const EVENTOS = ['inicio', 'paginas', 'dados', 'pente', 'apres', 'central'].map((t) => 'nt-layout-' + t)
const ehEstilo = (v: unknown): v is Estilo => ESTILOS.some((e) => e.id === v)
const agora = (): DoApp => ({ inicio: L.lerLayoutInicio(), paginas: L.lerLayoutPaginas(), dados: L.lerLayoutDados(), pente: L.lerLayoutPente(), apres: L.lerLayoutApres() })
const usar = (l: DoApp) => { L.escolherLayoutInicio(l.inicio); L.escolherLayoutPaginas(l.paginas); L.escolherLayoutDados(l.dados); L.escolherLayoutPente(l.pente); L.escolherLayoutApres(l.apres) }
const guardados = (): Partial<Record<Estilo, DoApp>> => { try { return JSON.parse(localStorage.getItem(GUARDA) || '{}') as Partial<Record<Estilo, DoApp>> } catch { return {} } }

export function lerEstilo(): Estilo {
  try { const v = localStorage.getItem(CHAVE); return ehEstilo(v) ? v : ESTILO_PADRAO } catch { return ESTILO_PADRAO }
}
/** A Central e o que abre dentro dela seguem o layout da Central; o resto, o estilo do aplicativo. */
export const naCentral = () => typeof location !== 'undefined' && location.hash.startsWith('#painel/central')
const doLayoutCentral = (l: L.LayoutCentral) => ESTILOS.find((e) => LAYOUTS_DO_ESTILO[e.id].central === l)?.id ?? 'cockpit'
/** No celular os estilos não entram, nem com o aparelho deitado: é o de sempre (dono 24/12 10h43). */
export const estiloDaqui = (): Estilo => (L.telaDeCelular() ? 'cockpit' : naCentral() ? doLayoutCentral(L.lerLayoutCentral()) : lerEstilo())
export const escolherEstiloCentral = (e: Estilo) => L.escolherLayoutCentral(LAYOUTS_DO_ESTILO[e].central)
/** As barras, os menus e as outras telas seguem estes atributos (src/estilo-novo.css): "novo" em todos os outros, "cockpit" no de sempre. */
export function aplicarEstilo(e: Estilo = estiloDaqui()) {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.estilo = e === 'cockpit' ? 'cockpit' : 'novo'; document.documentElement.dataset.cara = e
  // o celular tem o estilo dele, um só: Órbita (dono 24/12 11h40), src/telas/fone, em pé e deitado (dono 26/12 22h38)
  if (dispositivoAgora() === 'celular') document.documentElement.dataset.fone = 'orbita'; else delete document.documentElement.dataset.fone
}
/** Ao abrir o app: tela que ficou guardada com o layout de outro estilo volta para o da pessoa. O celular tem a escolha dele. */
export function abrirNoEstilo() {
  // na primeira versão, escolher o Cockpit dentro da Central levava o aplicativo inteiro para ele: essa escolha era só da Central
  try { if (localStorage.getItem(CHAVE + '-v') !== String(VERSAO)) { if (localStorage.getItem(CHAVE) === 'cockpit') localStorage.removeItem(CHAVE); localStorage.setItem(CHAVE + '-v', String(VERSAO)) } } catch { /* sem armazenamento */ }
  aplicarEstilo(); addEventListener('hashchange', () => aplicarEstilo()); addEventListener(CENTRAL, () => aplicarEstilo()); addEventListener('resize', () => aplicarEstilo())
  if (dispositivoAgora() !== 'celular') usar(telasDo(lerEstilo(), agora()))
}
// enquanto o estilo troca as telas todas, cada troca não é uma escolha da pessoa naquela página
let trocando = false
function trocarPara(e: Estilo, l: DoApp) {
  trocando = true
  try { localStorage.setItem(CHAVE, e) } catch { /* sem armazenamento: vale só nesta visita */ }
  aplicarEstilo(); usar(l); dispatchEvent(new CustomEvent(CHAVE, { detail: e }))
  trocando = false
}
const naConta = () => mudarPainel((c) => ({ ...c, estilo: { id: lerEstilo(), telas: agora(), central: L.lerLayoutCentral(), v: VERSAO } }))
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
/** O estilo da tela aberta: o da Central dentro dela, o do aplicativo no resto. */
export function useEstiloDaqui(): Estilo {
  const [e, setE] = useState(estiloDaqui)
  useEffect(() => { const f = () => setE(estiloDaqui()), l = [CHAVE, CENTRAL, 'hashchange']; f(); for (const k of l) addEventListener(k, f); return () => { for (const k of l) removeEventListener(k, f) } }, [])
  return e
}
/** De quem é a escolha guardada neste aparelho: em computador dividido, o layout de uma pessoa não abre para a outra. */
const DE = 'nt-estilo-de'
const donoDaEscolha = () => { try { return localStorage.getItem(DE) ?? '' } catch { return '' } }
/**
 * Liga a escolha à conta: o que está na conta vale neste aparelho, e o que a pessoa muda aqui vai para a conta.
 * Devolve se o layout desta pessoa já está no lugar. Dono 25/12: "quando entrar, a tela que deve aparecer é o layout que está
 * configurado"; antes o app abria com o layout que o aparelho lembrava (ou o de fábrica) e só depois trocava. Agora o App espera por isto.
 * Sem internet não fica preso: abre com o que o aparelho lembra. No celular não há layout para esperar.
 */
export function useEstiloDaConta(uid: string | undefined): boolean {
  const conta = useMeuPainel().estilo, chegou = usePainelChegou()
  const [prontoDe, setProntoDe] = useState<string>()
  useEffect(() => {
    if (!uid || !chegou) return
    aplicarDaConta(uid, conta); setProntoDe(uid)
  }, [uid, conta, chegou])
  useEffect(() => {
    if (!uid) return
    const t = setTimeout(() => setProntoDe(uid), donoDaEscolha() === uid ? 2000 : 5000)
    return () => clearTimeout(t)
  }, [uid])
  useEffect(() => {
    if (!uid) return
    const f = () => { if (!trocando && dispositivoAgora() !== 'celular') naConta() }
    for (const k of EVENTOS) addEventListener(k, f)
    return () => { for (const k of EVENTOS) removeEventListener(k, f) }
  }, [uid])
  return Boolean(uid) && (prontoDe === uid || L.telaDeCelular())
}
function aplicarDaConta(uid: string, conta: ReturnType<typeof useMeuPainel>['estilo']) {
  if (dispositivoAgora() === 'celular') return
  const deOutro = donoDaEscolha() !== '' && donoDaEscolha() !== uid
  try { localStorage.setItem(DE, uid); if (deOutro) localStorage.removeItem(GUARDA) } catch { /* sem armazenamento */ }
  const c = conta?.central ?? conta?.telas?.central ?? (deOutro ? L.LAYOUT_CENTRAL_PADRAO : undefined)
  if (c && c !== L.lerLayoutCentral() && L.LAYOUTS_CENTRAL.some((x) => x.id === c)) { trocando = true; L.escolherLayoutCentral(c as L.LayoutCentral); trocando = false }
  // Cockpit de versão antiga era a escolha feita dentro da Central: não conta como escolha do aplicativo
  const vale = conta && ehEstilo(conta.id) && (conta.v === VERSAO || conta.id !== 'cockpit')
  if (!vale && !deOutro) return
  const e = vale ? (conta.id as Estilo) : ESTILO_PADRAO, l = telasDo(e, vale ? (conta.telas as Partial<DoApp> | undefined) : undefined)
  if (e !== lerEstilo() || JSON.stringify(l) !== JSON.stringify({ ...l, ...agora() })) trocarPara(e, l)
}
