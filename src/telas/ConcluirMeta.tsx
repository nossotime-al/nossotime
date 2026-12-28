/*
 * Concluir a meta, em tela cheia (dono 27/12 13h04 "O Nosso Time avisa e o chefe confirma" e, na escolha do modelo, "A, com o antes e
 * depois do B"). Meta com foto de antes e de depois abre com as duas dividindo a tela; meta sem foto mostra a estrada, do primeiro
 * número até a bandeira. A mesma cena abre depois no Histórico, para rever, mudar ou reabrir. Contas em src/lib/conclusao.ts.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import { fechado, paraCampo, type Membro } from '../lib/modelo'
import { criarReuniao, enviarArquivo } from '../lib/dados'
import { ORG } from '../lib/firebase'
import { fraseDaMeta, mostrar, type LeituraMeta, type MetaDoPlano } from '../lib/metaCentral'
import { abrirFase, concluirMeta, guardarMetaNova, mudarConclusao, reabrirMeta, seguirMedindo, type Plano } from '../lib/plano'
import {
  anexosDaMeta, escolherFotos, fasesDe, metaSugerida, motivoDeConcluir, NOME_RES, novaFase, numeroDaMeta, pareceDocumento, quandoTerminou, resultadoSugerido, textoSugerido, tracado,
  type Conclusao, type FotoMeta, type Resultado,
} from '../lib/conclusao'
import { lerAnalise, porLinha, VAZIA } from '../lib/analiseMeta'
import { previsaoDaConclusao } from '../lib/slidesDaMeta'
import { relerHistorico } from '../lib/historico'
import { pedirGuardado } from '../lib/usarArquivo'
import { ApresMeta } from './ApresMeta'
import { JanelaCentral } from './CentralCaminho'
import type { MetaNaTela } from './CentralMetas'
import type { ExtrasPlano } from './Gestao'
import { pedirSenha } from './PedirSenha'
import { PorCima } from './TelaFixa'
import './concluir.css'

const RES: Resultado[] = ['cumprida', 'parte', 'nao']
const dia = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...(new Date(t).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) })
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const curto = (t: string) => t.replace(/\.$/, '')
const chaveFoto = (f: FotoMeta) => f.url

/* ------------------------------------------------------------------ fotos que parecem documento ficam de fora */
/** Olha a imagem reduzida: papel fotografado é quase todo claro e sem cor. Sem conseguir olhar, vale como foto e o chefe tira. */
async function ehPapel(url: string): Promise<boolean> {
  try {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.src = url
    await Promise.race([im.decode(), new Promise((_, nao) => setTimeout(() => nao(new Error('demorou')), 8000))])
    const c = document.createElement('canvas'); c.width = c.height = 32
    const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0, 32, 32)
    return pareceDocumento(g.getImageData(0, 0, 32, 32).data)
  } catch { return false }
}
function useFotosDaMeta(x: MetaNaTela | null) {
  const { fotos, docs } = useMemo(() => anexosDaMeta(x?.o.ps ?? []), [x])
  useEffect(() => { if (x) pedirGuardado(x.o.ps.map((p) => p.i)) }, [x])
  const chave = fotos.map(chaveFoto).join('|'), [papeis, setPapeis] = useState<{ chave: string; l: Set<string> } | null>(null)
  useEffect(() => {
    let vivo = true
    void Promise.all(fotos.map(async (f) => ((await ehPapel(f.url)) ? f.url : ''))).then((l) => { if (vivo) setPapeis({ chave, l: new Set(l.filter(Boolean)) }) })
    return () => { vivo = false }
  }, [chave]) // eslint-disable-line react-hooks/exhaustive-deps
  const pronto = papeis?.chave === chave, l = pronto ? papeis.l : new Set<string>()
  return { boas: fotos.filter((f) => !l.has(f.url)), papeis: fotos.filter((f) => l.has(f.url)), docs, pronto }
}

/* ------------------------------------------------------------------ a cena: antes e depois ou a estrada */
function AntesDepois({ antes, depois }: { antes: FotoMeta; depois: FotoMeta }) {
  const [p, setP] = useState(50), caixa = useRef<HTMLDivElement>(null)
  return (
    <div className="cq-ad" ref={caixa} style={{ '--p': `${p}%` } as CSSProperties}>
      <img src={depois.url} alt={`Depois, ${dia(depois.em)}`} /><img className="antes" src={antes.url} alt={`Antes, ${dia(antes.em)}`} />
      <i className="cq-veu" /><i className="cq-corte"><Icone n="voltar" t={17} /><Icone n="seta" t={17} /></i>
      <input type="range" min={4} max={96} value={p} onChange={(e) => setP(Number(e.target.value))} aria-label="Arraste para comparar o antes e o depois" />
      <b className="cq-l">Antes, {dia(antes.em)}</b><b className="cq-r">Depois, {dia(depois.em)}</b>
    </div>
  )
}
/** A estrada da meta: começa no primeiro número, passa pelos que foram informados e termina na bandeira. */
function EstradaDaMeta({ c }: { c: Conclusao }) {
  const l = tracado(c), n = c.numero, X = (x: number) => 20 + x * 8.8, Y = (y: number) => 40 + y * 2.2
  const d = l.map((p, k) => { if (!k) return `M${X(p.x)} ${Y(p.y)}`; const a = l[k - 1], m = (X(a.x) + X(p.x)) / 2; return `C${m} ${Y(a.y)} ${m} ${Y(p.y)} ${X(p.x)} ${Y(p.y)}` }).join('')
  const fim = l[l.length - 1], rot = (p: (typeof l)[number]) => `${new Date(p.em).toLocaleDateString('pt-BR', { month: 'long' })}${n && p.v != null ? `, ${mostrar(n, p.v)}` : ''}`
  return (
    <div className={'cq-estrada r-' + c.res}>
      <svg viewBox="0 0 960 300" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="cq-g"><stop offset="0" className="g0" /><stop offset=".45" className="g1" /><stop offset=".85" className="g2" /></linearGradient></defs>
        <path className="halo" d={d} /><path className="via" d={d} pathLength={100} /><path className="faixa" d={d} />
      </svg>
      {l.slice(0, -1).map((p, k) => <span key={k} className={'cq-rot' + (p.y < 30 ? ' em-baixo' : '')} style={{ left: `${X(p.x) / 9.6}%`, top: `${Y(p.y) / 3}%` }}>{rot(p)}</span>)}
      <span className="cq-fim" style={{ left: `${X(fim.x) / 9.6}%`, top: `${Y(fim.y) / 3}%` }}><svg viewBox="0 0 70 130" aria-hidden="true"><path d="M6 128V6l58 24-58 24" /></svg><i /><b>{dia(c.quando)}</b></span>
    </div>
  )
}
function Cena({ titulo, apoio, c, voltar, sair, extra, children }: { titulo: string; apoio: string; c: Conclusao; voltar: string; sair: () => void; extra?: ReactNode; children: ReactNode }) {
  const raiz = useRef<HTMLDivElement>(null), f = useRef(sair); f.current = sair
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null; raiz.current?.focus({ preventScroll: true })
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.gs-janela[aria-modal="true"], .senha-fundo')) f.current() }
    addEventListener('keydown', k); return () => { removeEventListener('keydown', k); antes?.focus?.({ preventScroll: true }) }
  }, [])
  const comFotos = c.antes && c.depois && c.antes.url !== c.depois.url, resto = Object.values(c.fotos ?? {}).filter((x) => !comFotos || (x.url !== c.antes!.url && x.url !== c.depois!.url)), ps = Object.values(c.projetos ?? {}), prontos = ps.filter((p) => p.feito >= 100).length
  return (
    <PorCima><div className={`cq r-${c.res}${comFotos ? ' com-fotos' : ''}`} role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} ref={raiz}>
      {comFotos && <AntesDepois antes={c.antes!} depois={c.depois!} />}
      <header><button type="button" className="gv-voltar" onClick={sair}><Icone n="voltar" t={18} />{voltar}</button><h1>{titulo}</h1><p>{apoio}</p></header>
      {!comFotos && <div className="cq-meio"><EstradaDaMeta c={c} /></div>}
      <div className="cq-nums">
        <div className="cq-num"><strong className={'t' + Math.min(9, c.hoje.length)}>{c.hoje}</strong><span>{c.alvo}</span></div>
        {prontos > 0 && <div className="cq-num menor"><strong>{prontos === ps.length ? ps.length : `${prontos} de ${ps.length}`}</strong><span>{ps.length === 1 ? 'projeto entregue' : 'projetos entregues'}</span></div>}
        <div className="cq-texto">{resto.length > 0 && <div className="cq-fotos">{resto.slice(0, 5).map((x) => <img key={x.url} src={x.url} alt={x.de ? `Foto de ${x.de}` : 'Foto da meta'} loading="lazy" />)}</div>}
          {c.texto && <p>{c.texto}</p>}{extra}</div>
      </div>
      <footer>{children}</footer>
    </div></PorCima>
  )
}

/* ------------------------------------------------------------------ as duas janelas: texto e fotos */
function MudarTexto({ c, comRes, guardar, fechar }: { c: Conclusao; /** no histórico dá para trocar também o resultado */ comRes?: boolean; guardar: (m: Partial<Conclusao>) => void; fechar: () => void }) {
  const [t, setT] = useState(c.texto), [d, setD] = useState(() => paraCampo(c.quando).slice(0, 10)), [res, setRes] = useState(c.res)
  const q = d ? new Date(d + 'T12:00:00').getTime() : NaN, vale = q >= c.desde - 864e5 && q <= Date.now() + 864e5
  return (
    <JanelaCentral titulo="Como foi" fechar={fechar}>
      {comRes && <div className="cq-res" role="group" aria-label="Resultado">{RES.map((r) => <button key={r} type="button" aria-pressed={res === r} className={`gs-sec r-${r}${res === r ? ' on' : ''}`} onClick={() => setRes(r)}>{NOME_RES[r]}</button>)}</div>}
      <label className="nmt-c"><span>O que fica escrito no histórico</span><textarea className="gs-campo" rows={5} maxLength={1500} value={t} onChange={(e) => setT(e.target.value)} /></label>
      <label className="nmt-c"><span>Terminou em</span><input className="gs-campo" type="date" value={d} onChange={(e) => setD(e.target.value)} /></label>
      {!vale && <p className="erro" role="alert">A data precisa ficar entre o começo da meta e hoje.</p>}
      <div className="ca-acoes"><button type="button" className="gs-prim" disabled={!vale} onClick={() => { guardar({ texto: t.trim(), quando: Math.min(q, Date.now()), res }); fechar() }}>Guardar</button></div>
    </JanelaCentral>
  )
}
type Escolha = { antes?: FotoMeta; depois?: FotoMeta; fotos: FotoMeta[] }
function TrocarFotos({ inicial, todas, papeis, docs, guardar, fechar }: { inicial: Escolha; todas: FotoMeta[]; papeis: FotoMeta[]; docs: number; guardar: (e: Escolha) => void; fechar: () => void }) {
  const [e, setE] = useState(inicial), [novas, setNovas] = useState<FotoMeta[]>([]), [verPapeis, setVerPapeis] = useState(false), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('')
  const entra = (f: FotoMeta) => e.fotos.some((x) => x.url === f.url)
  const alternar = (f: FotoMeta) => setE((a) => (a.fotos.some((x) => x.url === f.url) ? { fotos: a.fotos.filter((x) => x.url !== f.url), antes: a.antes?.url === f.url ? undefined : a.antes, depois: a.depois?.url === f.url ? undefined : a.depois } : { ...a, fotos: [...a.fotos, f] }))
  const marcar = (k: 'antes' | 'depois', f: FotoMeta) => setE((a) => { const outro = k === 'antes' ? 'depois' : 'antes'; return { ...a, [k]: a[k]?.url === f.url ? undefined : f, [outro]: a[outro]?.url === f.url ? undefined : a[outro], fotos: a.fotos.some((x) => x.url === f.url) ? a.fotos : [...a.fotos, f] } })
  const enviar = async (l: File[]) => {
    setOcupado(true); setErro('')
    try { for (const a of l) { if (!a.type.startsWith('image/')) throw new Error('Escolha só fotos.'); const r = await enviarArquivo('metas', a), f: FotoMeta = { url: r.url, nome: r.nome, em: a.lastModified || Date.now() }; setNovas((n) => [f, ...n]); setE((v) => ({ ...v, fotos: [...v.fotos, f] })) } }
    catch (x) { setErro((x as Error).message || 'Não deu para enviar agora. Tente de novo.') } finally { setOcupado(false) }
  }
  const grade = [...new Map([...novas, ...todas, ...inicial.fotos, ...(verPapeis ? papeis : [])].map((f) => [f.url, f])).values()], fora = papeis.length + docs
  return (
    <JanelaCentral larga titulo="Fotos desta meta" fechar={fechar}>
      <p className="gs-mut">Toque numa foto para pôr ou tirar. Marque uma de Antes e uma de Depois para a tela dividida.</p>
      {!grade.length && <p>Os projetos desta meta ainda não têm foto.</p>}
      <div className="cq-grade">{grade.map((f) => { const on = entra(f); return (
        <div key={f.url} className={on ? 'on' : ''}>
          <button type="button" className="cq-foto" aria-pressed={on} aria-label={`${on ? 'Tirar' : 'Pôr'} foto${f.de ? ` de ${f.de}` : ''}, ${dia(f.em)}`} onClick={() => alternar(f)}><img src={f.url} alt="" loading="lazy" />{on && <i><Icone n="ok" t={15} /></i>}</button>
          <small>{dia(f.em)}</small>
          <span>{(['antes', 'depois'] as const).map((k) => <button key={k} type="button" aria-pressed={e[k]?.url === f.url} onClick={() => marcar(k, f)}>{k === 'antes' ? 'Antes' : 'Depois'}</button>)}</span>
        </div>) })}</div>
      {fora > 0 && <p className="gs-mut">{plural(fora, 'documento ficou', 'documentos ficaram')} de fora.{papeis.length > 0 && !verPapeis && <> <button type="button" className="gs-link" onClick={() => setVerPapeis(true)}>Ver as que parecem documento</button></>}</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="ca-acoes"><button type="button" className="gs-prim" disabled={ocupado} onClick={() => { guardar(e); fechar() }}>Usar {plural(e.fotos.length, 'foto', 'fotos')}</button>
        <label className="gs-sec cq-enviar" aria-busy={ocupado}><Icone n="camera" t={16} />{ocupado ? 'Enviando…' : 'Pôr outra foto'}<input type="file" accept="image/*" multiple disabled={ocupado} onChange={(v) => { const l = [...(v.target.files ?? [])]; v.target.value = ''; if (l.length) void enviar(l) }} /></label></div>
    </JanelaCentral>
  )
}
/* ------------------------------------------------------------------ continuar: o que passou vai para o histórico e nasce a fase nova */
type FaseNova = { meta: number | null; prazo: number; /** reunião para avaliar o que passou */ reuniao: number | null }
const lerNumero = (t: string) => { const v = Number(t.trim().replace(/\s|R\$|%/g, '').replace(/\./g, '').replace(',', '.')); return t.trim() && Number.isFinite(v) ? v : null }
/** Três dias para a frente, às 9h, sem cair no fim de semana. */
const diaDeAvaliar = () => { const d = new Date(); d.setDate(d.getDate() + 3); while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d.getTime() }
function Continuar({ n, c, chamados, comecar, fechar }: { n: number; c: Conclusao; /** quem cuida dos projetos */ chamados: number; comecar: (f: FaseNova) => void; fechar: () => void }) {
  const bateu = c.res === 'cumprida', dura = Math.max(90 * 864e5, c.prazo - c.desde)
  const [meta, setMeta] = useState(() => (c.numero ? String(metaSugerida(c.numero, bateu)).replace('.', ',') : '')), [prazo, setPrazo] = useState(() => paraCampo(Date.now() + dura).slice(0, 10))
  const [avaliar, setAvaliar] = useState(!bateu), [quando, setQuando] = useState(() => paraCampo(diaDeAvaliar()))
  const v = lerNumero(meta), p = prazo ? new Date(prazo + 'T18:00:00').getTime() : 0, q = quando ? new Date(quando).getTime() : 0
  const falta = c.numero && v == null ? 'Escreva a meta da fase nova.' : !(p > Date.now()) ? 'Escolha um prazo depois de hoje.' : avaliar && !(q > Date.now()) ? 'Escolha um dia para a reunião.' : ''
  return (
    <JanelaCentral titulo={`Começar a fase ${n + 1}`} fechar={fechar}>
      <p>{`O que foi feito até aqui fica no histórico como fase ${n}. A meta continua com as mesmas pessoas${c.numero ? ` e parte de ${mostrar(c.numero, c.numero.fim)}` : ''}.`}</p>
      <div className="nmt-lado">{c.numero && <label className="nmt-c"><span>Meta da fase {n + 1}</span><input className="gs-campo" inputMode="decimal" value={meta} onChange={(e) => setMeta(e.target.value)} /></label>}
        <label className="nmt-c"><span>Prazo</span><input className="gs-campo" type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} /></label></div>
      <div className="ca-marcar"><label className="rv-chama"><input type="checkbox" checked={avaliar} onChange={(e) => setAvaliar(e.target.checked)} />{bateu ? 'Marcar uma reunião' : 'Marcar a reunião para avaliar por que não chegou'}</label></div>
      {avaliar && <label className="nmt-c"><span>{chamados ? `Dia e hora. ${plural(chamados, 'pessoa que cuida recebe', 'pessoas que cuidam recebem')} o convite` : 'Dia e hora'}</span><input className="gs-campo" type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} /></label>}
      {falta && <p className="erro" role="alert">{falta}</p>}
      <div className="ca-acoes"><button type="button" className="gs-prim" disabled={Boolean(falta)} onClick={() => { fechar(); comecar({ meta: v, prazo: p, reuniao: avaliar ? q : null }) }}>Começar a fase {n + 1}</button></div>
    </JanelaCentral>
  )
}
const porChave = (l: FotoMeta[]) => Object.fromEntries(l.map((f, k) => [`f${String(k).padStart(2, '0')}`, f]))

/* ------------------------------------------------------------------ concluir */
const tituloDe = (m: LeituraMeta, n: Conclusao['numero']) => (n ? `${curto(m.curto)}: de ${mostrar(n, n.base)} para ${mostrar(n, n.fim)}.` : `${curto(m.titulo)}.`)
export function ConcluirMeta({ x, eu, membros, extras, numeros, porMetaPublica, sair, pronto, continuou, analisar }: { x: MetaNaTela; /** a análise do time: por que chegou ou não */ analisar: () => void; eu: Membro; membros: Membro[]; /** a meta nova aparece também nas Metas dos Dados públicos */ porMetaPublica: (k: string, m: { objetivo: string; prazo: number; meta: MetaDoPlano }) => Promise<void>; continuou: (pid: string) => void; extras: ExtrasPlano; numeros: Parameters<typeof numeroDaMeta>[1]; sair: () => void; /** concluída: abre o histórico nela */ pronto: (pid: string) => void }) {
  const { o, m } = x, [agora] = useState(Date.now), fotos = useFotosDaMeta(x)
  const motivo = motivoDeConcluir(m, o.ps.map((p) => p.i.status), agora), numero = numeroDaMeta(o.p, numeros, extras.metas), sugere = resultadoSugerido(m)
  const [minhas, setMinhas] = useState<Escolha | null>(null), [mud, setMud] = useState<Partial<Conclusao>>({}), [janela, setJanela] = useState<'texto' | 'fotos' | 'fase' | null>(null), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('')
  const esc: Escolha = minhas ?? (fotos.pronto ? escolherFotos(fotos.boas) : { fotos: [] })
  const quando = mud.quando ?? quandoTerminou(motivo, o.p.prazo, o.ps.flatMap((p) => p.i.fechamento?.em ?? []), m.pelo === 'projetos' && !numero, agora)
  const c: Conclusao = {
    res: sugere, quando, em: agora, por: eu.id, quem: eu.nome, desde: Math.min(m.desde, quando), prazo: o.p.prazo, hoje: m.hoje, alvo: numero ? m.alvo : 'feito', numero, pontos: o.p.meta?.leituras && Object.fromEntries(Object.entries(o.p.meta.leituras).map(([k, v]) => [k, { em: v.em, v: v.v }])),
    antes: esc.antes, depois: esc.depois, fotos: porChave(esc.fotos), docs: fotos.docs + fotos.papeis.length,
    projetos: Object.fromEntries(o.ps.map((p) => [p.i.id, { t: p.i.titulo, quem: p.i.responsavel_nome || undefined, feito: p.i.status === 'resolvido' ? 100 : p.l.feito }])),
    texto: mud.texto ?? textoSugerido(m, { quando, numero: numero && mostrar(numero, numero.base), projetos: o.ps.map((p) => p.i.titulo), feitos: o.ps.filter((p) => p.i.status === 'resolvido' || p.l.feito >= 100).length, faltou: !m.alcancada && motivo === 'prazo' }),
  }
  const abertos = o.ps.filter((p) => !fechado(p.i)).length
  // meta dos Dados públicos sem gestão ainda não mora no plano: nasce com o mesmo número e o mesmo prazo, e já é concluída
  const publica = (): MetaDoPlano | undefined => {
    const i = extras.ind.find((y) => y.id === o.p.indicador), mt = i && extras.metas?.[i.id]
    return i && mt && { de: 'publico', k: i.id, nome: i.nome, u: i.u, casas: i.casas, sentido: mt.meta < mt.base ? 'descer' : 'subir', base: mt.base, meta: mt.meta, desde: mt.desde }
  }
  const idDe = async (): Promise<string> => {
    if (!o.p.id.startsWith('_ind_')) return o.p.id
    const n = publica(); if (!n) throw new Error('sem dado')
    return guardarMetaNova(fraseDaMeta(n), o.p.prazo, n)
  }
  const fazer = async (f: () => Promise<void>) => { setOcupado(true); setErro(''); try { await f() } catch { setErro('Não deu para guardar agora. Confira a internet e tente de novo.'); setOcupado(false) } }
  const concluir = async (res: Resultado) => { if (await pedirSenha(`Concluir a meta “${curto(m.titulo)}” como ${NOME_RES[res].toLowerCase()}`)) await fazer(async () => { const pid = await idDe(); await concluirMeta(pid, { ...c, res, em: Date.now() }); pronto(pid) }) }
  const nFase = fasesDe(o.p).length + 1, cuidam = membros.filter((y) => y.id !== eu.id && o.ps.some((p) => (!p.i.org || p.i.org === ORG) && p.i.participantes?.[y.id]))
  const continuar = async (f: FaseNova) => { if (await pedirSenha(`Começar a fase ${nFase + 1} da meta “${curto(m.titulo)}”`)) await fazer(async () => {
    const pid = await idDe(), dela = o.p.meta ?? publica(), em = Date.now(), mud = novaFase(o.p, { ...c, em }, { meta: f.meta, prazo: f.prazo, m: dela }, em, o.ps.filter((p) => p.i.status === 'resolvido').map((p) => p.i.id)), nova = mud.meta as MetaDoPlano | undefined
    // o nome que a meta ganhou sozinha acompanha o número novo; o que a pessoa escreveu fica
    const objetivo = nova && dela && (o.p.id.startsWith('_ind_') || o.p.objetivo === fraseDaMeta(dela)) ? fraseDaMeta(nova) : o.p.objetivo
    await abrirFase(pid, { ...mud, objetivo })
    if (nova?.de === 'publico' && nova.k && !nova.k.includes(':')) await porMetaPublica(nova.k, { objetivo, prazo: f.prazo, meta: nova }).catch(() => undefined)
    if (f.reuniao) await criarReuniao(eu, { assunto: `${sugere === 'cumprida' ? 'Fase nova' : 'Avaliar o resultado'}: ${objetivo}`.slice(0, 140), pauta: sugere === 'cumprida' ? '' : `Por que a meta não chegou: ${m.hoje}, ${m.alvo}.\nO que muda nas etapas da fase ${nFase + 1}.`, quando: f.reuniao, modo: 'presencial', local: '', link: '', meta: pid }, cuidam).catch(() => undefined)
    continuou(pid)
  }) }
  const melhorContinuar = motivo === 'prazo' && sugere !== 'cumprida'
  const rotulo = (r: Resultado) => (r === sugere && !melhorContinuar ? `Concluir como ${NOME_RES[r].toLowerCase()}` : r === 'cumprida' ? 'Foi cumprida' : r === 'parte' ? 'Foi cumprida em parte' : 'Não foi cumprida')
  const porque = motivo === 'alcancou' ? (numero ? `A meta era ${mostrar(numero, numero.meta)}.` : 'Tudo foi entregue.') : motivo === 'projetos' ? 'Os projetos terminaram.' : motivo === 'prazo' ? `O prazo era ${dia(o.p.prazo)}.` : `O prazo é ${dia(o.p.prazo)}.`
  return <>
    <Cena titulo={tituloDe(m, numero)} apoio={`${porque} Confira e conclua.${abertos ? ` ${plural(abertos, 'projeto ainda aberto continua', 'projetos ainda abertos continuam')} na Central, sem meta.` : ''}`} c={c} voltar="Voltar à meta" sair={sair}
      extra={<p className="cq-links"><button type="button" className="gs-link" onClick={() => setJanela('texto')}>Mudar o texto</button><button type="button" className="gs-link" disabled={!fotos.pronto} onClick={() => setJanela('fotos')}>{!fotos.pronto ? 'Separando as fotos…' : esc.fotos.length ? 'Trocar fotos' : 'Pôr fotos'}</button><button type="button" className="gs-link" onClick={analisar}>{sugere === 'cumprida' ? 'Ver o esforço da equipe' : 'Ver por que não chegou'}<Ajuda chave="g8-analise-abrir" /></button></p>}>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {melhorContinuar && <button type="button" className="gs-prim" disabled={ocupado || !fotos.pronto} onClick={() => setJanela('fase')}><Icone n="seta" t={18} />Avaliar e continuar na fase {nFase + 1}<Ajuda chave="g8-continuar-fase" /></button>}
      {RES.map((r) => <button key={r} type="button" className={r === sugere && !melhorContinuar ? 'gs-prim' : 'gs-sec'} disabled={ocupado || !fotos.pronto} onClick={() => void concluir(r)}>{r === sugere && !melhorContinuar && <Icone n="cadeado" t={18} />}{rotulo(r)}</button>)}
      {!melhorContinuar && <button type="button" className="gs-sec" disabled={ocupado || !fotos.pronto} onClick={() => setJanela('fase')}>Continuar na fase {nFase + 1}<Ajuda chave="g8-continuar-fase" /></button>}
      <button type="button" className="gs-link cq-depois" disabled={ocupado} onClick={() => (motivo ? void fazer(async () => { await seguirMedindo(await idDe(), { em: Date.now(), motivo }); sair() }) : sair())}>Ainda não, seguir medindo<Ajuda chave="g8-seguir-medindo" /></button>
    </Cena>
    {janela === 'texto' && <MudarTexto c={c} guardar={(v) => setMud({ texto: v.texto, quando: v.quando })} fechar={() => setJanela(null)} />}
    {janela === 'fase' && <Continuar n={nFase} c={c} chamados={cuidam.length} comecar={(f) => void continuar(f)} fechar={() => setJanela(null)} />}
    {janela === 'fotos' && <TrocarFotos inicial={esc} todas={fotos.boas} papeis={fotos.papeis} docs={fotos.docs} guardar={setMinhas} fechar={() => setJanela(null)} />}
  </>
}

/* ------------------------------------------------------------------ rever no Histórico */
export function MetaConcluida({ p, org, fase, chefe, sair, voltou }: { p: Plano; org: string; /** fase que passou; sem ela, como a meta terminou */ fase?: string; /** só o chefe muda ou reabre */ chefe: boolean; sair: () => void; /** reaberta: volta para a meta */ voltou: (pid: string) => void }) {
  const c = (fase ? p.fases?.[fase] : p.conclusao)!, [janela, setJanela] = useState<'texto' | 'fotos' | null>(null), [erro, setErro] = useState('')
  const gravar = async (motivo: string, f: () => Promise<unknown>, depois?: () => void) => { if (!(await pedirSenha(motivo))) return; setErro(''); try { await f(); relerHistorico(); depois?.() } catch { setErro('Não deu para guardar agora. Tente de novo.') } }
  const mudar = (v: Partial<Conclusao>) => void gravar(`Mudar como a meta “${curto(p.objetivo)}” terminou`, () => mudarConclusao(p.id, { ...c, ...v }, org, fase))
  const [apresenta, setApresenta] = useState(false), an = lerAnalise(fase ? p.fases?.[fase]?.analise : p.analise)
  if (apresenta) return <ApresMeta pid={p.id} org={org} fase={fase} muda={chefe} voltar={() => setApresenta(false)} rotuloVoltar="Voltar à meta" d={{ titulo: curto(p.objetivo), curto: p.meta?.nome ?? curto(p.objetivo), v: previsaoDaConclusao(c), texto: an ?? { ...VAZIA, deu: porLinha(c.texto.replace(/\. /g, '.\n')) }, quem: Object.values(c.projetos ?? {}).map((x) => (x.quem ? `${x.t}: ${x.quem}` : x.t)), antes: c.antes, depois: c.depois, fotos: Object.values(c.fotos ?? {}), concluida: true, mudou: fase ? p.fases?.[fase]?.apresentacao : p.apresentacao }} />
  return <>
    <Cena titulo={`${fase ? `Fase ${p.fases![fase].n}: ` : ''}${curto(p.objetivo)}.`} apoio={`${NOME_RES[c.res]} em ${dia(c.quando)}. Quem concluiu: ${c.quem}.`} c={c} voltar="Voltar ao histórico" sair={sair}>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <button type="button" className="gs-prim" onClick={() => setApresenta(true)}><Icone n="tv" t={17} />Apresentar<Ajuda chave="g8-analise-apresentar" /></button>
      {chefe && <><button type="button" className="gs-sec" onClick={() => setJanela('texto')}><Icone n="lapis" t={16} />Mudar o texto</button><button type="button" className="gs-sec" onClick={() => setJanela('fotos')}><Icone n="camera" t={16} />Trocar fotos</button>
        {!fase && <button type="button" className="gs-link cq-depois" onClick={() => void gravar(`Reabrir a meta “${curto(p.objetivo)}”`, () => reabrirMeta(p.id, org), () => (org === ORG ? voltou(p.id) : sair()))}>Reabrir a meta<Ajuda chave="g8-reabrir-meta" /></button>}</>}
    </Cena>
    {janela === 'texto' && <MudarTexto comRes c={c} guardar={mudar} fechar={() => setJanela(null)} />}
    {janela === 'fotos' && <TrocarFotos inicial={{ antes: c.antes, depois: c.depois, fotos: Object.values(c.fotos ?? {}) }} todas={[]} papeis={[]} docs={c.docs ?? 0} guardar={(e) => mudar({ antes: e.antes, depois: e.depois, fotos: porChave(e.fotos) })} fechar={() => setJanela(null)} />}
  </>
}
