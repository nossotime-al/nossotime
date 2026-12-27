import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { getDownloadURL, ref } from 'firebase/storage'
import { enderecoSemChave } from '../lib/anexoSeguro'
import { storage } from '../lib/firebase'
import { Icone } from '../icones'
import { nomeCalmo, semAcento } from '../lib/cartaoLimpo'
import { aoAbrirFilme, type Cena, type Filme, type Sessao, type Tom } from '../lib/filmeVistoria'
import { ESTILOS, type Estilo } from '../lib/estilo'
import { telaDeCelular } from '../lib/layoutInicio'
import { mudarPainel, useMeuPainel } from '../lib/meuPainel'
import { MINIS } from './inicio/minis'
import './cinema-vistoria.css'
import './cinema-no-layout.css'

/*
 * As fotos da vistoria em tela cheia, em estilo de cinema (dono 24/12). Abre por cima de qualquer tela, a partir dos cartões do
 * Time em Campo: em péssimas, regulares, boas ou no nome da unidade. Cada unidade começa pela abertura (nome e situação) e passa
 * foto por foto, sempre com o ambiente. Anda sozinha até a pessoa parar. No computador, o botão Layout
 * da janela troca entre o Padrão e os layouts do app, e a escolha fica na conta (dono 27/12: "deixar uma padrão e, quando quiser, com os
 * layouts do app também"): cinema-no-layout.css. O Cockpit não está na lista porque a janela dele é o próprio Padrão.
 */
type Quadro = { tipo: 'abertura' } | { tipo: 'cena'; c: Cena }
const TEMPO = 7000, TEMPO_ABERTURA = 4500
const PLURAL: Record<string, string> = { 'Péssima': 'Péssimas', Regular: 'Regulares', Boa: 'Boas' }
const ORDEM: Tom[] = ['verm', 'ouro', 'azul', 'verde']

/* as fitas de cada layout, ligando o texto à foto */
const FITAS: Record<string, string[]> = {
  nascente: ['M50 74L-4 99', 'M50 74L104 99'],
  historia: ['M-2 15H35C42 15 38 28 47 28', 'M-2 95H35C42 95 38 80 47 80'],
  numeros: ['M-2 42C30 37 60 47 102 40', 'M-2 47C30 42 60 52 102 45'],
  origem: ['M30 34C40 34 36 40 45 40', 'M30 50C40 50 36 50 45 50', 'M30 66C40 66 36 60 45 60'],
  mural: ['M-2 30C30 22 60 42 102 28', 'M-2 70C30 76 60 60 102 72'],
}
function Fitas({ janela }: { janela?: string }) {
  const l = janela && FITAS[janela]
  return l ? <svg className="cin-fitas" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{l.map((d) => <g key={d}><path d={d} /><path d={d} /></g>)}</svg> : null
}

/* a escolha da janela: Padrão ou um layout do app */
type Janela = 'padrao' | Exclude<Estilo, 'cockpit'>
const JANELAS: { id: Janela; nome: string }[] = [{ id: 'padrao', nome: 'Padrão' }, ...ESTILOS.flatMap((e) => (e.id === 'cockpit' ? [] : [{ id: e.id, nome: e.nome }]))]
const DESENHOS: Record<Janela, ReactNode> = {
  ...MINIS,
  padrao: <><rect x="6" y="7" width="96" height="50" rx="4" className="cc" /><path d="M14 34H46M14 43H36" className="l" /></>,
  nascente: <><path d="M54 24L10 58M54 24V58M54 24L98 58" className="z g" /><rect x="32" y="10" width="44" height="32" rx="4" className="tc" /></>,
  historia: <><path d="M6 24H34C46 24 44 32 58 32" className="z g" /><rect x="56" y="12" width="44" height="40" rx="4" className="tc" /></>,
}

/* o endereço da foto: o que veio na vistoria ou, se ela ficou sem, o lugar onde está guardada na nuvem */
const achadas = new Map<string, string>()
const procurar = async (path: string) => { const ja = achadas.get(path); if (ja) return ja; try { const u = /^(nossotime|orgaos)\//.test(path) ? enderecoSemChave(path) : await getDownloadURL(ref(storage, path)); achadas.set(path, u); return u } catch { return null } } // anexo protegido: o endereço sem chave, aberto pelo servidor // só guarda o que achou; o que falhou tenta de novo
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

function Cinema({ titulo, filmes: chegaram, chave, nota: notaInicial, cena, fechar }: Sessao & { fechar: () => void }) {
  // da pior para a melhor, cada situação contada do 1 em diante: a pessoa sabe qual é a 1, a 2, a 3 (dono 24/12 15h12)
  const filmes = useMemo(() => [...chegaram].sort((a, b) => ORDEM.indexOf(a.tom) - ORDEM.indexOf(b.tom)), [chegaram])
  const lugar = useMemo(() => { const n = new Map<string, number>(); return new Map(filmes.map((f) => { const k = (n.get(f.nota) ?? 0) + 1; n.set(f.nota, k); return [f.chave, k] })) }, [filmes])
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
  const [limpa, setLimpa] = useState(false), [unidades, setUnidades] = useState(false), [busca, setBusca] = useState('')
  const [trocar, setTrocar] = useState(false), guardada = useMeuPainel().janela_foto
  const cel = telaDeCelular(), escolhida: Janela = !cel && JANELAS.some((x) => x.id === guardada) ? (guardada as Janela) : 'padrao', layout = escolhida === 'padrao' ? undefined : escolhida
  const raiz = useRef<HTMLDivElement>(null), quem = useRef<HTMLElement | null>(null)

  const daNota = (n: string) => filmes.filter((f) => f.nota === n).length
  // a busca olha todas, mesmo com uma situação escolhida
  const achadasAgora = busca.trim() ? filmes.filter((f) => semAcento(`${f.nome} ${f.sub}`).includes(semAcento(busca.trim()))) : vistos
  const irFilme = (f: Filme, noFim = false) => { if (nota && f.nota !== nota) setNota(''); setBusca(''); setQual(f.chave); setK(noFim ? f.cenas.length : comeco(f)); setUnidades(false) }
  const andar = (n: number) => {
    if (k + n >= 0 && k + n < quadros.length) { setK(k + n); return }
    if (vistos.length > 1) irFilme(vistos[(iF + n + vistos.length) % vistos.length], n < 0)
    else if (n > 0) setK(0)
  }
  const pular = (n: number) => { if (vistos.length > 1) irFilme(vistos[(iF + n + vistos.length) % vistos.length]) }
  const filtrar = (n: string) => { setBusca(''); setNota(n); const l = n ? filmes.filter((f) => f.nota === n) : filmes; if (!l.some((f) => f.chave === qual)) { setQual(l[0].chave); setK(comeco(l[0])) } }

  useEffect(() => { quem.current = document.activeElement as HTMLElement | null; raiz.current?.focus(); const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = o; quem.current?.focus?.() } }, [])
  // só uma foto numa unidade só: não há para onde andar
  const anda = !parado && !limpa && !unidades && !trocar && (quadros.length > 2 || vistos.length > 1)
  useEffect(() => { if (!anda) return; const t = setTimeout(() => { if (!document.hidden) andar(1) }, c ? TEMPO : TEMPO_ABERTURA); return () => clearTimeout(t) }) // cada quadro conta o tempo dele de novo
  useEffect(() => {
    const t = (e: KeyboardEvent) => {
      const f: Record<string, () => void> = { ArrowRight: () => andar(1), ArrowLeft: () => andar(-1), ArrowDown: () => pular(1), ArrowUp: () => pular(-1), Escape: () => (limpa ? setLimpa(false) : unidades || trocar ? (setUnidades(false), setTrocar(false)) : fechar()) }
      // espaço num botão é do botão
      if (e.key === ' ' && !(e.target as HTMLElement).closest?.('button')) f[' '] = () => setParado(!parado)
      if (!f[e.key] || (e.key !== 'Escape' && (e.target as HTMLElement).closest?.('input'))) return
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
    <div ref={raiz} className={'cin' + (limpa ? ' cin-limpa' : '') + (anda ? ' cin-anda' : '')} role="dialog" aria-modal="true" aria-label={`${titulo}: ${filme.nome}`} tabIndex={-1} data-tom={c?.tom ?? filme.tom} data-quadro={atual.tipo} data-janela={layout}>
      <Fitas janela={layout} />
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
        {filmes.length > 1 && <button type="button" className="cin-bt" aria-expanded={unidades} onClick={() => { setTrocar(false); setUnidades(!unidades) }}><Icone n="menu" t={18} /><span>Lista e busca</span></button>}
        {!cel && <button type="button" className="cin-bt cin-bt-lay" aria-expanded={trocar} onClick={() => { setUnidades(false); setTrocar(!trocar) }}><Icone n="layout" t={18} /><span>Layout</span></button>}
        <button type="button" className="cin-bt" aria-label={parado ? 'Passar sozinho' : 'Parar'} title={parado ? 'Passar sozinho' : 'Parar'} onClick={() => setParado(!parado)}><Icone n={parado ? 'play' : 'pausa'} t={18} /></button>
      </header>

      {/* aria-live só com a pessoa no comando: passando sozinho, o leitor de tela não fala por cima */}
      <section className="cin-texto" key={filme.chave + k} aria-live={anda ? 'off' : 'polite'}>
        {c ? <>
          <p className="cin-onde"><b>{nomeCalmo(filme.nome)}</b>{filme.livre == null && <span>{filme.data}</span>}</p>
          <h2>{c.ambiente}</h2>
          {c.situacao && <p className={'cin-sit ' + c.tom}><i />{c.situacao}{c.problema && <span>{c.problema}</span>}</p>}
          {c.texto && <p className="cin-desc">{c.texto}</p>}
          <p className="cin-info">{doAmbiente && doAmbiente.cenas.length > 1 && <span>Foto {doAmbiente.cenas.findIndex((x) => x.i === base) + 1} de {doAmbiente.cenas.length} {filme.livre == null ? 'deste ambiente' : `de ${c.ambiente}`}</span>}{c.quando && <span>{c.quando}</span>}{c.quem && <span>{c.quem}</span>}</p>
        </> : <>
          <p className="cin-onde"><b>{titulo}</b>{filmes.length > 1 && <span>{filme.nota} {lugar.get(filme.chave)} de {daNota(filme.nota)}</span>}</p>
          <h2>{nomeCalmo(filme.nome)}</h2>
          {filme.nota && <p className={'cin-sit ' + filme.tom}><i />{filme.nota}</p>}
          {filme.resumo && <p className="cin-desc">{filme.resumo}</p>}
          <p className="cin-info">{[filme.sub, filme.livre ?? `Vistoria de ${filme.data}${filme.quem ? `, por ${filme.quem}` : ''}`, filme.fotos ? `${filme.fotos} foto${filme.fotos > 1 ? 's' : ''}` : filme.livre == null ? 'Esta vistoria não tem foto' : 'Sem foto'].filter(Boolean).map((t) => <span key={t}>{t}</span>)}</p>
        </>}
      </section>

      <footer className="cin-pe">
        <button type="button" className="cin-seta" aria-label="Foto anterior" onClick={() => andar(-1)}><Icone n="voltar" t={24} /></button>
        <div className="cin-tira">
          <div className="cin-g cin-g0"><small>Abertura</small><div><button type="button" className={'cin-m ' + filme.tom} aria-current={!c || undefined} aria-label="Abertura" onClick={() => setK(0)}><Icone n={filme.livre == null ? 'unidades' : 'camera'} t={20} /></button></div></div>
          {grupos.map((g) => <div key={g.cenas[0].c.id} className={'cin-g ' + g.cenas[0].c.tom} data-on={g === doAmbiente && c ? '' : undefined} style={{ '--n': g.cenas.length } as CSSProperties}><small title={g.nome}>{g.nome}</small><div>{g.cenas.map((x) => <Miniatura key={x.c.id} c={x.c} on={Boolean(c) && x.i === base} ir={() => setK(x.i + 1)} />)}</div></div>)}
        </div>
        <span className="cin-conta">{c ? k : 0}<small>/{filme.cenas.length}</small></span>
        <button type="button" className="cin-seta" aria-label="Próxima foto" onClick={() => andar(1)}><Icone n="seta" t={24} /></button>
      </footer>
      {anda && <i className="cin-tempo" key={'t' + filme.chave + k} style={{ animationDuration: `${c ? TEMPO : TEMPO_ABERTURA}ms` }} aria-hidden="true" />}

      {unidades && <aside className="cin-un" aria-label="Lista">
        <p><b>{titulo}</b><button type="button" className="cin-bt" aria-label="Fechar a lista" onClick={() => setUnidades(false)}><Icone n="fechar" t={18} /></button></p>
        <label className="cin-busca"><Icone n="busca" t={19} /><input type="search" value={busca} placeholder="Buscar pelo nome" aria-label="Buscar pelo nome" autoFocus={matchMedia('(pointer: fine)').matches} onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && achadasAgora[0]) irFilme(achadasAgora[0]) }} /></label>
        {!achadasAgora.length && <p className="cin-nada" role="status">Nenhuma com esse nome.</p>}
        <ol>{achadasAgora.map((f, i) => <li key={f.chave}>{f.nota !== achadasAgora[i - 1]?.nota && <h3 className={f.tom}>{PLURAL[f.nota] ?? f.nota} <span>{busca.trim() ? achadasAgora.filter((x) => x.nota === f.nota).length : daNota(f.nota)}</span></h3>}<button type="button" className={f.tom} aria-current={f.chave === filme.chave || undefined} onClick={() => irFilme(f)}><i>{lugar.get(f.chave)}</i><span><b>{nomeCalmo(f.nome)}</b><small>{[f.data, f.fotos ? `${f.fotos} foto${f.fotos > 1 ? 's' : ''}` : 'sem foto'].join(' · ')}</small></span></button></li>)}</ol>
      </aside>}
      {trocar && !limpa && <aside className="cin-un cin-lay" aria-label="Layout desta janela">
        <p><b>Layout</b><button type="button" className="cin-bt" aria-label="Fechar" onClick={() => setTrocar(false)}><Icone n="fechar" t={18} /></button></p>
        <ol>{JANELAS.map((x) => <li key={x.id}><button type="button" aria-pressed={x.id === escolhida} onClick={() => mudarPainel((p) => ({ ...p, janela_foto: x.id }))}><svg viewBox="0 0 108 64" aria-hidden="true">{DESENHOS[x.id]}</svg><span><b>{x.nome}</b></span></button></li>)}</ol>
      </aside>}
      {limpa && <button type="button" className="cin-bt cin-volta" onClick={() => setLimpa(false)}><Icone n="tela-normal" t={18} />Mostrar os dados</button>}
    </div>
  )
}
