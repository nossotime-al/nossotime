import { usePalavras } from '../lib/area'
import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, ORG } from '../lib/firebase'
import { BotaoRelatorio } from './Relatorio'
import { LINK_CHAMADOS } from '../lib/sites'
import { useCartaoLimpo } from '../lib/cartaoLimpo'
import { CartaoQueAbre } from './banco/Abrir'
import { Lista, listaAberta, Nums } from './banco/cartoes'

/*
 * Chamados das unidades (abertos no Time Resolve, timeresolve.site) no painel do Secretário (Diretriz v15):
 * chamados abertos / resolvidos, reincidências e ranking das escolas. Só leitura.
 * Os dados ficam em orgaos/{ORG}/chamados (mesmo Firebase); as regras liberam a leitura para o Núcleo.
 */
type Ch = { categoria_problema?: string; ambiente?: string; unidade_nome: string; prioridade: string; status: string; prazo: number; resolvido_em?: number; reincidencias?: Record<string, unknown> }

export function TimeOperacao({ premium }: { premium?: boolean }) {
  const w = usePalavras(), limpo = useCartaoLimpo()
  const [cs, setCs] = useState<Ch[] | null>(null)
  const [erro, setErro] = useState(false)
  useEffect(() => onValue(ref(db, `orgaos/${ORG}/chamados`), (s) => setCs(Object.values((s.val() ?? {}) as Record<string, Ch>)), () => setErro(true)), [])
  if (erro || !cs) return null
  const agora = Date.now()
  const aberto = (c: Ch) => c.status === 'aberto' || c.status === 'andamento'
  const abertos = cs.filter(aberto)
  const resolvidos = cs.filter((c) => c.status === 'resolvido')
  const noPrazo = resolvidos.filter((c) => (c.resolvido_em ?? 0) <= c.prazo).length
  const esc = new Map<string, { a: number; at: number; r: number }>()
  for (const c of cs) {
    const e = esc.get(c.unidade_nome) ?? { a: 0, at: 0, r: 0 }
    if (aberto(c)) { e.a++; if (c.prazo < agora) e.at++ }
    if (c.status === 'resolvido') e.r++
    esc.set(c.unidade_nome, e)
  }
  const lista = [...esc]
  const piores = lista.filter(([, v]) => v.a).sort(([, a], [, b]) => b.at - a.at || b.a - a.a).slice(0, premium ? 10 : 5)
  const melhores = lista.filter(([, v]) => v.r).sort(([, a], [, b]) => b.r - a.r || a.a - b.a).slice(0, premium ? 10 : 5)
  // dono 24/12 15h05: "poluição zero" e tudo clicável. O chamado e de onde ele é aparecem aqui mesmo
  const dia = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Maceio' })
  const linhas = (l: Ch[]) => [...l].sort((a, b) => a.prazo - b.prazo).map((c) => ({ t: `${c.categoria_problema ?? 'Chamado'} · ${c.unidade_nome}`, s: [c.ambiente, c.prioridade].filter(Boolean).join(' · '), d: c.status === 'resolvido' ? 'resolvido' : c.prazo < agora ? 'atrasado' : dia(c.prazo), c: c.status === 'resolvido' ? 'verde' : c.prazo < agora ? 'verm' : 'azul', q: 'Chamado aberto pela unidade no Time Resolve.', l: [], vazio: '' }))
  const atrasados = abertos.filter((c) => c.prazo < agora), voltaram = abertos.filter((c) => Object.keys(c.reincidencias ?? {}).length), urgentes = abertos.filter((c) => c.prioridade === 'Urgente')
  const numeros = [
    { v: abertos.length, r: 'abertos', c: 'azul', q: 'Chamados que ainda não foram resolvidos.', l: linhas(abertos), vazio: 'Nenhum chamado aberto.' },
    { v: atrasados.length, r: 'atrasados', c: atrasados.length ? 'verm' : 'verde', q: 'Chamados abertos que já passaram do prazo.', l: linhas(atrasados), vazio: 'Nenhum chamado atrasado.' },
    { v: resolvidos.length, r: 'resolvidos', c: 'verde', q: resolvidos.length ? `${Math.round((noPrazo / resolvidos.length) * 100)}% foram resolvidos no prazo.` : 'Nenhum chamado resolvido ainda.', l: linhas(resolvidos), vazio: 'Nenhum chamado resolvido ainda.' },
  ]
  const outros = [{ v: urgentes.length, r: 'urgentes', c: urgentes.length ? 'verm' : 'verde', q: 'Chamados urgentes ainda abertos.', l: linhas(urgentes), vazio: 'Nenhum urgente aberto.' }, { v: voltaram.length, r: 'reincidentes', c: 'ouro', q: 'O mesmo problema voltou a acontecer.', l: linhas(voltaram), vazio: 'Nenhum problema voltou.' }]
  const pendentes = <Lista vazio={cs.length ? 'Nada pendente.' : 'Nenhum chamado no Time Resolve ainda.'} nome={w.plural} l={lista.filter(([, v]) => v.a).sort(([, a], [, b]) => b.at - a.at || b.a - a.a).map(([n, v]) => ({ t: n, d: v.at ? `${v.at} atrasado${v.at > 1 ? 's' : ''}` : `${v.a} aberto${v.a > 1 ? 's' : ''}`, c: v.at ? 'verm' : 'azul', q: 'Os chamados desta unidade.', l: linhas(cs.filter((c) => c.unidade_nome === n)) }))} />
  const abre = { titulo: `Chamados ${w.das}`, texto: 'O que as unidades pediram no Time Resolve, com as mais atrasadas primeiro.', lista: listaAberta, cheio: <><Nums l={[...numeros, ...outros]} />{pendentes}<a className="quieto largo" href={LINK_CHAMADOS} target="_blank" rel="noopener noreferrer">Abrir o Time Resolve</a></> }
  if (limpo) return <CartaoQueAbre classe="bloco bk no-estilo" {...abre}><h2>{abre.titulo}</h2><div className="bk-corpo"><Nums l={numeros} />{pendentes}</div></CartaoQueAbre>
  return (
    <CartaoQueAbre classe="bloco" {...abre}>
      <h2>Time Resolve · Chamados {w.das}</h2>
      <div className="kpis">
        <a className="kpi vermelho" href={LINK_CHAMADOS} target="_blank" rel="noopener noreferrer"><span>Urgentes abertos</span><b>{abertos.filter((c) => c.prioridade === 'Urgente').length}</b></a>
        <a className="kpi azul" href={LINK_CHAMADOS} target="_blank" rel="noopener noreferrer"><span>Abertos</span><b>{abertos.length}</b></a>
        <a className="kpi verde" href={LINK_CHAMADOS} target="_blank" rel="noopener noreferrer"><span>Resolvidos</span><b>{resolvidos.length}</b></a>
        <a className="kpi ouro" href={LINK_CHAMADOS} target="_blank" rel="noopener noreferrer"><span>Reincidentes</span><b>{abertos.filter((c) => Object.keys(c.reincidencias ?? {}).length).length}</b></a>
      </div>
      {resolvidos.length > 0 && <p className="dica">{Math.round((noPrazo / resolvidos.length) * 100)}% resolvidos no prazo · {abertos.filter((c) => c.prazo < agora).length} atrasados agora</p>}
      {!cs.length && <a className="fx-vazio" href={LINK_CHAMADOS} target="_blank" rel="noopener noreferrer">Nenhum chamado no Time Resolve ainda.<small>Toque para abrir</small></a>}
      {piores.length > 0 && (<><h3>{w.Plural} com mais pendências</h3>
        <table className="tabela"><thead><tr><th>{w.Singular}</th><th>Abertos</th><th>Atrasados</th></tr></thead>
          <tbody>{piores.map(([n, v]) => <tr key={n} className="clicavel" onClick={() => window.open(LINK_CHAMADOS, '_blank', 'noopener')}><td>{n}</td><td>{v.a}</td><td className={v.at ? 'alerta' : ''}>{v.at}</td></tr>)}</tbody></table></>)}
      {melhores.length > 0 && (<><h3>{w.Plural} com mais resolvidos</h3>
        <table className="tabela"><thead><tr><th>{w.Singular}</th><th>Resolvidos</th></tr></thead>
          <tbody>{melhores.map(([n, v]) => <tr key={n} className="clicavel" onClick={() => window.open(LINK_CHAMADOS, '_blank', 'noopener')}><td>{n}</td><td>{v.r}</td></tr>)}</tbody></table></>)}
      <BotaoRelatorio semPeriodo gerar={() => ({
        titulo: `Chamados ${w.das}`, sub: 'Time Resolve',
        numeros: [{ rotulo: 'Abertos', valor: abertos.length, cor: 'azul' }, { rotulo: 'Atrasados', valor: abertos.filter((c) => c.prazo < agora).length, cor: 'vermelho' }, { rotulo: 'Resolvidos', valor: resolvidos.length, cor: 'verde' }, { rotulo: 'No prazo', valor: resolvidos.length ? Math.round((noPrazo / resolvidos.length) * 100) + '%' : '-' }],
        secoes: [{ titulo: `Por ${w.Singular.toLowerCase()}`, colunas: [w.Singular, 'Abertos', 'Atrasados', 'Resolvidos'], linhas: lista.sort(([, a], [, b]) => b.at - a.at || b.a - a.a).map(([n, v]) => [n, v.a, v.at, v.r]), barra: 1 }],
      })} />
      <a className="quieto largo" href={LINK_CHAMADOS} target="_blank" rel="noopener noreferrer">Abrir o Time Resolve ↗</a>
    </CartaoQueAbre>
  )
}
