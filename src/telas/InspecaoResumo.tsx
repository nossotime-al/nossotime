import { usePalavras } from '../lib/area'
import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, ORG } from '../lib/firebase'
import { BotaoRelatorio } from './Relatorio'
import { OutrosDados } from './OutrosDados'

/*
 * Visitas de Inspeção do Time Operação no painel do Nosso Time (Diretriz v15):
 * ranking das escolas (última inspeção de cada uma) e os ambientes péssimos. Só leitura.
 */
type Amb = { name: string; situacao?: string; categoria_problema?: string }
type Vis = { unit_id: number; status: string; inspected_on: string; inspector: string; rooms?: Amb[]; summary?: { pontos?: number; imediatas?: number; nivel?: string } }

const dataBR = (d: string) => d.split('-').reverse().join('/')

export function InspecaoResumo({ premium }: { premium?: boolean }) {
  const w = usePalavras()
  const [vs, setVs] = useState<Vis[] | null>(null)
  const [nomes, setNomes] = useState<Record<string, string>>({})
  const [erro, setErro] = useState(false)
  // B3-04: "Outros dados" = o que os formulários das equipes produzem
  const [aba, setAba] = useState<'insp' | 'outros'>('insp')
  useEffect(() => onValue(ref(db, `orgaos/${ORG}/inspecoes`), (s) => setVs(Object.values((s.val() ?? {}) as Record<string, Vis>)), () => setErro(true)), [])
  useEffect(() => onValue(ref(db, `orgaos/${ORG}/unidades`), (s) => {
    const m: Record<string, string> = {}
    for (const [k, u] of Object.entries((s.val() ?? {}) as Record<string, { name?: string }>)) m[k] = u?.name ?? ''
    setNomes(m)
  }, () => { /* sem nomes: mostra o número */ }), [])
  if (erro || !vs) return null
  const feitas = vs.filter((v) => v.status === 'completed')
  // última inspeção de cada escola
  const ultima = new Map<number, Vis>()
  for (const v of feitas) { const u = ultima.get(v.unit_id); if (!u || v.inspected_on > u.inspected_on) ultima.set(v.unit_id, v) }
  const conta = (v: Vis) => {
    const r = v.rooms ?? []
    const pess = r.length ? r.filter((a) => a.situacao === 'Péssimo').length : (v.summary?.imediatas ?? 0)
    const reg = r.filter((a) => a.situacao === 'Regular').length
    const aval = r.filter((a) => a.situacao).length
    const pontos = aval ? Math.round(((reg + 2 * pess) / (2 * aval)) * 100) : (v.summary?.pontos ?? 0)
    return { pess, pontos }
  }
  const nome = (id: number) => nomes[String(id)] || `${w.Singular} ${id}`
  const ranking = [...ultima.values()].map((v) => ({ v, ...conta(v) })).sort((a, b) => b.pontos - a.pontos || b.pess - a.pess)
  const piores = ranking.filter((x) => x.pontos > 0).slice(0, premium ? 10 : 5)
  const pessimos = [...ultima.values()].flatMap((v) => (v.rooms ?? []).filter((a) => a.situacao === 'Péssimo').map((a) => ({ escola: nome(v.unit_id), amb: a.name, cat: a.categoria_problema ?? '', em: v.inspected_on })))
  const totalPess = ranking.reduce((n, x) => n + x.pess, 0)
  return (
    <section className="bloco">
      <h2>🏫 Time Operação · Inspeção {w.das}</h2>
      <div className="od-abas" role="tablist">
        <button type="button" role="tab" aria-selected={aba === 'insp'} className={aba === 'insp' ? 'on' : ''} onClick={() => setAba('insp')}>Inspeção {w.das}</button>
        <button type="button" role="tab" aria-selected={aba === 'outros'} className={aba === 'outros' ? 'on' : ''} onClick={() => setAba('outros')}>Outros dados</button>
      </div>
      {aba === 'outros' ? <OutrosDados /> : <>
      <div className="kpis">
        <a className="kpi azul" href="https://timeoperacao.site/#painel" target="_blank" rel="noopener noreferrer"><span>{w.Plural} inspecionad{w.area === 'infraestrutura' ? 'os' : 'as'}</span><b>{ultima.size}</b></a>
        <a className="kpi verde" href="https://timeoperacao.site/#painel" target="_blank" rel="noopener noreferrer"><span>Visitas concluídas</span><b>{feitas.length}</b></a>
        <a className="kpi vermelho" href="https://timeoperacao.site/#painel" target="_blank" rel="noopener noreferrer"><span>Ambientes péssimos</span><b>{totalPess}</b></a>
        <a className="kpi ouro" href="https://timeoperacao.site/#painel" target="_blank" rel="noopener noreferrer"><span>Em andamento</span><b>{vs.filter((v) => v.status === 'draft').length}</b></a>
      </div>
      {!feitas.length && <a className="fx-vazio" href="https://timeoperacao.site/#painel" target="_blank" rel="noopener noreferrer">Nenhuma inspeção concluída ainda.<small>Toque para abrir</small></a>}
      {piores.length > 0 && (<><h3>Ranking: {w.plural} em pior situação</h3>
        <table className="tabela"><thead><tr><th>{w.Singular}</th><th>Péssimos</th><th>Índice</th></tr></thead>
          <tbody>{piores.map(({ v, pess, pontos }) => <tr key={v.unit_id} className="clicavel" onClick={() => window.open('https://timeoperacao.site/#painel', '_blank', 'noopener')}><td>{nome(v.unit_id)}<small className="sub"> · {dataBR(v.inspected_on)}</small></td><td className={pess ? 'alerta' : ''}>{pess}</td><td>{pontos}</td></tr>)}</tbody></table>
        <p className="dica">Índice de 0 (tudo bom) a 100 (tudo péssimo), pela última visita de cada {w.Singular.toLowerCase()}.</p></>)}
      {pessimos.length > 0 && (<><h3>🚨 Ambientes péssimos (resolver primeiro)</h3>
        <table className="tabela"><thead><tr><th>{w.Singular}</th><th>Ambiente</th><th>Problema</th></tr></thead>
          <tbody>{pessimos.slice(0, premium ? 30 : 8).map((p, i) => <tr key={i} className="clicavel" onClick={() => window.open('https://timeoperacao.site/#painel', '_blank', 'noopener')}><td>{p.escola}</td><td>{p.amb}</td><td>{p.cat || '—'}</td></tr>)}</tbody></table>
        {pessimos.length > (premium ? 30 : 8) && <p className="dica">E mais {pessimos.length - (premium ? 30 : 8)} no Time Operação.</p>}</>)}
      <BotaoRelatorio semPeriodo gerar={() => ({
        titulo: `Inspeção ${w.das}`, sub: `Pela última visita de cada ${w.Singular.toLowerCase()}`,
        numeros: [{ rotulo: `${w.Plural} inspecionad${w.area === 'infraestrutura' ? 'os' : 'as'}`, valor: ultima.size, cor: 'azul' }, { rotulo: 'Visitas concluídas', valor: feitas.length, cor: 'verde' }, { rotulo: 'Ambientes péssimos', valor: totalPess, cor: 'vermelho' }, { rotulo: 'Em andamento', valor: vs.filter((v) => v.status === 'draft').length, cor: 'ouro' }],
        secoes: [
          { titulo: 'Ranking (pior primeiro)', colunas: [w.Singular, 'Última visita', 'Péssimos', 'Índice'], linhas: ranking.map(({ v, pess, pontos }) => [nome(v.unit_id), dataBR(v.inspected_on), pess, pontos]), barra: 3 },
          { titulo: 'Ambientes péssimos', colunas: [w.Singular, 'Ambiente', 'Problema', 'Visita'], linhas: pessimos.map((p) => [p.escola, p.amb, p.cat || '-', dataBR(p.em)]) },
        ],
      })} />
      </>}
      <a className="quieto largo" href="https://timeoperacao.site/" target="_blank" rel="noopener noreferrer">Abrir o Time Operação ↗</a>
    </section>
  )
}
