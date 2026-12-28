/*
 * A análise do time sobre a meta (dono 27/12 13h18; 21h40 escolheu o modelo A, "a previsão do número"). A estrada mostra o número até hoje,
 * o pontilhado onde ele vai parar no prazo e o traço quanto falta. Ao lado, o que mudar e as entregas de cada um. Daqui o chefe manda a
 * sugestão para o projeto, pergunta e abre a apresentação. Tudo que vem escrito ele muda ou apaga. Contas em src/lib/analiseMeta.ts.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Icone } from '../icones'
import { apagarAnalise, mandarParaProjetos, mudarAnalise, pedirAnalise, perguntar } from '../lib/analiseDados'
import { analiseSozinha, avisoDoRitmo, entregasDe, fraseDaPrevisao, lerAnalise, MAX_ITENS, porLinha, preverMeta, rotulosDaEstrada, tracar, type Analise, type Previsao, type TextoAnalise } from '../lib/analiseMeta'
import { anexosDaMeta, escolherFotos } from '../lib/conclusao'
import { fechado, type Membro } from '../lib/modelo'
import { quemFez } from '../lib/slidesDaMeta'
import { mostrar, type Numero } from '../lib/metaCentral'
import { useAcao } from '../ui'
import { Ajuda } from './Ajuda'
import { ApresMeta } from './ApresMeta'
import type { MetaNaTela } from './CentralMetas'
import type { ExtrasPlano } from './Gestao'
import { Janela } from './EtapaDoTime'
import { useTelaFixa } from './TelaFixa'
import './analise-meta.css'

const curto = (t: string) => t.replace(/\.$/, '')
const quando = (t: number) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
/** Na Central nada rola: com muita gente, um grupo por vez. */
const POR_VEZ = 4

/** A estrada do número no tamanho exato do lugar: a letra não estica nem encolhe. */
function Estrada({ v }: { v: Previsao }) {
  const caixa = useRef<HTMLDivElement>(null), [d, setD] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => { const e = caixa.current; if (!e) return; const f = () => setD({ w: e.clientWidth, h: e.clientHeight }); f(); const o = new ResizeObserver(f); o.observe(e); return () => o.disconnect() }, [])
  const z = d.w < 560 ? 0.72 : d.h < 330 ? 0.84 : 1, desce = v.alvo < v.base
  const t = d.w ? tracar(v, { x0: 26 * z, x1: d.w - (v.falta && v.e !== 'cedo' ? 150 : 74) * z, y0: (desce ? 92 : 46) * z, y1: d.h - (desce ? 46 : 104) * z }) : null
  const dito = `Começou em ${mostrar(v, v.base)}, hoje está em ${mostrar(v, v.hoje)}. A meta é ${mostrar(v, v.alvo)}.${v.fim != null ? ` No ritmo de hoje, termina o prazo em ${mostrar(v, v.fim)}.` : ''}`
  const linha = (l: [number, number][]) => 'M' + l.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L'), s = t?.falta ? Math.sign(t.yAlvo - t.falta[1]) || 1 : 1
  return (
    <div className={`anm-estrada e-${v.e}`} ref={caixa} role="img" aria-label={dito}>
      {t && <svg width={d.w} height={d.h} viewBox={`0 0 ${d.w} ${d.h}`} aria-hidden="true" style={{ '--z': z } as CSSProperties}>
        <path className="alvo" d={`M${t.pontos[0][0] - 8} ${t.yAlvo}H${d.w - 20 * z}`} />
        <path className="halo" d={linha(t.pontos)} /><path className="via" d={linha(t.pontos)} pathLength={100} />
        {t.fim && <path className="prev" d={linha([t.hoje, t.fim])} />}
        {t.falta && Math.abs(t.falta[1] - t.yAlvo) >= 34 * z && <path className="falta" d={`M${t.falta[0]} ${t.falta[1] + 22 * z * s}V${t.yAlvo - 6 * s}`} />}
        <circle className="hoje" cx={t.hoje[0]} cy={t.hoje[1]} r={14 * z} />{t.fim && <circle className="fim" cx={t.fim[0]} cy={t.fim[1]} r={14 * z} />}
        {rotulosDaEstrada(v, t, z).map((r, k) => <text key={k} className={'t-' + r.k} x={r.x} y={r.y} textAnchor={r.a} fontSize={r.tam}>{r.t}</text>)}
      </svg>}
    </div>
  )
}

export function AnaliseMeta({ x, eu, extras, numeros, chefe, sair }: { x: MetaNaTela; eu: Membro; extras: ExtrasPlano; numeros: Numero[]; /** pede, muda e manda; os outros só leem */ chefe: boolean; sair: () => void }) {
  const { o, m } = x, p = o.p, guardavel = !p.id.startsWith('_ind_'), fixa = useTelaFixa(), { ocupado, executar, Mensagens } = useAcao()
  const [janela, setJanela] = useState<'ler' | 'mandar' | 'perguntar' | null>(null), [apresenta, setApresenta] = useState(false), [grupo, setGrupo] = useState(0), [semTexto, setSemTexto] = useState(''), [mandou, setMandou] = useState('')
  const v = useMemo(() => preverMeta(p, m, o.ps, numeros, extras.metas), [p, m, o.ps, numeros, extras.metas]), es = useMemo(() => entregasDe(o.ps), [o.ps]), a = useMemo(() => lerAnalise(p.analise), [p.analise])
  const sozinha = useMemo(() => analiseSozinha(v, es, o.ps), [v, es, o.ps]), t: TextoAnalise = a ?? sozinha, f = fraseDaPrevisao(v), aviso = avisoDoRitmo(v, m)
  const [escrevendo, setEscrevendo] = useState(false)
  const pedir = async () => { setEscrevendo(true); setSemTexto(''); try { await pedirAnalise(p, eu, v) } catch (e) { setSemTexto((e as Error).message) } finally { setEscrevendo(false) } }
  // o primeiro toque em "Análise do time" já é o pedido; depois ela fica guardada até o chefe pedir de novo
  const pediu = useRef(false)
  useEffect(() => { if (!pediu.current && chefe && guardavel && !p.analise && o.ps.length) { pediu.current = true; void pedir() } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const fotos = useMemo(() => { const { fotos: l } = anexosDaMeta(o.ps); return escolherFotos(l, 6) }, [o.ps])
  const vivos = o.ps.filter((y) => !fechado(y.i)), ver = fixa ? es.slice((grupo * POR_VEZ) % Math.max(1, es.length), ((grupo * POR_VEZ) % Math.max(1, es.length)) + POR_VEZ) : es, grupos = Math.ceil(es.length / POR_VEZ)
  const lista = t.mudar.length ? { nome: 'O que mudar', l: t.mudar } : t.travou.length ? { nome: 'O que travou', l: t.travou } : t.deu.length ? { nome: 'O que deu certo', l: t.deu } : { nome: 'O que mudar', l: [] }
  if (apresenta) return <ApresMeta d={{ titulo: curto(m.titulo), curto: m.curto, v, texto: t, quem: quemFez(es), antes: fotos.antes, depois: fotos.depois, fotos: fotos.fotos, mudou: p.apresentacao }} pid={p.id} muda={chefe && guardavel} voltar={() => setApresenta(false)} />
  return (
    <section className="ep anm" aria-label="Análise do time">
      <header className="ep-topo">
        <button type="button" className="ep-link ep-volta" onClick={sair}>‹ Voltar à meta</button>
        <div className="ep-linha"><div role="heading" aria-level={2} className="ep-h">{f.a}<span className={'anm-' + (f.tom || 'texto')}>{f.b}</span></div></div>
        <p>{curto(m.titulo)}{aviso ? `. ${aviso}` : ''}</p>
        {t.porque && <p className="anm-porque">{t.porque}</p>}
      </header>
      <div className="anm-cena">
        {v ? <Estrada v={v} /> : <div className="anm-sem"><p>{o.ps.length || p.meta ? 'Quando o número de hoje chegar, a previsão aparece aqui.' : 'Esta meta ainda não tem projetos.'}</p></div>}
        <div className="anm-lado">
          <div><h3>{lista.nome}</h3>{escrevendo ? <p className="anm-indo" role="status">O Nosso Time está escrevendo a análise…</p> : lista.l.length ? <ol className="anm-lista">{lista.l.slice(0, fixa ? 3 : MAX_ITENS).map((q, k) => <li key={k}><i>{k + 1}</i><span>{q}</span></li>)}</ol> : <p>Nada pede mudança agora.</p>}</div>
          {es.length > 0 && <div><h3>Entregas de cada um</h3><ul className="anm-gente">{ver.map((e) => <li key={e.id || 'equipe'} className={'g-' + e.tom} style={{ '--p': e.feitas / e.total } as CSSProperties}><b>{e.nome}</b><small>{e.feitas} de {e.total}</small><i aria-hidden="true"><i /></i></li>)}</ul>
            {fixa && grupos > 1 && <button type="button" className="ep-link" onClick={() => setGrupo((grupo + 1) % grupos)}>Ver mais pessoas ({grupo + 1} de {grupos})</button>}</div>}
        </div>
      </div>
      <footer className="ep-acoes">
        {chefe && guardavel && vivos.length > 0 && <button type="button" className="ep-bt cheio" disabled={escrevendo} onClick={() => { setMandou(''); setJanela('mandar') }}><Icone n="enviar" t={18} />Mandar para o projeto<Ajuda chave="g8-analise-mandar" /></button>}
        {chefe && guardavel && <button type="button" className="ep-bt" onClick={() => setJanela('perguntar')}><Icone n="conversa" t={18} />Perguntar<Ajuda chave="g8-analise-perguntar" /></button>}
        <button type="button" className="ep-link" onClick={() => setJanela('ler')}>Ler a análise inteira</button>
        {mandou && <span role="status" className="anm-ok">{mandou}</span>}{semTexto && <span role="alert" className="anm-erro">{semTexto}</span>}
        <button type="button" className="ep-bt anm-fim" onClick={() => setApresenta(true)}><Icone n="tv" t={18} />Apresentar<Ajuda chave="g8-analise-apresentar" /></button>
      </footer>
      {janela === 'ler' && <Janela titulo="Análise do time" fechar={() => setJanela(null)}><Ler a={a} t={t} chefe={chefe && guardavel} escrevendo={escrevendo} ocupado={ocupado} erro={semTexto} pedir={() => void pedir()} guardar={(n) => executar(() => mudarAnalise(p, eu, a, n))} apagar={() => executar(() => apagarAnalise(p))} /><Mensagens /></Janela>}
      {janela === 'mandar' && <Janela titulo="Mandar para o projeto" fechar={() => setJanela(null)}><Mandar linhas={t.mudar} projetos={vivos.map((y) => ({ id: y.i.id, nome: y.i.titulo }))} ocupado={ocupado} mandar={(l, ids) => void executar(async () => { await mandarParaProjetos(vivos.filter((y) => ids.includes(y.i.id)).map((y) => y.i), eu, l); setJanela(null); setMandou(ids.length === 1 ? 'Mandado. A equipe já vê no projeto.' : `Mandado para ${ids.length} projetos.`) })} /><Mensagens /></Janela>}
      {janela === 'perguntar' && <Janela titulo="Perguntar sobre a meta" fechar={() => setJanela(null)}><Perguntar perguntar={(q) => perguntar(p, v, q)} mandar={vivos.length ? (l) => mandarParaProjetos(vivos.map((y) => y.i), eu, l) : undefined} /></Janela>}
    </section>
  )
}

const PARTES = [['deu', 'O que deu certo'], ['travou', 'O que travou'], ['mudar', 'O que mudar']] as const
function Ler({ a, t, chefe, escrevendo, ocupado, erro, pedir, guardar, apagar }: { a: Analise | null; t: TextoAnalise; chefe: boolean; escrevendo: boolean; ocupado: boolean; erro: string; pedir: () => void; guardar: (t: TextoAnalise) => Promise<void>; apagar: () => Promise<void> }) {
  const [m, setM] = useState<Record<'deu' | 'travou' | 'mudar' | 'porque' | 'esforco', string> | null>(null)
  if (m) return <>
    {([['porque', 'Por quê'], ...PARTES, ['esforco', 'O esforço da equipe']] as const).map(([k, nome]) => <label key={k} className="ep-campo">{nome}{k === 'porque' || k === 'esforco' ? '' : ', uma linha para cada'}<textarea rows={k === 'esforco' ? 2 : 3} maxLength={k === 'porque' || k === 'esforco' ? 600 : 1000} value={m[k]} onChange={(e) => setM({ ...m, [k]: e.target.value })} /></label>)}
    <p className="ep-dica">O que você apagar não aparece mais.</p>
    <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado} onClick={() => void guardar({ ...t, deu: porLinha(m.deu), travou: porLinha(m.travou), mudar: porLinha(m.mudar), porque: m.porque.trim(), esforco: m.esforco.trim() }).then(() => setM(null))}>Guardar<Ajuda chave="g8-analise-mudar" /></button><button type="button" className="ep-link" onClick={() => setM(null)}>Cancelar</button></div>
  </>
  return <>
    {escrevendo && <p role="status">O Nosso Time está escrevendo a análise…</p>}{erro && <p className="erro" role="alert">{erro}</p>}
    {t.porque && <p>{t.porque}</p>}
    {PARTES.filter(([k]) => t[k].length).map(([k, nome]) => <div key={k} className="anm-parte"><b>{nome}</b><ul>{t[k].map((q, n) => <li key={n}>{q}</li>)}</ul></div>)}
    {t.esforco && <div className="anm-parte"><b>O esforço da equipe</b><p>{t.esforco}</p></div>}
    <p className="ep-dica">{a ? `Escrita em ${quando(a.em)}, a pedido de ${a.quem}.${a.mudou ? ` Texto mudado em ${quando(a.mudou)}.` : ''}` : 'São só as contas do que está no app. A análise escrita aparece quando o chefe pede.'} Pode ter erro: confira antes de decidir.</p>
    {chefe && <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={escrevendo || ocupado} onClick={() => setM({ deu: t.deu.join('\n'), travou: t.travou.join('\n'), mudar: t.mudar.join('\n'), porque: t.porque, esforco: t.esforco })}><Icone n="lapis" t={17} />Mudar o texto</button><button type="button" className="ep-bt" disabled={escrevendo || ocupado} onClick={pedir}>{a ? 'Escrever de novo' : 'Escrever a análise'}<Ajuda chave="g8-analise-pedir" /></button>{a && <button type="button" className="ep-link" disabled={escrevendo || ocupado} onClick={() => void apagar()}>Apagar</button>}</div>}
  </>
}
function Mandar({ linhas, projetos, ocupado, mandar }: { linhas: string[]; projetos: { id: string; nome: string }[]; ocupado: boolean; mandar: (l: string[], ids: string[]) => void }) {
  const [txt, setTxt] = useState(linhas.join('\n')), [ids, setIds] = useState<string[]>(projetos.length === 1 ? [projetos[0].id] : []), l = porLinha(txt)
  return <>
    <label className="ep-campo">O que a equipe precisa fazer, uma linha para cada<textarea rows={5} maxLength={1000} value={txt} autoFocus onChange={(e) => setTxt(e.target.value)} /></label>
    {projetos.length > 1 && <div className="ep-escolha" role="group" aria-label="Para qual projeto?"><span>Para qual projeto?</span>{projetos.map((p) => <button key={p.id} type="button" role="checkbox" aria-checked={ids.includes(p.id)} onClick={() => setIds((a) => (a.includes(p.id) ? a.filter((q) => q !== p.id) : [...a, p.id]))}><i aria-hidden="true" />{p.nome}</button>)}</div>}
    <p className="ep-dica">Aparece na etapa do projeto, para toda a equipe. Os responsáveis recebem o aviso.</p>
    <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado || !l.length || !ids.length} aria-busy={ocupado} onClick={() => mandar(l, ids)}>Mandar e avisar<Ajuda chave="g8-analise-mandar" /></button></div>
  </>
}
const PRONTAS = ['Por que o número está nesse ritmo?', 'O que estava sendo feito ajudou a meta?', 'Quem tem mais tarefas abertas?']
function Perguntar({ perguntar: pedir, mandar }: { perguntar: (q: string) => Promise<string>; mandar?: (l: string[]) => Promise<void> }) {
  const [q, setQ] = useState(''), [r, setR] = useState(''), [foi, setFoi] = useState(false), { ocupado, executar, Mensagens } = useAcao()
  const ir = (x: string) => { setQ(x); setR(''); setFoi(false); void executar(async () => setR(await pedir(x))) }
  return <>
    <label className="ep-campo">O que você quer saber?<textarea rows={2} maxLength={400} value={q} autoFocus onChange={(e) => setQ(e.target.value)} /></label>
    {!r && !ocupado && <div className="anm-prontas">{PRONTAS.map((x) => <button key={x} type="button" onClick={() => ir(x)}>{x}</button>)}</div>}
    {ocupado && !r && <p role="status">Lendo o projeto…</p>}
    {r && <p className="anm-resposta" role="status">{r}</p>}<Mensagens />
    <div className="ep-fim"><button type="button" className={r ? 'ep-bt' : 'ep-bt cheio'} disabled={ocupado || q.trim().length < 4} aria-busy={ocupado} onClick={() => ir(q)}>{r ? 'Perguntar de novo' : 'Perguntar'}<Ajuda chave="g8-analise-perguntar" /></button>
      {r && mandar && <button type="button" className="ep-bt cheio" disabled={ocupado || foi} onClick={() => void executar(async () => { await mandar(porLinha(r.replace(/([.!?]) (?=[A-ZÀ-Ý])/g, '$1\n'))); setFoi(true) })}>{foi ? 'Mandado' : 'Mandar para o projeto'}<Ajuda chave="g8-analise-mandar" /></button>}</div>
  </>
}
