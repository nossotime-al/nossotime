import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { onValue, ref } from 'firebase/database'
import { escutarItensDe, escutarSecretarias } from '../lib/dados'
import { db, ORG } from '../lib/firebase'
import { atrasado, fechado, nomeFormato, numeros, quando, type Item } from '../lib/modelo'
import { chaveFixado, desafixar, fixar, useMeuPainel, type Fixado, type TipoFixado } from '../lib/meuPainel'
import { abrirFolha, linhaDoItem, type LinhaF } from './Folha'
import { LINHAS_NO_CARTAO, nomeNoCartao, useCartaoLimpo } from '../lib/cartaoLimpo'
import { pedirSenha } from './PedirSenha'
import { senhaDoPainel, useUsoDoPainel } from '../lib/senhaPainel'
import { LINK_CHAMADOS, SITE_CAMPO } from '../lib/sites'
import { abrirFilme, filmeDaVistoria, type VisitaCompleta } from '../lib/filmeVistoria'

/*
 * "Adicionar ao painel" (pedido do dono, 30/11): o Prefeito, o Governador e o Secretário colocam no painel
 * principal e na Sala de Comando qualquer dado de qualquer secretaria que podem ver: o resumo da secretaria,
 * os chamados (Time Resolve) e as inspeções do Time em Campo, uma unidade (escola, UBS…) ou um comando específico.
 * Tudo é ao vivo e tocável. Tirar pede a senha de 6 dígitos.
 */
const OP = SITE_CAMPO
type Ch = { id: string; unidade_id?: number | string; unidade_nome?: string; ambiente?: string; categoria_problema?: string; prioridade?: string; status?: string; prazo?: number; aberto_em?: number; resolvido_em?: number; responsavel_nome?: string }
type Vis = VisitaCompleta & { id: string }
export type DadosOrg = { itens: Item[] | null; chs: Ch[] | null; vis: Vis[] | null; unid: Record<string, string> }
const lista = <T,>(v: unknown) => Object.entries((v ?? {}) as Record<string, Omit<T, 'id'>>).map(([id, x]) => ({ ...x, id }) as T)

/** Dados ao vivo de um órgão (só leitura). null = ainda carregando ou sem permissão. */
export function useDadosOrg(org: string, quer: { itens?: boolean; op?: boolean } = { itens: true, op: true }): DadosOrg {
  const [itens, setItens] = useState<Item[] | null>(null)
  const [chs, setChs] = useState<Ch[] | null>(null)
  const [vis, setVis] = useState<Vis[] | null>(null)
  const [unid, setUnid] = useState<Record<string, string>>({})
  useEffect(() => { setItens(null); return quer.itens && org ? escutarItensDe(org, setItens) : undefined }, [org, quer.itens])
  useEffect(() => {
    setChs(null); setVis(null); setUnid({})
    if (!quer.op || !org) return
    const fins = [
      onValue(ref(db, `orgaos/${org}/chamados`), (s) => setChs(lista<Ch>(s.val())), () => setChs([])),
      onValue(ref(db, `orgaos/${org}/inspecoes`), (s) => setVis(lista<Vis>(s.val())), () => setVis([])),
      onValue(ref(db, `orgaos/${org}/unidades`), (s) => {
        const m: Record<string, string> = {}
        for (const [k, u] of Object.entries((s.val() ?? {}) as Record<string, { name?: string }>)) m[k] = u?.name ?? ''
        setUnid(m)
      }, () => undefined),
    ]
    return () => fins.forEach((f) => f())
  }, [org, quer.op])
  return { itens, chs, vis, unid }
}

const chAberto = (c: Ch) => c.status === 'aberto' || c.status === 'andamento'
const linCh = (c: Ch, agora: number): LinhaF => ({
  t: [c.unidade_nome, c.ambiente].filter(Boolean).join(' · ') || 'Chamado',
  s: [c.categoria_problema, c.prioridade, c.status === 'resolvido' ? 'resolvido' : c.prazo && c.prazo < agora ? 'atrasado' : 'prazo ' + (c.prazo ? quando(c.prazo) : '—'), c.responsavel_nome].filter(Boolean).join(' · '),
  cor: c.status === 'resolvido' ? 'var(--ok)' : c.prazo && c.prazo < agora ? 'var(--alerta)' : c.prioridade === 'Urgente' ? 'var(--ouro)' : 'var(--acento)',
  fora: LINK_CHAMADOS,
})
const dataBR = (d: string) => (d || '').split('-').reverse().join('/')
const linVis = (v: Vis, nome: string, ver: () => void): LinhaF => {
  const r = (v.rooms ?? []).filter((a) => a.situacao)
  const pe = r.filter((a) => a.situacao === 'Péssimo').length, rg = r.filter((a) => a.situacao === 'Regular').length
  return { t: nome, s: [dataBR(v.inspected_on), v.status === 'draft' ? 'em andamento' : `${r.length} ambientes`, pe ? `${pe} péssimo${pe > 1 ? 's' : ''}` : '', rg ? `${rg} regular${rg > 1 ? 'es' : ''}` : '', v.inspector].filter(Boolean).join(' · '), cor: pe ? 'var(--alerta)' : rg ? 'var(--ouro)' : 'var(--ok)', ver }
}

export type NumeroV = { rotulo: string; valor: string | number; cor?: 'verm' | 'azul' | 'verde' | 'ouro'; linhas: LinhaF[]; vazio: string }
export type Vista = { titulo: string; sub: string; numeros: NumeroV[]; linhas: LinhaF[]; vazio: string; carregando: boolean; semAcesso: boolean; atalho?: { t: string; ir: string } }

/** Monta o que um item adicionado mostra (números tocáveis e lista), a partir dos dados ao vivo. */
export function vistaDe(f: Fixado, d: DadosOrg, agora = Date.now()): Vista {
  const base = { titulo: f.titulo, sub: f.sub ?? '', carregando: false, semAcesso: false }
  const nomeU = (id: number | string) => d.unid[String(id)] || 'Unidade ' + id
  if (f.tipo === 'secretaria' || f.tipo === 'item') {
    if (d.itens === null) return { ...base, numeros: [], linhas: [], vazio: '', carregando: true, semAcesso: false }
    if (f.tipo === 'item') {
      const i = d.itens.find((x) => x.id === f.ref)
      if (!i) return { ...base, numeros: [], linhas: [], vazio: 'Este comando foi excluído ou não está mais visível para você.' }
      const regs = Object.values(i.registros ?? {}).sort((a, b) => b.em - a.em).slice(0, 6)
      return { ...base, titulo: i.titulo, sub: [f.sub, nomeFormato(i)].filter(Boolean).join(' · '), numeros: [], vazio: 'Sem movimento ainda.',
        linhas: [linhaDoItem(i, agora), ...regs.map((r) => ({ t: r.texto || r.tipo, s: `${r.nome ?? ''} · ${quando(r.em)}`, cor: 'var(--suave)', item: i }))] }
    }
    const ab = d.itens.filter((i) => !fechado(i)).sort((a, b) => Number(atrasado(b, agora)) - Number(atrasado(a, agora)) || a.prazo - b.prazo)
    const n = numeros(d.itens, agora)
    const lin = (l: Item[]) => l.map((i) => linhaDoItem(i, agora))
    return { ...base, vazio: 'Nada em aberto nesta secretaria.', linhas: lin(ab),
      numeros: [
        { rotulo: 'Em aberto', valor: n.andamento, cor: 'azul', linhas: lin(ab), vazio: 'Nada em aberto.' },
        { rotulo: 'Atrasados', valor: n.atrasados, cor: 'verm', linhas: lin(ab.filter((i) => atrasado(i, agora))), vazio: 'Nada atrasado.' },
        { rotulo: 'No prazo', valor: n.pct + '%', cor: 'verde', linhas: lin(d.itens.filter((i) => i.status === 'resolvido').sort((a, b) => (b.fechamento?.em ?? 0) - (a.fechamento?.em ?? 0))), vazio: 'Nenhuma entrega ainda.' },
      ] }
  }
  if (d.chs === null || d.vis === null) return { ...base, numeros: [], linhas: [], vazio: '', carregando: true }
  const doU = <T extends { unidade_id?: number | string; unit_id?: number | string }>(l: T[]) => (f.tipo === 'unidade' ? l.filter((x) => String(x.unidade_id ?? x.unit_id) === f.ref) : l)
  const chs = doU(d.chs).sort((a, b) => Number(chAberto(b)) - Number(chAberto(a)) || (a.prazo ?? 0) - (b.prazo ?? 0))
  const vis = doU(d.vis).sort((a, b) => (b.inspected_on || '').localeCompare(a.inspected_on || ''))
  const ab = chs.filter(chAberto), atr = ab.filter((c) => (c.prazo ?? Infinity) < agora), res = chs.filter((c) => c.status === 'resolvido')
  const lc = (l: Ch[]) => l.map((c) => linCh(c, agora)), ver = (l: Vis[], v: Vis, amb?: string) => () => abrirFilme({ titulo: f.titulo, filmes: l.map((x) => filmeDaVistoria(x, { org: f.org, id: x.id, nome: nomeU(x.unit_id) })), chave: `${f.org}|${v.id}`, cena: amb ? (c) => c.ambiente === amb : undefined })
  const lv = (l: Vis[]) => l.map((v) => linVis(v, nomeU(v.unit_id), ver(l, v)))
  if (f.tipo === 'chamados') return { ...base, vazio: 'Nenhum chamado em aberto.', linhas: lc(ab), atalho: { t: 'Abrir Chamados no Time Resolve', ir: LINK_CHAMADOS },
    numeros: [
      { rotulo: 'Abertos', valor: ab.length, cor: 'azul', linhas: lc(ab), vazio: 'Nenhum chamado aberto.' },
      { rotulo: 'Atrasados', valor: atr.length, cor: 'verm', linhas: lc(atr), vazio: 'Nenhum chamado atrasado.' },
      { rotulo: 'Resolvidos', valor: res.length, cor: 'verde', linhas: lc(res), vazio: 'Nenhum chamado resolvido ainda.' },
    ] }
  const feitas = vis.filter((v) => v.status === 'completed')
  const comPessimo = feitas.filter((v) => (v.rooms ?? []).some((a) => a.situacao === 'Péssimo'))
  const pess = feitas.flatMap((v) => (v.rooms ?? []).filter((a) => a.situacao === 'Péssimo').map((a) => ({ t: `${nomeU(v.unit_id)} · ${a.name ?? 'Ambiente'}`, s: [a.categoria_problema, dataBR(v.inspected_on)].filter(Boolean).join(' · '), cor: 'var(--alerta)', ver: ver(comPessimo, v, a.name) })))
  if (f.tipo === 'inspecoes') return { ...base, vazio: 'Nenhuma inspeção ainda.', linhas: lv(vis), atalho: { t: 'Abrir a Inspeção no Time em Campo', ir: OP + '#painel' },
    numeros: [
      { rotulo: 'Visitas', valor: feitas.length, cor: 'azul', linhas: lv(feitas), vazio: 'Nenhuma visita concluída.' },
      { rotulo: 'Péssimos', valor: pess.length, cor: 'verm', linhas: pess, vazio: 'Nenhum ambiente péssimo.' },
      { rotulo: 'Em andamento', valor: vis.filter((v) => v.status === 'draft').length, cor: 'ouro', linhas: lv(vis.filter((v) => v.status === 'draft')), vazio: 'Nenhuma visita em andamento.' },
    ] }
  // unidade: chamados + inspeções daquela escola/UBS
  return { ...base, vazio: 'Nada registrado nesta unidade ainda.', linhas: [...lc(ab), ...lv(vis.slice(0, 3))], atalho: { t: 'Abrir no Time em Campo', ir: OP },
    numeros: [
      { rotulo: 'Chamados abertos', valor: ab.length, cor: 'azul', linhas: lc(ab), vazio: 'Nenhum chamado aberto.' },
      { rotulo: 'Atrasados', valor: atr.length, cor: 'verm', linhas: lc(atr), vazio: 'Nenhum chamado atrasado.' },
      { rotulo: 'Inspeções', valor: feitas.length, cor: 'verde', linhas: lv(feitas), vazio: 'Nenhuma inspeção concluída.' },
    ] }
}

export function useVista(f: Fixado) {
  const op = f.tipo === 'chamados' || f.tipo === 'inspecoes' || f.tipo === 'unidade'
  const d = useDadosOrg(f.org, { itens: !op, op })
  const [agora, setAgora] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 60000); return () => clearInterval(t) }, [])
  return useMemo(() => vistaDe(f, d, agora), [f, d, agora])
}

export const abrirLista = (titulo: string, sub: string, linhas: LinhaF[], vazio: string, atalho?: { t: string; ir: string }) =>
  abrirFolha({ tipo: 'lista', titulo, sub, linhas, vazio, atalho })

export async function tirarFixado(f: Fixado) {
  if (await pedirSenha(`Tirar "${f.titulo}" do seu painel e da Sala de Comando.`)) desafixar(f.id)
}

const ICONE: Record<TipoFixado, string> = { secretaria: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6', chamados: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z', inspecoes: 'M9 4h6v3H9zM6 6h12v15H6zM9 12l2 2 4-4', unidade: 'M3 21h18M5 21V8l7-4 7 4v13M10 21v-5h4v5', item: 'M5 12l4 4 10-10' }
export const IconeFixado = ({ tipo }: { tipo: TipoFixado }) => <svg viewBox="0 0 24 24" className="fx-ic" aria-hidden="true"><path d={ICONE[tipo]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>

/** O bloco de um item adicionado, no painel. Tocar em qualquer parte abre o detalhe (mesmo vazio). */
export function CartaoFixado({ f }: { f: Fixado }) {
  const v = useVista(f)
  const limpo = useCartaoLimpo(), max = limpo ? LINHAS_NO_CARTAO : 5
  const tudo = () => abrirLista(v.titulo, v.sub, v.linhas, v.carregando ? 'Carregando…' : v.vazio, v.atalho)
  return (
    <div className="fx" onClick={(e) => { e.stopPropagation(); tudo() }}>
      {v.numeros.length > 0 && <div className="fx-nums">{v.numeros.map((n) => (
        <button key={n.rotulo} className={'fx-num ' + (n.cor ?? '')} onClick={(e) => { e.stopPropagation(); abrirLista(`${v.titulo} · ${n.rotulo}`, v.sub, n.linhas, n.vazio, v.atalho) }}><b>{n.valor}</b><span>{n.rotulo}</span></button>
      ))}</div>}
      <div className="fx-lin">
        {v.linhas.slice(0, max).map((l, k) => (
          <button key={k} className="fx-l" style={{ '--tt': l.cor ?? 'var(--acento)' } as CSSProperties} onClick={(e) => { e.stopPropagation(); if (l.item) abrirFolha({ tipo: 'item', item: l.item }); else if (l.ver) l.ver(); else if (l.fora) window.open(l.fora, '_blank', 'noopener'); else tudo() }}>
            <em style={{ background: l.cor ?? 'var(--acento)' }} /><span><b>{limpo ? nomeNoCartao(l.t) : l.t}</b>{l.s && !limpo && <small>{l.s}</small>}</span>
          </button>
        ))}
        {!v.linhas.length && <button className="fx-vazio" onClick={(e) => { e.stopPropagation(); tudo() }}>{v.carregando ? 'Carregando…' : v.semAcesso ? 'Sem leitura liberada para você.' : v.vazio}<small>Toque para abrir</small></button>}
        {v.linhas.length > max && <button className={limpo ? 'bk-tudo' : 'quieto mini'} onClick={(e) => { e.stopPropagation(); tudo() }}>{limpo ? 'Ver tudo' : 'Ver todos'} ({v.linhas.length})</button>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ catálogo: o que dá para adicionar */
type Opcao = { tipo: TipoFixado; ref?: string; titulo: string; sub: string; busca: string }

/** Janela "Adicionar ao painel". aoEscolher recebe o id novo (a Sala usa para colocar num espaço). */
export function AdicionarAoPainel({ fechar, coluna, todas, nomeOrg, aoEscolher }: { fechar: () => void; coluna?: string; todas: boolean; nomeOrg: string; aoEscolher?: (id: string) => void }) {
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  useEffect(() => escutarSecretarias(setSecs), [])
  const lista = todas && secs.length ? secs : [{ org: ORG, nome: secs.find((s) => s.org === ORG)?.nome || nomeOrg }]
  const [org, setOrg] = useState(ORG)
  const sec = lista.find((s) => s.org === org) ?? lista[0]
  const d = useDadosOrg(sec.org)
  const [busca, setBusca] = useState('')
  const [feito, setFeito] = useState('')
  const opcoes: { grupo: string; ops: Opcao[] }[] = useMemo(() => {
    const s = sec.nome
    const unidades = Object.entries(d.unid).filter(([, n]) => n).sort(([, a], [, b]) => a.localeCompare(b, 'pt-BR'))
    const itens = (d.itens ?? []).filter((i) => !fechado(i)).sort((a, b) => a.prazo - b.prazo)
    return [
      { grupo: 'A secretaria inteira', ops: [
        { tipo: 'secretaria', titulo: `Resumo · ${s}`, sub: 'comandos e tarefas em aberto, atrasados e % no prazo', busca: s },
        { tipo: 'chamados', titulo: `Chamados · ${s}`, sub: 'Time Resolve: abertos, atrasados e resolvidos', busca: s + ' chamados' },
        { tipo: 'inspecoes', titulo: `Inspeções · ${s}`, sub: 'Time em Campo: visitas, ambientes péssimos', busca: s + ' inspeções inspecao' },
      ] },
      { grupo: `Unidades (${unidades.length})`, ops: unidades.map(([id, n]) => ({ tipo: 'unidade' as const, ref: id, titulo: n, sub: 'chamados e inspeções desta unidade', busca: n })) },
      { grupo: `Comandos, monitoramentos e tarefas em aberto (${itens.length})`, ops: itens.map((i) => ({ tipo: 'item' as const, ref: i.id, titulo: i.titulo, sub: [nomeFormato(i), 'prazo ' + quando(i.prazo), i.responsavel_nome].filter(Boolean).join(' · '), busca: i.titulo + ' ' + (i.responsavel_nome ?? '') })) },
    ]
  }, [sec.org, sec.nome, d])
  const sem = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const filtro = sem(busca.trim())
  const cfgP = useMeuPainel()
  // dono 21/12 (19h51): a senha é para ENTRAR aqui (quem abre esta janela já passou pela senha). Lá dentro, cada item
  // tem Pôr e Tirar, como no Banco, sem pedir senha de novo; nada fica preso no painel e o cartão não ganha X
  const noPainel = (o: Opcao) => Object.values(cfgP.fixados ?? {}).find((x) => chaveFixado(x) === chaveFixado({ tipo: o.tipo, org: sec.org, ref: o.ref }))
  useUsoDoPainel()
  // dono 22/12 (17h25): pôr e tirar aqui não pedem senha; só se o bloqueio voltou (2 min sem uso)
  const escolher = async (o: Opcao) => {
    if (!(await senhaDoPainel(`Pôr "${o.titulo}" no seu painel.`))) return
    const ja = noPainel(o)
    const id = fixar({ tipo: o.tipo, org: sec.org, ref: o.ref, titulo: o.titulo, sub: lista.length > 1 || o.tipo === 'unidade' || o.tipo === 'item' ? sec.nome : '' }, coluna)
    if (aoEscolher) { aoEscolher(id); fechar(); return }
    setFeito(ja ? `"${o.titulo}" já está no seu painel.` : `"${o.titulo}" foi para o seu painel.`)
  }
  const tirar = async (o: Opcao) => {
    const ja = noPainel(o)
    if (!ja) return
    if (!(await senhaDoPainel(`Tirar "${o.titulo}" do seu painel.`))) return
    desafixar(ja.id)
    setFeito(`"${o.titulo}" saiu do seu painel.`)
  }
  return (
    <div className="fo-fundo" onClick={fechar}>
      <div className="fo add-janela" role="dialog" aria-modal="true" aria-label="Adicionar ao painel" onClick={(e) => e.stopPropagation()}>
        <div className="fo-cab"><span className="fo-pega" /><button className="fo-x" onClick={fechar} aria-label="Fechar">✕</button></div>
        <div className="fo-corpo">
          <div className="fo-t"><b>{aoEscolher ? 'O que aparece neste espaço' : 'Adicionar ao painel'}</b><small className="fo-s">Qualquer secretaria, unidade, chamado, inspeção ou comando. Fica ao vivo e tocável.</small></div>
          {lista.length > 1 && <div className="add-secs">{lista.map((s) => <button key={s.org} className={s.org === sec.org ? 'on' : ''} onClick={() => setOrg(s.org)}>{s.nome}</button>)}</div>}
          <input className="add-busca" placeholder="Procurar escola, UBS, comando…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {feito && <p className="ok-msg" role="status">{feito}</p>}
          {opcoes.map((g) => {
            const ops = g.ops.filter((o) => !filtro || sem(o.busca + ' ' + o.titulo).includes(filtro))
            if (!ops.length) return null
            return (
              <div key={g.grupo} className="add-grupo">
                <p className="fo-sub">{g.grupo}</p>
                <div className="fo-lista">{ops.slice(0, filtro ? 60 : 30).map((o) => aoEscolher ? (
                  <button key={o.tipo + (o.ref ?? '')} className="fo-l" onClick={() => escolher(o)}>
                    <IconeFixado tipo={o.tipo} /><span><b>{o.titulo}</b><small>{o.sub}</small></span><i aria-hidden="true">＋</i>
                  </button>
                ) : (
                  <div key={o.tipo + (o.ref ?? '')} className={'fo-l add-op' + (noPainel(o) ? ' posto' : '')}>
                    <IconeFixado tipo={o.tipo} /><span><b>{o.titulo}</b><small>{o.sub}</small></span>
                    {noPainel(o)
                      ? <span className="add-acoes"><small>No painel</small><button type="button" className="quieto" onClick={() => tirar(o)} aria-label={`Tirar ${o.titulo} do painel`}>Tirar</button></span>
                      : <button type="button" className="primario" onClick={() => escolher(o)} aria-label={`Pôr ${o.titulo} no painel`}>Pôr</button>}
                  </div>
                ))}</div>
              </div>
            )
          })}
          {d.itens === null && d.chs === null && <p className="dica">Carregando o que existe em {sec.nome}…</p>}
          <div className="fo-acoes"><button className="primario" onClick={fechar}>Pronto</button></div>
        </div>
      </div>
    </div>
  )
}
