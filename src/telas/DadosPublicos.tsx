import { useEffect, useState } from 'react'
import { numBR } from '../lib/numero'
import { onValue, ref } from 'firebase/database'
import { db, INST } from '../lib/firebase'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'
import './dados-publicos.css'

/*
 * Bloco 1 (APIs públicas). Card de dado público, Modelo B "Barras comparadas" (escolhido pelo dono em 05/12/2026).
 * Aparece no painel de todos os chefes (Prefeito, Governador, Vice e Secretário).
 * Lê instituicoes_extensoes/{inst}/indicadores/{fonte}, gravado todo dia pelo motor de coleta (functions/coleta.js).
 * Mostra sempre o último dado bom e a data da coleta; se a coleta mais nova falhou, o dado continua.
 */
export type Indicador = {
  valor: number; unidade?: string; ano?: number; nome?: string; rotulo?: string; fonte?: string; local_nome?: string
  comparar?: { estado?: number; estado_nome?: string; brasil?: number }; coletado_em?: number
}
const num = (v: number) => numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
/** "Maceió (AL)" → "Maceió" */
const curto = (n = '') => n.replace(/\s*\([A-Z]{2}\)\s*$/, '')

export function CardIndicador({ fonte, titulo, sub, abrir }: { fonte: string; titulo: string; sub: string; abrir?: () => void }) {
  const [d, setD] = useState<Indicador | null | undefined>(undefined)
  useEffect(() => onValue(ref(db, `instituicoes_extensoes/${INST}/indicadores/${fonte}`), (s) => setD((s.val() as Indicador | null) ?? null), () => setD(null)), [fonte])
  if (d === undefined) return null
  return <VistaIndicador d={d} titulo={titulo} sub={sub} abrir={abrir} />
}
export function VistaIndicador({ d, titulo, sub, abrir }: { d: Indicador | null; titulo: string; sub: string; abrir?: () => void }) {
  const linhas: { nome: string; valor: number; aqui?: boolean }[] = d && Number.isFinite(d.valor) ? [
    { nome: curto(d.local_nome) || 'Aqui', valor: d.valor, aqui: true },
    ...(d.comparar?.estado != null ? [{ nome: nomeUf(d.comparar.estado_nome), valor: d.comparar.estado }] : []),
    ...(d.comparar?.brasil != null ? [{ nome: 'Brasil', valor: d.comparar.brasil }] : []),
  ] : []
  const u = d?.unidade ?? '%'
  return (
    <section className={'bloco dp-card' + (abrir ? ' clicavel' : '')} onClick={abrir} role={abrir ? 'button' : undefined} tabIndex={abrir ? 0 : undefined} onKeyDown={(e) => { if (abrir && e.key === 'Enter') abrir() }}>
      <div className="dp-topo">
        <span className="dp-ico"><Icone n="livro" t={20} /></span>
        <div className="dp-tit"><b>{titulo}</b><small>{sub}</small></div>
        {abrir && <span className="dp-abrir"><Icone n="seta" t={18} /></span>}
      </div>
      {!linhas.length && <p className="dica">O dado aparece aqui depois da primeira coleta automática (dias úteis às 6h).</p>}
      {linhas.map((l) => (
        <div key={l.nome} className={'dp-linha' + (l.aqui ? ' aqui' : '')}>
          <div className="dp-t"><span>{l.nome}</span><b>{num(l.valor)}{u}</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(2, Math.min(100, u === '%' ? l.valor : (l.valor / Math.max(...linhas.map((x) => x.valor))) * 100))}%` }} /></div>
        </div>
      ))}
      {linhas.length > 0 && <Referente d={d as unknown as Record<string, unknown>} />}
      {linhas.length > 0 && <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado em {dia(d?.coletado_em)} · {d?.fonte ?? 'IBGE'}</span></p>}
      {linhas.length > 0 && <Desatualizado d={d} />}
    </section>
  )
}
const UFS: Record<string, string> = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }
const nomeUf = (uf?: string) => (uf && UFS[uf]) || uf || 'Estado'

/** B1-01: alfabetização (IBGE, Censo 2022). */
export const CardAlfabetizacao = ({ ir }: { ir: (h: string) => void }) => <CardIndicador fonte="alfabetizacao" titulo="Alfabetização" sub="15 anos ou mais, comparado" abrir={() => ir('#dados/ibge')} />
