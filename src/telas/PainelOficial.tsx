import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * 23/12 (dono: "Coloque no app os dados novos"): uma tela só para as páginas novas de dados. O robô manda os blocos prontos
 * (functions/painel-oficial.js) e aqui eles aparecem com o mesmo visual das outras páginas. Só lê.
 */
export type BlocoOficial = {
  titulo?: string; nota?: string
  kpis?: { v: string; r: string; ruim?: boolean }[]
  barras?: { nome: string; n: number; txt?: string; sub?: string }[]
}
export type DadosOficiais = {
  valor?: number | null; unidade?: string; blocos?: BlocoOficial[]; aviso?: string; so_outro?: boolean; link?: string
  erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
/** Só site oficial vira botão (órgão público). */
const oficial = (u?: string) => Boolean(u && /^https:\/\/([a-z0-9-]+\.)*(gov\.br)\//.test(u))

export function statusOficial(d: DadosOficiais | null | undefined) {
  if (d === undefined) return 'carregando'
  if (d && d.so_outro) return 'não há para este lugar'
  if (!d || !d.blocos) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return d.valor != null ? `${numBR(d.valor)} ${d.unidade ?? ''}`.trim() : 'com dados'
}

export function PainelOficial({ d, titulo, sub, quando }: { d: DadosOficiais | null | undefined; titulo: string; sub: string; quando: string }) {
  if (d === undefined) return null
  if (!d || !d.blocos) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>{titulo}</b><small>{sub}</small></div>
        <p className="dica">{d && d.so_outro ? d.aviso : d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>{titulo}</b><small>{sub}</small></div>
      {d.blocos.map((b, i) => {
        const maior = Math.max(1, ...(b.barras ?? []).map((x) => x.n))
        return (
          <div key={i}>
            {b.titulo && <p className="dp-sec">{b.titulo}</p>}
            {b.nota && <p className="dica">{b.nota}</p>}
            {(b.kpis ?? []).length > 0 && <div className="dp-kpis">{b.kpis!.map((k) => <div key={k.r} className={k.ruim ? 'ruim' : undefined}><b>{k.v}</b><small>{k.r}</small></div>)}</div>}
            {(b.barras ?? []).map((x) => (
              <div key={x.nome} className="dp-linha">
                <div className="dp-t"><span>{x.nome}{x.sub ? <small> · {x.sub}</small> : null}</span><b>{x.txt ?? numBR(x.n)}</b></div>
                <div className="dp-trilho"><i style={{ width: `${Math.max(1, (x.n / maior) * 100)}%` }} /></div>
              </div>
            ))}
          </div>
        )
      })}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte} · {quando}</span></p>
      {oficial(d.link) && <a className="dica" href={d.link} target="_blank" rel="noopener noreferrer">Ver no site oficial</a>}
      <Desatualizado d={d} />
    </section>
  )
}
