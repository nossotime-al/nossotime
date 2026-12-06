import { usePalavras } from '../lib/area'
import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, ORG } from '../lib/firebase'
import { BotaoRelatorio } from './Relatorio'

/*
 * Resultado do Time Operação (timeoperacao.site) no painel do Secretário (Diretriz v15):
 * chamados abertos / resolvidos, reincidências e ranking das escolas. Só leitura.
 * Os dados ficam em orgaos/{ORG}/chamados (mesmo Firebase); as regras liberam a leitura para o Núcleo.
 */
type Ch = { unidade_nome: string; prioridade: string; status: string; prazo: number; resolvido_em?: number; reincidencias?: Record<string, unknown> }

export function TimeOperacao({ premium }: { premium?: boolean }) {
  const w = usePalavras()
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
  return (
    <section className="bloco">
      <h2>🛠️ Time Operação · Chamados {w.das}</h2>
      <div className="kpis">
        <a className="kpi vermelho" href="https://timeoperacao.site/#chamados" target="_blank" rel="noopener noreferrer"><span>Urgentes abertos</span><b>{abertos.filter((c) => c.prioridade === 'Urgente').length}</b></a>
        <a className="kpi azul" href="https://timeoperacao.site/#chamados" target="_blank" rel="noopener noreferrer"><span>Abertos</span><b>{abertos.length}</b></a>
        <a className="kpi verde" href="https://timeoperacao.site/#chamados" target="_blank" rel="noopener noreferrer"><span>Resolvidos</span><b>{resolvidos.length}</b></a>
        <a className="kpi ouro" href="https://timeoperacao.site/#chamados" target="_blank" rel="noopener noreferrer"><span>Reincidentes</span><b>{abertos.filter((c) => Object.keys(c.reincidencias ?? {}).length).length}</b></a>
      </div>
      {resolvidos.length > 0 && <p className="dica">{Math.round((noPrazo / resolvidos.length) * 100)}% resolvidos no prazo · {abertos.filter((c) => c.prazo < agora).length} atrasados agora</p>}
      {!cs.length && <a className="fx-vazio" href="https://timeoperacao.site/#chamados" target="_blank" rel="noopener noreferrer">Nenhum chamado no Time Operação ainda.<small>Toque para abrir</small></a>}
      {piores.length > 0 && (<><h3>{w.Plural} com mais pendências</h3>
        <table className="tabela"><thead><tr><th>{w.Singular}</th><th>Abertos</th><th>Atrasados</th></tr></thead>
          <tbody>{piores.map(([n, v]) => <tr key={n} className="clicavel" onClick={() => window.open('https://timeoperacao.site/#chamados', '_blank', 'noopener')}><td>{n}</td><td>{v.a}</td><td className={v.at ? 'alerta' : ''}>{v.at}</td></tr>)}</tbody></table></>)}
      {melhores.length > 0 && (<><h3>{w.Plural} com mais resolvidos</h3>
        <table className="tabela"><thead><tr><th>{w.Singular}</th><th>Resolvidos</th></tr></thead>
          <tbody>{melhores.map(([n, v]) => <tr key={n} className="clicavel" onClick={() => window.open('https://timeoperacao.site/#chamados', '_blank', 'noopener')}><td>{n}</td><td>{v.r}</td></tr>)}</tbody></table></>)}
      <BotaoRelatorio semPeriodo gerar={() => ({
        titulo: `Chamados ${w.das}`, sub: 'Time Operação',
        numeros: [{ rotulo: 'Abertos', valor: abertos.length, cor: 'azul' }, { rotulo: 'Atrasados', valor: abertos.filter((c) => c.prazo < agora).length, cor: 'vermelho' }, { rotulo: 'Resolvidos', valor: resolvidos.length, cor: 'verde' }, { rotulo: 'No prazo', valor: resolvidos.length ? Math.round((noPrazo / resolvidos.length) * 100) + '%' : '-' }],
        secoes: [{ titulo: `Por ${w.Singular.toLowerCase()}`, colunas: [w.Singular, 'Abertos', 'Atrasados', 'Resolvidos'], linhas: lista.sort(([, a], [, b]) => b.at - a.at || b.a - a.a).map(([n, v]) => [n, v.a, v.at, v.r]), barra: 1 }],
      })} />
      <a className="quieto largo" href="https://timeoperacao.site/#chamados" target="_blank" rel="noopener noreferrer">Abrir o Time Operação ↗</a>
    </section>
  )
}
