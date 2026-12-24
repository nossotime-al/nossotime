import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { getDownloadURL, ref } from 'firebase/storage'
import { storage } from '../lib/firebase'
import { Icone } from '../icones'
import { aoAbrirFilme, type Cena, type Filme, type Sessao, type Tom } from '../lib/filmeVistoria'
import './cinema-vistoria.css'

/*
 * As fotos da vistoria em tela cheia, em estilo de cinema (dono 24/12). Abre por cima de qualquer tela, a partir dos cartões do
 * Time em Campo: em péssimas, regulares, boas ou no nome da unidade. Cada unidade começa pela abertura (nome e situação) e passa
 * foto por foto, sempre com o ambiente. Anda sozinha até a pessoa parar. A cara segue o estilo escolhido (data-cara), só no computador.
 */
type Quadro = { tipo: 'abertura' } | { tipo: 'cena'; c: Cena }
const TEMPO = 7000, TEMPO_ABERTURA = 4500
const PLURAL: Record<string, string> = { 'Péssima': 'Péssimas', Regular: 'Regulares', Boa: 'Boas' }
const ORDEM: Tom[] = ['verm', 'ouro', 'azul', 'verde']

/* o endereço da foto: o que veio na vistoria ou, se ela ficou sem, o lugar onde está guardada na nuvem */
const achadas = new Map<string, string>()
const procurar = async (path: string) => { const ja = achadas.get(path); if (ja) return ja; try { const u = await getDownloadURL(ref(storage, path)); achadas.set(path, u); return u } catch { return null } } // só guarda o que achou; o que falhou tenta de novo
function useFoto(c?: Cena) {
  const [url, setUrl] = useState<string | null | undefined>(c?.url)
  const tentou = useRef(false)
  const buscar = () => { if (tentou.current || !c?.path) { setUrl(null); return } tentou.current = true; void procurar(c.path).then(setUrl) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { tentou.current = false; setUrl(c?.url); if (c && !c.url) buscar() }, [c?.id, c?.url])
  return { url, falhou: buscar }
}

function Tela({ c, pos }: { c: Cena; pos: number }) {
  const { url, falhou } = useFoto(c)
  // foto em pé (a maioria, tirada no celular) aparece inteira; a deitada enche a tela
  const [pe, setPe] = useState(true)
  const semFoto = !c.url && !c.path
  return (
    <figure className="cin-q" data-pos={pos} data-pe={pe || undefined} aria-hidden={pos !== 0}>
      {url && <img className="cin-luz" src={url} alt="" aria-hidden="true" />}
      {url ? <img className="cin-foto" src={url} alt={pos === 0 ? `Foto: ${c.ambiente}` : ''} onError={falhou} onLoad={(e) => setPe(e.currentTarget.naturalWidth < e.currentTarget.naturalHeight * 1.2)} />
        : <figcaption>{semFoto ? 'Ambiente sem foto nesta vistoria' : url === null ? 'Esta foto ainda não chegou à nuvem' : 'Carregando a foto…'}</figcaption>}
    </figure>
  )
}
function Miniatura({ c, on, ir }: { c: Cena; on: boolean; ir: () => void }) {
  const { url, falhou } = useFoto(c)
  return <button type="button" className={'cin-m ' + c.tom} aria-current={on || undefined} aria-label={`Ver a foto: ${c.ambiente}`} title={c.ambiente} onClick={ir}>{url ? <img src={url} alt="" loading="lazy" onError={falhou} /> : <Icone n={c.url || c.path ? 'camera' : 'documento'} t={18} />}</button>
}

export function CinemaVistoria() {
  const [s, setS] = useState<{ sessao: Sessao; n: number } | null>(null)
  useEffect(() => { let n = 0; return aoAbrirFilme((sessao) => setS({ sessao, n: ++n })) }, [])
  // trocou de tela (voltar do aparelho, um aviso que abre um cartão): as fotos saem junto
  useEffect(() => { if (!s) return; const f = () => setS(null); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [s])
  return s && createPortal(<Cinema key={s.n} {...s.sessao} fechar={() => setS(null)} />, document.body)
}

function Cinema({ titulo, filmes, chave, nota: notaInicial, cena, fechar }: Sessao & { fechar: () => void }) {
  const notas = useMemo(() => [...new Map(filmes.map((f) => [f.nota, f.tom])).entries()].sort((a, b) => ORDEM.indexOf(a[1]) - ORDEM.indexOf(b[1])), [filmes])
  const [nota, setNota] = useState(notaInicial && notas.some(([n]) => n === notaInicial) ? notaInicial : '')
  const vistos = nota ? filmes.filter((f) => f.nota === nota) : filmes
  const [qual, setQual] = useState(() => chave && filmes.some((f) => f.chave === chave) ? chave : vistos[0].chave)
  const iF = Math.max(0, vistos.findIndex((f) => f.chave === qual)), filme = vistos[iF]
  const quadros = useMemo<Quadro[]>(() => [{ tipo: 'abertura' }, ...filme.cenas.map((c) => ({ tipo: 'cena' as const, c }))], [filme])
  // quem tocou num ambiente ou num problema cai direto na foto dele; as outras unidades também começam por ele
  const comeco = (f: Filme) => (cena ? f.cenas.findIndex(cena) + 1 : 0)
  const [k, setK] = useState(() => comeco(filme))
  const atual = quadros[Math.min(k, quadros.length - 1)], c = atual.tipo === 'cena' ? atual.c : null
  const [parado, setParado] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [limpa, setLimpa] = useState(false), [unidades, setUnidades] = useState(false)
  const raiz = useRef<HTMLDivElement>(null), quem = useRef<HTMLElement | null>(null)

  const irFilme = (f: Filme, noFim = false) => { setQual(f.chave); setK(noFim ? f.cenas.length : comeco(f)); setUnidades(false) }
  const andar = (n: number) => {
    if (k + n >= 0 && k + n < quadros.length) { setK(k + n); return }
    if (vistos.length > 1) irFilme(vistos[(iF + n + vistos.length) % vistos.length], n < 0)
    else if (n > 0) setK(0)
  }
  const pular = (n: number) => { if (vistos.length > 1) irFilme(vistos[(iF + n + vistos.length) % vistos.length]) }
  const filtrar = (n: string) => { setNota(n); const l = n ? filmes.filter((f) => f.nota === n) : filmes; if (!l.some((f) => f.chave === qual)) irFilme(l[0]) }

  useEffect(() => { quem.current = document.activeElement as HTMLElement | null; raiz.current?.focus(); const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o; quem.current?.focus?.() } }, [])
  // só uma foto numa unidade só: não há para onde andar
  const anda = !parado && !limpa && !unidades && (quadros.length > 2 || vistos.length > 1)
  useEffect(() => { if (!anda) return; const t = setTimeout(() => { if (!document.hidden) andar(1) }, c ? TEMPO : TEMPO_ABERTURA); return () => clearTimeout(t) }) // cada quadro conta o tempo dele de novo
  useEffect(() => {
    const t = (e: KeyboardEvent) => {
      const f: Record<string, () => void> = { ArrowRight: () => andar(1), ArrowLeft: () => andar(-1), ArrowDown: () => pular(1), ArrowUp: () => pular(-1), Escape: () => (limpa ? setLimpa(false) : unidades ? setUnidades(false) : fechar()) }
      // espaço num botão é do botão
      if (e.key === ' ' && !(e.target as HTMLElement).closest?.('button')) f[' '] = () => setParado(!parado)
      if (!f[e.key]) return
      e.preventDefault(); e.stopPropagation(); f[e.key]()
    }
    addEventListener('keydown', t, true); return () => removeEventListener('keydown', t, true)
  })
  useEffect(() => { raiz.current?.querySelectorAll('.cin-tira [aria-current], .cin-un [aria-current]').forEach((e) => e.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })) }, [k, qual, nota, unidades])
  const x0 = useRef<number | null>(null)

  // as fotos em volta já ficam montadas: a próxima entra na hora e a que sai se desfaz devagar
  const base = c ? k - 1 : 0, janela = filme.cenas.map((x, i) => ({ x, pos: i - base })).filter((q) => q.pos >= -1 && q.pos <= 3)
  const grupos: { nome: string; cenas: { c: Cena; i: number }[] }[] = []
  filme.cenas.forEach((x, i) => { const g = grupos.at(-1); if (g?.nome === x.ambiente) g.cenas.push({ c: x, i }); else grupos.push({ nome: x.ambiente, cenas: [{ c: x, i }] }) })
  const doAmbiente = grupos.find((g) => g.cenas.some((x) => x.i === base))

  return (
    <div ref={raiz} className={'cin' + (limpa ? ' cin-limpa' : '') + (anda ? ' cin-anda' : '')} role="dialog" aria-modal="true" aria-label={`${titulo}: ${filme.nome}`} tabIndex={-1} data-tom={c?.tom ?? filme.tom} data-quadro={atual.tipo}>
      <div className="cin-palco" key={filme.chave} onClick={() => { if (c) setLimpa(!limpa) }}
        onTouchStart={(e) => { x0.current = e.touches[0].clientX }} onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - (x0.current ?? 0); if (x0.current != null && Math.abs(d) > 50) andar(d < 0 ? 1 : -1); x0.current = null }}>
        {janela.map(({ x, pos }) => <Tela key={x.id} c={x} pos={pos} />)}
      </div>
      <i className="cin-veu" aria-hidden="true" />

      <header className="cin-topo">
        <button type="button" className="cin-bt" onClick={fechar}><Icone n="voltar" t={19} />Voltar</button>
        {notas.length > 1 && <div className="cin-notas" role="group" aria-label="Situação">
          <button type="button" aria-pressed={!nota} onClick={() => filtrar('')}>Todas <b>{filmes.length}</b></button>
          {notas.map(([n, t]) => <button key={n} type="button" className={t} aria-pressed={nota === n} onClick={() => filtrar(n)}>{PLURAL[n] ?? n} <b>{filmes.filter((f) => f.nota === n).length}</b></button>)}
        </div>}
        <span className="cin-sep" />
        {vistos.length > 1 && <button type="button" className="cin-bt" aria-expanded={unidades} onClick={() => setUnidades(!unidades)}><Icone n="menu" t={18} /><span>Lista</span></button>}
        <button type="button" className="cin-bt" aria-label={parado ? 'Passar sozinho' : 'Parar'} title={parado ? 'Passar sozinho' : 'Parar'} onClick={() => setParado(!parado)}><Icone n={parado ? 'play' : 'pausa'} t={18} /></button>
      </header>

      {/* aria-live só com a pessoa no comando: passando sozinho, o leitor de tela não fala por cima */}
      <section className="cin-texto" key={filme.chave + k} aria-live={anda ? 'off' : 'polite'}>
        {c ? <>
          <p className="cin-onde"><b>{filme.nome}</b><span>{filme.data}</span></p>
          <h2>{c.ambiente}</h2>
          {c.situacao && <p className={'cin-sit ' + c.tom}><i />{c.situacao}{c.problema && <span>{c.problema}</span>}</p>}
          {c.texto && <p className="cin-desc">{c.texto}</p>}
          <p className="cin-info">{doAmbiente && doAmbiente.cenas.length > 1 && <span>Foto {doAmbiente.cenas.findIndex((x) => x.i === base) + 1} de {doAmbiente.cenas.length} deste ambiente</span>}{c.quando && <span>{c.quando}</span>}</p>
        </> : <>
          <p className="cin-onde"><b>{titulo}</b>{vistos.length > 1 && <span>{iF + 1} de {vistos.length}</span>}</p>
          <h2>{filme.nome}</h2>
          <p className={'cin-sit ' + filme.tom}><i />{filme.nota}</p>
          {filme.resumo && <p className="cin-desc">{filme.resumo}</p>}
          <p className="cin-info">{[filme.sub, `Vistoria de ${filme.data}${filme.quem ? `, por ${filme.quem}` : ''}`, filme.fotos ? `${filme.fotos} foto${filme.fotos > 1 ? 's' : ''}` : 'Esta vistoria não tem foto'].filter(Boolean).map((t) => <span key={t}>{t}</span>)}</p>
        </>}
      </section>

      <footer className="cin-pe">
        <button type="button" className="cin-seta" aria-label="Foto anterior" onClick={() => andar(-1)}><Icone n="voltar" t={24} /></button>
        <div className="cin-tira">
          <div className="cin-g cin-g0"><small>Abertura</small><div><button type="button" className={'cin-m ' + filme.tom} aria-current={!c || undefined} aria-label="Abertura da unidade" onClick={() => setK(0)}><Icone n="unidades" t={20} /></button></div></div>
          {grupos.map((g) => <div key={g.cenas[0].c.id} className={'cin-g ' + g.cenas[0].c.tom} data-on={g === doAmbiente && c ? '' : undefined} style={{ '--n': g.cenas.length } as CSSProperties}><small title={g.nome}>{g.nome}</small><div>{g.cenas.map((x) => <Miniatura key={x.c.id} c={x.c} on={Boolean(c) && x.i === base} ir={() => setK(x.i + 1)} />)}</div></div>)}
        </div>
        <span className="cin-conta">{c ? k : 0}<small>/{filme.cenas.length}</small></span>
        <button type="button" className="cin-seta" aria-label="Próxima foto" onClick={() => andar(1)}><Icone n="seta" t={24} /></button>
      </footer>
      {anda && <i className="cin-tempo" key={'t' + filme.chave + k} style={{ animationDuration: `${c ? TEMPO : TEMPO_ABERTURA}ms` }} aria-hidden="true" />}

      {unidades && <aside className="cin-un" aria-label="Lista">
        <p><b>{titulo}</b><button type="button" className="cin-bt" aria-label="Fechar a lista" onClick={() => setUnidades(false)}><Icone n="fechar" t={18} /></button></p>
        <ol>{vistos.map((f) => <li key={f.chave}><button type="button" className={f.tom} aria-current={f.chave === filme.chave || undefined} onClick={() => irFilme(f)}><i /><span><b>{f.nome}</b><small>{[f.nota, f.data, f.fotos ? `${f.fotos} foto${f.fotos > 1 ? 's' : ''}` : 'sem foto'].join(' · ')}</small></span></button></li>)}</ol>
      </aside>}
      {limpa && <button type="button" className="cin-bt cin-volta" onClick={() => setLimpa(false)}><Icone n="tela-normal" t={18} />Mostrar os dados</button>}
    </div>
  )
}
