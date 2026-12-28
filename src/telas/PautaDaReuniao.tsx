/*
 * A pauta como um cartão bonito, preenchida aos poucos por quem recebeu a missão (dono 27/12), e o que vai para a tela na reunião.
 * Quem preenche: quem faz a ata (por voz ou escrita) e quem chamou a reunião. Tudo o que o Nosso Time escreve passa pela pessoa antes.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import { escolherQuemFazAta, guardarPauta, montarPautaVoz, mudarReuniao, passarAta, pedirTrocaDaAta, tirarPedidoDeTroca } from '../lib/dados'
import { daCentral } from '../lib/ata'
import { separarDecisoes, SEM_OBJETIVO } from '../lib/arvore'
import type { ProjetoG } from '../lib/gestao'
import { lerMeta, numerosDoApp, type LeituraMeta, type Numero } from '../lib/metaCentral'
import { useLeituras } from '../lib/leituraDado'
import type { AssuntoPauta, Item, Membro, Reuniao } from '../lib/modelo'
import { ehModelo, MODELO_PADRAO, MODELOS_REUNIAO, preenchido, type DadosSlides } from '../lib/slidesReuniao'
import { LAYOUTS_APRES } from '../lib/layoutInicio'
import { ondeTrabalha } from '../lib/responsaveis'
import { useAcao } from '../ui'
import { paraB64, relogio, useGravacao } from './Ata'
import { BuscaPessoa } from './BuscaPessoa'
import { pautaDe } from './CentralReuniao'
import { Circulo, useOrbita } from './fone/Orbita'
import { useGestaoViva } from './gestaoViva'
import { MiniModelo } from './MiniModelo'
import { ficouVelha, mexeNaApres } from '../lib/apresReuniao'
import { montarApres } from '../lib/dados'
import { EditarApres } from './ApresDaReuniao'
import './pauta-reuniao.css'

const ApresReuniao = lazy(() => import('./ApresReuniao').then((m) => ({ default: m.ApresReuniao })))
export type Gestao = { area: string | null; topo: boolean }
/** A reunião que tem pauta em cartão e apresentação: as das metas e da Central, e a que já tem assuntos. */
export const comPauta = (r: Reuniao) => daCentral(r) || Boolean(r.assuntos)
type Linha = { t: string; a: AssuntoPauta; causa?: string }
type Dados = { pauta: Linha[]; projs?: ProjetoG[]; meta?: LeituraMeta; antes?: Item[]; ultima?: number }

/** Para os chefes e gabinetes: a pauta com o que está nas metas. Quem não vê as metas recebe só os assuntos escritos. */
export function PautaDaReuniao(p: { r: Reuniao; eu: Membro; membros: Membro[]; adm: boolean; reunioes: Reuniao[]; itens: Item[]; gestao?: Gestao }) {
  return p.gestao && daCentral(p.r) ? <ComMetas {...p} gestao={p.gestao} /> : <Miolo {...p} d={{ pauta: pautaDe(p.r.assuntos ? p.r : { ...p.r, assuntos: [] }, []) }} />
}
type P = Parameters<typeof PautaDaReuniao>[0]
function ComMetas(p: P & { gestao: Gestao }) {
  const { r, reunioes, itens, gestao } = p, g = useGestaoViva(gestao.topo, itens, gestao.area)
  const ultima = useMemo(() => reunioes.filter((x) => x.id !== r.id && x.status === 'encerrada' && x.quando < r.quando && daCentral(x) && (!r.meta || x.meta === r.meta)).sort((a, b) => b.quando - a.quando)[0]?.quando ?? 0, [reunioes, r])
  const obj = g.arvore.find((o) => o.p.id === r.meta), kLido = obj?.p.meta?.k?.startsWith('lido:') ? obj.p.meta.k : '', lidos = useLeituras(kLido ? [kLido.split(':')[1]] : [])
  const d = useMemo<Dados>(() => {
    const projs = g.projs.filter((x) => (r.meta ? x.plano.id === r.meta : x.plano.id !== SEM_OBJETIVO))
    let lido: Numero[] = []
    if (kLido) { const [, q, ...id] = kLido.split(':'), l = lidos[q], n = l?.numeros?.find((x) => x.id === id.join(':') || x.alias?.includes(id.join(':'))); if (n) lido = [{ id: kLido, nome: n.nome, curto: n.nome, grupo: '', fonte: l!.fonte, u: n.u === '%' ? '%' : '', casas: n.casas ?? 0, sentido: n.bom === 'cai' ? 'descer' : 'subir', atual: n.valor }] }
    // o combinado das reuniões desta meta; na reunião de todas as metas, de todas
    const daMeta = new Set(reunioes.filter((x) => x.meta === r.meta).map((x) => x.id)), ids = new Set(projs.map((x) => x.i.id))
    const antes = separarDecisoes(itens).antes.filter((i) => !r.meta || daMeta.has(i.da_reuniao?.id ?? '') || ids.has(i.da_reuniao?.sobre ?? ''))
    return { projs, antes, ultima, meta: obj ? lerMeta(obj.p, obj.ps, [...g.ind, ...numerosDoApp(itens), ...lido], g.metas) : undefined,
      pauta: pautaDe(r, g.projs).map((y) => ({ t: y.t, a: y.a })) }
  }, [g, r, reunioes, itens, ultima, obj, kLido, lidos])
  return <Miolo {...p} d={d} lendo={g.lendo} />
}

function Miolo({ r, eu, membros, adm, d, lendo, reunioes }: P & { d: Dados; lendo?: boolean }) {
  const [abrir, setAbrir] = useState<{ so: boolean; assunto?: number } | null>(null), fechada = r.status === 'encerrada'
  const dono = r.criador === eu.id || adm, fazAta = r.ata_de?.id === eu.id && !fechada, edita = (dono || fazAta) && !fechada
  // dono 28/12: a apresentação própria desta reunião. Falta, ou ficou velha sem ninguém ter mexido: o Nosso Time escreve quando quem pode abre
  const ap = r.apresentacao, mexe = Boolean(r.meta) && mexeNaApres(r, eu), [escreve, setEscreve] = useState(false), [mudando, setMudando] = useState(false), [erroAp, setErroAp] = useState(''), pediu = useRef('')
  const velha = Boolean(ap && !fechada && ficouVelha(ap, d.projs)), escrever = () => { setEscreve(true); setErroAp(''); return montarApres(r, eu, reunioes, { meta: d.meta, projs: d.projs }).catch((e) => { setErroAp((e as Error).message || 'Não deu para montar agora. Tente de novo.'); throw e }).finally(() => setEscreve(false)) }
  const sozinha = mexe && !lendo && !fechada && (!ap || (velha && !ap.mudou && Date.now() - ap.em > 6 * 3600e3))
  useEffect(() => { if (sozinha && pediu.current !== r.id) { pediu.current = r.id; void escrever().catch(() => undefined) } }, [sozinha, r.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const dados: DadosSlides = { apres: ap, encerrada: fechada, quando: r.quando, assunto: r.assunto, preenche: r.ata_de?.nome, projs: d.projs, meta: d.meta, antes: d.antes, ultima: d.ultima, pauta: d.pauta.map((x) => ({ t: x.t, ponto: x.a.ponto, quem: x.a.quem })) }
  // quem preenche pode não ver as metas: na primeira vez que quem chamou abre, a pauta montada fica guardada para a pessoa
  const deixar = r.criador === eu.id && Boolean(r.ata_de) && !r.assuntos && !fechada && !lendo && d.pauta.length > 0, deixou = useRef(false)
  useEffect(() => { if (deixar && !deixou.current) { deixou.current = true; void guardarPauta(r.id, d.pauta.map((x) => ({ ...x.a, t: x.t.slice(0, 200) }))).catch(() => undefined) } }, [deixar, r.id, d.pauta])
  const botoes = <Abrir completa={Boolean(d.projs || ap)} vazia={!d.pauta.length} abrir={(so) => setAbrir({ so })} />
  const cuidar = r.meta && (mexe || escreve) && <div className="rpa-cuidar" aria-live="polite">
    <p>{escreve ? 'O Nosso Time está escrevendo a apresentação desta reunião…' : erroAp || (ap ? (ap.mudou ? (velha ? 'Tem novidade nas etapas desde a última mudança.' : `Mudada por ${ap.nome}.`) : ap.primeira ? 'Escrita pelo Nosso Time com o objetivo da meta.' : 'Escrita pelo Nosso Time com o que já foi feito.') : 'Esta reunião ainda não tem apresentação própria.')}</p>
    {mexe && !escreve && (ap ? <><button type="button" className="rpa-link" onClick={() => setMudando(true)}><Icone n="lapis" t={16} />Mudar a apresentação<Ajuda chave="g9-apres-mudar" /></button>{velha && ap.mudou && <button type="button" className="rpa-link" onClick={() => void escrever().catch(() => undefined)}>Escrever de novo com as novidades</button>}</> : <button type="button" className="rpa-link" onClick={() => void escrever().catch(() => undefined)}>Montar a apresentação</button>)}
  </div>
  // quem conduz a reunião acha o que vai para a tela primeiro; quem preenche, a pauta
  return <div className="rpa">
    {!fazAta && botoes}
    {!fazAta && cuidar}
    <Cartao r={r} eu={eu} membros={membros} l={d.pauta} edita={edita} fazAta={fazAta} lendo={lendo} ver={(k) => setAbrir({ so: true, assunto: k })} />
    {fazAta && botoes}
    {fazAta && cuidar}
    <Modelo r={r} eu={eu} />
    {mudando && ap && <EditarApres key={ap.em} r={r} eu={eu} fechar={() => setMudando(false)} refazer={escrever} />}
    {abrir && <Suspense fallback={null}><ApresReuniao d={dados} so={abrir.so} assunto={abrir.assunto} modelo={lerModelo(r)} mudarModelo={(m) => guardarModelo(r, eu, m)} fechar={() => setAbrir(null)} /></Suspense>}
  </div>
}

/* ------------------------------------------------------------------ o modelo desta reunião */
const chave = (id: string) => 'nt_apres_reuniao_' + id
const vale = (m?: string | null) => (ehModelo(m) || LAYOUTS_APRES.some((l) => 'v:' + l.id === m) ? (m as string) : '')
function lerModelo(r: Reuniao): string { let meu = ''; try { meu = localStorage.getItem(chave(r.id)) ?? '' } catch { /* sem armazenamento */ } return vale(meu) || vale(r.apres) || MODELO_PADRAO }
/** Quem chamou escolhe para todos; os outros mudam só na própria tela. */
function guardarModelo(r: Reuniao, eu: Membro, m: string) {
  if (r.criador === eu.id) { try { localStorage.removeItem(chave(r.id)) } catch { /* segue */ } void mudarReuniao(r.id, { apres: m }).catch(() => undefined) }
  else { try { localStorage.setItem(chave(r.id), m) } catch { /* vale só agora */ } }
}
/** O que vai para a tela: tudo ou só a pauta. */
function Abrir({ completa, vazia, abrir }: { completa: boolean; vazia: boolean; abrir: (so: boolean) => void }) {
  return <div className="rpa-dois" role="group" aria-label="Apresentação">
    {completa && <button type="button" className="primario" onClick={() => abrir(false)}><Icone n="tv" t={19} />Apresentação completa<Ajuda chave="g5-apr-completa" /></button>}
    <button type="button" className={completa ? '' : 'primario'} disabled={vazia} onClick={() => abrir(true)}><Icone n="documento" t={19} />Só a pauta<Ajuda chave="g5-apr-pauta" /></button>
  </div>
}
function Modelo({ r, eu }: { r: Reuniao; eu: Membro }) {
  const celular = useOrbita(), [, refaz] = useState(0), atual = lerModelo(r), [outros, setOutros] = useState(atual.startsWith('v:'))
  const escolhe = (id: string) => { guardarModelo(r, eu, id); refaz((n) => n + 1) }
  const op = (id: string, nome: string) => <button key={id} type="button" role="radio" aria-checked={atual === id} className={'rpa-mod' + (atual === id ? ' on' : '')} onClick={() => escolhe(id)}><MiniModelo id={id} /><span>{nome}</span></button>
  return <section className="rpa-apres" aria-label="Modelo da apresentação">
    <h2>Modelo da apresentação</h2>
    <div className="rpa-mods" role="radiogroup" aria-label="Modelo da apresentação">{MODELOS_REUNIAO.map((m) => op(m.id, m.nome))}{outros && !celular && LAYOUTS_APRES.filter((l) => l.id !== 'padrao' && l.id !== 'caminho').map((l) => op('v:' + l.id, l.nome))}</div>
    {!outros && !celular && <button type="button" className="rpa-link" onClick={() => setOutros(true)}>Ver os outros layouts do Nosso Time</button>}
  </section>
}

/* ------------------------------------------------------------------ o cartão */
type Proposta = AssuntoPauta & { n?: number }
function Cartao({ r, eu, membros, l, edita, fazAta, lendo, ver }: { r: Reuniao; eu: Membro; membros: Membro[]; l: Linha[]; edita: boolean; fazAta: boolean; lendo?: boolean; ver: (k: number) => void }) {
  const [aberto, setAberto] = useState<number | null>(null), [rasc, setRasc] = useState<AssuntoPauta>({}), [falar, setFalar] = useState(false), [props, setProps] = useState<Proposta[] | null>(null)
  const { ocupado, executar, Mensagens, setErro } = useAcao(), v = useGravacao(setErro)
  const n = l.filter((x) => preenchido(x.a)).length, atual: AssuntoPauta[] = l.map((x) => ({ ...x.a, t: x.t }))
  const nomes = useMemo(() => [...new Set(membros.filter((m) => !m.dono).map((m) => m.nome))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [membros])
  const guardar = (x: AssuntoPauta[]) => executar(() => guardarPauta(r.id, x))
  const editar = (k: number) => { setRasc(k < l.length ? atual[k] : { t: '', quem: '' }); setAberto(k); setFalar(false) }
  const limpa = (a: AssuntoPauta): AssuntoPauta => ({ ...(a.item ? { item: a.item } : {}), t: (a.t ?? '').trim().slice(0, 200), ...(a.ponto?.trim() ? { ponto: a.ponto.trim().slice(0, 400) } : {}), ...(a.quem?.trim() ? { quem: a.quem.trim().slice(0, 80) } : {}) })
  const pronto = () => { const a = limpa(rasc); if (!a.t) { setErro('Escreva o assunto.'); return } const x = [...atual]; x[aberto ?? x.length] = a; void guardar(x).then(() => setAberto(null)) }
  const mover = (de: number, para: number) => { const x = [...atual], [y] = x.splice(de, 1); x.splice(para, 0, y); setAberto(para); void guardar(x) }
  const escreverPauta = () => void executar(async () => {
    if (!v.audio) return
    // a pauta montada pelo Nosso Time ainda não está guardada: guarda antes, para a fala saber de qual assunto a pessoa falou
    if (!r.assuntos && atual.length) await guardarPauta(r.id, atual)
    const j = await montarPautaVoz(r.id, { mime: v.audio.type || 'audio/webm', b64: await paraB64(v.audio) })
    if (!j.assuntos?.length) throw new Error('Não deu para entender os assuntos. Fale de novo ou toque em “Prefiro escrever”.')
    setProps(j.assuntos); v.setAudio(null); setFalar(false)
  })
  const aceitar = () => { const x = [...atual]; for (const { n: k, ...a } of props ?? []) { if (k && x[k - 1]) x[k - 1] = limpa({ ...x[k - 1], ponto: a.ponto || x[k - 1].ponto, quem: a.quem || x[k - 1].quem }); else if (a.t?.trim()) x.push(limpa(a)) } void guardar(x).then(() => setProps(null)) }
  const campos = (a: AssuntoPauta, muda: (c: Partial<AssuntoPauta>) => void, fixo?: boolean) => <div className="rpa-campos">
    {fixo ? <b>{a.t}</b> : <label>Assunto<textarea rows={2} value={a.t ?? ''} maxLength={200} disabled={ocupado} onChange={(e) => muda({ t: e.target.value })} /></label>}
    <label>O que precisa ser decidido<textarea rows={2} value={a.ponto ?? ''} maxLength={400} disabled={ocupado} onChange={(e) => muda({ ponto: e.target.value })} /></label>
    <label>Quem conduz<input list="rpa-nomes" value={a.quem ?? ''} maxLength={80} disabled={ocupado} onChange={(e) => muda({ quem: e.target.value })} /></label></div>
  return <section className="rpa-cartao" aria-label="Pauta">
    <header><h2>{fazAta ? 'Você preenche a pauta' : 'Pauta'}</h2>{l.length > 0 && <b className={n === l.length ? 'ok' : ''}>{n} de {l.length} {l.length === 1 ? 'preenchido' : 'preenchidos'}</b>}</header>
    {fazAta && <p className="rpa-ja"><Icone n="ok" t={17} />Você já está na reunião</p>}
    {edita && <datalist id="rpa-nomes">{nomes.map((x) => <option key={x} value={x} />)}</datalist>}
    {props ? <div className="rpa-conf"><h3>Confira antes de guardar</h3>
      {props.map((a, k) => <div key={k} className="rpa-prop">{campos(a.n ? { ...a, t: atual[a.n - 1]?.t } : a, (c) => setProps(props.map((y, i) => (i === k ? { ...y, ...c } : y))), Boolean(a.n))}<button type="button" className="rpa-link ruim" disabled={ocupado} onClick={() => setProps(props.length > 1 ? props.filter((_, i) => i !== k) : null)}>Tirar</button></div>)}
      <Mensagens /><button type="button" className="rpa-bt cheio" disabled={ocupado} onClick={aceitar}>Guardar na pauta</button><button type="button" className="rpa-link" disabled={ocupado} onClick={() => setProps(null)}>Desistir</button></div>
    : <>
      {!l.length && <p className="rpa-vazia">{lendo ? 'Lendo as metas…' : 'Nenhum assunto ainda.'}</p>}
      <ol className="rpa-lista">{l.map((x, k) => <li key={k} className={preenchido(x.a) ? 'ok' : ''}><i>{k + 1}</i>{aberto === k ? <div className="rpa-edita">{campos(rasc, (c) => setRasc({ ...rasc, ...c }))}
        <Mensagens /><button type="button" className="rpa-bt cheio" disabled={ocupado} onClick={pronto}>Guardar</button>
        <span className="rpa-mexe"><button type="button" disabled={ocupado || k === 0} onClick={() => mover(k, k - 1)}>Subir</button><button type="button" disabled={ocupado || k === l.length - 1} onClick={() => mover(k, k + 1)}>Descer</button><button type="button" disabled={ocupado} className="ruim" onClick={() => void guardar(atual.filter((_, i) => i !== k)).then(() => setAberto(null))}>Tirar</button><button type="button" disabled={ocupado} onClick={() => setAberto(null)}>Fechar</button></span></div>
        : <><button type="button" className="rpa-a" onClick={() => (edita ? editar(k) : ver(k))}><b>{x.t}</b><small>{x.a.ponto || (edita ? 'Falta preencher' : 'A preencher')}</small>{x.a.quem && <small>Conduz: {x.a.quem}</small>}</button>
          <button type="button" className="rpa-ver" aria-label={`Mostrar na tela só: ${x.t}`} title="Mostrar só este na tela" onClick={() => ver(k)}><Icone n="tv" t={19} /></button></>}</li>)}</ol>
      {aberto === l.length && edita ? <div className="rpa-edita rpa-novo">{campos(rasc, (c) => setRasc({ ...rasc, ...c }))}<Mensagens /><button type="button" className="rpa-bt cheio" disabled={ocupado} onClick={pronto}>Pôr na pauta</button><button type="button" className="rpa-link" onClick={() => setAberto(null)}>Desistir</button></div>
      : edita && aberto == null && l.length < 20 && (falar || fazAta) ? <div className={'rpa-voz' + (v.gravando ? ' on' : '')}>
        <Circulo r={136} partes={[{ de: 0, ate: v.gravando ? Math.max(0.02, Math.min(1, v.seg / 600)) : 1, cor: v.gravando ? 'ruim' : v.audio ? 'bom' : 'azul', esp: 16 }]}><button type="button" className="rpa-mic" aria-label={v.gravando ? 'Parar de gravar' : 'Falar a pauta'} aria-pressed={v.gravando} disabled={ocupado} onClick={() => void v.tocar()}><Icone n={v.gravando ? 'pausa' : 'mic'} t={36} /></button></Circulo>
        <b role="status">{v.gravando ? `Ouvindo, ${relogio(v.seg)}` : v.audio ? `Gravado, ${relogio(v.seg)}` : <>Falar a pauta<Ajuda chave="g5-pauta-falar" /></>}</b><small>{v.gravando ? 'Toque de novo quando terminar' : 'O Nosso Time ouve e escreve'}</small>
        <Mensagens />{v.audio && !v.gravando ? <button type="button" className="rpa-bt cheio" disabled={ocupado} aria-busy={ocupado} onClick={escreverPauta}>{ocupado ? 'O Nosso Time está escrevendo…' : 'Escrever na pauta'}</button> : !v.gravando && <button type="button" className="rpa-bt" onClick={() => { const falta = l.findIndex((x) => !preenchido(x.a)); editar(falta < 0 ? l.length : falta) }}><Icone n="lapis" t={18} />Prefiro escrever</button>}</div>
      : aberto == null && <Mensagens />}
      {edita && aberto == null && !v.gravando && !v.audio && <div className="rpa-mais"><button type="button" className="rpa-link" onClick={() => editar(l.length)}><Icone n="mais" t={16} />Pôr outro assunto</button>{!fazAta && !falar && <button type="button" className="rpa-link" onClick={() => setFalar(true)}><Icone n="mic" t={16} />Falar a pauta<Ajuda chave="g5-pauta-falar" /></button>}</div>}
      {!fazAta && r.ata_de && <footer>{r.ata_de.nome} preenche a pauta e faz a ata</footer>}
    </>}
    {fazAta && !v.gravando && !props && aberto == null && <PassarOuTrocar r={r} eu={eu} membros={membros} />}
  </section>
}

/* ------------------------------------------------------------------ passar para outra pessoa, pedir substituição */
export function PassarOuTrocar({ r, eu, membros }: { r: Reuniao; eu: Membro; membros: Membro[] }) {
  const [qual, setQual] = useState<'passar' | 'trocar' | null>(null), [quem, setQuem] = useState(''), [motivo, setMotivo] = useState(''), { ocupado, executar, Mensagens } = useAcao()
  const l = membros.filter((m) => m.ativo && !m.dono && m.id !== eu.id && m.id !== r.criador).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), m = l.find((x) => x.id === quem)
  if (r.ata_troca && qual !== 'passar') return <div className="rpa-troca"><p>Você pediu substituição. Até {r.criador_nome} escolher outra pessoa, a ata continua com você.</p><Mensagens /><span className="rpa-duplo"><button type="button" className="rpa-link" onClick={() => setQual('passar')}>Passar para outra pessoa<Ajuda chave="g5-ata-passar" /></button><button type="button" className="rpa-link" disabled={ocupado} onClick={() => void executar(() => tirarPedidoDeTroca(r.id))}>Desistir do pedido</button></span></div>
  if (!qual) return <span className="rpa-duplo"><button type="button" className="rpa-link" onClick={() => setQual('passar')}>Passar para outra pessoa<Ajuda chave="g5-ata-passar" /></button><button type="button" className="rpa-link" onClick={() => setQual('trocar')}>Pedir substituição<Ajuda chave="g5-ata-trocar" /></button></span>
  return <div className="rpa-troca">{qual === 'passar' ? <><BuscaPessoa pessoas={l.map((x) => ({ id: x.id, nome: x.nome, usuario: x.usuario, sub: ondeTrabalha(x) }))} valor={quem} escolher={setQuem} rotulo="Para quem passar" vazio="Para quem passar" trava={ocupado} /><p>A pessoa já entra na reunião e recebe o aviso. Você continua na reunião.</p></>
    : <label>Por que você não pode fazer (se quiser dizer)<textarea rows={2} value={motivo} maxLength={300} disabled={ocupado} onChange={(e) => setMotivo(e.target.value)} /></label>}
    <Mensagens /><button type="button" className="rpa-bt cheio" disabled={ocupado || (qual === 'passar' && !m)} onClick={() => void executar(async () => { if (qual === 'passar') { if (m) await passarAta(r, eu, m) } else await pedirTrocaDaAta(r, eu, motivo); setQual(null) })}>{qual === 'passar' ? (m ? `Passar para ${m.nome.split(' ')[0]}` : 'Passar') : `Pedir a ${r.criador_nome.split(' ')[0]}`}</button><button type="button" className="rpa-link" disabled={ocupado} onClick={() => setQual(null)}>Desistir</button></div>
}
/** Para quem chamou: a pessoa pediu substituição. Escolher outra ou manter. */
export function PedidoDeTroca({ r, eu, membros }: { r: Reuniao; eu: Membro; membros: Membro[] }) {
  const { ocupado, executar, Mensagens } = useAcao(), l = membros.filter((m) => m.ativo && !m.dono && m.id !== eu.id && m.id !== r.ata_de?.id)
  if (!r.ata_troca || r.criador !== eu.id || r.status === 'encerrada') return null
  return <section className="bloco destaque rpa-pedido"><h2>{r.ata_troca.nome} pediu substituição</h2>{r.ata_troca.motivo && <p>“{r.ata_troca.motivo}”</p>}
    <BuscaPessoa pessoas={l.map((x) => ({ id: x.id, nome: x.nome, usuario: x.usuario, sub: ondeTrabalha(x) }))} escolher={(id) => { const m = l.find((x) => x.id === id); if (m) void executar(() => escolherQuemFazAta(r, eu, m)) }} rotulo="Quem faz a ata agora" vazio="Escolher outra pessoa" trava={ocupado} />
    <Mensagens /><button type="button" disabled={ocupado} onClick={() => void executar(() => tirarPedidoDeTroca(r.id))}>Manter {r.ata_troca.nome.split(' ')[0]}</button></section>
}
