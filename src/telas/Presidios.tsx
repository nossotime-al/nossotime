import { useState } from 'react'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Presídios: presos, vagas e superlotação (mapa da gestão, Segurança). Dados da base semestral do Sisdepen (Senappen),
 * planilha que o robô de arquivos baixa, lê e apaga (functions/presidios.js). Lê instituicoes_extensoes/{inst}/indicadores/presidios.
 * Governo: todas as unidades do estado. Prefeitura: as unidades que ficam na cidade.
 */
type Unidade = { nome: string; cidade: string; vagas: number; presos: number; provisorios: number; ocupacao: number | null }
export type PresidiosDados = {
  unidades_cela: number; vagas: number; presos: number; provisorios: number; ocupacao: number | null; falta_vagas: number; pct_provisorios: number | null
  domiciliar?: { unidades: number; presos: number; monitorados: number }
  lista?: Unidade[]; url?: string; periodo_rotulo?: string; aviso?: string; erro?: string; coletado_em?: number; fonte?: string
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const um = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const nomeBonito = (t: string) => t.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, (x) => x.toLowerCase())

export function statusPresidios(d: PresidiosDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.vagas == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  if (!d.unidades_cela) return 'nenhum presídio na cidade'
  return `${um(d.ocupacao)}% das vagas ocupadas`
}

export function PainelPresidios({ d, estado }: { d: PresidiosDados | null | undefined; estado?: boolean }) {
  const [todos, setTodos] = useState(false)
  if (d === undefined) return null
  if (!d || d.vagas == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Presídios: presos e vagas</b><small>Sisdepen (Senappen), base de cada semestre</small></div>
        <p className="dica">{d && d.erro ? 'A busca da planilha não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const lista = d.lista ?? []
  const vis = todos ? lista : lista.slice(0, 8)
  const lotado = (d.ocupacao ?? 0) > 100
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>{estado ? 'Presídios do estado: presos e vagas' : 'Presídios na cidade: presos e vagas'}</b><small>unidades com cela; quem cumpre pena em casa aparece à parte</small></div>
      {d.unidades_cela > 0 && <div className="dp-kpis">
        <div className={lotado ? 'ruim' : undefined}><b>{um(d.ocupacao)}%</b><small>das vagas ocupadas ({n(d.presos)} presos em {n(d.vagas)} vagas)</small></div>
        <div className={d.falta_vagas > 0 ? 'ruim' : undefined}><b>{n(d.falta_vagas)}</b><small>presos acima do número de vagas</small></div>
        <div className={(d.pct_provisorios ?? 0) > 30 ? 'ruim' : undefined}><b>{um(d.pct_provisorios)}%</b><small>presos sem condenação ({n(d.provisorios)})</small></div>
        <div><b>{n(d.unidades_cela)}</b><small>unidades com cela</small></div>
      </div>}
      {d.domiciliar && d.domiciliar.presos > 0 && <p className="dica">Fora das celas: {n(d.domiciliar.presos)} pessoas cumprem pena em casa, {n(d.domiciliar.monitorados)} delas com tornozeleira.</p>}
      {lista.length > 0 && <>
        <p className="dp-sec">UNIDADE POR UNIDADE (MAIS LOTADAS PRIMEIRO)</p>
        {vis.map((u) => (
          <div key={u.nome} className={'dp-linha' + ((u.ocupacao ?? 0) > 100 ? ' ruim' : '')}>
            <div className="dp-t"><span>{nomeBonito(u.nome)}{estado ? ` · ${u.cidade}` : ''}</span><b>{u.ocupacao == null ? '-' : `${um(u.ocupacao)}%`}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(2, Math.min(100, ((u.ocupacao ?? 0) / 300) * 100))}%` }} /></div>
            <small className="dp-doenca-r">{n(u.presos)} presos · {n(u.vagas)} vagas · {n(u.provisorios)} sem condenação</small>
          </div>
        ))}
        {lista.length > 8 && <button className="dp-mais" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar menos' : `Ver todas as ${n(lista.length)}`}</button>}
      </>}
      {d.aviso && <p className="dp-aviso">{d.aviso}</p>}
      {d.url && <p className="dica"><a href={d.url} target="_blank" rel="noopener noreferrer">Baixar a planilha da Senappen</a></p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Senappen · Sisdepen'} · confere toda semana se saiu semestre novo</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
