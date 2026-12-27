import { NumerosEmOrbita } from './fone/Telas'
import { useOrbita } from './fone/Orbita'
import { type CSSProperties, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import { criarItem, escutarPessoasDe, perguntarAoDado, type RespostaDado, type SecretarioInst } from '../lib/dados'
import { useDispositivo } from '../lib/bloqueio'
import { TextoEditavel } from './EditarIA'
import { esquecerReabrir, guardarVolta, numeroParaReabrir, type NumeroAberto, type Volta } from '../lib/voltaAnalise'
import { EscolherPessoas } from '../ui'
import { faixaPadrao, lerDado, lerLido, refLido, refLinha, registrarLeituras, temCentral, type CartaoCentral } from '../lib/central'
import { useMeuPainel } from '../lib/meuPainel'
import { idSeguro, type Indicador } from './Metas'
import { nomeQuem, type BaseCentral, type Vigia } from './NaCentral'
import { LevarParaCentral, type PreMeta } from './LevarParaCentral'
import { acharNumero, diaCurto, hojeAqui, lerLinha, lerNumero, linhaDe, NUMEROS, porBaixo, useLeitura, useResumo, valorDe, type ItemResumo, type Leitura, type Linha, type NumeroLido } from '../lib/leituraDado'
import { ORG } from '../lib/firebase'
import { foraDaGestao, type Gestao } from '../lib/daGestao'
import { tomDoNumero } from '../lib/tomDoNumero'
import { numerosSemToque, selo } from '../lib/numerosDaPagina'
import { acimaDe, doCampo, ehNucleo, euTopo, paraCampo, podeMarcar, type Membro } from '../lib/modelo'
import { pegarFluxo, soltarDepois } from '../lib/microfone'
import { numBR } from '../lib/numero'
import { dadoCobrado, linkDaCobranca, registrarCobranca, useMinhasCobrancas, type EstadoCobranca } from '../lib/cobrancasDado'
import { OQueAconteceuJunto } from './LinhaDoTempo'
import './leitura-dado.css'

/*
 * Modelo B "Seta, e o resto ao tocar" (dono 23/12, depois de achar a "Frase primeiro" poluída): a página do dado fica como sempre
 * foi, só com uma seta no número que mudou. Tocou, abre ali mesmo: o rumo, a história, se é bom ou ruim perto dos outros, e se a
 * cobrança já feita adiantou. Cobrar e perguntar são botões. O que não tem nada a dizer não aparece: nada de quadro dizendo que
 * falta dado. A conta é do servidor (functions/leitura.js); nada aqui inventa número.
 */
/** Quem está usando: para sugerir de quem cobrar e criar o comando. */
export type QuemUsa = { eu: Membro; membros: Membro[]; secretarias: { org: string; nome: string }[]; areaDoOrgao: (nome?: string) => string | null }
export type Ctx = QuemUsa & { quadro: string; nomeQuadro: string; areaQuadro: string | null; /** área de quem vê (null = topo, vê tudo) */ areaPedido: string | null; fonte: string; ir: (h: string) => void; destinos?: Destinos }
/** Para onde o número pode ir (dono 23/12): Plano da gestão e Central. */
export type Destinos = { /** página do dado */ pagina: string; /** números das Metas, que já se atualizam sozinhos na Central */ indicadores: () => Indicador[] }

const semAc = (t = '') => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const casasDe = (n: Pick<NumeroLido, 'u' | 'casas'>) => n.casas ?? (n.u === '%' || n.u === 'nota' ? 1 : 0)
export const mostrar = (n: Pick<NumeroLido, 'u' | 'casas'>, v: number) => (n.u === 'R$' || n.u === 'US$' ? numBR(v, { style: 'currency', currency: n.u === 'R$' ? 'BRL' : 'USD', notation: v >= 1e5 ? 'compact' : 'standard', maximumFractionDigits: v >= 1e5 ? 1 : 0 }) : numBR(v, { maximumFractionDigits: casasDe(n) }) + (n.u === '%' ? '%' : ''))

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
/** A linha da página, para achar o mesmo número quando a pessoa volta. */
const chaveDe = (x?: Linha) => (x ? `${x.secao}|${x.nome}`.toLowerCase() : '')
/** Dono 23/12: quem sai do número (Mudar, Ver a cobrança) volta para ele, aberto do mesmo jeito. */
const lembrarOnde = (ctx: Ctx, nome: string, linha?: Linha, resto?: Partial<Volta>) => guardarVolta({ hash: location.hash || '#painel', quadro: ctx.quadro, escopo: '', aba: 'numero', nome, analise: '', linha: chaveDe(linha), saude: ctx.quadro.startsWith('datasus_') ? ctx.quadro.slice(8) : null, ...resto })
const CHAVE_COBROU = 'dado_cobrado'
const cobrados = (): Record<string, { dia: string; quem: string }> => { try { return JSON.parse(localStorage.getItem(CHAVE_COBROU) || '{}') } catch { return {} } }

/** Cobrança pronta: texto, responsável sugerido e prazo. Nada sai sem o toque em "Confirmar e enviar". */
function Cobranca({ n, ctx, linha, inicio }: { n?: NumeroLido; ctx: Ctx; /** linha da página sem leitura própria */ linha?: Linha; /** voltou do "Mudar": continua do mesmo ponto */ inicio?: Volta['cobranca'] }) {
  const pessoas = usePessoas(ctx)
  const id = `${ctx.quadro}:${n?.id ?? semAc(linha?.nome).slice(0, 60)}`
  // null = ninguém mexeu (vale a sugestão); '' = tirou a pessoa sugerida
  const [quem, setQuem] = useState<string | null>(inicio?.quem ?? null)
  const [prazo, setPrazo] = useState(() => { if (inicio?.prazo) return inicio.prazo; const d = new Date(Date.now() + 7 * 864e5); return paraCampo(d.getTime()).slice(0, 10) + 'T18:00' })
  const [fase, setFase] = useState<'pronta' | 'enviando' | 'enviada'>('pronta')
  const [erro, setErro] = useState('')
  const [feito, setFeito] = useState<{ item: string; quem: string } | null>(null)
  const travou = useRef(false)
  const alvo = quem === '' || pessoas.some((p) => p.id === quem) ? quem : sugerir(pessoas, ctx, n?.setor)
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
    lembrarOnde(ctx, n?.nome ?? linha!.nome, linha, { cobranca: { quem, prazo } })
    ctx.ir('#novo')
  }
  if (fase === 'enviada' && feito) return (
    <div className="ld-c ld-cobra"><h3>Cobrança enviada</h3>
      <p className="ld-calmo">Foi para {feito.quem}, com prazo até {diaCurto(prazo.slice(0, 10))}.</p>
      {n && <p className="ld-dica">Quando chegar dado novo, o resultado aparece em Minhas cobranças.</p>}
      <div className="ld-bts">{n && <button className="ld-bt sec" onClick={() => ctx.ir('#cobrancas')}>Minhas cobranças</button>}<button className="ld-bt sec" onClick={() => { lembrarOnde(ctx, n?.nome ?? linha!.nome, linha, { criado: true }); ctx.ir(feito.item) }}>Ver {nucleo ? 'o comando' : 'a tarefa'}</button></div>
    </div>
  )
  return (
    <div className="ld-c ld-cobra"><h3>Cobrança pronta</h3>
      <p className="ld-msg">{fato} {pedido.length === 3 ? 'Me responda por que está assim, o que já está sendo feito e em que data melhora.' : 'Me responda o que explica este número e o que está sendo feito.'}</p>
      {/* dono 23/12: quem responde é achado por nome, sobrenome, usuário ou e-mail, igual ao Criar */}
      <div className="ld-campo ld-quem"><span>Quem vai responder</span><EscolherPessoas membros={pessoas} acima={acimaDe(ctx.membros, ctx.eu, () => false, pessoas)} escolhidos={alvo ? [alvo] : []} mudar={(ids) => setQuem(ids[0] ?? '')} soBusca soUma /></div>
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
      <figcaption><b>{mostrar(n, s[i].v)}</b> {s[i].t === 'agora' ? '' : 'em '}{rotulo(s[i].t)}</figcaption>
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
export const rotulo = (t: string) => { const m = t.match(/^(\d{4})-?(\d\d)$/); return m ? `${m[2]}/${m[1].slice(2)}` : t }

/** O que abre no toque. n = tem leitura própria; linha = só o que está escrito na página (aí só dá para cobrar e perguntar). */
const lerDaLinha = (x: Linha) => ({ v: lerNumero(x.valor), txt: x.valor || x.nome, e: 'reg' as const })
/** O mesmo número das Metas: mesma página, mesmo valor e nome parecido, sem dúvida entre dois. */
function indicadorDe(d: Destinos, linha: Linha, n?: NumeroLido | null): Indicador | null {
  const v = n?.valor ?? lerNumero(linha.valor)
  if (v == null) return null
  const palavras = (t: string) => semAc(t).split(/[^a-z0-9]+/).filter((p) => p.length > 3)
  const minhas = new Set(palavras(`${linha.nome} ${n?.nome ?? ''}`))
  const l = d.indicadores().filter((i) => i.painel === d.pagina && i.atual != null && Math.abs(i.atual - v) <= Math.max(0.051, Math.abs(v) * 0.0005) && palavras(`${i.nome} ${i.curto}`).some((p) => minhas.has(p)))
  return l.length === 1 ? l[0] : null
}
/** O cartão que entra em "O que eu acompanho": o número das Metas, o que o app relê sozinho ou a linha escrita na página. */
export function vigiaDoDado(n: NumeroLido | null | undefined, linha: Linha, c: { quadro: string; nomeQuadro: string; quem?: string }, d: Destinos): Vigia & { i: Indicador | null } {
  const i = indicadorDe(d, linha, n), comum = { tipo: 'dado' as const, painel: d.pagina }
  const base: BaseCentral = i ? { ...comum, ref: i.id, nome: i.nome, origem: `${i.grupo} · ${i.fonte}`, u: i.u === '%' ? '%' : '', casas: i.casas, sentido: i.sentido, faixa: faixaPadrao(i) }
    : { ...comum, ref: n ? refLido(c.quadro, n.id) : refLinha(d.pagina, chaveDe(linha)), nome: (n?.nome ?? linha.nome).slice(0, 120), origem: c.nomeQuadro, u: (n ? n.u === '%' : linha.valor.includes('%')) ? '%' : '', casas: n ? casasDe(n) : /,\d/.test(linha.valor) ? 1 : 0, sentido: n?.bom === 'cai' ? 'descer' : 'subir' }
  return { i, base, quem: nomeQuem(c.quem), ler: () => (i ? lerDado(base as CartaoCentral, i) : n ? lerLido(n) : lerDaLinha(linha)) }
}
/** Dono 23/12: cada dado tocado vai para a Central, por um botão só (15h17 e 19h42). */
function ParaCentral({ n, linha, ctx, d }: { n?: NumeroLido | null; linha: Linha; ctx: Ctx; d: Destinos }) {
  const nome = n?.nome ?? linha.nome, { i, ...vigia } = vigiaDoDado(n, linha, { ...ctx, quem: ctx.eu.nome }, d), base = vigia.base
  const fonte = { id: `${d.pagina}__${idSeguro(n ? `${ctx.quadro.replace(/^datasus_/, '')} ${n.id}` : linha.nome)}`.slice(0, 60), nome, ...(n ? { quadro: ctx.quadro, num: n.id } : {}) }
  const resumo = [n?.mostra ?? linha.valor, n?.compara?.forte ?? n?.curta?.forte.replace(/:$/, '')].filter(Boolean).join(' · ')
  const meta: PreMeta = i ? { k: i.id, nome: i.nome } : { k: n ? base.ref : undefined, nome: base.nome, grupo: ctx.nomeQuadro.replace(/:.*$/, ''), fonte: n?.fonte ?? ctx.fonte, u: base.u as '' | '%', casas: base.casas, sentido: base.sentido, valor: n?.valor ?? lerNumero(linha.valor) ?? undefined }
  if (i) meta.valor = i.atual ?? undefined, meta.u = i.u === '%' ? '%' : '', meta.casas = i.casas
  return <LevarParaCentral classe="ld-bt sec" meta={meta} fonte={fonte} resumo={resumo} bom={n?.situacao === 'bom'} origem={n?.fonte ?? ctx.fonte} ir={ctx.ir}
    acompanhar={vigia} />
}

function Explica({ n, linha, l, ctx, cobrando, inicio }: { n?: NumeroLido | null; linha?: Linha; l?: Leitura | null; ctx: Ctx; /** já abre com a cobrança pronta */ cobrando?: boolean; inicio?: Volta['cobranca'] }) {
  const [parte, setParte] = useState<'cobrar' | 'perguntar' | 'junto' | null>(cobrando ? 'cobrar' : null)
  const nome = n?.nome ?? linha?.nome ?? ''
  const cobrancas = useMinhasCobrancas()
  const d = n ? dadoCobrado(ctx.quadro, ctx.nomeQuadro, n) : null
  const c = d && cobrancas?.find((x) => x.quadro === d.quadro && x.numero === d.numero && !x.encerrada_em)
  const q = n && l?.porque?.[n.id]
  const aberta = parte === 'cobrar' || parte === 'perguntar'
  const troca = (p: typeof parte) => setParte(parte === p ? null : p)
  return (
    <div className="ld-x">
      {n?.curta && <p className="ld-x-f"><b className={n.curta.tom}>{n.curta.forte}</b> {n.curta.resto}</p>}
      {n && <Historia n={n} />}
      {n?.compara && <p className="ld-x-f ld-x-l"><b className={n.compara.tom}>{n.compara.forte}</b>{n.compara.resto}</p>}
      {c && <p className="ld-x-f ld-x-l">Você cobrou {c.quem} {haDias(c.dia)}. <b className={TOM[c.r.estado]}>{ADIANTOU[c.r.estado]}</b>{c.r.de && c.r.para && c.r.estado !== 'igual' ? ` Era ${c.r.de}, agora é ${c.r.para}.` : ''} <button className="ld-x-a" onClick={() => { lembrarOnde(ctx, nome, linha, { criado: true }); ctx.ir(linkDaCobranca(c)) }}>Ver a cobrança</button></p>}
      {aberta ? <button className="ld-x-a ld-x-v" onClick={() => setParte(null)}><Icone n="voltar" t={16} />Voltar</button> : <div className="ld-bts ld-x-b">
        <button className="ld-bt" onClick={() => troca('cobrar')}><Icone n="enviar" t={17} />{c ? 'Cobrar de novo' : 'Cobrar'}</button>
        <button className="ld-bt sec" onClick={() => troca('perguntar')}><Icone n="chat" t={17} />Perguntar</button>
        {ctx.destinos && temCentral(ctx.eu) && (linha || n) && <ParaCentral n={n} linha={linha ?? { nome: n!.nome, valor: n!.mostra, detalhe: '', secao: '' }} ctx={ctx} d={ctx.destinos} />}
      </div>}
      {parte === 'cobrar' && <Cobranca n={n ?? undefined} linha={linha} ctx={ctx} inicio={inicio} />}
      {parte === 'perguntar' && <Pergunte quadro={ctx.quadro} area={ctx.areaPedido} sobre={nome} />}
      {q && !aberta && <button className="ld-x-a" aria-expanded={parte === 'junto'} onClick={() => troca('junto')}>O que mudou junto<Icone n="seta" t={14} /></button>}
      {q && parte === 'junto' && <OQueAconteceuJunto n={n} q={q} dia={c?.dia} />}
    </div>
  )
}
const ADIANTOU: Record<EstadoCobranca, string> = { melhorou: 'Adiantou: o número melhorou.', igual: 'Ainda não mexeu.', mudou: 'O número mudou.', piorou: 'Não adiantou: o número piorou.', esperando: 'Ainda não chegou dado novo.' }
const TOM: Record<EstadoCobranca, string> = { melhorou: 'bom', igual: 'atencao', mudou: 'neutro', piorou: 'ruim', esperando: 'neutro' }
const haDias = (dia: string) => { const d = Math.round((Date.parse(hojeAqui()) - Date.parse(dia)) / 864e5); return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : `há ${d} dias` }

/** Folha por cima da página: a pergunta sobre o dado inteiro e a cobrança nova em Minhas cobranças. */
export function Folha({ titulo, sub, fechar, children, inteira }: { titulo: string; sub: string; /** um número: abre na tela toda do computador, para entender o dado (dono 24/12 15h15) */ inteira?: boolean; fechar: () => void; children: React.ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    caixa.current?.focus()
    const t = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); fechar() } }
    document.addEventListener('keydown', t)
    return () => { document.removeEventListener('keydown', t); antes?.focus?.() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return createPortal(
    <div className="cc-fundo ld-fundo" onClick={fechar}>
      <div ref={caixa} className={'cc-folha ld-folha' + (inteira ? ' ld-inteira' : '')} role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="ld-f-cab"><button className="dp-bt ld-f-v" onClick={fechar}><Icone n="voltar" t={18} />Voltar</button><small>{sub}</small></div>
        <h2>{titulo}</h2>
        {children}
      </div>
    </div>, document.body)
}
export function FolhaNumero({ n, l, ctx, fechar, cobrando }: { n: NumeroLido; l: Leitura | null; ctx: Ctx; fechar: () => void; cobrando?: boolean }) {
  return <Folha titulo={`${n.nome}: ${n.mostra}`} sub={ctx.nomeQuadro} inteira fechar={fechar}><Explica n={n} l={l} ctx={ctx} cobrando={cobrando} /></Folha>
}

/**
 * "Entender e cobrar" na tela toda (dono 24/12 15h15: "tem que abrir em tela cheia para você entender aquele dado"): só o número tocado, grande,
 * com o caminho dele, a cobrança e a pergunta. A página inteira é outra coisa (15h17) e tem o botão dela.
 */
export function EntenderNumero({ linha, tom, frase, quadro, nomeQuadro, areaQuadro, area, quem, ir, destinos, outros, trocar }: { linha: Linha; tom: string; /** o que se sabe dele, quando a leitura não tem o rumo */ frase?: string; quadro: string; nomeQuadro: string; areaQuadro: string | null; area: string | null; quem: QuemUsa; ir: (h: string) => void; destinos?: Destinos; /** os outros números desta página */ outros: { k: string; nome: string; valor: string; tom: string }[]; trocar: (k: string) => void }) {
  const l = useLeitura(quadro), n = acharNumero(l, linha)
  return (
    <div className="ld-foco">
      <section className="ld-foco-n" aria-label={linha.nome}>
        <strong className={'ld-foco-v t-' + (tom || 'neutro')} style={{ '--n': Math.max(4, linha.valor.length) } as CSSProperties}>{linha.valor || '·'}</strong>
        <h2>{linha.nome}</h2>
        {!n?.curta && frase && <p>{frase}</p>}
        <small>{n?.fonte ?? l?.fonte ?? nomeQuadro}</small>
      </section>
      <section className="ld-foco-x" aria-label="Entender e cobrar"><Explica key={linha.secao + linha.nome} n={n} linha={linha} l={l} ctx={{ ...quem, quadro, nomeQuadro, areaQuadro, areaPedido: area, fonte: l?.fonte || nomeQuadro, ir, destinos }} /></section>
      {outros.length > 0 && <nav className="ld-foco-o" aria-label="Outros números deste dado">{outros.slice(0, 6).map((o) => <button key={o.k} type="button" onClick={() => trocar(o.k)}><b className={'t-' + (o.tom || 'neutro')}>{o.valor}</b><span>{o.nome}</span></button>)}</nav>}
    </div>
  )
}

/** Botão do topo: pergunta sobre o dado inteiro. */
export function BotaoPerguntar({ quadro, nomeQuadro, area }: { quadro: string; nomeQuadro: string; area: string | null }) {
  const [aberta, setAberta] = useState(false)
  useEffect(() => setAberta(false), [quadro])
  return <>
    <button className="dp-bt ld-perguntar" onClick={() => setAberta(true)} title="Pergunte sobre este dado"><Icone n="chat" t={18} />Perguntar<Ajuda chave="g2-ld-perguntar" /></button>
    {aberta && <Folha titulo={nomeQuadro.replace(/:.*$/, '')} sub="Pergunte a este dado" fechar={() => setAberta(false)}><Pergunte quadro={quadro} area={area} /></Folha>}
  </>
}

const daTela = (r: HTMLElement): Gestao => { const d = r.closest<HTMLElement>('[data-gestao]')?.dataset; return { tipo: d?.gestao, nome: d?.lugar } }
/** Dono 23/12 22h08: "precisa de você hoje, tudo isso aqui pode virar uma meta": o botão fica em cada linha. */
export function MetaDaLinha({ i, ir, classe }: { i: ItemResumo; ir: (h: string) => void; classe: string }) {
  return <LevarParaCentral classe={classe} ir={ir} resumo={i.mostra} fonte={{ id: `${i.pagina}__${idSeguro(`${i.quadro.replace(/^datasus_/, '')} ${i.id}`)}`.slice(0, 60), nome: i.nome, quadro: i.quadro, num: i.id }} meta={preDoResumo(i)} />
}
/** Um número de "Precisa de você hoje", pronto para virar meta: do botão da linha e da tela "Qual é a sua meta?". */
export function preDoResumo(i: ItemResumo): PreMeta {
  const casa = /,(\d+)/.exec(i.mostra), valor = lerNumero(i.mostra) ?? undefined
  return { k: refLido(i.quadro, i.id), nome: i.nome, resumo: i.forte, mostra: i.mostra, tom: i.tom === 'neutro' ? '' : i.tom, u: i.mostra.includes('%') ? '%' : i.mostra.includes('R$') ? 'R$' : '', casas: casa && !/mi|bi|mil/.test(i.mostra) ? casa[1].length : 0, valor }
}

/** Os mesmos números, no alto da lista das páginas de dados do painel, antes dos assuntos (dono 23/12, 19h54). */
export function HojeNaLista({ area, podeVer, abrir, ir }: { area: string | null; /** só para quem tem Central: o botão de criar a meta */ ir?: (h: string) => void; podeVer: (pagina: string) => boolean; abrir: (i: ItemResumo) => void }) {
  const itens = (useResumo(area) ?? []).filter((i) => podeVer(i.pagina)).slice(0, 6)
  if (!itens.length) return null
  return <><b>Precisa de você hoje</b>{itens.map((i) => (
    <div key={i.quadro} className="ld-hoje-c"><button role="menuitem" className="ld-hoje-l" onClick={() => abrir(i)}><span>{i.nome}<small className={i.tom}>{i.forte}</small></span><strong data-seta={i.seta} data-tom={i.tom}>{i.mostra}</strong></button>
      {ir && <MetaDaLinha i={i} classe="ld-hoje-m" ir={ir} />}</div>))}</>
}

/** "O que preciso ver hoje?": na lista dos dados, o que pede ação vem primeiro. Tocou, abre o dado já no número. */
export function PrecisaDeVoce({ area, podeVer, abrir, total, children, ir }: { area: string | null; /** só para quem tem Central */ ir?: (h: string) => void; podeVer: (pagina: string) => boolean; abrir: (i: ItemResumo) => void; /** quantos dados há na lista inteira */ total: number; children: React.ReactNode }) {
  const resumo = useResumo(area), orbita = useOrbita()
  const [todos, setTodos] = useState(false)
  if (!resumo) return null
  const itens = resumo.filter((i) => podeVer(i.pagina)).slice(0, 6)
  if (!itens.length) return <>{children}</>
  return (<>
    <section className={"ld-hoje" + (orbita ? " orb-hoje" : "")} aria-label="Precisa de você hoje">
      <h2>Precisa de você hoje</h2>
      {orbita ? <NumerosEmOrbita lista={itens.map((i) => { const v = lerNumero(i.mostra) ?? 0; return { id: i.quadro + i.id, nome: i.nome, mostra: i.mostra, sub: i.forte, cor: i.tom === 'ruim' || i.tom === 'atencao' || i.tom === 'bom' ? i.tom : 'azul', v: i.mostra.includes('%') ? v / 100 : 1, abrir: () => abrir(i), meta: ir && <MetaDaLinha i={i} classe="orb-bt" ir={ir} /> } })} /> : <div>{itens.map((i) => (
        <div key={i.quadro} className="ld-hoje-i"><button onClick={() => abrir(i)}>
          <span><b>{i.nome}</b><small className={i.tom}>{i.forte}</small></span>
          <strong data-seta={i.seta} data-tom={i.tom}>{i.mostra}</strong>
        </button>{ir && <MetaDaLinha i={i} classe="ld-hoje-m" ir={ir} />}</div>))}</div>}
    </section>
    <button className="ld-todos" aria-expanded={todos} onClick={() => setTodos(!todos)}>Todos os dados ({total})<Icone n="seta" t={18} /></button>
    {todos && children}
  </>)
}

const paraB64 = (b: Blob) => new Promise<string>((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => erro(new Error('Não consegui ler o áudio.')); r.readAsDataURL(b) })
/** "Pergunte a este dado": escreve (no celular, também fala; dono 23/12: "em tela grande nada disso é por voz"); a resposta sai só dos números do quadro, com a fonte. */
export function Pergunte({ quadro, area, sobre }: { quadro: string; area: string | null; /** número aberto */ sobre?: string }) {
  const l = useLeitura(quadro)
  const comVoz = useDispositivo() === 'celular'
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
      {sobre && <h3>Pergunte sobre este número</h3>}
      {conversa.map((c, i) => <div key={i} className="ld-qa"><p className="ld-q">{c.pergunta}</p><div className="ld-a"><TextoEditavel texto={c.resposta} salvar={(t) => setConversa((l) => l.map((x) => (x === c ? { ...x, resposta: t } : x)))} apagar={() => setConversa((l) => l.filter((x) => x !== c))}><p>{c.resposta}</p></TextoEditavel>{c.fonte && <small>De onde veio: {c.fonte}</small>}</div></div>)}
      {!conversa.length && !ocupado && <p className="ld-dica">A resposta sai só dos números deste dado, com a fonte.</p>}
      {ocupado && <p className="ld-dica" role="status">Procurando nos números…</p>}
      {erro && <p className="ld-erro" role="alert">{erro}</p>}
      {!ocupado && ideias.length > 0 && <div className="ld-ideias">{ideias.map((t) => <button key={t} onClick={() => void mandar({ texto: t })}>{t}</button>)}</div>}
      <form className={'ld-entrada' + (gravando ? ' gravando' : '')} onSubmit={(e) => { e.preventDefault(); if (texto.trim()) void mandar({ texto: texto.trim() }) }}>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={600} disabled={ocupado || gravando} placeholder={gravando ? 'Ouvindo. Toque para parar.' : comVoz ? 'Escreva ou fale' : 'Escreva sua pergunta'} aria-label="Sua pergunta" />
        {comVoz && <button type="button" className="ld-mic" onClick={() => void falar()} disabled={ocupado} aria-label={gravando ? 'Parar e perguntar' : 'Falar a pergunta'} aria-pressed={gravando}><Icone n={gravando ? 'pausa' : 'mic'} t={18} /></button>}
        <button type="submit" className="ld-ir" disabled={ocupado || gravando || !texto.trim()} aria-label="Perguntar"><Icone n="enviar" t={18} /></button>
      </form>
    </section>
  )
}

/**
 * Todo número e toda linha da página abre ali mesmo (dono 23/12). O que já tinha botão ou link continua igual.
 * O painel mora logo abaixo da linha tocada: numa grade ou fila, abaixo da grade; numa tabela, na linha seguinte.
 */
export function LinhasQueAbrem({ raiz, quadro, nomeQuadro, areaQuadro, area, quem, ir, destinos, numero, abriu }: { destinos?: Destinos; raiz: RefObject<HTMLDivElement | null>; quadro: string; nomeQuadro: string; areaQuadro: string | null; area: string | null; quem: QuemUsa; ir: (h: string) => void; /** número para abrir sozinho (veio da lista) */ numero?: string | null; abriu?: () => void }) {
  const l = useLeitura(quadro)
  const lida = useRef(l); lida.current = l
  const [sel, setSel] = useState<{ linha: Linha; el: HTMLElement; casa: HTMLElement; volta?: NumeroAberto } | null>(null)
  const atual = useRef(sel); atual.current = sel
  // número da lista que a página mostra dentro de um botão (Segurança, Emprego): abre na folha
  const [solto, setSolto] = useState<NumeroLido | null>(null)
  useEffect(() => setSolto(null), [quadro])
  // voltou do "Mudar" ou da cobrança: reabre o número que estava aberto
  const [volta] = useState(() => numeroParaReabrir(quadro))
  const abrirEl = useRef<(e: HTMLElement, v?: NumeroAberto) => boolean>(() => false)
  const marcarJa = useRef<() => void>(() => undefined)
  useEffect(() => {
    const r = raiz.current
    if (!r) return
    const fechar = () => { const s = atual.current; if (!s) return; delete s.el.dataset.aberta; s.el.setAttribute('aria-expanded', 'false'); const linha = s.casa.closest('.ld-aqui'); linha?.parentNode?.removeChild(linha); atual.current = null; setSel(null) }
    const abrir = (e: HTMLElement, volta?: NumeroAberto) => {
      if (atual.current?.el === e) { fechar(); return true }
      const x = lerLinha(e)
      if (!x.nome && !x.valor) return false
      fechar()
      const casa = porBaixo(e, r)
      e.dataset.aberta = '1'; e.setAttribute('aria-expanded', 'true')
      const s = { linha: { ...x, nome: x.nome.charAt(0).toUpperCase() + x.nome.slice(1) }, el: e, casa, volta }
      atual.current = s; setSel(s)
      return true
    }
    abrirEl.current = abrir
    const marcar = () => {
      // a página se refez e levou a linha junto: fecha, para o painel não ficar solto
      if (atual.current && (!r.contains(atual.current.el) || !r.contains(atual.current.casa))) fechar()
      r.querySelectorAll<HTMLElement>(NUMEROS).forEach((x) => {
        const e = linhaDe(x, r)
        if (!e || e.dataset.toca) return
        e.dataset.toca = '1'
        // linha de tabela continua linha para o leitor de tela; linha com botão dentro não vira botão
        if (e.tagName !== 'TR' && !e.querySelector('button, a, input, select')) { e.setAttribute('role', 'button'); e.setAttribute('aria-expanded', 'false') }
        if (!e.hasAttribute('tabindex')) e.tabIndex = 0
      })
      // a seta: só no número com leitura própria que subiu, caiu ou parou
      r.querySelectorAll<HTMLElement>('[data-toca]').forEach((e) => {
        const v = valorDe(e), linha = lerLinha(e), lido = v && acharNumero(lida.current, linha), c = lido?.curta
        if (!v) return
        // dono 24/12: número ruim aparece com a cor de ruim, também quando não tem seta
        // e só o que é da gestão de quem vê (9h48): o de outro lugar fica para comparar, sem acender
        const fora = foraDaGestao({ nome: linha.nome, secao: linha.secao, coluna: e.closest('table')?.querySelector('thead th')?.textContent ?? '' }, daTela(r))
        const cor = fora ? 'fora' : tomDoNumero({ nome: linha.nome, valor: linha.valor, lido, escrito: selo(e), texto: e.textContent ?? '', assunto: `${linha.secao}|${nomeQuadro}` })
        if (cor) v.dataset.cor = cor; else delete v.dataset.cor
        if (c?.seta) { v.dataset.seta = c.seta; v.dataset.tom = c.tom } else { delete v.dataset.seta; delete v.dataset.tom }
      })
      // dono 24/12 11h34: o número principal e as linhas que são botão também ficam verdes ou vermelhos
      numerosSemToque(r).forEach((x) => {
        const linha = { nome: x.nome, valor: x.valor, detalhe: '', secao: x.secao }
        const c = foraDaGestao({ nome: x.nome }, daTela(r)) ? 'fora' : tomDoNumero({ ...linha, escrito: x.selo, lido: acharNumero(lida.current, linha), texto: x.texto, assunto: `|${nomeQuadro}` })
        if (c) x.v.dataset.cor = c; else delete x.v.dataset.cor
      })
    }
    marcarJa.current = marcar
    const clique = (e: MouseEvent) => { if (e.defaultPrevented || String(getSelection() ?? '') || !(e.target instanceof Element)) return; const x = linhaDe(e.target, r); if (x) abrir(x) }
    const tecla = (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLElement && e.target.dataset.toca) { const x = linhaDe(e.target, r); if (x && abrir(x)) e.preventDefault() } }
    marcar()
    let espera = 0
    const o = new MutationObserver(() => { cancelAnimationFrame(espera); espera = requestAnimationFrame(marcar) })
    o.observe(r, { childList: true, subtree: true, characterData: true })
    r.addEventListener('click', clique); r.addEventListener('keydown', tecla)
    return () => { cancelAnimationFrame(espera); o.disconnect(); r.removeEventListener('click', clique); r.removeEventListener('keydown', tecla); fechar() }
  }, [raiz, quadro, nomeQuadro])
  useEffect(() => { marcarJa.current() }, [l])
  // veio da lista "Precisa de você hoje": abre o número assim que a linha dele aparecer
  useEffect(() => {
    if (!numero || !l) return
    let vezes = 0
    const t = setInterval(() => {
      const e = [...(raiz.current?.querySelectorAll<HTMLElement>('[data-toca]') ?? [])].find((x) => acharNumero(l, lerLinha(x))?.id === numero)
      if (e && !e.dataset.aberta) { abrirEl.current(e); requestAnimationFrame(() => e.scrollIntoView({ block: 'center' })) }
      if (e || ++vezes > 20) { clearInterval(t); if (!e) setSolto(l.numeros.find((x) => x.id === numero) ?? null); abriu?.() }
    }, 150)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numero, l])
  // linha sem leitura do servidor que a pessoa acompanha na Central: atualiza quando a página do dado abre
  const central = useMeuPainel().central, pagina = destinos?.pagina
  useEffect(() => {
    const meus = Object.values(central ?? {}).filter((c) => pagina && c.ref.startsWith(`linha:${pagina}:`))
    if (!meus.length) return
    const t = setTimeout(() => {
      const vistas = [...(raiz.current?.querySelectorAll<HTMLElement>('[data-toca]') ?? [])].map(lerLinha)
      registrarLeituras(central, Object.fromEntries(meus.flatMap((c) => { const x = vistas.find((y) => refLinha(pagina!, chaveDe(y)) === c.ref); return x ? [[c.id, lerDaLinha(x)]] : [] })))
    }, 1500)
    return () => clearTimeout(t)
  }, [central, pagina, quadro, raiz])
  useEffect(() => {
    if (!volta) return
    esquecerReabrir()
    let vezes = 0
    const t = setInterval(() => {
      const e = [...(raiz.current?.querySelectorAll<HTMLElement>('[data-toca]') ?? [])].find((x) => chaveDe(lerLinha(x)) === volta.linha)
      if (e && !e.dataset.aberta) { abrirEl.current(e, volta); requestAnimationFrame(() => e.scrollIntoView({ block: 'center' })) }
      if (e || ++vezes > 40) clearInterval(t)
    }, 150)
    return () => clearInterval(t)
  }, [volta, raiz])
  const rodape = raiz.current?.querySelector('.dp-data span')?.textContent?.split(' · ').slice(1).join(' · ')
  const ctx = { ...quem, quadro, nomeQuadro, areaQuadro, areaPedido: area, fonte: l?.fonte || rodape || nomeQuadro, ir, destinos }
  if (solto && !sel) return <FolhaNumero n={solto} l={l ?? null} fechar={() => setSolto(null)} ctx={ctx} />
  if (!sel) return null
  const n = acharNumero(l, sel.linha)
  return createPortal(<Explica key={sel.linha.secao + sel.linha.nome} n={n} linha={sel.linha} l={l} cobrando={!!sel.volta?.cobranca} inicio={sel.volta?.cobranca} ctx={ctx} />, sel.casa)
}
