import { abrirNaFoto, filmeDoChamado, fotoClicavel } from '../lib/filmeFotos'
import { tomDoPrazo } from '../lib/tomDoNumero'
import { useEffect, useState, type CSSProperties } from 'react'
import { SeloCobrado } from './SeloCobrado'
import { onValue, ref } from 'firebase/database'
import { escutarItensDe, escutarSecretarias } from '../lib/dados'
import { db, entrarNaSecretaria } from '../lib/firebase'
import type { OrgaoNT } from '../lib/acesso'
import { andamento, atrasado, cargoChefe, fechado, nomeFormato, nomeGoverno, numeros, quando, type Item } from '../lib/modelo'
import { BotaoRelatorio, relatorioItens, type DadosRelatorio } from './Relatorio'
import { Titulo } from '../ui'
import { LINK_CHAMADOS, SITE_CAMPO } from '../lib/sites'
import { toque } from '../lib/toque'
import { abrirFilme, filmeDaVistoria, type VisitaCompleta } from '../lib/filmeVistoria'
import { Ajuda } from './Ajuda'
import { rolarTela } from '../lib/rolarTela'

/*
 * Secretarias do Prefeito / Governador (pedido do dono, 30/11/2026: "ele clica nela e vê todas as informações dela
 * e pode gerar relatório"). Sem verde/vermelho: o Prefeito vê tudo de todas.
 * Lista das secretarias → toque abre a secretaria inteira: comandos e chamados, chamados das unidades,
 * inspeções e unidades, com relatório completo.
 */
type Ch = { id: string; unidade_id: number; unidade_nome: string; ambiente?: string; categoria_problema?: string; descricao?: string; prioridade: string; status: string; prazo: number; aberto_em?: number; resolvido_em?: number; responsavel_nome?: string; foto_antes?: { url: string }; foto_depois?: { url: string } }
type Vis = VisitaCompleta & { id: string }
type Sec = { org: string; nome: string }
const OP = SITE_CAMPO
const lista = <T,>(v: unknown) => Object.entries((v ?? {}) as Record<string, object>).map(([id, x]) => ({ ...x, id }) as T)
const abertoCh = (c: Ch) => c.status === 'aberto' || c.status === 'andamento'
const dataBR = (d: string) => d.split('-').reverse().join('/')

function useOp<T>(caminho: string) {
  const [v, setV] = useState<T[] | null | undefined>(undefined)
  useEffect(() => onValue(ref(db, caminho), (s) => setV(lista<T>(s.val())), () => setV(null)), [caminho])
  return v
}

export function Prefeitura(_: { orgaos: OrgaoNT[]; trocar: (o: OrgaoNT) => void }) {
  const [secs, setSecs] = useState<Sec[]>([])
  const [dados, setDados] = useState<Record<string, Item[] | null>>({})
  const [aberta, setAberta] = useState('')
  useEffect(() => escutarSecretarias(setSecs), [])
  useEffect(() => {
    const fins = secs.map((s) => escutarItensDe(s.org, (l) => setDados((d) => ({ ...d, [s.org]: l }))))
    return () => fins.forEach((f) => f())
  }, [secs.map((s) => s.org).join()])
  const sec = secs.find((s) => s.org === aberta)
  if (sec) return <Secretaria s={sec} itens={dados[sec.org]} voltar={() => setAberta('')} />
  return (
    <>
      <Titulo sobre={nomeGoverno().toUpperCase()} titulo="Secretarias"><p className="dica">Toque numa secretaria para ver o resumo, gerar o relatório ou abrir o painel e os comandos dela.<Ajuda chave="secretarias" /></p></Titulo>
      {!secs.length && <p className="dica">Nenhuma secretaria cadastrada ainda (o cadastro é feito no Time ADM).</p>}
      <div className="sc-lista">
        {secs.map((s) => {
          const l = dados[s.org]
          const n = l ? numeros(l) : null
          return (
            <button key={s.org} className={'sc-cartao' + (n ? ' com-pct' : '')} data-pct={n ? n.pct : undefined} style={n ? { '--p': n.pct } as CSSProperties : undefined} aria-label={n ? `${s.nome}: ${n.andamento} em aberto, ${n.urgentes} urgentes, ${n.atrasados} atrasados, ${n.pct}% no prazo` : s.nome} onClick={() => { setAberta(s.org); rolarTela({ top: 0 }) }}>
              <span className="sc-nome">{s.nome}<i aria-hidden="true">›</i></span>
              {n ? (
                <span className="sc-nums">
                  <span><b>{n.andamento}</b><small>em aberto</small></span>
                  <span className={n.urgentes ? 'verm' : ''}><b>{n.urgentes}</b><small>urgentes</small></span>
                  <span className={n.atrasados ? 'ouro' : ''}><b>{n.atrasados}</b><small>atrasados</small></span>
                  <span><b>{n.pct}%</b><small>no prazo</small></span>
                </span>
              ) : <small className="sc-dica">{l === null ? 'Dados liberados assim que as regras do banco forem publicadas.' : 'Carregando…'}</small>}
            </button>
          )
        })}
      </div>
    </>
  )
}

type Aba = 'resumo' | 'demandas' | 'chamados' | 'inspecoes' | 'unidades'

/** Uma secretaria inteira. Sem `voltar`: é a secretaria do próprio Secretário (ele só vê a dele: escolas na SEMED, unidades de saúde na Saúde…). */
export function Secretaria({ s, itens, voltar, unidades: rotU = 'Unidades' }: { s: Sec; itens: Item[] | null | undefined; voltar?: () => void; unidades?: string }) {
  const [aba, setAba] = useState<Aba>('resumo')
  // tela cheia (pedido do dono 30/11): só a secretaria na tela, bom para o telão do gabinete
  const [cheia, setCheia] = useState(false)
  useEffect(() => {
    const f = () => { if (!document.fullscreenElement) setCheia(false) }
    document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f)
  }, [])
  const alternarCheia = () => {
    if (cheia) { setCheia(false); if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined) }
    else { setCheia(true); void document.documentElement.requestFullscreen?.().catch(() => undefined) }
  }
  const [ver, setVer] = useState('')
  const chs = useOp<Ch>(`orgaos/${s.org}/chamados`)
  const vis = useOp<Vis>(`orgaos/${s.org}/inspecoes`)
  const [unid, setUnid] = useState<Record<string, string>>({})
  useEffect(() => onValue(ref(db, `orgaos/${s.org}/unidades`), (x) => {
    const m: Record<string, string> = {}
    for (const [k, u] of Object.entries((x.val() ?? {}) as Record<string, { name?: string; nome?: string }>)) m[k] = u?.name ?? u?.nome ?? ''
    setUnid(m)
  }, () => undefined), [s.org])
  const agora = Date.now()
  const its = itens ?? []
  const n = numeros(its, agora)
  const abertos = its.filter((i) => !fechado(i)).sort((a, b) => Number(b.nivel === 'urgente') - Number(a.nivel === 'urgente') || a.prazo - b.prazo)
  const fechados = its.filter((i) => fechado(i)).sort((a, b) => (b.fechamento?.em ?? b.atualizado_em ?? 0) - (a.fechamento?.em ?? a.atualizado_em ?? 0))
  const cs = chs ?? []
  const csAb = cs.filter(abertoCh).sort((a, b) => Number(b.prioridade === 'Urgente') - Number(a.prioridade === 'Urgente') || a.prazo - b.prazo)
  const feitas = (vis ?? []).filter((v) => v.status === 'completed').sort((a, b) => b.inspected_on.localeCompare(a.inspected_on))
  const pessimos = (v: Vis) => (v.rooms ?? []).filter((r) => r.situacao === 'Péssimo')
  const nomeU = (id: number | string) => unid[String(id)] || `Unidade ${id}`
  const unidades = Object.keys(unid).map((id) => {
    const c = cs.filter((x) => String(x.unidade_id) === id)
    const ult = feitas.find((v) => String(v.unit_id) === id)
    return { id, nome: nomeU(id), abertos: c.filter(abertoCh).length, urg: c.filter((x) => abertoCh(x) && x.prioridade === 'Urgente').length, resolvidos: c.filter((x) => x.status === 'resolvido').length, ult }
  }).sort((a, b) => b.urg - a.urg || b.abertos - a.abertos || a.nome.localeCompare(b.nome, 'pt-BR'))

  const relatorio = (desde: number): DadosRelatorio => {
    const r = relatorioItens(its, desde, `Relatório · ${s.nome}`, voltar ? `${nomeGoverno()} · visão do(a) ${cargoChefe()}` : 'Visão do(a) Secretário(a)')
    const csP = cs.filter((c) => !desde || (c.aberto_em ?? 0) >= desde || abertoCh(c))
    const vP = feitas.filter((v) => !desde || Date.parse(v.inspected_on) >= desde)
    return {
      ...r,
      numeros: [...r.numeros, { rotulo: 'Chamados das unidades abertos', valor: csP.filter(abertoCh).length, cor: 'azul' }, { rotulo: 'Inspeções', valor: vP.length, cor: 'verde' }],
      secoes: [...r.secoes,
        { titulo: 'Chamados das unidades (Time Resolve)', colunas: ['Unidade', 'Ambiente', 'Problema', 'Prioridade', 'Situação'], linhas: csP.map((c) => [c.unidade_nome, c.ambiente ?? '-', c.categoria_problema ?? '-', c.prioridade, abertoCh(c) ? (c.prazo < agora ? 'Atrasado' : 'Aberto') : 'Resolvido']), vazio: 'Nenhum chamado no período.' },
        { titulo: 'Inspeções', colunas: ['Unidade', 'Data', 'Ambientes péssimos'], linhas: vP.map((v) => [nomeU(v.unit_id), dataBR(v.inspected_on), pessimos(v).map((x) => x.name).join(', ') || '-']), vazio: 'Nenhuma inspeção no período.' },
        { titulo: 'Unidades', colunas: ['Unidade', 'Chamados abertos', 'Urgentes', 'Resolvidos', 'Última inspeção'], linhas: unidades.map((u) => [u.nome, u.abertos, u.urg, u.resolvidos, u.ult ? dataBR(u.ult.inspected_on) : '-']), barra: 1 },
      ],
    }
  }

  const linhaItem = (i: Item) => (
    <button key={i.id} className="sc-linha" aria-expanded={ver === i.id} onClick={() => setVer(ver === i.id ? '' : i.id)}>
      <em className={i.nivel === 'urgente' && !fechado(i) ? 'verm' : atrasado(i) ? 'ouro' : fechado(i) ? 'verde' : ''} />
      <span><b>{i.titulo}</b><small>{nomeFormato(i)} · {i.criador_assinatura} · {fechado(i) ? 'fechado ' + quando(i.fechamento?.em ?? i.atualizado_em) : (atrasado(i) ? 'atrasado · prazo ' : 'prazo ') + quando(i.prazo)}{i.formato !== 'simples' ? ` · ${andamento(i)}` : ''}</small><SeloCobrado i={i} />
        {ver === i.id && <span className="sc-mais">{i.descricao || 'Sem descrição.'}<small>Com: {Object.values(i.participantes ?? {}).map((p) => p.nome).join(', ') || '—'}</small>{i.fechamento?.texto && <small>Fechamento: {i.fechamento.texto}</small>}</span>}
      </span>
    </button>
  )
  const linhaCh = (c: Ch) => (
    <a key={c.id} className="sc-linha" href={LINK_CHAMADOS} target="_blank" rel="noopener noreferrer">
      <em className={c.prioridade === 'Urgente' && abertoCh(c) ? 'verm' : abertoCh(c) ? (c.prazo < agora ? 'ouro' : '') : 'verde'} />
      <span><b>{c.unidade_nome} · {c.ambiente ?? ''}</b><small>{c.categoria_problema ?? ''} · {c.prioridade} · {abertoCh(c) ? (c.prazo < agora ? 'atrasado' : 'prazo ' + quando(c.prazo)) : 'resolvido ' + quando(c.resolvido_em)}{c.responsavel_nome ? ' · ' + c.responsavel_nome : ''}{c.descricao ? ' · ' + c.descricao : ''}</small></span>
      {(c.foto_antes || c.foto_depois) && <span className="sc-fotos" {...fotoClicavel('Ver o antes e o depois', () => abrirNaFoto('Antes e depois', [filmeDoChamado(c)]))}>{[c.foto_antes?.url, c.foto_depois?.url].filter(Boolean).map((u, k) => <img key={k} src={u} alt={k ? 'Depois' : 'Antes'} loading="lazy" />)}</span>}
    </a>
  )
  const vazio = (t: string, a?: Aba) => <button className="sc-vazio" onClick={() => a && setAba(a)}>{t}</button>
  const ABAS: [Aba, string, number | string][] = [['resumo', 'Resumo', ''], ['demandas', 'Comandos e monitoramento', abertos.length], ['chamados', 'Chamados das unidades', csAb.length], ['inspecoes', 'Inspeções', feitas.length], ['unidades', rotU, unidades.length]]

  return (
    <div className={'sc' + (cheia ? ' sc-cheia' : '')}>
      <div className="sc-topo">
        {voltar ? <button className="quieto" onClick={() => { if (cheia) alternarCheia(); voltar() }}>‹ Secretarias</button> : <span />}
        <span className="sc-topo-acoes">
          <button className="quieto so-cockpit" onClick={alternarCheia}>{cheia ? 'Sair da tela cheia' : 'Tela cheia'}</button>
          <BotaoRelatorio gerar={relatorio} rotulo="Gerar relatório" classe="primario" />
        </span>
      </div>
      <Titulo sobre={voltar ? 'SECRETARIA' : 'MINHA SECRETARIA · ' + rotU.toUpperCase()} titulo={s.nome} />
      {/* B2-16 (dono, 06/12): o chefe do topo entra na secretaria e usa o painel e os comandos dela */}
      {voltar && <button className="primario vs-entrar" onClick={() => { entrarNaSecretaria(s.org); location.hash = '#painel'; location.reload() }}>Abrir painel e comandos da secretaria<Ajuda chave="g1-sec-entrar" /></button>}
      <div className="sc-abas" role="tablist">{ABAS.map(([a, t, q]) => <button key={a} role="tab" aria-selected={aba === a} className={aba === a ? 'on' : ''} onClick={() => setAba(a)}>{t}{q !== '' && <small>{q}</small>}</button>)}</div>
      {itens === null && <p className="dica">Os dados desta secretaria aparecem assim que as regras do banco forem publicadas.</p>}

      {aba === 'resumo' && <>
        <div className="sc-kpis">
          <button onClick={() => setAba('demandas')}><b>{n.andamento}</b><small>comandos e monitoramentos em aberto</small></button>
          <button className={n.urgentes ? 'ouro' : ''} onClick={() => setAba('demandas')}><b>{n.urgentes}</b><small>urgentes</small></button>
          <button className={n.atrasados ? 'verm' : ''} onClick={() => setAba('demandas')}><b>{n.atrasados}</b><small>atrasados</small></button>
          <button className={n.andamento + n.concluidas ? { ruim: 'verm', atencao: 'ouro', bom: 'verde' }[tomDoPrazo(n.pct)] : ''} onClick={() => setAba('demandas')}><b>{n.pct}%</b><small>no prazo · {n.concluidas} entregues</small></button>
          <button onClick={() => setAba('chamados')}><b>{chs === null ? '—' : csAb.length}</b><small>chamados das unidades abertos</small></button>
          <button className={csAb.some((c) => c.prioridade === 'Urgente') ? 'verm' : ''} onClick={() => setAba('chamados')}><b>{chs === null ? '—' : csAb.filter((c) => c.prioridade === 'Urgente').length}</b><small>chamados urgentes</small></button>
          <button onClick={() => setAba('inspecoes')}><b>{vis === null ? '—' : feitas.length}</b><small>inspeções concluídas</small></button>
          <button onClick={() => setAba('unidades')}><b>{unidades.length}</b><small>{rotU.toLowerCase()}</small></button>
        </div>
        <section className="bloco"><h2>O que precisa de atenção</h2>
          {abertos.filter((i) => i.nivel === 'urgente' || atrasado(i)).slice(0, 8).map(linhaItem)}
          {csAb.filter((c) => c.prioridade === 'Urgente' || c.prazo < agora).slice(0, 8).map(linhaCh)}
          {!abertos.some((i) => i.nivel === 'urgente' || atrasado(i)) && !csAb.some((c) => c.prioridade === 'Urgente' || c.prazo < agora) && vazio('Nada urgente nem atrasado agora. Toque para ver os comandos e monitoramentos.', 'demandas')}
        </section>
      </>}
      {aba === 'demandas' && <section className="bloco">
        <h2>Em aberto <small>{abertos.length}</small></h2>
        {abertos.map(linhaItem)}{!abertos.length && vazio('Nada em aberto nesta secretaria.')}
        <h2>Fechados <small>{fechados.length}</small></h2>
        {fechados.slice(0, 100).map(linhaItem)}{!fechados.length && vazio('Nenhum fechado ainda.')}
      </section>}
      {aba === 'chamados' && <section className="bloco">
        <h2>Abertos <small>{csAb.length}</small></h2>
        {chs === undefined ? <p className="dica">Carregando…</p> : <>{csAb.map(linhaCh)}{!csAb.length && vazio('Nenhum chamado aberto.')}</>}
        <h2>Resolvidos <small>{cs.length - csAb.length}</small></h2>
        {cs.filter((c) => !abertoCh(c)).sort((a, b) => (b.resolvido_em ?? 0) - (a.resolvido_em ?? 0)).slice(0, 100).map(linhaCh)}
      </section>}
      {aba === 'inspecoes' && <section className="bloco">
        <h2>Inspeções concluídas <small>{feitas.length}</small></h2>
        {feitas.slice(0, 150).map((v) => (
          <a key={v.id} className="sc-linha" title="Ver as fotos" {...toque(() => abrirFilme({ titulo: `Inspeções · ${s.nome}`, filmes: feitas.slice(0, 150).map((x) => filmeDaVistoria(x, { org: s.org, id: x.id, nome: nomeU(x.unit_id) })), chave: `${s.org}|${v.id}` }))}>
            <em className={pessimos(v).length ? 'verm' : 'verde'} />
            <span><b>{nomeU(v.unit_id)} · {dataBR(v.inspected_on)}</b><small>{pessimos(v).length ? 'Péssimo: ' + pessimos(v).map((r) => r.name).join(', ') : 'Sem ambiente péssimo'}{v.inspector ? ' · ' + v.inspector : ''}</small></span>
          </a>
        ))}
        {vis !== undefined && !feitas.length && vazio('Nenhuma inspeção concluída ainda.')}
      </section>}
      {aba === 'unidades' && <section className="bloco">
        <h2>{rotU} <small>{unidades.length}</small></h2>
        {unidades.map((u) => (
          <a key={u.id} className="sc-linha" href={OP} target="_blank" rel="noopener noreferrer">
            <em className={u.urg ? 'verm' : u.abertos ? 'ouro' : 'verde'} />
            <span><b>{u.nome}</b><small>{u.abertos} chamado{u.abertos === 1 ? '' : 's'} aberto{u.abertos === 1 ? '' : 's'}{u.urg ? ` · ${u.urg} urgente${u.urg === 1 ? '' : 's'}` : ''} · {u.resolvidos} resolvido{u.resolvidos === 1 ? '' : 's'} · última inspeção {u.ult ? dataBR(u.ult.inspected_on) : '—'}</small></span>
          </a>
        ))}
        {!unidades.length && vazio('Nenhuma unidade cadastrada no Time em Campo.')}
      </section>}
    </div>
  )
}
