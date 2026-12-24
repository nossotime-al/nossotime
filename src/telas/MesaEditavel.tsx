import { Ajuda } from './Ajuda'
import { atributos, fazerDiferente } from '../lib/diferente'
import './diferente.css'
import { Icone } from '../icones'
import { ProtecaoBloco } from '../ProtecaoBloco'
import { chaveDaPeca } from '../lib/ajuda'
import { rolarNoArraste } from '../lib/rolarArraste'
import { useTravado } from '../lib/bloqueio'
import { createPortal } from 'react-dom'
import { escolheuNaLista, pegarListaParaReabrir } from '../lib/paginaDado'
import { pedirNumero } from '../lib/leituraDado'
import { HojeNaLista } from './LeituraDado'
import { remove } from 'firebase/database'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { ORG, no } from '../lib/firebase'
import { desafixar, mudarPainel, semRepetidos, useMeuPainel, type Fixado } from '../lib/meuPainel'
import { AjusteDeEspaco } from './CartaoPainel'
import { focarNoBloco, Palco, type QuadroPalco } from './inicio/Palco'
import { LAYOUTS_DO_ESTILO, useEstilo } from '../lib/estilo'
import type { QuadroInicio } from './inicio/Inicio'
import { FerramentasDaCena, type Ferramentas } from './inicio/ferramentas'
import { ArrumarBloco } from './inicio/ArrumarBloco'
import { AdicionarAoPainel, CartaoFixado, IconeFixado } from './Fixados'
import { pedirSenha } from './PedirSenha'
import { senhaDoPainel, useUsoDoPainel } from '../lib/senhaPainel'
import { emModoCheio, marcarModoCheio } from '../lib/telaCheia'
import { CorpoComEfeitos, GavetaBanco } from './banco/Banco'
import type { ItemBanco } from '../lib/banco'
import { EVENTO_LIXEIRA, avisarQtdLixeira } from '../lib/lixeiraPainel'

/*
 * Painel do jeito do cliente (pedido do dono, 30/11):
 *  - cada bloco tem "Maximizar": só aquele bloco na tela toda (fica assim até tocar em "Voltar ao painel");
 *  - "Organizar": arrastar os blocos pela alça (dedo, caneta ou mouse) ou usar as setas; tirar um bloco pede a senha;
 *  - "＋ Adicionar": qualquer secretaria, unidade, chamado, inspeção ou comando vira um bloco ao vivo;
 *  - "Configurar ação padrão" foi RETIRADO do painel para todos os perfis (dono 21/12); não volta (trava 19 em scripts/travas.mjs).
 * Tocar no título de qualquer bloco também maximiza.
 */
export type Col = 'resumo' | 'meio' | 'lado'
export type Peca = { id: string; titulo: string; col: Col; no: ReactNode; fixa?: boolean; /** bloco novo entra no topo da coluna */ primeiro?: boolean; /** página onde o bloco nasce (padrão 1) */ pagina?: number }
const COLS: Col[] = ['resumo', 'meio', 'lado']

/** cores do bloco (02/12): toque na bolinha do canto do bloco e escolha */
const CORES_BLOCO: { id: string; nome: string; fundo: string; texto: string }[] = [
  { id: 'azul', nome: 'Azul', fundo: 'linear-gradient(170deg,#1b6dd1,#0d3f8a)', texto: '#fff' },
  { id: 'ouro', nome: 'Dourado', fundo: 'linear-gradient(135deg,#f2b33d,#c97a12)', texto: '#1f1402' },
  { id: 'vermelho', nome: 'Vermelho', fundo: 'linear-gradient(135deg,#e0435c,#9c1b3a)', texto: '#fff' },
  { id: 'violeta', nome: 'Violeta', fundo: 'linear-gradient(135deg,#7b5cff,#4a2bb8)', texto: '#fff' },
  { id: 'verde', nome: 'Verde', fundo: 'linear-gradient(135deg,#19b58a,#0b7a5e)', texto: '#fff' },
  { id: 'escuro', nome: 'Noite', fundo: '#0b2045', texto: '#E8EEF8' },
  { id: 'claro', nome: 'Claro', fundo: '#ffffff', texto: '#0f2236' },
]

function Ic({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
}
const MAX = 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'
const MIN = 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5'
const ALCA = 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01'

export const PAGINAS = 3
/** A Central de monitoramento não tem número: fica entre a página 3 e os dados, sem mudar a numeração (dono 21/12). */
export const PAGINA_CENTRAL = 0
/** Faixas das páginas de dados (dono 16/12): 4 a 20, 21 a 30, 31 a 50 e o que passar disso. */
// Dono 20/12: "faça de 4 a 28, 29 a tal e siga até 130": só 4 botões na barra para os ~130 dados (uma página por dado)
export const FAIXAS_DADOS: readonly (readonly [number, number])[] = [[PAGINAS + 1, 28], [29, 62], [63, 96], [97, 999]]
let ultimaPagina = 1

/** Foco (banco do painel): só os blocos que pedem ação agora */
const DE_ACAO = new Set(['cockpit', 'reuniao-agora', 'chefe-mandou', 'gabinete-mandou', 'meus-comandos', 'diligencias', 'pedidos', 'convocacoes', 'bk-contagem', 'bk-cobrancas', 'bk-ciencia', 'bk-risco', 'bk-sumiu', 'bk-gargalos', 'bk-me-cobrou', 'bk-mandei', 'bk-b-foco', 'bk-b-cobrar', 'bk-b-ciencia'])

const tirarDiferente = () => { for (const k of [...document.body.getAttributeNames()]) if (k.startsWith('data-df')) document.body.removeAttribute(k) }

export function MesaEditavel({ area, pecas, classe, antes, depois, todas, nomeOrg, colClasse, pagina = 1, paginasDados, banco, central, inicio: inicioDado, quadroInicio, palco, comBarras, botaoLayout }: {
  /** área de quem vê (null = os chefes): "Precisa de você hoje" só com o que é da pasta */
  area: string | null
  /** Páginas 2 e 3 em tela cheia (dono 24/12): Palco, Mural ou Índice no lugar das três colunas */
  palco?: QuadroPalco
  /** Página 1 em tela cheia (dono 24/12): Estrada, Origem ou Um por vez no lugar dos cartões */
  inicio?: ReactNode; comBarras?: boolean
  /** página 1: barras, sino e menu, para mostrar os blocos por cima da cena */
  quadroInicio?: QuadroInicio
  /** troca de layout, sempre à vista também nos Cartões */
  botaoLayout?: ReactNode
  pagina?: number
  /** Central de monitoramento (dono 21/12): botão "Central" logo depois da página 3; abre em #painel/central (pagina = PAGINA_CENTRAL) */
  central?: ReactNode
  /** B3-10: banco do painel (só computador, só chefes); diz o que serve para o cargo e a área */
  banco?: (b: ItemBanco) => boolean
  /** Páginas 4, 5, 6... (dono 08/12): uma página exclusiva para cada dado público, para quem vê os dados */
  paginasDados?: { id: string; nome: string; assunto?: string; no: ReactNode }[]
  pecas: Peca[]; classe: string; antes?: ReactNode; depois?: ReactNode; todas: boolean; nomeOrg: string; colClasse?: Partial<Record<Col, string>>
  /** Prefeito, vice, gabinete do prefeito e secretário seguram o bloco para arrastar */
  executivo?: boolean
}) {
  const cfg = useMeuPainel()
  const nDados = paginasDados?.length ?? 0
  const total = PAGINAS + nDados
  // bloqueio de tela: travado = sem arrastar, sem mudar altura, sem virar página deslizando.
  // no celular o painel fica sempre na arrumação normal (uma coluna, todas as páginas juntas)
  const { travado, disp } = useTravado()
  const normal = disp === 'celular'
  const naDados = nDados > 0 && pagina > PAGINAS && !normal
  const paginaDados = naDados ? paginasDados![pagina - PAGINAS - 1] : undefined
  const naCentral = Boolean(central) && pagina === PAGINA_CENTRAL && !normal
  const noPalco = Boolean(palco) && palco!.layout !== 'cartoes' && !normal && pagina >= 1 && pagina <= PAGINAS
  // página 1 na Estrada, na Origem ou no Um por vez: os blocos da pessoa abrem por cima, e o Voltar devolve a cena
  const [verBlocos, setVerBlocos] = useState(false), estilo = useEstilo()
  useEffect(() => { const f = (e: Event) => { focarNoBloco(1, (e as CustomEvent<string>).detail); setVerBlocos(true) }; addEventListener('nt-ver-bloco', f); return () => removeEventListener('nt-ver-bloco', f) }, [])
  const [arrumando, setArrumando] = useState('')
  /** a cena ocupa o lugar dos cartões */
  const inicio = Boolean(inicioDado) || noPalco
  // lista das páginas de dados: só abre ao clicar em "4 a 10 · Dados" e fecha ao escolher ou clicar fora
  const [listaDados, setListaDados] = useState<null | { top: number; left: number; faixa: number }>(null)
  useEffect(() => {
    if (!listaDados) return
    const f = (e: Event) => { if (!(e.target as HTMLElement).closest?.('.livro-dados')) setListaDados(null) }
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setListaDados(null) }
    addEventListener('pointerdown', f); addEventListener('keydown', k)
    return () => { removeEventListener('pointerdown', f); removeEventListener('keydown', k) }
  }, [listaDados])
  const [editando, setEditando] = useState(false)
  const [add, setAdd] = useState(false)
  // dono 21/12 (19h51): a senha é para entrar no "Adicionar ao painel"; lá dentro, pôr e tirar não pedem senha
  // dono 22/12 (17h25): lá dentro e no painel, pôr e tirar não pedem senha; bloqueia de novo só após 2 min sem uso (lib/senhaPainel)
  const abrirAdicionar = async () => { if (await senhaDoPainel('Abrir o Adicionar ao painel.')) setAdd(true) }
  const [lixo, setLixo] = useState(false)
  const [gaveta, setGaveta] = useState(false)
  useUsoDoPainel(add || lixo || gaveta || editando)
  // modo apresentação: tela cheia, passa as páginas a cada 20 s; qualquer toque ou tecla para
  const [apresenta, setApresenta] = useState(false)
  useEffect(() => {
    const f = (e: Event) => {
      void document.documentElement.requestFullscreen?.().catch(() => undefined); setApresenta(true)
      // "Fazer diferente" (dono 23/12 23h41): só enquanto apresenta; ao parar, o painel volta como a pessoa deixou
      if ((e as CustomEvent).detail === 'diferente') for (const [k, v] of Object.entries(atributos(fazerDiferente('painel')))) document.body.setAttribute(k, String(v))
    }
    addEventListener('nt-apresentar', f); return () => removeEventListener('nt-apresentar', f)
  }, [])
  useEffect(() => {
    if (!apresenta) return
    const i = setInterval(() => { const atual = Number(location.hash.split('/')[1]) || 1; const n = atual >= total ? 1 : atual + 1; location.hash = n === 1 ? '#painel' : '#painel/' + n }, 20000)
    const para = () => { setApresenta(false); tirarDiferente(); if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined) }
    const t = setTimeout(() => { addEventListener('pointerdown', para); addEventListener('keydown', para) }, 800)
    return () => { clearInterval(i); clearTimeout(t); tirarDiferente(); removeEventListener('pointerdown', para); removeEventListener('keydown', para) }
  }, [apresenta, total])
  // Tela cheia das páginas (como a Sala de Comando): esconde o menu e ocupa a tela toda
  // dono 22/12: trocar de página (1, 2, 3, Central, dados) não tira a tela cheia; só o botão "Sair da tela cheia" ou Esc
  const [cheio, setCheio] = useState(() => emModoCheio())
  const alternarCheio = () => {
    if (!cheio) { marcarModoCheio(true); if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => undefined) }
    else { marcarModoCheio(false); if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined) }
    setCheio((v) => !v)
  }
  // nos dados e na Central quem ocupa a tela toda é o app (com Voltar); o painel em tela cheia vale para as páginas 1, 2 e 3
  const cheioMesa = cheio && !naDados && !naCentral && !inicio
  // as barras voltaram pelo botão de menu: a contagem das páginas volta junto com elas
  useEffect(() => { if (inicio && comBarras) setCheio(false) }, [Boolean(inicio), comBarras])
  useEffect(() => { document.body.classList.toggle('painel-cheio', cheioMesa); return () => document.body.classList.remove('painel-cheio') }, [cheioMesa])
  useEffect(() => {
    const sai = () => { if (!document.fullscreenElement) setCheio(false) }
    document.addEventListener('fullscreenchange', sai)
    return () => document.removeEventListener('fullscreenchange', sai)
  }, [])
  const [corDe, setCorDe] = useState('')
  const corEstilo = (id: string) => { const c = CORES_BLOCO.find((x) => x.id === cfg.cores?.[id]); const claro = c ? c.texto !== '#fff' && c.texto !== '#E8EEF8' : false; return c ? ({ '--bloco-fundo': c.fundo, '--bloco-texto': c.texto, '--bloco-caixa': claro ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.14)', '--bloco-borda': claro ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.22)', '--bloco-verm': claro ? '#b4232f' : '#ffb3b3', '--bloco-verde': claro ? '#0b6b4b' : '#a6f5d3' } as React.CSSProperties) : {} }
  const [arr, setArr] = useState<{ id: string; alvo?: string; depois?: boolean; col?: Col; zona?: number; barra?: boolean; cima?: boolean } | null>(null)
  const ocultos = new Set(cfg.ocultos ?? [])
  // perfil de secretaria não vê blocos de outras secretarias, mesmo que tenham sido adicionados antes
  const fixados = semRepetidos(cfg.fixados).filter((f) => todas || !f.org || f.org === ORG).sort((a, b) => b.em - a.em)
  const todasPecas: (Peca & { fx?: Fixado })[] = [
    ...pecas,
    ...fixados.map((f) => ({ id: f.id, titulo: f.titulo, col: 'lado' as Col, fx: f, no: <section className="bloco fx-bloco"><h2><IconeFixado tipo={f.tipo} /> {f.titulo}{f.sub && <small>{f.sub}</small>}</h2><CartaoFixado f={f} /></section> })),
  ]
  const porId = new Map(todasPecas.map((p) => [p.id, p]))
  // Painel 2: o que foi mandado para lá some do Painel e só aparece lá
  // páginas como um livro (1, 2, 3): cada bloco fica numa página; passa de página arrastando para o lado
  const p2 = new Set(cfg.pagina2 ?? [])
  const paginaDe = (id: string) => cfg.paginas?.[id] ?? (p2.has(id) ? 2 : (pecas.find((x) => x.id === id)?.pagina ?? 1))
  const fora = (id: string) => !normal && paginaDe(id) !== pagina
  const lat = new Set(normal ? [] : cfg.lateral ?? [])
  const noTopo = new Set(normal ? [] : cfg.topo ?? [])
  const foco = Boolean(banco && cfg.foco && !normal)
  const mostra = (id: string) => !ocultos.has(id) && !fora(id) && !lat.has(id) && !noTopo.has(id) && (!foco || DE_ACAO.has(id))
  const levarPara = (id: string, n: number) => mudarPainel((x) => ({ ...x, pagina2: (x.pagina2 ?? []).filter((y) => y !== id), paginas: { ...(x.paginas ?? {}), [id]: n } }))
  // monta as colunas: a ordem guardada primeiro; o que é novo entra no lugar padrão
  const colunas: Record<Col, string[]> = { resumo: [], meio: [], lado: [] }
  const usados = new Set<string>()
  // o antigo bloco "topo" virou vários blocos soltos: entram no lugar onde ele estava
  const expandir = (id: string) => (id === 'topo' && !porId.has('topo') ? todasPecas.filter((p) => p.id.startsWith('topo-')).map((p) => p.id) : id === 'topo-prioridades' && !porId.has(id) ? ['topo-convites', 'topo-prio-1', 'topo-prio-2', 'topo-prio-3'] : [id])
  for (const c of COLS) for (const id0 of (normal ? undefined : cfg.ordem?.[c]) ?? []) for (const id of expandir(id0)) if (porId.has(id) && !usados.has(id)) { colunas[c].push(id); usados.add(id) }
  for (const p of todasPecas) if (!usados.has(p.id)) { if (p.fx || p.primeiro) colunas[p.col].unshift(p.id); else colunas[p.col].push(p.id); usados.add(p.id) }
  const salvarOrdem = (c: Record<Col, string[]>) => mudarPainel((x) => ({ ...x, ordem: c }))
  const mover = (id: string, col: Col, antesDe?: string, depois = false) => {
    const c: Record<Col, string[]> = { resumo: colunas.resumo.filter((x) => x !== id), meio: colunas.meio.filter((x) => x !== id), lado: colunas.lado.filter((x) => x !== id) }
    const k = antesDe ? c[col].indexOf(antesDe) : -1
    // soltou na metade de baixo do bloco: entra depois dele (antes só entrava antes, e descer um bloco não mudava nada)
    if (k < 0) c[col].push(id); else c[col].splice(depois ? k + 1 : k, 0, id)
    salvarOrdem(c)
  }
  const passo = (id: string, d: -1 | 1) => {
    // no celular é uma coluna só: anda pela sequência inteira (resumo, meio, lado)
    const seq = COLS.flatMap((c) => colunas[c].filter(mostra).map((x) => ({ x, c })))
    const k = seq.findIndex((s) => s.x === id), alvo = seq[k + d]
    if (!alvo) return
    if (d === -1) mover(id, alvo.c, alvo.x)
    else { const depois = seq[k + 2]; mover(id, alvo.c, depois && depois.c === alvo.c ? depois.x : undefined) }
  }
  const maximizar = (id: string) => mudarPainel((x) => ({ ...x, max: id }))
  const tirar = async (p: Peca & { fx?: Fixado }) => {
    // cartões também vão para a lixeira (antes eram apagados de vez)
    if (await senhaDoPainel(`Tirar "${p.titulo}" do seu painel. ${criado(p.id) ? 'Ela vai para a lixeira.' : 'Ela fica guardada no Banco, para pôr de volta quando quiser.'}`)) mudarPainel((x) => ({ ...x, ocultos: [...(x.ocultos ?? []), p.id] }))
  }
  // B3-10 (dono 07/12): tela mãe tirada vai para o Banco; a lixeira fica só com as telas criadas pela pessoa
  const criado = (id: string) => Boolean(cfg.fixados?.[id]) || id.startsWith('bloco-')
  const devolver = (id: string) => mudarPainel((x) => ({ ...x, ocultos: (x.ocultos ?? []).filter((o) => o !== id) }))

  // arrastar pela alça (pointer events: dedo, caneta e mouse)
  const arrRef = useRef(arr); arrRef.current = arr
  // segurar o bloco (sem nada visível novo): depois de ~0,45 s arrasta; sem mover, é toque normal
  const pressRef = useRef<{ id: string; x: number; y: number; t: number } | null>(null)
  const arrastouRef = useRef(false)
  // virar a página como um livro: arrastar para o lado (dedo, mouse no fundo ou trackpad) ou as setas
  const mesaRef = useRef<HTMLDivElement>(null)
  const folha = useRef<{ x: number; y: number } | null>(null)
  const toque = useRef<{ x: number; y: number } | null>(null)
  const giro = useRef(0)
  const irPagina = (n: number) => { if (n < 1 || n > total || n === pagina) return; ultimaPagina = pagina; location.hash = n === 1 ? '#painel' : '#painel/' + n }
  const vindoDe = ultimaPagina
  useEffect(() => { ultimaPagina = pagina }, [pagina])
  // última posição do ponteiro e se já soltou (o arraste pode ligar depois que o mouse já soltou)
  const ultimo = useRef({ x: 0, y: 0, solto: true })
  const acompanhar = (x0: number, y0: number, id: string) => {
    ultimo.current = { x: x0, y: y0, solto: false }
    // mouse: puxou mais de 8 px (mesmo já fora do bloco), começa a arrastar
    const m = (e: PointerEvent) => { ultimo.current.x = e.clientX; ultimo.current.y = e.clientY; const pr = pressRef.current; if (pr && pr.id === id && e.pointerType === 'mouse' && Math.hypot(e.clientX - x0, e.clientY - y0) > 8) { soltarPress(); arrastouRef.current = true; setArr({ id }) } }
    const f = (e: PointerEvent) => { ultimo.current = { x: e.clientX, y: e.clientY, solto: true }; removeEventListener('pointermove', m, true); removeEventListener('pointerup', f, true); removeEventListener('pointercancel', f, true) }
    addEventListener('pointermove', m, true); addEventListener('pointerup', f, true); addEventListener('pointercancel', f, true)
  }
  const soltarPress = () => { if (pressRef.current) clearTimeout(pressRef.current.t); pressRef.current = null }
  useEffect(() => {
    if (!arr) return
    const alvoEm = (x: number, y: number) => {
      const el = document.elementFromPoint(x, y) as HTMLElement | null
      const p = el?.closest<HTMLElement>('[data-peca]'), c = el?.closest<HTMLElement>('[data-col]')
      // em cima de um espaço da coluna (não de um bloco): o bloco mais perto na vertical vira o alvo
      let alvo = p?.dataset.peca
      let depois = false
      if (p) { const r = p.getBoundingClientRect(); depois = y > r.top + r.height / 2 }
      if (!alvo && c) {
        const pecas = Array.from(c.querySelectorAll<HTMLElement>('[data-peca]')).filter((q) => q.dataset.peca !== arrRef.current?.id)
        let melhor: HTMLElement | undefined, dist = Infinity
        for (const q of pecas) { const r = q.getBoundingClientRect(); const d = Math.abs(r.top + r.height / 2 - y); if (d < dist) { dist = d; melhor = q } }
        alvo = melhor?.dataset.peca
        if (melhor) { const r = melhor.getBoundingClientRect(); depois = y > r.top + r.height / 2 }
      }
      return { alvo, depois, col: (c?.dataset.col as Col | undefined), zona: Number(el?.closest<HTMLElement>('[data-zona]')?.dataset.zona) || undefined, barra: Boolean(el?.closest('[data-lateral-slot]')), cima: Boolean(el?.closest('[data-topo-slot]')) }
    }
    const rola = rolarNoArraste()
    // no dedo: enquanto arrasta, o navegador não pode rolar a página por conta própria (senão cancela o arraste)
    const travaToque = (e: TouchEvent) => e.preventDefault()
    addEventListener('touchmove', travaToque, { passive: false })
    const mexe = (e: PointerEvent) => { e.preventDefault(); rola.mexeu(e.clientY); const a = alvoEm(e.clientX, e.clientY); setArr((v) => (v ? { ...v, ...a } : v)) }
    const solta = (e?: PointerEvent) => {
      const u = ultimo.current
      const x = e?.clientX ?? u.x, y = e?.clientY ?? u.y
      const a = arrRef.current ? { ...arrRef.current, ...alvoEm(x, y) } : null; setArr(null)
      // barra de cima: o bloco fica pequeno lá e aparece nas 3 páginas
      if (a?.cima) { mudarPainel((x) => ({ ...x, lateral: (x.lateral ?? []).filter((y) => y !== a.id), topo: [...(x.topo ?? []).filter((y) => y !== a.id), a.id] })); return }
      if (a?.barra) { mudarPainel((x) => ({ ...x, topo: (x.topo ?? []).filter((y) => y !== a.id), lateral: [...(x.lateral ?? []).filter((y) => y !== a.id), a.id] })); return }
      if (a && noTopo.has(a.id) && !a.zona) mudarPainel((x) => ({ ...x, topo: (x.topo ?? []).filter((y) => y !== a.id), paginas: { ...(x.paginas ?? {}), [a.id]: pagina } }))
      if (a && lat.has(a.id) && !a.zona) mudarPainel((x) => ({ ...x, lateral: (x.lateral ?? []).filter((y) => y !== a.id), paginas: { ...(x.paginas ?? {}), [a.id]: pagina } }))
      if (a?.zona) { levarPara(a.id, pagina + a.zona); return }
      if (!a || !a.col || a.alvo === a.id) return
      mover(a.id, a.col, a.alvo, a.depois)
    }
    addEventListener('pointermove', mexe, { passive: false }); addEventListener('pointerup', solta); addEventListener('pointercancel', solta)
    // soltou antes de a tela ligar o arraste (mouse rápido): termina já, no ponto em que soltou
    if (ultimo.current.solto) { rola.parar(); removeEventListener('touchmove', travaToque); solta(); return () => { removeEventListener('pointermove', mexe); removeEventListener('pointerup', solta); removeEventListener('pointercancel', solta) } }
    return () => { rola.parar(); removeEventListener('touchmove', travaToque); removeEventListener('pointermove', mexe); removeEventListener('pointerup', solta); removeEventListener('pointercancel', solta) }
  }, [arr?.id])

  // Lixeira do painel (02/12): os blocos tirados ficam aqui, sempre à mão, para devolver com um toque
  const tirados = [...ocultos].filter((id) => porId.has(id) && criado(id))
  // dono 21/12: o botão Lixeira saiu da barra do painel (para ganhar espaço) e foi para o menu (☰) do topo: "Lixeira do painel".
  // O menu avisa com o evento abaixo; a contagem dos tirados vai junto para o menu mostrar.
  useEffect(() => { const abre = () => setLixo(true); addEventListener(EVENTO_LIXEIRA, abre); return () => removeEventListener(EVENTO_LIXEIRA, abre) }, [])
  useEffect(() => { avisarQtdLixeira(tirados.length); return () => avisarQtdLixeira(null) }, [tirados.length])
  const janelaLixo = lixo && (
    <div className="lixo-fundo" onClick={() => setLixo(false)}>
      <div className="lixo-caixa" role="dialog" aria-modal="true" aria-label="Lixeira do painel" onClick={(e) => e.stopPropagation()}>
        <div className="lixo-t"><b><Icone n="lixeira" t={18} /> Lixeira do painel</b><button onClick={() => setLixo(false)} aria-label="Fechar">✕</button></div>
        <p className="lixo-dica">Os blocos e cartões que você tirou do painel. Toque para colocar de volta.</p>
        {tirados.length === 0 ? <p className="lixo-vazio">A lixeira está vazia.</p> : tirados.map((id) => {
          const fx = cfg.fixados?.[id]
          const criado = id.startsWith('bloco-') // cartão criado (Novo cartão / Meus blocos), guardado em config/blocos
          const apagar = () => void pedirSenha(`Apagar "${porId.get(id)!.titulo}" para sempre. Não dá para desfazer.`).then((ok) => {
            if (!ok) return
            if (fx) desafixar(id)
            else if (criado) { void remove(no('config', 'blocos', id.slice(6))).catch(() => undefined); devolver(id) }
          })
          return (
            <div key={id} className="lixo-item">
              <button className="fo-l" onClick={async () => { if (await senhaDoPainel(`Pôr "${porId.get(id)!.titulo}" de volta no seu painel.`)) devolver(id) }}><span><b>{porId.get(id)!.titulo}</b><small>Toque para devolver ao painel</small></span><i aria-hidden="true">↩</i></button>
              {(fx || criado) && <button className="mini perigo" onClick={apagar}>Apagar para sempre</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
  // Dono 16/12: as páginas de dados vêm em faixas (4 a 20, 21 a 30, 31 a 50...), um botão por faixa, para sobrar espaço na barra.
  // Dentro de cada faixa, as páginas aparecem agrupadas pelo assunto (Saúde, Educação...).
  const faixas = FAIXAS_DADOS.map(([ini, fim]) => [ini, Math.min(fim, total)] as const).filter(([ini, fim]) => ini <= fim)
  // dono 21/12: em tela menor some o " · Dados" para a contagem caber fixa no topo, sem barra de rolar
  const rotuloFaixa = ([ini, fim]: readonly [number, number]) => <>{ini === fim ? `${ini}` : `${ini} a ${fim}`}<span className="livro-dados-rot"> · Dados</span></>
  // dono 21/12: o "Tela cheia" brigava com o sino no topo; quando a contagem está no topo, o botão vai para o grupo
  // de botões do topo (cheia-slot, no lugar do botão de tela cheia das outras telas) e sai da contagem
  const botaoCheia = (curto = false) => <button className={curto ? 'btn quieto btn-cheia' : 'livro-tela'} onClick={alternarCheio} title={cheio ? 'Sair da tela cheia' : 'Tela cheia'} aria-label={cheio ? 'Sair da tela cheia' : 'Tela cheia'}><Icone n={cheio ? 'tela-normal' : 'tela-cheia'} t={curto ? 18 : 16} />{!curto && <span>{cheio ? 'Sair da tela cheia' : 'Tela cheia'}</span>}</button>
  const navPaginas = (noTopo = false) => (
    <nav className="livro-nav" aria-label="Páginas do painel">
      <button className="livro-seta" disabled={pagina <= 1} onClick={() => irPagina(pagina - 1)} aria-label="Página anterior">‹</button>
      {Array.from({ length: PAGINAS }, (_, k) => <button key={k} className={'livro-num' + (k + 1 === pagina ? ' on' : '')} title={'Página ' + (k + 1)} aria-label={'Página ' + (k + 1)} aria-current={k + 1 === pagina ? 'page' : undefined} onClick={() => irPagina(k + 1)}>{k + 1}</button>)}
      {central && <button className={'livro-num livro-central' + (naCentral ? ' on' : '')} title="Central de monitoramento" aria-label="Central de monitoramento" aria-current={naCentral ? 'page' : undefined} onClick={() => { ultimaPagina = pagina; location.hash = '#painel/central' }}><Icone n="olho" t={15} /><span className="livro-central-rot">Central</span></button>}
      {/* dono 21/12: Pente-fino dos contratos e gastos, logo depois da página 3, com cadeado (não muda a numeração dos dados) */}
      {nDados > 0 && <button className="livro-num livro-cofre" title="Pente-fino dos contratos e gastos (exclusivo, com senha)" aria-label="Contratos: pente-fino exclusivo, abre com senha" onClick={() => { location.hash = '#pentefino' }}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg><span className="livro-dados-rot">Contratos</span></button>}
      {nDados > 0 && faixas.map(([ini, fim], fx) => <div key={ini} className="livro-dados">
        <button data-faixa={fx} className={'livro-num livro-dados-bt' + (pagina >= ini && pagina <= fim ? ' on' : '')} aria-haspopup="menu" aria-expanded={listaDados?.faixa === fx} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setListaDados((v) => (v?.faixa === fx ? null : { top: r.bottom + 8, left: r.left, faixa: fx })) }}>{rotuloFaixa([ini, fim])}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
        {listaDados?.faixa === fx && createPortal(<div className="livro-dados"><div className="livro-dados-lista" role="menu" style={{ top: listaDados.top, left: listaDados.left }}>
          {/* dono 23/12, 19h54: "tem que ficar dentro do dado público". Os números que pedem ação vêm antes dos assuntos */}
          {fx === 0 && <HojeNaLista area={area} ir={central ? (h) => { setListaDados(null); location.hash = h } : undefined} podeVer={(p) => paginasDados!.some((d) => d.id === p)} abrir={(i) => { setListaDados(null); escolheuNaLista(fx); pedirNumero(i); location.hash = '#dados/' + i.pagina }} />}
          <b>Escolha a página</b>
          {paginasDados!.slice(ini - PAGINAS - 1, fim - PAGINAS).map((d, k, lista) => { const n = ini + k; const novoAssunto = d.assunto && d.assunto !== lista[k - 1]?.assunto; return <Fragment key={d.id}>
            {novoAssunto && <small className="livro-assunto">{d.assunto}</small>}
            <button role="menuitem" className={n === pagina ? 'on' : ''} aria-current={n === pagina ? 'page' : undefined} onClick={() => { setListaDados(null); escolheuNaLista(fx); irPagina(n) }}><i>{n}</i><span>{d.nome}</span></button>
          </Fragment> })}
        </div></div>, document.body)}
      </div>)}
      <button className="livro-seta" disabled={pagina >= total} onClick={() => irPagina(pagina + 1)} aria-label="Próxima página">›</button>
      {!noTopo && botaoCheia()}
    </nav>
  )
  const naCima = (normal ? [] : cfg.topo ?? []).filter((id) => porId.has(id) && !ocultos.has(id))
  const barra = () => (
    <div className={'org-barra' + (editando ? ' on' : '')}>
        <div className={'topo-slot' + (naCima.length ? ' com' : '') + (arr?.cima ? ' alvo' : '')} data-topo-slot aria-label="Barra de cima: solte um bloco aqui">
          {naCima.map((id) => <div key={id} className={'peca topo-peca' + (arr?.id === id ? ' pega' : '') + (cfg.cores?.[id] ? ' com-cor' : '')} style={corEstilo(id)} data-peca={id} {...maos(id)}><div className="peca-corpo"><ProtecaoBloco titulo={porId.get(id)!.titulo}>{porId.get(id)!.no}</ProtecaoBloco></div><b className="peca-nome">{porId.get(id)!.titulo}</b><AjusteDeEspaco /></div>)}
          {!naCima.length && arr && <span className="topo-dica">Solte aqui para fixar na barra de cima</span>}
        </div>
        {!normal && !(slotPaginas && !cheio) && navPaginas()}
      {editando ? <>
        <span className="org-dica">Arraste pela alça <Ic d={ALCA} /> ou use as setas. Tirar pede a senha.</span>
        <button onClick={abrirAdicionar}><Ic d="M12 5v14M5 12h14" />Adicionar</button>
        <button onClick={() => { if (window.confirm("Voltar os blocos principais ao layout normal?")) mudarPainel((c) => ({ ...c, pos: {} })) }}>Restaurar posições</button>
        <button className="primario" onClick={() => setEditando(false)}>Pronto</button>
      </> : <>
        {botaoLayout}
        <button onClick={abrirAdicionar}><Ic d="M12 5v14M5 12h14" />Adicionar ao painel</button>
        {!normal && !travado && <button onClick={() => void abrirBanco()}><Ic d="M4 6h16M4 12h16M4 18h10M18 16v4M16 18h4" />Banco</button>}
      </>}
    </div>
  )
  const janela = <>{add && <AdicionarAoPainel fechar={() => setAdd(false)} todas={todas} nomeOrg={nomeOrg} coluna="lado" />}
    {gaveta && <GavetaBanco fechar={() => setGaveta(false)} pagina={pagina} total={total} serve={banco}
      telas={pecas.filter((p) => !p.fixa && !p.id.startsWith('bk-') && !p.id.startsWith('bloco-') && !['novo-cartao', 'complementos'].includes(p.id)).map((p) => ({ id: p.id, titulo: p.titulo, pagina: ocultos.has(p.id) ? 0 : lat.has(p.id) || noTopo.has(p.id) ? pagina : paginaDe(p.id) }))}
      porTela={(id, n) => mudarPainel((x) => ({ ...x, ocultos: (x.ocultos ?? []).filter((o) => o !== id), pagina2: (x.pagina2 ?? []).filter((y) => y !== id), paginas: { ...(x.paginas ?? {}), [id]: n } }))}
      tirarTela={(id) => { const p = porId.get(id); if (p) void tirar(p) }}
      pecas={todasPecas.filter((p) => !ocultos.has(p.id) && paginaDe(p.id) === pagina).map((p) => ({ id: p.id, titulo: p.titulo }))} />}
    {apresenta && <div className="bk-apresenta">Modo apresentação · toque para parar</div>}</>

  // um bloco maximizado: só ele na tela
  const max = !normal && cfg.max && porId.get(cfg.max)
  // altura de cada bloco: puxar a borda de baixo (02/12, pedido do dono: o bloco se adapta ao tamanho que eu puxar)
  const [alturaViva, setAlturaViva] = useState<{ id: string; h: number } | null>(null)
  const alturaDe = (id: string) => (travado ? undefined : alturaViva?.id === id ? alturaViva.h : cfg.alturas?.[id])
  const salvarAltura = (id: string, h: number | undefined) => mudarPainel((x) => { const a = { ...(x.alturas ?? {}) }; if (h) a[id] = h; else delete a[id]; return { ...x, alturas: a } })
  const redimensionar = (e: React.PointerEvent, id: string) => {
    e.stopPropagation(); e.preventDefault()
    const peca = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-peca]'); if (!peca) return
    const y0 = e.clientY, h0 = peca.getBoundingClientRect().height
    let h = h0
    const m = (ev: PointerEvent) => { ev.preventDefault(); h = Math.max(96, Math.round(h0 + ev.clientY - y0)); setAlturaViva({ id, h }) }
    const trava = (ev: TouchEvent) => ev.preventDefault()
    const f = () => {
      removeEventListener('pointermove', m); removeEventListener('pointerup', f); removeEventListener('pointercancel', f); removeEventListener('touchmove', trava)
      setAlturaViva(null); if (Math.abs(h - h0) > 4) salvarAltura(id, h)
    }
    addEventListener('pointermove', m, { passive: false }); addEventListener('pointerup', f); addEventListener('pointercancel', f); addEventListener('touchmove', trava, { passive: false })
  }
  // ganchos antes do "if (max) return": com um bloco maximizado o React quebrava (erro #300)
  useEffect(() => { document.body.classList.toggle('arrastando-bloco', Boolean(arr)); return () => document.body.classList.remove('arrastando-bloco') }, [arr])
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  // numeração das páginas na barra mais alta do app (dono 08/12)
  const [slotPaginas, setSlotPaginas] = useState<HTMLElement | null>(null)
  useEffect(() => { setSlotPaginas(document.getElementById('paginas-slot')) }, [comBarras, inicio])
  // dono 22/12: voltando de um dado escolhido na lista, a lista abre de novo no mesmo lugar
  useEffect(() => {
    if (!slotPaginas || naDados) return
    const t = setTimeout(() => { const f = pegarListaParaReabrir(); if (f != null) slotPaginas.querySelector<HTMLElement>(`[data-faixa="${f}"]`)?.click() }, 80)
    return () => clearTimeout(t)
  }, [slotPaginas, naDados])
  const [slotCheia, setSlotCheia] = useState<HTMLElement | null>(null)
  useEffect(() => { setSlotCheia(document.getElementById('cheia-slot')) }, [comBarras, inicio])
  // dono 21/12: a contagem nunca passa por cima do sino; se não couber, ela se aperta em degraus (1 a 5).
  // dono 23/12 (foto): "97 a 98" ficou por baixo de "Apresentações". A conta só era refeita quando a janela mudava de tamanho;
  // agora também quando a própria contagem ou os botões do lado mudam (letra que chega depois, botão que aparece, página nova).
  useEffect(() => {
    const sl = slotPaginas, barra = sl?.parentElement; if (!sl || !barra || normal || cheio) return
    const ajustar = () => {
      for (let d = 0; d <= 5; d++) { sl.dataset.aperto = barra.dataset.aperto = String(d); if (sl.scrollWidth <= sl.clientWidth + 1) return }
    }
    ajustar()
    const ro = new ResizeObserver(ajustar)
    for (const el of [barra, sl, sl.querySelector('.livro-nav'), barra.querySelector('.topo-acoes')]) if (el) ro.observe(el)
    return () => { ro.disconnect(); delete sl.dataset.aperto; delete barra.dataset.aperto }
  }, [slotPaginas, normal, cheio, total, pagina])
  useEffect(() => { setSlot(document.getElementById('lateral-slot')) }, [comBarras, inicio])
  if (max && !inicio) return (
    <div className={classe + ' mesa-maximizada'}>
      <div className="org-barra max">
        <b className="org-max-t">{max.titulo}</b>
        <button onClick={() => mudarPainel((x) => ({ ...x, max: undefined }))}><Ic d={MIN} />Voltar ao painel</button>
      </div>
      <div className="peca peca-max" data-peca={max.id}><ProtecaoBloco titulo={max.titulo}>{max.no}</ProtecaoBloco></div>
      {depois}{janela}{janelaLixo}
    </div>
  )

  // segurar e arrastar: as mesmas mãos para os blocos do painel e os da barra lateral
  const maos = (id: string) => (travado ? {} : {
    onPointerDown: (e: React.PointerEvent) => {
      if (editando || e.button > 0 || (e.target as HTMLElement).closest('input,select,textarea,.peca-max-b')) return
      soltarPress()
      const t = window.setTimeout(() => { arrastouRef.current = true; pressRef.current = null; setArr({ id }); try { navigator.vibrate?.(30) } catch { /* sem vibração */ } }, 400)
      pressRef.current = { id, x: e.clientX, y: e.clientY, t }
      acompanhar(e.clientX, e.clientY, id)
    },
    onPointerMove: (e: React.PointerEvent) => { const pr = pressRef.current; if (pr && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > 8) { soltarPress(); if (e.pointerType === 'mouse') { arrastouRef.current = true; setArr({ id }) } } },
    onDragStart: (e: React.DragEvent) => e.preventDefault(),
    onPointerUp: soltarPress, onPointerCancel: soltarPress,
    onClickCapture: (e: React.MouseEvent) => { if (arrastouRef.current) { arrastouRef.current = false; e.preventDefault(); e.stopPropagation() } },
    onContextMenu: (e: React.MouseEvent) => { if (pressRef.current || arr) e.preventDefault() },
  }) as Partial<React.HTMLAttributes<HTMLDivElement>>
  const naBarra = (cfg.lateral ?? []).filter((id) => porId.has(id) && !ocultos.has(id))
  const quantos = COLS.reduce((n, c) => n + colunas[c].filter(mostra).length, 0)
  let pos = 0
  // Páginas 2 e 3 em cena: os mesmos blocos, na mesma ordem e com a cor que a pessoa escolheu
  const quadroPalco: QuadroPalco | undefined = noPalco ? palco : inicioDado && verBlocos && quadroInicio && !normal ? { ...quadroInicio, layout: LAYOUTS_DO_ESTILO[estilo].paginas, botaoLayout, voltar: () => setVerBlocos(false) } : undefined
  const abrirBanco = async () => { if (await senhaDoPainel('Abrir o Banco do painel.')) setGaveta(true) }
  const ferramentas: Ferramentas = { paginas: normal ? null : navPaginas(true), quantos, adicionar: () => { if (inicioDado) setVerBlocos(true); void abrirAdicionar() }, banco: normal || travado ? undefined : () => { if (inicioDado) setVerBlocos(true); void abrirBanco() },
    verBlocos: inicioDado && !normal ? () => setVerBlocos(true) : undefined, arrumar: travado ? undefined : setArrumando, sairDoFoco: foco ? () => mudarPainel((c) => ({ ...c, foco: undefined })) : undefined }
  const cenaDoPalco = () => <Palco quadro={quadroPalco!} pagina={pagina} ir={(h) => { ultimaPagina = pagina; location.hash = h }}
    blocos={COLS.flatMap((c) => colunas[c].filter(mostra)).map((id) => { const p = porId.get(id)!; const cor = CORES_BLOCO.find((c) => c.id === cfg.cores?.[id]); return { id, titulo: p.titulo, estilo: cor ? corEstilo(id) : undefined, cor: cor?.fundo.match(/#\w+/)?.[0], no: <CorpoComEfeitos ef={banco ? cfg.efeitos?.[id] : undefined}><ProtecaoBloco titulo={p.titulo}>{p.no}</ProtecaoBloco></CorpoComEfeitos> } })}
    outros={todasPecas.filter((p) => !p.fixa && !ocultos.has(p.id) && !lat.has(p.id) && !noTopo.has(p.id) && paginaDe(p.id) !== pagina).map((p) => ({ id: p.id, titulo: p.titulo, pagina: paginaDe(p.id) }))}
    trazer={(id) => levarPara(id, pagina)} />
  return (
    <div ref={mesaRef} className={classe + (cheioMesa ? ' painel-cheio-mesa' : '') + (editando ? ' organizando' : '') + (arr ? ' arrastando' : '') + (banco && !normal && cfg.layout ? ' lay-' + cfg.layout : '') + (foco ? ' com-foco' : '') + ' livro-' + (vindoDe < pagina ? 'prox' : vindoDe > pagina ? 'ant' : 'fica')}
      onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('[data-peca],button,a,input,select,textarea')) folha.current = { x: e.clientX, y: e.clientY } }}
      onPointerUp={(e) => { const f = folha.current; folha.current = null; if (!f || arr || travado) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) irPagina(pagina + (dx < 0 ? 1 : -1)) }}
      onTouchStart={(e) => { if (!arr && !pressRef.current) toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }}
      onTouchEnd={(e) => { const t = toque.current; toque.current = null; if (!t || arr || arrastouRef.current || travado) return; const c = e.changedTouches[0]; const dx = c.clientX - t.x, dy = c.clientY - t.y; if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) irPagina(pagina + (dx < 0 ? 1 : -1)) }}
      onWheel={(e) => { if (travado || Math.abs(e.deltaX) < 2 * Math.abs(e.deltaY)) return; giro.current += e.deltaX; if (Math.abs(giro.current) > 160) { const d = giro.current > 0 ? 1 : -1; giro.current = 0; irPagina(pagina + d) } }}>
      {arr && pagina > 1 && <div className={'zona-pagina esq' + (arr.zona === -1 ? ' on' : '')} data-zona="-1" style={{ left: (mesaRef.current?.getBoundingClientRect().left ?? 0) + 8 }}>← Página {pagina - 1}</div>}
      {arr && pagina < PAGINAS && <div className={'zona-pagina dir' + (arr.zona === 1 ? ' on' : '')} data-zona="1">Página {pagina + 1} →</div>}
      {slot && naBarra.length > 0 && createPortal(<div className="lat-pecas">{naBarra.map((id) => <div key={id} className={'peca lat-peca' + (arr?.id === id ? ' pega' : '') + (cfg.cores?.[id] ? ' com-cor' : '')} style={corEstilo(id)} data-peca={id} {...maos(id)}><div className="peca-corpo"><ProtecaoBloco titulo={porId.get(id)!.titulo}>{porId.get(id)!.no}</ProtecaoBloco></div><b className="peca-nome">{porId.get(id)!.titulo}</b><AjusteDeEspaco /></div>)}</div>, slot)}
      {antes}
      {!naDados && !naCentral && !inicio && barra()}
      {(naDados || naCentral) && cheioMesa && <div className="org-barra">{navPaginas()}</div>}
      {!normal && slotPaginas && !cheio && createPortal(navPaginas(true), slotPaginas)}
      {!normal && slotPaginas && slotCheia && !cheio && !inicio && createPortal(botaoCheia(true), slotCheia)}
      {foco && !inicio && <div className="bk-foco-faixa">◎ Foco: só o que pede ação agora está na tela.<button type="button" onClick={() => mudarPainel((c) => ({ ...c, foco: undefined }))}>Sair do foco</button></div>}
      {quadroPalco ? <FerramentasDaCena value={ferramentas}>{cenaDoPalco()}</FerramentasDaCena> : inicioDado ? <FerramentasDaCena value={ferramentas}>{inicioDado}</FerramentasDaCena> : naCentral ? <div className="pagina-dados pagina-central">{central}</div> : naDados ? <div className="pagina-dados"><ProtecaoBloco titulo={paginaDados?.nome} chave={paginaDados?.id}>{paginaDados?.no}</ProtecaoBloco></div> : COLS.map((c) => (
        <div key={c} className={'mesa-col mesa-' + c + (colClasse?.[c] ? ' ' + colClasse[c] : '') + (arr?.col === c && !arr.alvo ? ' alvo-col' : '')} data-col={c}>
          {c === 'meio' && quantos === 0 && <p className="dica pagina-vazia">Página {pagina} em branco. Segure um bloco em outra página e solte na borda “Página {pagina} →” ou “← Página {pagina}”.</p>}
          {colunas[c].filter(mostra).map((id) => {
            const p = porId.get(id)!; const k = pos++
            return (
              <div key={id} className={'peca' + (arr?.id === id ? ' pega' : '') + (arr?.alvo === id && arr.id !== id ? (arr.depois ? ' alvo-baixo' : ' alvo') : '') + (alturaDe(id) ? ' com-altura' : '') + (cfg.cores?.[id] ? ' com-cor' : '')} data-peca={id}
                style={{ ...(alturaDe(id) ? { height: alturaDe(id) } : {}), ...corEstilo(id) }}
                {...maos(id)}
                onClick={(e) => { if (editando) return; const h = (e.target as HTMLElement).closest('h2'); if (h && !(e.target as HTMLElement).closest('button,a,[role=button]')) maximizar(id) }}>
                {editando ? (
                  <div className="peca-ed">
                    <button className="peca-alca" aria-label={'Arrastar ' + p.titulo} onPointerDown={(e) => { e.preventDefault(); setArr({ id }) }}><Ic d={ALCA} /></button>
                    <b>{p.titulo}</b>
                    <button aria-label="Subir" disabled={k === 0} onClick={() => passo(id, -1)}><Ic d="M12 19V5M6 11l6-6 6 6" /></button>
                    <button aria-label="Descer" disabled={k === quantos - 1} onClick={() => passo(id, 1)}><Ic d="M12 5v14M6 13l6 6 6-6" /></button>
                    {!p.fixa && <button className="peca-tira" aria-label={'Tirar ' + p.titulo} onClick={() => void tirar(p)}><Ic d="M6 6l12 12M18 6L6 18" /></button>}
                  </div>
                ) : <>
                  <div className="peca-ctl">
                  {chaveDaPeca(id) && <Ajuda chave={chaveDaPeca(id)} className="peca-ajuda-b" />}
                  {!travado && <button className="peca-cor-b" aria-label={'Mudar a cor de ' + p.titulo} title="Mudar a cor" style={cfg.cores?.[id] ? { background: CORES_BLOCO.find((c) => c.id === cfg.cores![id])?.fundo } : undefined} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); setCorDe(corDe === id ? '' : id) }} />}
                  <button className="peca-max-b" aria-label={'Maximizar ' + p.titulo} title="Maximizar" onClick={(e) => { e.stopPropagation(); maximizar(id) }}><Ic d={MAX} /></button>
                  </div>
                  <b className="peca-nome">{p.titulo}</b>
                  {corDe === id && <div className="peca-cores" role="menu" aria-label="Cor do bloco" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
                    {CORES_BLOCO.map((c) => <button key={c.id} role="menuitemradio" aria-checked={cfg.cores?.[id] === c.id} aria-label={c.nome} title={c.nome} style={{ background: c.fundo }} className={cfg.cores?.[id] === c.id ? 'on' : ''} onClick={() => { mudarPainel((x) => ({ ...x, cores: { ...(x.cores ?? {}), [id]: c.id } })); setCorDe('') }} />)}
                    <button className="peca-cores-tira" onClick={() => { mudarPainel((x) => { const k = { ...(x.cores ?? {}) }; delete k[id]; return { ...x, cores: k } }); setCorDe('') }}>Padrão</button>
                  </div>}
                </>}
                
                  <CorpoComEfeitos ef={banco ? cfg.efeitos?.[id] : undefined}><ProtecaoBloco titulo={p.titulo}>{p.no}</ProtecaoBloco></CorpoComEfeitos>
                  <AjusteDeEspaco />
                  {!travado && <div className="peca-redim" role="separator" aria-orientation="horizontal" aria-label={'Mudar altura de ' + p.titulo} title="Puxe para mudar a altura · toque duas vezes para voltar ao normal"
                    onPointerDown={(e) => redimensionar(e, id)} onDoubleClick={(e) => { e.stopPropagation(); salvarAltura(id, undefined) }} />}
              </div>
            )
          })}
          {editando && c === 'lado' && ocultos.size > 0 && (
            <section className="bloco org-tirados">
              <h2>Blocos tirados</h2>
              {[...ocultos].filter((id) => porId.has(id)).map((id) => <button key={id} className="fo-l" onClick={() => devolver(id)}><span><b>{porId.get(id)!.titulo}</b><small>Toque para colocar de volta</small></span><i aria-hidden="true">＋</i></button>)}
            </section>
          )}
        </div>
      ))}
      {arrumando && porId.get(arrumando) && <ArrumarBloco titulo={porId.get(arrumando)!.titulo} cores={CORES_BLOCO} cor={cfg.cores?.[arrumando]} pagina={pagina} paginas={PAGINAS} fechar={() => setArrumando('')}
        mudarCor={(c) => mudarPainel((x) => { const k = { ...(x.cores ?? {}) }; if (c) k[arrumando] = c; else delete k[arrumando]; return { ...x, cores: k } })}
        irPara={(n) => { levarPara(arrumando, n); setArrumando('') }} passo={(d) => passo(arrumando, d)}
        tirar={porId.get(arrumando)!.fixa ? undefined : () => { const p = porId.get(arrumando)!; setArrumando(''); void tirar(p) }} />}
      {depois}{janela}{janelaLixo}
    </div>
  )
}
