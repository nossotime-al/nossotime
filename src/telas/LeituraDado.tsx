import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import { criarItem, escutarPessoasDe, perguntarAoDado, type RespostaDado, type SecretarioInst } from '../lib/dados'
import { acharNumero, diaCurto, hojeAqui, lerLinha, linhaDe, NUMEROS, mudancas, useLeitura, useUltimaVisita, type Leitura, type Linha, type NumeroLido } from '../lib/leituraDado'
import { ORG } from '../lib/firebase'
import { doCampo, ehNucleo, euTopo, paraCampo, podeMarcar, type Membro } from '../lib/modelo'
import { pegarFluxo, soltarDepois } from '../lib/microfone'
import { numBR } from '../lib/numero'
import { dadoCobrado, registrarCobranca, useMinhasCobrancas } from '../lib/cobrancasDado'
import { LinhaDoTempo, OQueAconteceuJunto } from './LinhaDoTempo'
import './leitura-dado.css'

/*
 * Modelo A "Frase primeiro" (dono 23/12): no alto de cada dado, o que está acontecendo numa frase; o que mudou desde a última
 * visita; aonde chega se nada mudar; e a cobrança pronta, que só sai com o "Confirmar e enviar" da pessoa. Do lado, "Pergunte a
 * este dado". Todo número e toda linha da página abre o próprio detalhe. A conta é do servidor; nada aqui inventa número.
 */
/** Quem está usando: para sugerir de quem cobrar e criar o comando. */
export type QuemUsa = { eu: Membro; membros: Membro[]; secretarias: { org: string; nome: string }[]; areaDoOrgao: (nome?: string) => string | null }
export type Ctx = QuemUsa & { quadro: string; nomeQuadro: string; areaQuadro: string | null; /** área de quem vê (null = topo, vê tudo) */ areaPedido: string | null; fonte: string; ir: (h: string) => void }

const semAc = (t = '') => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const casasDe = (n: NumeroLido) => n.casas ?? (n.u === '%' || n.u === 'nota' ? 1 : 0)
const mostrar = (n: NumeroLido, v: number) => (n.u === 'R$' ? numBR(v, { style: 'currency', currency: 'BRL', notation: v >= 1e5 ? 'compact' : 'standard', maximumFractionDigits: v >= 1e5 ? 1 : 0 }) : numBR(v, { maximumFractionDigits: casasDe(n) }) + (n.u === '%' ? '%' : ''))

/** Frase com o pedaço do problema (depois dos dois-pontos) em destaque. */
function Frase({ n }: { n: NumeroLido }) {
  const i = n.falta ? n.frase.indexOf(': ') : -1
  return i < 0 ? <>{n.frase}</> : <>{n.frase.slice(0, i + 2)}<em>{n.frase.slice(i + 2)}</em></>
}

function outras(l: Leitura): string {
  const resto = l.numeros.slice(1)
  if (!resto.length) return ''
  const ruins = resto.filter((n) => n.situacao === 'ruim')
  if (l.total) return `${l.ruins ?? 0} de ${l.total} números da Saúde desta página pedem ação. Toque para abrir.`
  if (ruins.length) {
    const nomes = ruins.slice(0, 3).map((n) => n.nome).join(', ')
    return ruins.length === 1 ? `Também pede ação: ${nomes}.` : `Também pedem ação: ${nomes}${ruins.length > 3 ? ` e mais ${ruins.length - 3}` : ''}.`
  }
  const caiu = resto.filter((n) => n.situacao === 'atencao').length
  // sem meta nem período anterior não dá para dizer se piorou
  if (!caiu && resto.some((n) => !n.antes && n.meta == null)) return `Toque em qualquer número para abrir. Ainda falta uma leitura anterior para dizer se todos melhoraram ou pioraram.`
  return caiu ? `Dos outros ${resto.length} números, ${caiu} ${caiu === 1 ? 'pede' : 'pedem'} atenção.` : resto.length === 1 ? 'O outro número deste dado não piorou.' : `Os outros ${resto.length} números deste dado não pioraram.`
}

/** Topo do dado: a frase e os três cartões. */
export function TopoLeitura({ quadro, nomeQuadro, areaQuadro, area, quem, ir, abrirItem }: { quadro: string; nomeQuadro: string; areaQuadro: string | null; area: string | null; quem: QuemUsa; ir: (h: string) => void; /** página da Saúde: abre o cartão do número */ abrirItem?: (k: string) => void }) {
  const l = useLeitura(quadro)
  const visita = useUltimaVisita(quadro, l)
  const [aberto, setAberto] = useState<NumeroLido | null>(null)
  const cobrancas = useMinhasCobrancas()
  useEffect(() => setAberto(null), [quadro])
  if (!l) return null
  const n = l.numeros[0]
  const ctx: Ctx = { ...quem, quadro, nomeQuadro, areaQuadro, areaPedido: area, fonte: n.fonte ?? l.fonte, ir }
  const abrir = (x: NumeroLido) => (x.abre && abrirItem ? abrirItem(x.abre) : setAberto(x))
  return (
    <section className="ld" aria-label="O que está acontecendo">
      <button className="ld-frase" onClick={() => abrir(n)}><h2><Frase n={n} /></h2><p>{outras(l)}</p></button>
      <div className="ld-cartoes">
        <Mudou l={l} visita={visita} abrir={abrir} />
        <SeNada n={n.prev.v != null ? n : l.numeros.find((x) => x.prev.v != null && (x.situacao === 'ruim' || x.situacao === 'atencao')) ?? n} />
        {n.situacao === 'ruim' || n.situacao === 'atencao'
          ? <Cobranca key={n.id} n={n} ctx={ctx} />
          : <div className="ld-c"><h3>Cobrança pronta</h3><p className="ld-calmo">{l.numeros.some((x) => x.antes || x.meta != null) ? 'Nenhum número comparado aqui pede cobrança agora.' : 'Ainda não há meta nem leitura anterior que mostre um problema neste dado.'}</p><p className="ld-dica">Para cobrar mesmo assim, toque no número.</p></div>}
      </div>
      <LinhaDoTempo quadro={quadro} numeros={l.numeros} porque={l.porque} cobrancas={cobrancas} ir={ir} abrir={abrir} />
      {aberto && <Folha n={aberto} l={l} ctx={{ ...ctx, fonte: aberto.fonte ?? l.fonte }} fechar={() => setAberto(null)} />}
    </section>
  )
}

function Mudou({ l, visita, abrir }: { l: Leitura; visita: ReturnType<typeof useUltimaVisita>; abrir: (n: NumeroLido) => void }) {
  if (visita === undefined) return <div className="ld-c"><h3>Mudou desde a sua última visita</h3></div>
  const m = visita ? mudancas(l, visita) : []
  if (visita && m.length) {
    const p = m[0]
    return (
      <div className="ld-c"><h3>Mudou desde a sua última visita, em {diaCurto(visita.dia)}</h3>
        <button className="ld-de-para" onClick={() => abrir(p.n)}><small>{p.n.nome}</small><span>{mostrar(p.n, p.de)}</span><Icone n="seta" t={16} /><b className={p.piorou ? 'ruim' : p.melhorou ? 'bom' : ''}>{p.n.mostra}</b></button>
        <ul>{m.slice(1, 5).map((x) => <li key={x.n.id}><button onClick={() => abrir(x.n)}><span>{x.n.nome}</span><b className={x.piorou ? 'ruim' : x.melhorou ? 'bom' : ''}>{x.n.valor > x.de ? '▲' : '▼'} {x.n.mostra}</b></button></li>)}</ul>
        {m.length > 5 && <p className="ld-dica">E mais {m.length - 5} {m.length === 6 ? 'número' : 'números'}.</p>}
      </div>
    )
  }
  // primeira visita, ou nada mudou: mostra a última mudança do próprio dado, dizendo de quando é
  const com = l.numeros.filter((n) => n.antes && n.mudou).slice(0, 4)
  return (
    <div className="ld-c"><h3>{visita ? `Nada mudou desde a sua última visita, em ${diaCurto(visita.dia)}` : 'O que mudou'}</h3>
      {com.length > 0 ? <><p className="ld-dica">{visita ? 'A última mudança do dado:' : 'Comparado com o período anterior do dado:'}</p>
        <ul>{com.map((n) => <li key={n.id}><button onClick={() => abrir(n)}><span>{n.nome}<small>antes {n.antes!.mostra} ({n.antes!.ref})</small></span><b className={piorou(n) ? 'ruim' : n.bom ? 'bom' : ''}>{n.mudou === 'subiu' ? '▲' : '▼'} {n.mostra}</b></button></li>)}</ul></>
        : <p className="ld-dica">Este dado ainda não tem uma leitura anterior para comparar.</p>}
      {!visita && <p className="ld-dica">Da próxima vez, aqui aparece o que mudou desde hoje.</p>}
    </div>
  )
}
const piorou = (n: NumeroLido) => Boolean(n.mudou && n.bom && (n.mudou === 'subiu') !== (n.bom === 'sobe'))

function SeNada({ n }: { n: NumeroLido }) {
  const p = n.prev
  const mal = p.v != null && (n.meta != null ? (n.bom === 'cai' ? p.v > n.meta : p.v < n.meta) : n.bom ? (p.v > n.valor) !== (n.bom === 'sobe') && p.v !== n.valor : false)
  return (
    <div className="ld-c"><h3>Se nada mudar</h3>
      {p.mostra ? <>
        <p className="ld-grande"><b className={mal ? 'ruim' : ''}>{p.mostra}</b><span>{p.quando}</span></p>
        <small className="ld-nome">{n.nome}</small>
        {p.base && <p className="ld-dica">{p.base}</p>}
        {n.meta_mostra && <p className="ld-dica">Meta: {n.meta_mostra}.</p>}
      </> : <p className="ld-calmo">{p.motivo}</p>}
      {n.nota && <p className="ld-nota">{n.nota}</p>}
    </div>
  )
}

type Pessoa = Membro & { org?: string; org_nome?: string }
/** Mesma regra do formulário do comando: quem a pessoa pode marcar (podeMarcar). */
function usePessoas({ eu, membros, secretarias }: QuemUsa): Pessoa[] {
  const topo = euTopo(eu), nucleo = ehNucleo(eu.tipo)
  const [fora, setFora] = useState<SecretarioInst[]>([])
  const chave = secretarias.map((s) => s.org).join()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => (topo ? escutarPessoasDe(secretarias.filter((s) => s.org !== ORG), (x) => setFora(x)) : undefined), [topo, chave])
  return useMemo(() => [...membros.filter((m) => m.ativo && m.id !== eu.id && (nucleo || m.tipo === 'setor') && podeMarcar(eu, m)), ...(topo ? fora.filter((m) => m.id !== eu.id && podeMarcar(eu, m)) : [])], [membros, fora, topo, nucleo, eu])
}
/** Sugere só quando há motivo: o Secretário da área (para o topo) ou o setor do assunto. Senão a pessoa escolhe. */
function sugerir(ps: Pessoa[], c: Ctx, setor?: string): string {
  if (euTopo(c.eu) && c.areaQuadro) {
    const daArea = ps.filter((p) => p.org_nome && c.areaDoOrgao(p.org_nome) === c.areaQuadro)
    const s = daArea.find((p) => p.tipo === 'secretario') ?? daArea.find((p) => p.tipo === 'gabinete')
    if (s) return s.id
  }
  if (!setor) return ''
  const re = new RegExp(setor)
  return ps.find((p) => p.setor_nome && !p.org_nome && re.test(semAc(p.setor_nome)))?.id ?? ''
}
const CHAVE_COBROU = 'dado_cobrado'
const cobrados = (): Record<string, { dia: string; quem: string }> => { try { return JSON.parse(localStorage.getItem(CHAVE_COBROU) || '{}') } catch { return {} } }

/** Cobrança pronta: texto, responsável sugerido e prazo. Nada sai sem o toque em "Confirmar e enviar". */
function Cobranca({ n, ctx, linha }: { n?: NumeroLido; ctx: Ctx; /** linha da página sem leitura própria */ linha?: Linha }) {
  const pessoas = usePessoas(ctx)
  const id = `${ctx.quadro}:${n?.id ?? semAc(linha?.nome).slice(0, 60)}`
  const [quem, setQuem] = useState('')
  const [prazo, setPrazo] = useState(() => { const d = new Date(Date.now() + 7 * 864e5); return paraCampo(d.getTime()).slice(0, 10) + 'T18:00' })
  const [fase, setFase] = useState<'pronta' | 'enviando' | 'enviada'>('pronta')
  const [erro, setErro] = useState('')
  const [feito, setFeito] = useState<{ item: string; quem: string } | null>(null)
  const travou = useRef(false)
  const alvo = pessoas.some((p) => p.id === quem) ? quem : sugerir(pessoas, ctx, n?.setor)
  const pessoa = pessoas.find((p) => p.id === alvo)
  const ja = cobrados()[id]
  const fato = n ? n.frase : `${linha!.nome}: ${linha!.valor}${linha!.detalhe ? ` (${linha!.detalhe})` : ''}.`
  const titulo = (n ? `Responder sobre: ${n.nome}, ${n.mostra}` : `Responder sobre: ${linha!.nome}${linha!.valor && linha!.valor !== linha!.nome ? `, ${linha!.valor}` : ''}`).slice(0, 80)
  const pedido = !n || (n.situacao === 'bom' || n.situacao === 'neutro') ? ['O que explica este número.', 'O que está sendo feito para ele não piorar.'] : ['Por que o número está assim.', 'O que já está sendo feito.', 'O que falta e em que data ele melhora.']
  const descricao = `${fato}\n${n?.nota ? n.nota + '\n' : ''}Fonte: ${n?.fonte ?? ctx.fonte}${n?.ref ? `, ${n.ref}` : ''}.\n\nMe responda até o prazo:\n${pedido.map((p, i) => `${i + 1}. ${p}`).join('\n')}`
  const nucleo = ehNucleo(ctx.eu.tipo)

  async function enviar() {
    if (travou.current || !pessoa) return
    const ate = doCampo(prazo)
    if (!Number.isFinite(ate) || ate < Date.now()) { setErro('Escolha um prazo que ainda não passou.'); return }
    travou.current = true; setErro(''); setFase('enviando')
    try {
      const org = pessoa.org && pessoa.org !== ORG ? pessoa.org : undefined
      const item = await criarItem(ctx.eu, { tipo: nucleo ? 'comando' : 'chamado', nivel: n?.situacao === 'ruim' ? 'media' : 'normal', formato: 'simples', titulo, descricao, prazo: ate, responsaveis: [pessoa.id] }, [pessoa], [], org)
      try { localStorage.setItem(CHAVE_COBROU, JSON.stringify({ ...cobrados(), [id]: { dia: hojeAqui(), quem: pessoa.nome } })) } catch { /* só o aviso de já cobrado */ }
      if (n) await registrarCobranca(item, dadoCobrado(ctx.quadro, ctx.nomeQuadro, n), { quem: pessoa.nome, prazo: ate, org }).catch(() => undefined)
      setFeito({ item: org ? `#fora/${org}/${item}` : `#item/${item}`, quem: pessoa.nome }); setFase('enviada')
    } catch (e) { travou.current = false; setFase('pronta'); setErro((e as Error).message || 'Não deu para enviar. Tente de novo.') }
  }
  function mudar() {
    try { sessionStorage.setItem('pre_item', JSON.stringify({ titulo, descricao, destino: alvo || undefined, prazo, ...(n ? { dado: dadoCobrado(ctx.quadro, ctx.nomeQuadro, n) } : {}) })) } catch { /* abre vazio */ }
    ctx.ir('#novo')
  }
  if (fase === 'enviada' && feito) return (
    <div className="ld-c ld-cobra"><h3>Cobrança enviada</h3>
      <p className="ld-calmo">Foi para {feito.quem}, com prazo até {diaCurto(prazo.slice(0, 10))}.</p>
      {n && <p className="ld-dica">Quando chegar dado novo, o resultado aparece em Minhas cobranças.</p>}
      <div className="ld-bts">{n && <button className="ld-bt sec" onClick={() => ctx.ir('#cobrancas')}>Minhas cobranças</button>}<button className="ld-bt sec" onClick={() => ctx.ir(feito.item)}>Ver {nucleo ? 'o comando' : 'a tarefa'}</button></div>
    </div>
  )
  return (
    <div className="ld-c ld-cobra"><h3>Cobrança pronta</h3>
      <p className="ld-msg">{fato} {pedido.length === 3 ? 'Me responda por que está assim, o que já está sendo feito e em que data melhora.' : 'Me responda o que explica este número e o que está sendo feito.'}</p>
      <label className="ld-campo"><span>Para</span><select value={alvo} onChange={(e) => setQuem(e.target.value)}>
        <option value="">Escolha quem responde</option>
        {pessoas.map((p) => <option key={(p.org ?? '') + p.id} value={p.id}>{p.nome}{p.setor_nome || p.org_nome ? ` · ${p.setor_nome || p.org_nome}` : ''}</option>)}
      </select></label>
      <label className="ld-campo"><span>Prazo</span><input type="datetime-local" value={prazo} onChange={(e) => setPrazo(e.target.value)} /></label>
      {ja && <p className="ld-dica">Você já cobrou {ja.quem} por este número em {diaCurto(ja.dia)}.</p>}
      {erro && <p className="ld-erro" role="alert">{erro}</p>}
      <div className="ld-bts">
        <button className="ld-bt" disabled={!pessoa || fase === 'enviando'} onClick={() => void enviar()}>{fase === 'enviando' ? 'Enviando…' : 'Confirmar e enviar'}</button>
        <button className="ld-bt sec" onClick={mudar}>Mudar</button>
      </div>
    </div>
  )
}

/** História do número: linha com a meta; passar o dedo ou o mouse mostra cada valor. */
function Historia({ n }: { n: NumeroLido }) {
  const s = n.serie ?? []
  const [k, setK] = useState<number | null>(null)
  if (s.length < 2) return null
  const vs = s.map((x) => x.v), todos = n.meta != null ? [...vs, n.meta] : vs
  const min = Math.min(...todos), max = Math.max(...todos), folga = (max - min || Math.abs(max) || 1) * 0.12
  const y = (v: number) => 100 - ((v - (min - folga)) / (max - min + 2 * folga)) * 100
  const x = (i: number) => (i / (s.length - 1)) * 100
  const i = k ?? s.length - 1
  const mover = (e: React.PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); setK(Math.max(0, Math.min(s.length - 1, Math.round(((e.clientX - r.left) / (r.width || 1)) * (s.length - 1))))) }
  return (
    <figure className="ld-hist">
      <figcaption><b>{mostrar(n, s[i].v)}</b> em {rotulo(s[i].t)}</figcaption>
      <div className="ld-graf" onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setK(null)} role="img" aria-label={`História de ${n.nome}: de ${mostrar(n, s[0].v)} em ${rotulo(s[0].t)} a ${mostrar(n, s[s.length - 1].v)} em ${rotulo(s[s.length - 1].t)}`}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {n.meta != null && <line className="meta" x1="0" x2="100" y1={y(n.meta)} y2={y(n.meta)} vectorEffect="non-scaling-stroke" />}
          <polyline points={s.map((p, j) => `${x(j)},${y(p.v)}`).join(' ')} vectorEffect="non-scaling-stroke" />
        </svg>
        <i style={{ left: `${x(i)}%`, top: `${y(s[i].v)}%` }} />
        {n.meta != null && <small className="ld-meta" style={{ top: `${y(n.meta)}%` }}>meta {n.meta_mostra}</small>}
      </div>
      <div className="ld-eixo"><span>{rotulo(s[0].t)}</span><span>{rotulo(s[s.length - 1].t)}</span></div>
    </figure>
  )
}
/** "2026-10" → "10/26"; os outros rótulos já vêm prontos */
const rotulo = (t: string) => { const m = t.match(/^(\d{4})-?(\d\d)$/); return m ? `${m[2]}/${m[1].slice(2)}` : t }

/** Detalhe do número tocado. n = tem leitura própria; linha = só o que está escrito na página. */
export function Folha({ n, linha, l, ctx, fechar }: { n?: NumeroLido | null; linha?: Linha; l?: Leitura | null; ctx: Ctx; fechar: () => void }) {
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    caixa.current?.focus()
    const t = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); fechar() } }
    document.addEventListener('keydown', t)
    return () => { document.removeEventListener('keydown', t); antes?.focus?.() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const nome = n?.nome ?? linha?.nome ?? ''
  return createPortal(
    <div className="cc-fundo ld-fundo" onClick={fechar}>
      <div ref={caixa} className="cc-folha ld-folha" role="dialog" aria-modal="true" aria-label={nome} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="ld-f-cab"><small>{ctx.nomeQuadro}</small><button className="dp-bt" onClick={fechar} aria-label="Fechar"><Icone n="fechar" t={18} /></button></div>
        <h2>{nome}</h2>
        <p className="ld-f-valor"><b className={n?.situacao === 'ruim' ? 'ruim' : ''}>{n?.mostra ?? linha?.valor}</b><span>{n?.ref ? `Referente a ${n.ref}` : linha?.detalhe}</span></p>
        {n && <p className="ld-f-frase"><Frase n={n} /></p>}
        {n ? <>
          <Historia n={n} />
          {l?.porque?.[n.id] && <OQueAconteceuJunto n={n} q={l.porque[n.id]} />}
          {n.antes && <dl className="ld-f-dl"><div><dt>Antes</dt><dd>{n.antes.mostra} <small>{n.antes.ref}</small></dd></div>{n.meta_mostra && <div><dt>Meta</dt><dd>{n.meta_mostra}</dd></div>}</dl>}
          <SeNada n={n} />
        </> : <p className="ld-dica">{linha?.secao ? `Está em: ${linha.secao}. ` : ''}Este número ainda não tem história guardada. {l ? 'Os que têm aparecem com o gráfico.' : ''}</p>}
        <p className="ld-dica">De onde veio: {n?.fonte ?? ctx.fonte}.</p>
        <Cobranca n={n ?? undefined} linha={linha} ctx={ctx} />
        <Pergunte quadro={ctx.quadro} area={ctx.areaPedido} sobre={nome} />
      </div>
    </div>, document.body)
}

const paraB64 = (b: Blob) => new Promise<string>((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => erro(new Error('Não consegui ler o áudio.')); r.readAsDataURL(b) })
/** "Pergunte a este dado": escreve ou fala; a resposta sai só dos números do quadro, com a fonte. */
export function Pergunte({ quadro, area, sobre }: { quadro: string; area: string | null; /** número aberto */ sobre?: string }) {
  const l = useLeitura(quadro)
  const [texto, setTexto] = useState('')
  const [conversa, setConversa] = useState<RespostaDado[]>([])
  const [ocupado, setOcupado] = useState(false)
  const [gravando, setGravando] = useState(false)
  const [erro, setErro] = useState('')
  const gravador = useRef<MediaRecorder | null>(null)
  const vivo = useRef(true)
  const quadroAtual = useRef(quadro)
  quadroAtual.current = quadro
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; if (gravador.current?.state === 'recording') gravador.current.stop(); soltarDepois() } }, [])
  useEffect(() => { setConversa([]); setErro(''); setTexto('') }, [quadro, sobre])
  const n = l?.numeros[0]
  const ideias = conversa.length ? [] : sobre ? [`O que quer dizer este número?`, 'O que mudou de antes para agora?'] : l?.porque ? ['O que mudou junto com a piora?', 'O que mais preocupa aqui?', 'O que melhorou?'] : n && n.falta ? ['Quanto falta para chegar à meta?', 'O que mais preocupa aqui?', 'O que melhorou?'] : ['O que mais preocupa aqui?', 'O que melhorou?']

  async function mandar(p: { texto?: string; audio?: { mime: string; b64: string } }) {
    if (ocupado) return
    const doQuadro = quadro
    setOcupado(true); setErro('')
    try {
      const t = p.texto && sobre ? `Sobre "${sobre}": ${p.texto}` : p.texto
      const r = await perguntarAoDado(quadro, area ?? 'todas', { ...p, texto: t, antes: conversa.slice(-3).map((x) => ({ pergunta: x.pergunta, resposta: x.resposta })) })
      if (vivo.current && quadroAtual.current === doQuadro) { setConversa((c) => [...c, { ...r, pergunta: p.texto ?? r.pergunta }]); setTexto('') }
    } catch (e) { if (vivo.current) setErro((e as Error).message) } finally { if (vivo.current) setOcupado(false) }
  }
  async function falar() {
    if (gravando) { gravador.current?.stop(); return }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setErro('Este aparelho não grava áudio pelo navegador. Escreva a pergunta.'); return }
    setErro('')
    let fluxo: MediaStream
    try { fluxo = await pegarFluxo() } catch { setErro('O microfone está bloqueado. Libere o microfone para este site nas permissões do navegador e toque de novo.'); return }
    const g = new MediaRecorder(fluxo), partes: Blob[] = []
    g.ondataavailable = (e) => { if (e.data.size) partes.push(e.data) }
    g.onstop = () => {
      soltarDepois(); if (!vivo.current) return
      setGravando(false)
      const b = new Blob(partes, { type: (g.mimeType || 'audio/webm').split(';')[0] })
      if (b.size < 800) { setErro('Não ouvi nada. Toque, fale e toque de novo.'); return }
      void paraB64(b).then((b64) => mandar({ audio: { mime: b.type, b64 } })).catch((e: Error) => setErro(e.message))
    }
    gravador.current = g; g.start(); setGravando(true)
    setTimeout(() => { if (g.state === 'recording') g.stop() }, 60000)
  }
  return (
    <section className="ld-c ld-perg" aria-label="Pergunte a este dado">
      <h3>{sobre ? 'Pergunte sobre este número' : 'Pergunte a este dado'}</h3>
      {conversa.map((c, i) => <div key={i} className="ld-qa"><p className="ld-q">{c.pergunta}</p><div className="ld-a"><p>{c.resposta}</p>{c.fonte && <small>De onde veio: {c.fonte}</small>}</div></div>)}
      {!conversa.length && !ocupado && <p className="ld-dica">A resposta sai só dos números deste dado, com a fonte.</p>}
      {ocupado && <p className="ld-dica" role="status">Procurando nos números…</p>}
      {erro && <p className="ld-erro" role="alert">{erro}</p>}
      {!ocupado && ideias.length > 0 && <div className="ld-ideias">{ideias.map((t) => <button key={t} onClick={() => void mandar({ texto: t })}>{t}</button>)}</div>}
      <form className={'ld-entrada' + (gravando ? ' gravando' : '')} onSubmit={(e) => { e.preventDefault(); if (texto.trim()) void mandar({ texto: texto.trim() }) }}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={600} disabled={ocupado || gravando} placeholder={gravando ? 'Ouvindo. Toque para parar.' : 'Escreva ou fale'} aria-label="Sua pergunta" />
        <button type="button" className="ld-mic" onClick={() => void falar()} disabled={ocupado} aria-label={gravando ? 'Parar e perguntar' : 'Falar a pergunta'} aria-pressed={gravando}><Icone n={gravando ? 'pausa' : 'mic'} t={18} /></button>
        <button type="submit" className="ld-ir" disabled={ocupado || gravando || !texto.trim()} aria-label="Perguntar"><Icone n="enviar" t={18} /></button>
      </form>
    </section>
  )
}

/** Todo número e toda linha da página abre o próprio detalhe (dono 23/12). O que já tinha botão ou link continua igual. */
export function LinhasQueAbrem({ raiz, quadro, nomeQuadro, areaQuadro, area, quem, ir }: { raiz: RefObject<HTMLDivElement | null>; quadro: string; nomeQuadro: string; areaQuadro: string | null; area: string | null; quem: QuemUsa; ir: (h: string) => void }) {
  const l = useLeitura(quadro)
  const [sel, setSel] = useState<Linha | null>(null)
  useEffect(() => setSel(null), [quadro])
  useEffect(() => {
    const r = raiz.current
    if (!r) return
    const marcar = () => r.querySelectorAll<HTMLElement>(NUMEROS).forEach((x) => {
      const e = linhaDe(x, r)
      if (!e || e.dataset.toca) return
      e.dataset.toca = '1'
      // linha de tabela continua linha para o leitor de tela; linha com botão dentro não vira botão
      if (e.tagName !== 'TR' && !e.querySelector('button, a, input, select')) e.setAttribute('role', 'button')
      if (!e.hasAttribute('tabindex')) e.tabIndex = 0
    })
    const abre = (alvo: EventTarget | null) => { const e = alvo instanceof Element ? linhaDe(alvo, r) : null; if (!e) return false; const x = lerLinha(e); if (!x.nome && !x.valor) return false; setSel({ ...x, nome: x.nome.charAt(0).toUpperCase() + x.nome.slice(1) }); return true }
    const clique = (e: MouseEvent) => { if (!e.defaultPrevented && !String(getSelection() ?? '')) abre(e.target) }
    const tecla = (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLElement && e.target.dataset.toca && abre(e.target)) e.preventDefault() }
    marcar()
    let espera = 0
    const o = new MutationObserver(() => { cancelAnimationFrame(espera); espera = requestAnimationFrame(marcar) })
    o.observe(r, { childList: true, subtree: true })
    r.addEventListener('click', clique); r.addEventListener('keydown', tecla)
    return () => { cancelAnimationFrame(espera); o.disconnect(); r.removeEventListener('click', clique); r.removeEventListener('keydown', tecla) }
  }, [raiz, quadro])
  if (!sel) return null
  const n = acharNumero(l, sel)
  const rodape = raiz.current?.querySelector('.dp-data span')?.textContent?.split(' · ').slice(1).join(' · ')
  return <Folha n={n} linha={sel} l={l} ctx={{ ...quem, quadro, nomeQuadro, areaQuadro, areaPedido: area, fonte: l?.fonte || rodape || nomeQuadro, ir }} fechar={() => setSel(null)} />
}
