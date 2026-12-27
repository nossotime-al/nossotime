import { abrirTimi, BotaoTimi } from '../Assessor'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { onValue } from 'firebase/database'
import { Icone } from '../../icones'
import { cobrar, editarItem } from '../../lib/dados'
import { no } from '../../lib/firebase'
import { temCentral } from '../../lib/central'
import { BotaoVigiar, vigiaDoItem } from '../NaCentral'
import { atasParaFazer } from '../../lib/ata'
import * as I from '../../lib/inicio'
import { tomDoPrazo } from '../../lib/tomDoNumero'
import { ESTILOS, escolherEstilo, escolherEstiloCentral, INICIO_DO_ESTILO, LAYOUTS_DO_ESTILO, naCentral, useEstilo, useEstiloDaqui, type Layouts } from '../../lib/estilo'
import { comBlocos, escolherLayoutInicio, LAYOUTS_INICIO, telaDeCelular, type LayoutInicio } from '../../lib/layoutInicio'
import type { Item, Membro, Reuniao } from '../../lib/modelo'
import { abrirFolha } from '../Folha'
import { BarraDaCena, BotoesDoPainel } from './Barra'
import { useFerramentas } from './ferramentas'
import { MINIS } from './minis'
import { criarCena, type Cena, type Vista } from './cena'
import { BotaoVideo } from '../BotaoVideo'
import './inicio.css'
import './palco.css'
import { Ajuda } from '../Ajuda'

/*
 * Página principal em tela cheia (dono 24/12: "tela cheia, igual a central... me surpreenda"; 0h50 "faça esse").
 * Três desenhos com os mesmos comandos: Estrada (padrão), Origem e Um por vez. Cartões é o painel de antes.
 * As barras do app somem e voltam no botão de menu. Nada aqui rola: o que não cabe vira "Mais N".
 */
const DIA = 864e5, FUSO = 'America/Maceio'
const hora = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: 'numeric', minute: '2-digit' })
const primeiro = (n?: string) => (n ?? '').trim().split(/\s+/)[0] ?? ''

export type QuadroInicio = {
  layout: LayoutInicio
  /** as barras do app estão à mostra? */
  /** abre o menu inteiro */
  menu: () => void
  sino: ReactNode
}

/** Janela por cima de tudo, também da barra de baixo do celular. */
export const porCima = (no: ReactNode, celular = false) => createPortal(<div className={'ini-solta ini' + (celular ? ' ini-cel' : '')}>{no}</div>, document.body)

/* ---------- botão e janela do Layout: sempre à vista, em todos os layouts ---------- */
export const MINI: Record<LayoutInicio, ReactNode> = {
  estrada: <><path d="M50 8L16 60M58 8L92 60" className="l" /><path d="M54 14L30 52" className="r g" /><path d="M54 14L54 30" className="a m" /><path d="M54 12L74 36" className="v m" /><path d="M8 40H100" className="t" /></>,
  origem: <><path d="M10 14C40 14 36 32 64 32" className="r g" /><path d="M10 32H64M10 50C40 50 40 34 64 34" className="a m" /><rect x="66" y="20" width="32" height="24" rx="5" className="tc" /></>,
  um: <><rect x="10" y="11" width="72" height="8" rx="3" className="tc" /><rect x="10" y="23" width="50" height="6" rx="3" className="rc" /><path d="M12 47H68" className="z m" /><path d="M68 47H96" className="r g" /></>,
  orbita: MINIS.orbita, degraus: MINIS.degraus, cidade: MINIS.cidade, capa: MINIS.capa,
  palco: <><path d="M53 8L22 62M55 8L86 62" className="l" /><path d="M54 8V62" className="z g" /><path d="M6 22L26 26V44L6 50ZM102 22L82 26V44L102 50Z" className="tc" /><rect x="32" y="13" width="44" height="38" rx="5" className="cc" /></>,
  mural: <><path d="M0 18H108M0 34H108M0 50H108" className="z m" />{[[7, 9, 28, 20], [7, 34, 28, 22], [40, 9, 28, 30], [40, 44, 28, 12], [73, 9, 28, 14], [73, 28, 28, 28]].map(([x, y, w, h]) => <rect key={x + '-' + y} x={x} y={y} width={w} height={h} rx="4" className="cc" />)}</>,
  indice: <><path d="M36 31H62" className="z g" /><path d="M32 16C50 16 48 28 62 28M34 47C50 47 48 36 62 36" className="z" /><rect x="8" y="12" width="22" height="6" rx="3" className="tc" /><rect x="8" y="27" width="30" height="8" rx="3" className="rc" /><rect x="8" y="44" width="24" height="6" rx="3" className="tc" /><rect x="60" y="9" width="40" height="46" rx="5" className="cc" /></>,
  cartoes: <>{[[8, 9, 20], [40, 9, 28], [72, 9, 16], [8, 33, 22], [40, 41, 14], [72, 29, 26]].map(([x, y, h]) => <rect key={x + '-' + y} x={x} y={y} width="27" height={h} rx="4" className="cc" />)}</>,
}
export function BotaoLayout({ layout, icone }: { layout: LayoutInicio; icone?: boolean }) {
  return <EscolherLayout tela="inicio" atual={layout} opcoes={icone ? LAYOUTS_INICIO.filter((l) => !comBlocos(l.id)) : LAYOUTS_INICIO} mini={MINI} escolher={escolherLayoutInicio} icone={icone} />
}
/**
 * O botão Layout de todas as telas. Na Central ele troca só a Central. Nas outras, no computador, troca o estilo do aplicativo, com o desenho de como esta tela fica em cada um
 * (dono 24/12 9h39: "quando você estiver num estilo escolhido, você só vê aquele estilo"). São dez, e cada um vale em todas as páginas (10h52: "para não deixar a página incompleta").
 * No celular não aparece: lá o app é o de sempre (dono 24/12 10h43).
 */
export function EscolherLayout<K extends keyof Layouts>({ tela, atual, opcoes, mini, escolher, icone, antes }: { tela: K; atual: Layouts[K]; opcoes: { id: Layouts[K]; nome: string; dica: string }[]; mini: Record<Layouts[K], ReactNode>; escolher: (l: Layouts[K]) => void; icone?: boolean; /** o que fechar antes de trocar */ antes?: () => void }) {
  const [aberto, setAberto] = useState(false), estilo = useEstiloDaqui(), soCentral = naCentral()
  useEffect(() => {
    if (!aberto) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false) }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [aberto])
  if (telaDeCelular()) return null
  const daPagina = tela === 'inicio' && estilo !== 'cockpit' ? opcoes.filter((o) => (INICIO_DO_ESTILO[estilo] as string[]).includes(o.id)) : []
  // só aparece no estilo que tem mais de uma arrumação da página principal
  const daTela = daPagina.length > 1 ? daPagina : []
  const nome = soCentral ? 'Layout da Central' : 'Estilo do aplicativo'
  return <>
    <button type="button" data-visita="layout" className={'ini-bt ini-bt-layout' + (icone ? ' so-icone' : '')} aria-haspopup="dialog" aria-expanded={aberto} aria-label={'Layout: ' + nome.toLowerCase()} title={nome} onClick={() => setAberto(true)}><Icone n="layout" t={19} />{!icone && <span>Layout</span>}</button>
    {aberto && porCima(<div className="ini-veu alto" onClick={() => setAberto(false)}>
      <div className="ini-janela ini-escolha" role="dialog" aria-label={nome} onClick={(e) => e.stopPropagation()}>
        <header><b>{nome}</b><button type="button" className="ini-x" aria-label="Fechar" onClick={() => setAberto(false)}><Icone n="fechar" t={20} /></button></header>
        <>
          <p className="ini-sub">{soCentral ? 'Muda só a Central e fica até você trocar. As outras páginas continuam como estão.' : 'Vale em todas as telas e fica até você trocar. A Central tem o layout dela.'}</p>
          <div className="ini-ops" role="radiogroup" aria-label={nome}>
            {ESTILOS.map((e) => (
              <button key={e.id} type="button" role="radio" aria-checked={estilo === e.id} className={'ini-op' + (estilo === e.id ? ' on' : '')} onClick={() => { setAberto(false); antes?.(); (soCentral ? escolherEstiloCentral : escolherEstilo)(e.id) }}>
                <svg viewBox="0 0 108 64" aria-hidden="true">{mini[LAYOUTS_DO_ESTILO[e.id][tela]]}</svg>
                <b>{e.nome}</b><small>{(soCentral && opcoes.find((o) => o.id === LAYOUTS_DO_ESTILO[e.id][tela])?.dica) || e.dica}</small>
              </button>
            ))}
          </div>
        </>
        {daTela.length > 0 && <div className="ini-arruma" role="radiogroup" aria-label="Página principal, no mesmo estilo">
          <span>Página principal, no mesmo estilo</span>
          {daTela.map((l) => <button key={l.id} type="button" role="radio" aria-checked={atual === l.id} title={l.dica} className={'ini-bt' + (atual === l.id ? ' cheio' : '')} onClick={() => { setAberto(false); antes?.(); escolher(l.id) }}>{l.nome}</button>)}
        </div>}
        {!icone && <a className="ini-cores" href="#ajustes/cores" onClick={() => setAberto(false)}><Icone n="config" t={18} />Mudar as cores do app</a>}
      </div>
    </div>, icone)}
  </>
}
/** Os dez estilos: cada um vale para o aplicativo inteiro e fica até a pessoa trocar. Também no menu e em Configurações. */
export function EscolherEstilo({ depois }: { depois?: () => void }) {
  const estilo = useEstilo()
  if (telaDeCelular()) return null
  return (
    <div className="ini-estilos" role="radiogroup" aria-label="Estilo do aplicativo inteiro">
      {ESTILOS.map((e) => <button key={e.id} type="button" role="radio" aria-checked={estilo === e.id} className={'ini-est' + (estilo === e.id ? ' on' : '')} onClick={() => { depois?.(); escolherEstilo(e.id) }}><b>{e.nome}</b><small>{e.dica}</small></button>)}
    </div>
  )
}

/** 1, 2 e 3 à mão, também com as barras do app escondidas. */
export function NavPaginas({ pagina, ir }: { pagina: number; ir: (h: string) => void }) {
  return <nav className="ini-paginas" aria-label="Páginas">{[1, 2, 3].map((n) => <button key={n} type="button" className={n === pagina ? 'on' : ''} aria-label={`Página ${n}`} title={`Página ${n}`} aria-current={n === pagina ? 'page' : undefined} onClick={() => ir(n === 1 ? '#painel' : '#painel/' + n)}>{n}</button>)}</nav>
}

/* ---------- cobrar e dar mais prazo sem sair da tela ---------- */
export type Agir = { tipo: 'cobrar' | 'prazo'; itens: Item[]; nome?: string }
export function JanelaAgir({ a, eu, agora, fechar }: { a: Agir; eu: Membro; agora: number; fechar: (feito?: string) => void }) {
  const cobrando = a.tipo === 'cobrar', um = a.itens[0]
  const [texto, setTexto] = useState(cobrando ? (um.prazo < agora ? 'O prazo venceu. Me dê um retorno, por favor.' : 'Como está o andamento? Me dê um retorno, por favor.') : '')
  const [data, setData] = useState('')
  const [erro, setErro] = useState(''), [indo, setIndo] = useState(false)
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])
  const noDia = (base: number, n: number) => new Date(Math.max(base, agora) + n * DIA).toLocaleDateString('en-CA', { timeZone: FUSO })
  const enviar = async () => {
    setIndo(true); setErro('')
    let feitas = 0
    try {
      if (cobrando) { for (const i of a.itens) { await cobrar(i, eu, texto); feitas++ }; return fechar(a.itens.length > 1 ? `${I.maiuscula(I.extenso(a.itens.length, 'f'))} cobranças enviadas.` : 'Cobrança enviada.') }
      if (!data) throw new Error('Escolha a nova data.')
      // mantém a hora do prazo de antes; Maceió é UTC-3 o ano todo
      const h = new Date(um.prazo).toLocaleTimeString('en-GB', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' })
      const novo = Date.parse(`${data}T${h}:00-03:00`)
      if (novo <= Math.max(um.prazo, Date.now())) throw new Error('A nova data tem que ser depois do prazo de hoje.')
      await editarItem(um, eu, { prazo: novo }, texto)
      fechar(`Novo prazo: ${I.dataCurta(novo)}.`)
    } catch (e) { setErro((feitas ? `${feitas} de ${a.itens.length} enviadas. ` : '') + ((e as Error).message || 'Não deu para enviar agora.')); setIndo(false) }
  }
  return porCima(
    <div className="ini-veu" onClick={() => fechar()}>
      <form className="ini-janela ini-agir" role="dialog" aria-label={cobrando ? 'Cobrar' : 'Dar mais prazo'} onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); void enviar() }}>
        <header><b>{cobrando ? `Cobrar ${a.nome || 'a equipe'}` : 'Dar mais prazo'}</b><button type="button" className="ini-x" aria-label="Fechar" onClick={() => fechar()}><Icone n="fechar" t={20} /></button></header>
        <p>{a.itens.map((i) => i.titulo).join(' · ')}</p>
        {!cobrando && <>
          <label>Nova data<input type="date" value={data} min={noDia(um.prazo, 1)} onChange={(e) => setData(e.target.value)} /></label>
          <div className="ini-atalhos">{[3, 7, 15].map((n) => <button key={n} type="button" aria-pressed={data === noDia(um.prazo, n)} onClick={() => setData(noDia(um.prazo, n))}>Mais {n} dias</button>)}</div>
        </>}
        <label>{cobrando ? 'Mensagem' : 'Motivo'}<textarea rows={3} autoFocus={cobrando} value={texto} placeholder={cobrando ? '' : 'Fica no histórico e a equipe recebe.'} onChange={(e) => setTexto(e.target.value)} /></label>
        {erro && <p className="ini-erro" role="alert">{erro}</p>}
        <button type="submit" className="ini-bt forte cheio" disabled={indo || !texto.trim()} aria-busy={indo}>{indo ? 'Enviando…' : cobrando ? (a.itens.length > 1 ? `Enviar ${I.extenso(a.itens.length, 'f')} cobranças` : 'Enviar cobrança') : 'Salvar novo prazo'}{cobrando ? <Ajuda chave="g1-cobrar-enviar" /> : <Ajuda chave="g1-prazo-salvar" />}</button>
      </form>
    </div>
  )
}

/* ---------- próximo compromisso (reuniões da pessoa e agenda oficial) ---------- */
type Compromisso = { k: string; em: number; t: string; local: string; viva: boolean; abrir: () => void }
export function useAgenda(eu: Membro, reunioes: Reuniao[], agora: number, ir: (h: string) => void): Compromisso[] {
  const [oficial, setOficial] = useState<{ id: string; titulo: string; quando: number; local?: string }[]>([])
  useEffect(() => onValue(no('agenda'), (s) => setOficial(Object.entries((s.val() ?? {}) as Record<string, { titulo: string; quando: number; local?: string }>).map(([id, x]) => ({ ...x, id }))), () => setOficial([])), [])
  return useMemo(() => {
    const minha = (r: Reuniao) => r.criador === eu.id || (r.participantes?.[eu.id] && r.participantes[eu.id].status !== 'recusado')
    // reunião esquecida aberta há mais de 12 horas não aparece como "agora" (mesma regra da Sala)
    const l: Compromisso[] = [
      ...reunioes.filter((r) => minha(r) && r.status !== 'encerrada' && (r.status === 'ativa' ? r.quando > agora - DIA / 2 : r.quando > agora - 36e5)).map((r) => ({ k: 'r' + r.id, em: r.quando, t: r.assunto, local: r.local || (r.link ? 'online' : ''), viva: r.status === 'ativa', abrir: () => (r.status === 'ativa' ? ir('#reuniao/' + r.id) : abrirFolha({ tipo: 'reuniao', r })) })),
      ...oficial.filter((c) => c.quando > agora - 36e5).map((c) => ({ k: 'o' + c.id, em: c.quando, t: c.titulo, local: c.local ?? '', viva: false, abrir: () => ir('#reunioes') })),
    ]
    return l.sort((a, b) => Number(b.viva) - Number(a.viva) || a.em - b.em)
  }, [reunioes, oficial, agora, eu.id])
}

export function Inicio({ quadro, eu, itens, membros, reunioes, ir, celular, palavra, pct, entregas7, podeMandar, pedidos, verPedidos, avisos, central }: {
  quadro: QuadroInicio; eu: Membro; /** abertos que esta tela mostra (do chefe: só o que é dele) */ itens: Item[]; membros: Membro[]; reunioes: Reuniao[]
  ir: (h: string) => void; celular: boolean; palavra: I.Palavra; pct: number; entregas7: number
  /** pode cobrar e mudar o prazo do que não foi a própria pessoa que criou */
  podeMandar: boolean
  pedidos: number; verPedidos: () => void; /** alertas dos dados, no celular dos chefes */ avisos?: ReactNode; /** vê a Central (dono 25/12) */ central?: boolean
}) {
  const vista = (quadro.layout === 'cartoes' || comBlocos(quadro.layout) ? 'estrada' : quadro.layout) as Vista, f = useFerramentas()
  const raiz = useRef<HTMLDivElement>(null), cena = useRef<Cena | null>(null)
  const [agora, setAgora] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 6e4); return () => clearInterval(t) }, [])
  const [tam, setTam] = useState({ w: innerWidth, h: innerHeight, alto: innerHeight })
  const [puxa, setPuxa] = useState(0), [dia, setDia] = useState(0), [escondidos, setEscondidos] = useState(0)
  const [agir, setAgir] = useState<Agir | null>(null), [feito, setFeito] = useState(''), [verAvisos, setVerAvisos] = useState(false)
  useEffect(() => { if (!feito) return; const t = setTimeout(() => setFeito(''), 5000); return () => clearTimeout(t) }, [feito])

  // altura: da posição onde a tela começa até o fim (ou até a barra de baixo, no celular). Nada rola.
  useLayoutEffect(() => {
    const el = raiz.current!
    const f = () => {
      const r = el.getBoundingClientRect(), z = r.width / (el.clientWidth || 1) || 1
      const dock = celular ? document.querySelector('.app > .dock')?.getBoundingClientRect() : undefined
      const baixo = dock && dock.height && dock.top > innerHeight / 2 ? dock.top : innerHeight
      const alto = Math.max(420, Math.floor((baixo - r.top - scrollY) / z))
      setTam((t) => (t.w === el.clientWidth && t.alto === alto ? t : { w: el.clientWidth, h: innerHeight, alto }))
    }
    f(); const ro = new ResizeObserver(f); ro.observe(document.body); if (el.parentElement) ro.observe(el.parentElement)
    addEventListener('resize', f); const t = setTimeout(f, 400)
    return () => { ro.disconnect(); removeEventListener('resize', f); clearTimeout(t) }
  }, [celular])

  const u = celular ? 1 : Math.max(0.85, Math.min(tam.w / 1440, tam.alto / 810, 2.2))
  const vagas = celular ? Math.max(3, Math.min(8, Math.floor((tam.alto - 290) / 54))) : Math.max(4, Math.min(8, 2 * Math.floor((tam.w / 2 - 90 * u) / (176 * Math.max(u * 0.985, tam.w / 1440)) + 0.5)))
  const fila = useMemo(() => I.emOrdem(itens), [itens])
  const mostra = useMemo(() => I.naCena(itens, agora, vagas), [itens, agora, vagas])
  const [atualId, setAtualId] = useState('')
  const atual = fila.find((i) => i.id === atualId) ?? fila[0]
  const pos = atual ? fila.indexOf(atual) : 0
  const naTela = useMemo(() => (atual && !mostra.includes(atual) ? [...mostra, atual] : mostra), [mostra, atual])
  const compromissos = useAgenda(eu, reunioes, agora, ir)

  // ---------- cena
  // nasce antes de receber os dados (useLayoutEffect, como eles): ao voltar de outra tela os dados já estão prontos e não chegam de novo
  useLayoutEffect(() => {
    const c = criarCena(raiz.current!, celular, { dia: setDia, escondidos: setEscondidos }); cena.current = c
    return () => { c.fim(); cena.current = null }
  }, [celular])
  const nos = useMemo(() => I.origens(itens, membros, agora, celular ? 4 : tam.alto < 620 ? 4 : 5), [itens, membros, agora, celular, tam.alto])
  const gs = useMemo(() => I.grupos(itens, agora), [itens, agora])
  const assina = naTela.map((i) => i.id + i.prazo + i.titulo).join() + '|' + atual?.id + '|' + nos.map((n) => n.k + n.itens.length).join() + tam.w + 'x' + tam.alto + '|' + agora
  useLayoutEffect(() => { cena.current?.dados(naTela.map((i) => ({ id: i.id, z: (i.prazo - agora) / DIA })), atual?.id ?? '') }, [assina, celular])
  useLayoutEffect(() => { cena.current?.vista(vista) }, [vista, celular])
  useEffect(() => { cena.current?.medir() }, [dia, compromissos.length, vista, escondidos > 0])
  useEffect(() => { if (vista !== 'estrada') { setPuxa(0) } }, [vista])
  useEffect(() => { cena.current?.adiantar(puxa) }, [puxa, celular])
  const andar = (n: number) => { if (fila.length) setAtualId(fila[(pos + n + fila.length) % fila.length].id) }
  useEffect(() => {
    if (vista !== 'um') return
    const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest('input,textarea,select,[role=dialog]')) return; if (e.key === 'ArrowRight') andar(1); else if (e.key === 'ArrowLeft') andar(-1) }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  })

  // ---------- pedaços
  const abrirI = (i: Item) => abrirFolha({ tipo: 'item', item: i })
  const gere = (i: Item) => i.criador === eu.id || podeMandar
  const cobravel = (i: Item) => gere(i) && Object.keys(i.participantes ?? {}).some((id) => id !== eu.id)
  const lista = (titulo: string, l: Item[]) => abrirFolha({ tipo: 'lista', titulo, linhas: l.map((i) => ({ t: i.titulo, s: [I.quemResponde(i)?.nome, I.rotuloPrazo(i.prazo, agora)].filter(Boolean).join(' · '), item: i })), atalho: { t: 'Ver em Demandas', ir: '#caixa/abertos' } })
  const frase = I.fraseEstrada(itens, agora, dia, palavra)
  const faltam = itens.length - mostra.length + (dia ? 0 : escondidos)
  const prox = compromissos[0], hojeMais = compromissos.slice(1).filter((c) => I.diasDeCalendario(c.em, agora) === 0).length
  const convites = reunioes.filter((r) => r.status !== 'encerrada' && r.participantes?.[eu.id]?.status === 'convidado').length
  const paraFazer = atasParaFazer(eu.id, reunioes), atas = paraFazer.length
  const cls = (v: Vista, resto = '') => ({ className: `ini-vista ini-v-${v}${vista === v ? ' on' : ''}${resto}`, inert: vista !== v, 'aria-hidden': vista !== v })
  const cor = (i: Item, ref = agora) => (i.prazo < ref ? 'c-r' : I.grupoDe(i, ref) === 1 ? 'c-y' : 'c-g')
  const pedem = <>
    {convites > 0 && <button type="button" className="ini-pede" onClick={() => ir('#reunioes')}>{convites === 1 ? 'Um convite de reunião espera você' : `${I.maiuscula(I.extenso(convites))} convites de reunião esperam você`}</button>}
    {atas > 0 && <button type="button" className="ini-pede" onClick={() => ir('#reuniao/' + paraFazer[0].id)}>{atas === 1 ? 'Você faz a ata de uma reunião' : `Você faz ${atas} atas`}</button>}
    {central && !celular && <button type="button" className="ini-pede" onClick={() => dispatchEvent(new CustomEvent('nt-ver-bloco', { detail: 'reunioes-central' }))}>Reuniões da Central</button>}
    {pedidos > 0 && <button type="button" className="ini-pede" onClick={verPedidos}>{pedidos === 1 ? 'Um pedido de outra secretaria' : `${I.maiuscula(I.extenso(pedidos))} pedidos de outras secretarias`}</button>}
  </>
  const mais = faltam > 0 && <button type="button" className="ini-pede" onClick={() => lista(I.maiuscula(palavra.varios) + ' em aberto', fila)}>{celular ? `Mais ${faltam}` : `Mais ${faltam} fora da estrada`}</button>
  const quandoE = (c: Compromisso) => (c.viva ? 'Agora' : I.diasDeCalendario(c.em, agora) === 0 ? hora(c.em) : `${I.maiuscula(I.diaFalado(I.diasDeCalendario(c.em, agora), agora))} ${hora(c.em)}`)
  const reuniao = (
    <button type="button" className={'ini-reuniao' + (prox?.viva ? ' viva' : '')} onClick={() => (prox ? prox.abrir() : ir('#reunioes'))}>
      {prox ? <><b><em>{quandoE(prox)}</em> <span>{prox.t}</span></b><small>{[prox.local && prox.local + '.', hojeMais ? `Hoje tem mais ${hojeMais}.` : ''].filter(Boolean).join(' ') || 'Ver a agenda'}</small></> : <><b>Nenhuma reunião marcada</b><small>Ver a agenda</small></>}
    </button>
  )
  const corPrazo = { ruim: 'c-r', atencao: 'c-y', bom: 'c-g' }[tomDoPrazo(pct)]
  const ritmo = <button type="button" className="ini-ritmo" onClick={() => ir('#caixa/abertos')}><span><strong className={corPrazo}>{pct}%</strong> no prazo</span><span><strong className="c-g">{entregas7}</strong> {entregas7 === 1 ? 'entregue' : 'entregues'} em 7 dias</span></button>
  const barra = itens.length > 0 && (
    <label className="ini-tempo">
      <span><b>Adiantar o tempo</b><small>{puxa ? I.diaFalado(puxa, agora) : celular ? 'veja quem vai atrasar' : 'arraste e veja quem vai atrasar'}</small></span>
      <input type="range" min={0} max={7} step={1} value={puxa} style={{ '--p': puxa / 7 } as CSSProperties} aria-valuetext={I.diaFalado(puxa, agora)} onChange={(e) => setPuxa(Number(e.target.value))} />
    </label>
  )
  const d = useMemo(() => I.dica(itens, agora), [itens, agora])
  const cobraDica = d?.pessoa && d.itens.every(cobravel)
  const ps = atual ? I.passos(atual, eu.id, agora) : []
  const quem = atual ? I.quemResponde(atual) : null
  const nTit = atual?.titulo.length ?? 0
  const atrs = fila.filter((i) => i.prazo < agora).length
  const conta = atual && (atual.prazo < agora ? [`${pos + 1} de ${atrs}`, celular ? 'em atraso' : atrs === 1 ? 'que passou do prazo' : 'que passaram do prazo'] : [`${pos - atrs + 1} de ${fila.length - atrs}`, 'dentro do prazo'])
  const idsNaTela = new Set(mostra.map((i) => i.id))
  const parar = (e: { stopPropagation: () => void }) => e.stopPropagation()

  return (
    <div ref={raiz} className={'ini' + (celular ? ' ini-cel' : '') + (!celular && tam.w < 980 ? ' estreito' : '')} data-vista={vista} style={{ height: tam.alto, '--u': u } as CSSProperties}
      onTouchStart={parar} onTouchEnd={parar} onPointerDown={parar} onPointerUp={parar} onWheel={parar}>
      <canvas className="ini-brilho" aria-hidden="true" /><canvas className="ini-fitas" aria-hidden="true" /><canvas className="ini-luz" aria-hidden="true" />
      {['r', 'y', 'g', 'a', 't'].map((c) => <i key={c} className={'ini-cor ini-cor-' + c} aria-hidden="true" />)}

      {celular ? <div className="ini-botoes">
        <BotaoLayout layout={quadro.layout} icone={celular} />
        {quadro.sino}
        <button type="button" data-visita="menu" className="ini-bt so-icone" onClick={quadro.menu} aria-label="Menu" title="Menu"><Icone n="menu" t={20} /></button>
      </div> : <BarraDaCena pagina={1} sino={quadro.sino} menu={quadro.menu} ir={ir}>
        <BotaoTimi classe="ini-bt cheio" />
        <BotaoVideo />
        {f?.verBlocos && <button type="button" className="ini-bt" title="Meus blocos desta página" onClick={f.verBlocos}><Icone n="unidades" t={19} /><span>Blocos</span><b className="ini-n">{f.quantos}</b><Ajuda chave="g1-blocos" /></button>}
        <BotoesDoPainel />
        <BotaoLayout layout={quadro.layout} />
      </BarraDaCena>}

      {/* ---------- Estrada ---------- */}
      <section {...cls('estrada')} aria-label="Estrada">
        <header className="ini-cab ini-cab-estrada"><h1 aria-live="polite">{frase.t}</h1>{!celular && <p>{frase.s}</p>}{(convites > 0 || atas > 0 || (central && !celular) || pedidos > 0 || faltam > 0) && <div className="ini-pedem">{pedem}{mais}</div>}</header>
        <span className="ini-hoje">{I.diaFalado(dia, agora)}</span>
        {mostra.map((i) => {
          const ref = agora + dia * DIA, q = I.quemResponde(i)
          return (
            <button key={i.id} type="button" data-rot={i.id} title={i.titulo} className={'ini-rot ' + cor(i, ref) + (i.prazo < ref ? ' atr' : '') + (i.titulo.length > 38 ? ' longo2' : i.titulo.length > 28 ? ' longo' : '')} onClick={() => abrirI(i)}>
              <b>{i.titulo}</b><span>{I.rotuloPrazo(i.prazo, ref)}</span>{!celular && !dia && i.prazo < agora && q?.nome && <small>{q.nome}</small>}
            </button>
          )
        })}
        {!itens.length && <button type="button" className="ini-bt forte ini-primeiro" data-visita="criar" onClick={() => (celular ? ir('#novo') : abrirTimi())}>Pedir ao Timi<Ajuda chave="timi" /></button>}
        <footer className="ini-pe ini-pe-estrada">{celular ? <>{barra}<div className="ini-linha">{reuniao}{avisos && <button type="button" className="ini-link" onClick={() => setVerAvisos(true)}>Avisos<Ajuda chave="g1-avisos-dados" /></button>}</div></> : <>{ritmo}{reuniao}{barra}</>}</footer>
      </section>

      {/* ---------- Origem ---------- */}
      <section {...cls('origem')} aria-label="Origem">
        <header className="ini-cab"><h1>{I.fraseOrigem(nos, palavra)}</h1></header>
        <div className="ini-origem">
          <div className="ini-nos">{nos.map((n) => (
            <button key={n.k} type="button" data-anc={'no:' + n.k} data-fitas={n.itens.filter((i) => idsNaTela.has(i.id)).map((i) => i.id).join(' ')} className={'ini-no ' + (n.atrasados ? 'c-r' : n.itens.some((i) => I.grupoDe(i, agora) === 1) ? 'c-y' : 'c-g')} title={n.nome} onClick={() => lista(n.nome, n.itens)}>
              <span><b>{n.nome}</b>{n.sub && !celular && <small>{n.sub}</small>}</span><strong>{n.itens.length}</strong>
            </button>))}
          </div>
          <div className="ini-grupos">{gs.map((g) => {
            const l = g.itens.filter((i) => idsNaTela.has(i.id)), resto = g.itens.length - l.length
            return (
              <div key={g.g} data-anc={'gr:' + g.g} data-fitas={l.map((i) => i.id).join(' ')} className={'ini-grupo ' + ['c-r', 'c-y', 'c-g'][g.g] + (g.itens.length ? '' : ' zero')}>
                <button type="button" className="ini-grupo-t" onClick={() => lista(I.maiuscula(g.curto), g.itens)}>{celular ? <><strong>{g.itens.length}</strong><small>{g.curto}</small></> : <b>{g.itens.length ? g.titulo : `Nada ${g.g === 0 ? 'passou do prazo' : g.g === 1 ? g.curto.replace(/^vencem/, 'vence') : g.curto}`}</b>}</button>
                {!celular && l.map((i) => <button key={i.id} type="button" className="ini-li" data-anc={'li:' + i.id} title={i.titulo} onClick={() => abrirI(i)}><span>{i.titulo}</span><small>{I.rotuloPrazo(i.prazo, agora).replace(' de atraso', '').replace(/^vence /, '')}</small></button>)}
                {!celular && resto > 0 && <button type="button" className="ini-li mais" onClick={() => lista(I.maiuscula(g.curto), g.itens)}>Mais {resto}</button>}
              </div>)
          })}
          </div>
          {!celular && <div className="ini-lado">
            <button type="button" className="ini-grande" data-anc="ritmo" onClick={() => ir('#caixa/abertos')}><strong className={corPrazo}>{pct}%</strong></button>
            <b>das demandas no prazo</b><em className="c-g">{entregas7} {entregas7 === 1 ? 'entregue' : 'entregues'} em 7 dias</em>
            <div className="ini-agenda">{compromissos.slice(0, 3).map((c) => <button key={c.k} type="button" onClick={c.abrir}><b>{quandoE(c)}</b><span>{c.t}</span></button>)}</div>
          </div>}
        </div>
        <footer className="ini-pe">
          {d && <div className="ini-dica"><span><b>{d.t}</b><small>{d.s}</small></span>
            <button type="button" className="ini-bt forte" onClick={() => (d.itens.length > 1 ? lista(`Com ${d.pessoa?.nome}`, d.itens) : abrirI(d.itens[0]))}>{d.itens.length === 2 ? `Ver ${palavra.g === 'f' ? 'as duas' : 'os dois'}` : d.itens.length > 2 ? 'Ver todos' : 'Abrir'}</button>
            {cobraDica && <button type="button" className="ini-bt forte cheio" onClick={() => setAgir({ tipo: 'cobrar', itens: d.itens, nome: d.pessoa!.nome })}>Cobrar {primeiro(d.pessoa!.nome)}</button>}
          </div>}
          {celular && <div className="ini-linha">{reuniao}</div>}
        </footer>
      </section>

      {/* ---------- Um por vez ---------- */}
      <section {...cls('um')} aria-label="Um por vez">
        {atual && conta ? <>
          <p className="ini-conta"><b>{conta[0]}</b> {conta[1]}</p>
          <h1 className={'ini-titulo t' + (nTit <= 24 ? 1 : nTit <= 44 ? 2 : nTit <= 80 ? 3 : 4)}><span title={atual.titulo}>{atual.titulo.replace(/[.\s]+$/, '')}{/[?!]$/.test(atual.titulo.trim()) ? '' : '.'}</span><em className={cor(atual)}>{I.prazoFalado(atual.prazo, agora)}</em></h1>
          <ol className={'ini-passos ' + cor(atual)}>{ps.map((p, k) => (
            <li key={k} className={'p-' + p.k + (p.feito ? '' : ' falta')}><i data-passo={p.k}>{p.k === 'prazo' && <svg viewBox="0 0 34 60" aria-hidden="true"><path d="M1.5 60V2H32L25 12L32 22H4.5V60Z" /></svg>}</i><b>{p.t}</b><small>{p.s}</small></li>))}
          </ol>
          <div className="ini-acoes">
            {cobravel(atual) && <button type="button" className="ini-bt forte cheio" onClick={() => setAgir({ tipo: 'cobrar', itens: [atual], nome: quem?.nome })}>Cobrar {quem ? (celular ? primeiro(quem.nome) : quem.nome) : ''}</button>}
            {atual.pedido_etapas && gere(atual) && <button type="button" className="ini-bt forte" onClick={() => ir('#item/' + atual.id)}>Responder o pedido de etapas</button>}
            {atual.pedido_prazo && gere(atual) ? <button type="button" className="ini-bt forte" onClick={() => ir('#item/' + atual.id)}>Responder o pedido de prazo</button>
              : gere(atual) && <button type="button" className="ini-bt forte" onClick={() => setAgir({ tipo: 'prazo', itens: [atual] })}>{celular ? 'Mais prazo' : 'Dar mais prazo'}</button>}
            <button type="button" className={'ini-bt forte' + (gere(atual) ? '' : ' cheio')} onClick={() => ir('#item/' + atual.id)}>Abrir</button>
            {!celular && temCentral(eu) && atual.formato === 'simples' && <BotaoVigiar classe="ini-bt forte" v={vigiaDoItem(atual, eu)} />}
            {fila.length > 1 && <span className="ini-anda"><button type="button" className="ini-bt forte so-icone" aria-label="Anterior" title="Anterior" onClick={() => andar(-1)}><Icone n="voltar" t={20} /></button><button type="button" className="ini-bt forte" onClick={() => andar(1)}>Próximo</button></span>}
          </div>
          <footer className="ini-pe ini-pe-um">
            {fila.length > 1 && [1, 2].slice(0, celular ? 1 : fila.length - 1).map((n) => { const i = fila[(pos + n) % fila.length]; return <button key={i.id} type="button" className="ini-prox" data-anc={'prox:' + i.id} title={i.titulo} onClick={() => setAtualId(i.id)}><b>{i.titulo}</b><small className={cor(i)}>{I.rotuloPrazo(i.prazo, agora)}</small></button> })}
            <div className="ini-prox z">{reuniao}</div>
            {!celular && <div className="ini-prox v">{ritmo}</div>}
          </footer>
        </> : <div className="ini-vazio"><h1>{frase.t}</h1><button type="button" className="ini-bt forte cheio" data-visita="criar" onClick={() => (celular ? ir('#novo') : abrirTimi())}>Pedir ao Timi<Ajuda chave="timi" /></button></div>}
      </section>

      {agir && <JanelaAgir a={agir} eu={eu} agora={agora} fechar={(t) => { setAgir(null); if (t) setFeito(t) }} />}
      {verAvisos && porCima(<div className="ini-veu" onClick={() => setVerAvisos(false)}><div className="ini-janela ini-avisos" role="dialog" aria-label="Avisos" onClick={(e) => e.stopPropagation()}><header><b>Avisos</b><button type="button" className="ini-x" aria-label="Fechar" onClick={() => setVerAvisos(false)}><Icone n="fechar" t={20} /></button></header>{avisos}</div></div>, true)}
      {feito && <p className="ini-feito" role="status">{feito}</p>}
    </div>
  )
}
