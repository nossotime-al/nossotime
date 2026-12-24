import { useEffect, useRef, useState, type ReactNode } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, INST, ORG } from '../../lib/firebase'
import { fechado } from '../../lib/modelo'
import { senhaDoPainel, useUsoDoPainel } from '../../lib/senhaPainel'
import { BOTOES, CARTOES, CARTOES_CAMPO, CARTOES_CENTRAL, nomeFicaGuardado, GRUPOS_CAMPO, EFEITOS, GRUPOS, LAYOUTS, ehFormCampo, itemFormCampo, TEMAS, alternarEfeito, itemBanco, porNoBanco, tirarDoBanco, usarLayout, usarTema, vendoCorPadrao, EVENTO_VER_PADRAO, type ItemBanco } from '../../lib/banco'
import { useMeuPainel } from '../../lib/meuPainel'
import { coresVivas, escurecer, legivel, textoSobre } from '../../lib/corLegivel'
import { CARTAO, falta, listaAberta, tituloCartao, type Saida } from './cartoes'
import { CartaoQueAbre } from './Abrir'
import { BOTAO } from './botoes'
import { useAgora, useBanco } from './dados'
import { CARTAO_CAMPO, CartaoFormulario, useFormsCampo } from './campo'
import { cartaoDaCentral, useUmPorUm } from './central'
import { BotaoCentral } from '../NaCentral'
import { lerTela } from '../../lib/central'
import './banco.css'

/* ---------------------------------------------------------------- um item do banco na página */
function Mini({ s }: { s: number[] }) {
  if (s.length < 2) return null
  const m = Math.max(1, ...s), n = Math.min(...s)
  const pts = s.map((v, k) => `${(k / (s.length - 1)) * 100},${28 - ((v - n) / (m - n || 1)) * 26}`).join(' ')
  return <svg className="bk-mini" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polyline points={pts} /></svg>
}
function Regressiva() {
  const { todosItens } = useBanco()
  const agora = useAgora()
  const p = todosItens.filter((i) => !fechado(i) && i.prazo > agora).sort((a, b) => a.prazo - b.prazo)[0]
  if (!p) return null
  return <p className="bk-regr"><b>{falta(p.prazo - agora)}</b> até o próximo prazo: {p.titulo.slice(0, 40)}</p>
}
/** A página dos dados públicos de onde vem o número do cartão. */
const PAGINA_DO_DADO: Record<string, string> = { vacina: 'datasus', doencas: 'datasus', fugiu: 'datasus', leitos: 'datasus', escola: 'educacao', cadunico: 'assistencia', dinheiro: 'repasses', vizinhos: 'repasses', municipios: 'repasses', parados: 'emendas', minimo: 'siconfi' }
function Moldura({ item, s, ef }: { item: ItemBanco; s: Saida; ef: Set<string> }) {
  const [verso, setVerso] = useState(false)
  useEffect(() => { if (!ef.has('carrossel')) return; const i = setInterval(() => setVerso((v) => !v), 8000); return () => clearInterval(i) }, [ef])
  const seta = ef.has('seta') && s.valor != null && s.anterior != null && s.valor !== s.anterior
  const selo = ef.has('meta') && s.meta && s.meta.atual >= s.meta.alvo
  const temVerso = ef.has('virar') || ef.has('carrossel')
  return (
    <CartaoQueAbre classe={'bloco bk no-estilo' + (s.alerta ? ' bk-alerta' : '')} id={item.id} titulo={tituloCartao(item.id, item.titulo)} texto={item.texto} dado={PAGINA_DO_DADO[item.id]} lista={listaAberta} cheio={<>{s.corpo}{s.mais}{s.verso}</>}>
      <h2>{tituloCartao(item.id, item.titulo)}{item.ia && <em className="bk-ia-tag">Análise</em>}{seta && <span className={'bk-seta ' + (s.valor! > s.anterior! ? 'sobe' : 'cai')}>{s.valor! > s.anterior! ? '▲' : '▼'}</span>}{selo && <span className="bk-selo">★ META BATIDA</span>}</h2>
      <div className={'bk-corpo' + (verso && temVerso ? ' bk-virado' : '')}>
        {verso && temVerso ? (s.verso ?? <p className="bk-dica">{item.texto}</p>) : s.corpo}
      </div>
      {ef.has('mini') && s.serie && <Mini s={s.serie} />}
      {ef.has('regressiva') && <Regressiva />}
      {ef.has('virar') && <button type="button" className="bk-virar" onClick={() => setVerso(!verso)}>{verso ? '↺ Voltar' : '↻ Ver o verso'}</button>}
    </CartaoQueAbre>
  )
}
function CartaoVivo({ item, fn, ef }: { item: ItemBanco; fn: () => Saida; ef: Set<string> }) {
  const s = fn()
  return <Moldura item={item} s={s} ef={ef} />
}
export function BancoPeca({ id }: { id: string }) {
  const cfg = useMeuPainel()
  const item = itemBanco(id, cfg.banco?.[id]?.titulo)
  const ef = new Set(cfg.efeitos?.['bk-' + id] ?? [])
  if (!item) return null
  if (BOTAO[id]) { const B = BOTAO[id]; return <CartaoQueAbre classe="bloco bk bk-b no-estilo" id={id} titulo={item.titulo} texto={item.texto} lista={listaAberta} cheio={<B />}><h2>{item.titulo}{item.ia && <em className="bk-ia-tag">Análise</em>}</h2><B />{ef.has('regressiva') && <Regressiva />}</CartaoQueAbre> }
  const fn = CARTAO[id] ?? CARTAO_CAMPO[id] ?? (ehFormCampo(id) ? () => CartaoFormulario({ form: id.slice(4) }) : cartaoDaCentral(id))
  return fn ? <CartaoVivo item={item} fn={fn} ef={ef} /> : null
}

/* ---------------------------------------------------------------- efeitos de qualquer bloco (pulso, contar, brilho, noite) */
export function CorpoComEfeitos({ ef, children }: { ef?: string[]; children: ReactNode }) {
  const r = useRef<HTMLDivElement>(null)
  const [brilho, setBrilho] = useState(false)
  const tem = (x: string) => Boolean(ef?.includes(x))
  useEffect(() => {
    if (!tem('contar') || !r.current) return
    const els = [...r.current.querySelectorAll<HTMLElement>('b, strong, .kpi b')].filter((e) => /^\s*[\d.]+\s*%?\s*$/.test(e.textContent ?? '') && !e.children.length)
    const alvos = els.map((e) => { const t = e.textContent ?? ''; return { e, v: Number(t.replace(/[^\d]/g, '')), pct: t.includes('%') } })
    const t0 = performance.now(); let f = 0
    const passo = (t: number) => { const k = Math.min(1, (t - t0) / 1200); for (const a of alvos) a.e.textContent = Math.round(a.v * (1 - Math.pow(1 - k, 3))).toLocaleString('pt-BR') + (a.pct ? '%' : ''); if (k < 1) f = requestAnimationFrame(passo) }
    f = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(f)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ef?.join()])
  useEffect(() => {
    if (!tem('brilho') || !r.current) return
    let t = 0; let pronto = false
    const ob = new MutationObserver(() => { if (!pronto) return; setBrilho(true); clearTimeout(t); t = window.setTimeout(() => setBrilho(false), 8000) })
    ob.observe(r.current, { childList: true, subtree: true, characterData: true })
    const ini = window.setTimeout(() => { pronto = true }, 3000)
    return () => { ob.disconnect(); clearTimeout(t); clearTimeout(ini) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ef?.join()])
  const h = new Date().getHours()
  const cls = ['peca-corpo', tem('pulso') ? 'ef-pulso' : '', brilho ? 'ef-brilho' : '', tem('noite') && (h < 7 || h >= 19) ? 'ef-noite' : ''].filter(Boolean).join(' ')
  return <div ref={r} className={cls}>{children}</div>
}

/* ---------------------------------------------------------------- tema (cores) do painel */
function corDaLogo(url: string): Promise<string | null> {
  return new Promise((ok) => {
    const img = new Image(); img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d')!; x.drawImage(img, 0, 0, 24, 24)
        const d = x.getImageData(0, 0, 24, 24).data; const conta = new Map<string, number>()
        for (let k = 0; k < d.length; k += 4) { const [r, g, b, a] = [d[k], d[k + 1], d[k + 2], d[k + 3]]; if (a < 200) continue; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx - mn < 40 || mx < 60) continue; const q = `${r >> 4},${g >> 4},${b >> 4}`; conta.set(q, (conta.get(q) ?? 0) + 1) }
        const top = [...conta].sort((a, b) => b[1] - a[1])[0]; if (!top) return ok(null)
        const [r, g, b] = top[0].split(',').map((v) => Number(v) * 16 + 8); ok(`rgb(${r},${g},${b})`)
      } catch { ok(null) }
    }
    img.onerror = () => ok(null); img.src = url
  })
}
/** Cores do app (dono 07/12): vale para todos, no computador e no celular, em todas as telas. */
export function useTemaBanco() {
  const cfg = useMeuPainel()
  const [logo, setLogo] = useState<string | null>(null)
  const [cor, setCor] = useState<string | null>(null)
  const [padrao, setPadrao] = useState(vendoCorPadrao)
  useEffect(() => { const f = () => setPadrao(vendoCorPadrao()); addEventListener(EVENTO_VER_PADRAO, f); return () => removeEventListener(EVENTO_VER_PADRAO, f) }, [])
  useEffect(() => (cfg.tema === 'cliente' ? onValue(ref(db, `orgaos/${ORG}/config/logo_url`), (s) => setLogo((s.val() as string) ?? null), () => setLogo(null)) : undefined), [cfg.tema])
  useEffect(() => { if (logo) void corDaLogo(logo).then(setCor); else setCor(null) }, [logo])
  useEffect(() => {
    const el = document.documentElement
    const h = new Date().getHours()
    let t = TEMAS.find((x) => x.id === (cfg.tema === 'auto' ? (h >= 6 && h < 18 ? 'claro' : 'noite') : cfg.tema))
    if (cfg.tema === 'cliente') t = { ...TEMAS[0], id: 'cliente', acento: cor ?? '#2a7de1', ouro: cor ?? '#d9a637' }
    if (!t || !cfg.tema || padrao) { el.removeAttribute('data-tema-banco'); el.style.removeProperty('--tb-fundo'); return }
    el.setAttribute('data-tema-banco', t.claro ? 'claro' : 'escuro')
    el.style.setProperty('--tb-fundo', t.fundo); el.style.setProperty('--tb-cartao', t.cartao); el.style.setProperty('--tb-acento', t.acento); el.style.setProperty('--tb-ouro', t.ouro); el.style.setProperty('--tb-texto', t.texto)
    // dono 13/12: a cor escolhida vale no app todo e nada fica ilegível; estas são só cores calculadas para leitura
    const escuro = t.claro ? t.texto : t.fundo
    const leg: Record<string, string> = {
      '--tb-sobre-acento': textoSobre(t.acento, escuro), '--tb-sobre-central': textoSobre([t.acento, escurecer(t.acento, 0.2)], escuro), '--tb-sobre-ouro-escuro': textoSobre([t.ouro, escurecer(t.ouro, 0.2)], escuro), '--tb-sobre-ouro': textoSobre(t.ouro, escuro),
      '--tb-acento-texto': legivel(t.acento, t.cartao, t.texto), '--tb-ouro-texto': legivel(t.ouro, t.cartao, t.texto),
      '--tb-perigo': legivel(t.claro ? '#c8372d' : '#ff6b6b', t.cartao, t.texto), '--tb-ok': legivel(t.claro ? '#12814f' : '#4fe3a1', t.cartao, t.texto),
      '--tb-alerta': legivel(t.claro ? '#a8640c' : '#ffc857', t.cartao, t.texto),
    }
    // as fitas e os números grandes: a cor viva, só clareada até dar para ler (dono 24/12 10h36: "a cor fica embaçada")
    Object.assign(leg, coresVivas(t.claro, t.cartao, t.texto))
    for (const [k, v] of Object.entries(leg)) el.style.setProperty(k, v)
    return () => { el.removeAttribute('data-tema-banco') }
  }, [cfg.tema, cor, padrao])
  void INST
}

/* ---------------------------------------------------------------- a gaveta (Modelo A) */
type Aba = 'telas' | 'central' | 'campo' | 'cartoes' | 'botoes' | 'efeitos' | 'layouts' | 'cores'
/** Tela mãe do painel: na página N (pagina > 0) ou guardada no banco (pagina = 0). */
export type TelaMae = { id: string; titulo: string; pagina: number }
const ICONE: Record<string, string> = { comandos: '◆', campo: '⌂', timecampo: '⌂', resolve: '⚒', dados: '▦', agenda: '◷', chefe: '★', cargo: '♦', botoes: '●', central: '◎' }
export function GavetaBanco({ fechar, pagina, total, pecas, serve, telas, porTela, tirarTela }: { fechar: () => void; pagina: number; total: number; pecas: { id: string; titulo: string }[]; serve?: (b: ItemBanco) => boolean; telas: TelaMae[]; porTela: (id: string, pg: number) => void; tirarTela: (id: string) => void }) {
  const cfg = useMeuPainel()
  const [aba, setAba] = useState<Aba>('telas')
  const [pg, setPg] = useState(Math.min(pagina, total))
  const [alvo, setAlvo] = useState(pecas[0]?.id ?? '')
  const [busca, setBusca] = useState('')
  const naPagina = (id: string) => cfg.banco?.[id] ? (cfg.paginas?.['bk-' + id] ?? 1) : 0
  const filtra = (l: ItemBanco[]) => l.filter((b) => (serve ? serve(b) : false)).filter((b) => !busca || (b.titulo + ' ' + b.texto).toLowerCase().includes(busca.toLowerCase()))
  // dono 21/12 (19h51) e 22/12 (17h25): a senha é para entrar no Banco; lá dentro, pôr e tirar não pedem senha.
  // Só voltam a pedir se o bloqueio voltou: 2 minutos sem uso (cada toque aqui dentro renova; lib/senhaPainel)
  useUsoDoPainel()
  const Linha = ({ b }: { b: ItemBanco }) => {
    const p = naPagina(b.id)
    const nomeGuardado = nomeFicaGuardado(b.id) ? b.titulo : undefined
    return (
      <div className={'gb-it' + (p ? ' posto' : '')}>
        <i className={'gb-ic g-' + (b.grupo === 'timecampo' ? 'campo' : b.grupo === 'resolve' ? 'cargo' : b.grupo)}>{ICONE[b.grupo]}</i>
        <span><b>{b.titulo}{b.ia && <em className="bk-ia-tag">Análise</em>}</b><small>{b.texto}</small></span>
        {p ? <span className="gb-acoes"><small>Na página {p}</small><button type="button" className="quieto" onClick={() => void senhaDoPainel(`Tirar "${b.titulo}" do painel.`).then((ok) => { if (ok) tirarDoBanco(b.id) })}>Tirar</button></span>
          : <button type="button" className="primario" onClick={() => void senhaDoPainel(`Pôr "${b.titulo}" na página ${pg}.`).then((ok) => { if (ok) porNoBanco(b.id, pg, nomeGuardado) })}>Pôr na página {pg}</button>}
        {(CARTAO[b.id] || CARTAO_CAMPO[b.id] || ehFormCampo(b.id)) && <BotaoCentral classe="quieto" onde="banco" quem="Você" ler={() => lerTela(null)} base={{ tipo: 'tela', ref: b.id, nome: b.titulo, origem: 'Cartão do painel' }} />}
      </div>
    )
  }
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [fechar])
  const quantos = Object.keys(cfg.banco ?? {}).length
  return (
    <div className="gb-fundo" onClick={fechar}>
      <aside className="gb" role="dialog" aria-modal="true" aria-label="Banco do painel" onClick={(e) => e.stopPropagation()}>
        <header><b>Banco do painel</b><small>{quantos} {quantos === 1 ? 'item' : 'itens'} no seu painel</small><button type="button" className="gb-x" onClick={fechar} aria-label="Fechar">✕</button></header>
        <nav className="gb-abas">{([['telas', 'Telas do painel'], ...(serve ? [['central', 'Central'], ['campo', 'Time em Campo'], ['cartoes', 'Cartões'], ['botoes', 'Botões'], ['efeitos', 'Efeitos'], ['layouts', 'Layouts'], ['cores', 'Cores']] : [])] as [Aba, string][]).map(([k, t]) => <button key={k} type="button" className={aba === k ? 'on' : ''} onClick={() => setAba(k)}>{t}</button>)}</nav>
        {(aba === 'cartoes' || aba === 'central' || aba === 'campo' || aba === 'botoes' || aba === 'telas') && <div className="gb-topo"><input placeholder="Procurar no banco" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Procurar no banco" />
          <label>Pôr na página <select value={pg} onChange={(e) => setPg(Number(e.target.value))}>{Array.from({ length: total }, (_, k) => <option key={k} value={k + 1}>{k + 1}</option>)}</select></label></div>}
        <div className="gb-lista">
          {aba === 'telas' && (() => {
            const l = telas.filter((t) => !busca || t.titulo.toLowerCase().includes(busca.toLowerCase()))
            const guardadas = l.filter((t) => !t.pagina), postas = l.filter((t) => t.pagina)
            const L = (t: TelaMae) => (
              <div key={t.id} className={'gb-it' + (t.pagina ? ' posto' : '')}>
                <i className="gb-ic g-comandos">▣</i>
                <span><b>{t.titulo}</b><small>{t.pagina ? 'Tela principal do painel' : 'Guardada no banco'}</small></span>
                {t.pagina ? <span className="gb-acoes"><small>Na página {t.pagina}</small><button type="button" className="quieto" onClick={() => tirarTela(t.id)}>Tirar</button></span>
                  : <button type="button" className="primario" onClick={() => void senhaDoPainel(`Pôr "${t.titulo}" na página ${pg}.`).then((ok) => { if (ok) porTela(t.id, pg) })}>Pôr na página {pg}</button>}
              </div>
            )
            return <>
              <section><h3>Guardadas no banco <small>{guardadas.length}</small></h3>{guardadas.length ? guardadas.map(L) : <p className="bk-vazio">Todas as telas estão nas páginas. Tirou uma, ela vem para cá.</p>}</section>
              <section><h3>Nas páginas <small>{postas.length}</small></h3>{postas.map(L)}</section>
            </>
          })()}
          {aba === 'central' && <AbaCentral filtra={filtra} Linha={Linha} busca={busca} />}
          {aba === 'campo' && <AbaCampo filtra={filtra} Linha={Linha} busca={busca} />}
          {aba === 'cartoes' && GRUPOS.map((g) => { const l = filtra(CARTOES.filter((c) => c.grupo === g.id)); return l.length ? <section key={g.id}><h3>{g.nome} <small>{l.length}</small></h3>{l.map((b) => <Linha key={b.id} b={b} />)}</section> : null })}
          {aba === 'botoes' && <section><h3>Botões inteligentes <small>mostram antes o que vão fazer</small></h3>{filtra(BOTOES).map((b) => <Linha key={b.id} b={b} />)}</section>}
          {aba === 'efeitos' && <section>
            <h3>Escolha o cartão desta página</h3>
            {pecas.length ? <select className="gb-sel" value={alvo} onChange={(e) => setAlvo(e.target.value)}>{pecas.map((p) => <option key={p.id} value={p.id}>{p.titulo}</option>)}</select> : <p className="bk-vazio">Nenhum cartão nesta página.</p>}
            {alvo && EFEITOS.map((e) => { const so = e.so === 'banco' && !alvo.startsWith('bk-'); const on = (cfg.efeitos?.[alvo] ?? []).includes(e.id); return (
              <label key={e.id} className={'gb-ef' + (so ? ' off' : '')}><input type="checkbox" disabled={so} checked={on} onChange={() => alternarEfeito(alvo, e.id)} /><span><b>{e.titulo}</b><small>{so ? 'Só nos cartões do banco' : e.texto}</small></span></label>) })}
          </section>}
          {aba === 'layouts' && <section><h3>Arruma a página com um toque <small>tudo continua arrastável</small></h3><div className="gb-grade">{LAYOUTS.map((l) => (
            <button key={l.id} type="button" className={'gb-lay' + ((cfg.layout ?? 'tres') === l.id ? ' on' : '')} onClick={() => usarLayout(l.id)}><i className={'gl gl-' + l.id}><u /><u /><u /><u /><u /><u /></i><b>{l.titulo}</b><small>{l.texto}</small></button>))}</div></section>}
          {aba === 'cores' && <section><h3>Cores do painel</h3><div className="gb-grade">{TEMAS.map((t) => (
            <button key={t.id} type="button" className={'gb-cor' + ((cfg.tema ?? 'marinho') === t.id ? ' on' : '')} onClick={() => usarTema(t.id)}>
              <i style={t.fundo ? { background: t.fundo, color: t.texto } : { background: t.id === 'auto' ? 'linear-gradient(90deg,#f3f6fa 50%,#05070d 50%)' : 'conic-gradient(#c0392b,#f1c40f,#27ae60,#2980b9,#c0392b)' }}><u style={{ background: t.acento || '#888' }} /><u style={{ background: t.ouro || '#ccc', width: '55%' }} /></i><b>{t.titulo}</b></button>))}</div>
            <p className="bk-dica">"Cores do cliente" usa a cor principal da logo do órgão.</p></section>}
        </div>
      </aside>
    </div>
  )
}

/* ---------------------------------------------------------------- aba "Time em Campo" (dono 21/12) */
/** Lugar do banco só do Time em Campo: os cartões fixos por grupo e um cartão para cada formulário configurado. */
function AbaCampo({ filtra, Linha, busca }: { filtra: (l: ItemBanco[]) => ItemBanco[]; Linha: (p: { b: ItemBanco }) => ReactNode; busca: string }) {
  const { porOrg, pronto } = useFormsCampo()
  const varias = porOrg.length > 1
  const visto = new Set<string>()
  const forms = porOrg.flatMap((o) => o.forms.map((f) => ({ f, o }))).filter(({ f }) => !visto.has(f.id) && Boolean(visto.add(f.id)))
  const lf = filtra(forms.map(({ f, o }) => itemFormCampo(f.id, f.nome, varias ? o.nome : undefined)))
  return <>
    <p className="bk-dica gb-campo-dica">Cartões do Time em Campo para o seu painel: o que as equipes fazem na rua, com os dados {varias ? 'de todas as secretarias' : 'da sua secretaria'}. </p>
    {GRUPOS_CAMPO.map((g) => {
      const l = filtra(g.ids.map((id) => CARTOES_CAMPO.find((c) => c.id === id) ?? CARTOES.find((c) => c.id === id)).filter((b): b is ItemBanco => Boolean(b)))
      return l.length ? <section key={g.id}><h3>{g.nome} <small>{l.length}</small></h3>{l.map((b) => <Linha key={b.id} b={b} />)}</section> : null
    })}
    <section><h3>Um cartão para cada formulário <small>{pronto ? lf.length : '…'}</small></h3>
      {!pronto ? <p className="bk-vazio">Carregando os formulários do Time em Campo…</p>
        : lf.length ? lf.map((b) => <Linha key={b.id} b={b} />)
          : <p className="bk-vazio">{busca ? 'Nenhum formulário com esse nome.' : 'Nenhum formulário configurado no Time em Campo. O Time ADM libera os formulários de cada secretaria.'}</p>}
    </section>
  </>
}

/* ---------------------------------------------------------------- aba "Central" (dono 23/12 19h46) */
/** O que a Central mostra, para acompanhar no painel sem abrir a Central: os cartões prontos e um cartão para cada coisa. */
function AbaCentral({ filtra, Linha, busca }: { filtra: (l: ItemBanco[]) => ItemBanco[]; Linha: (p: { b: ItemBanco }) => ReactNode; busca: string }) {
  const { lendo, grupos } = useUmPorUm(), fixos = filtra(CARTOES_CENTRAL)
  return <>
    <p className="bk-dica gb-campo-dica">Acompanhe a Central direto na página do painel. Os números são os mesmos e se atualizam sozinhos.</p>
    {fixos.length > 0 && <section><h3>Cartões da Central <small>{fixos.length}</small></h3>{fixos.map((b) => <Linha key={b.id} b={b} />)}</section>}
    {grupos.map((g) => { const l = filtra(g.l); return busca && !l.length ? null : <section key={g.nome}><h3>{g.nome} <small>{lendo ? '…' : l.length}</small></h3>{lendo ? <p className="bk-vazio">Lendo a Central…</p> : l.length ? l.map((b) => <Linha key={b.id} b={b} />) : <p className="bk-vazio">{g.vazio}</p>}</section> })}
  </>
}
