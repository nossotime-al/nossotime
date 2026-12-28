import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Como o governo está organizado em cada área (mapa da gestão, 20/12): IBGE MUNIC (Prefeitura) e ESTADIC (Governo)
 * (functions/munic-estrutura.js). Lê instituicoes_extensoes/{inst}/indicadores/munic_estrutura e mostra só os blocos
 * do assunto da página (Habitação na página de favelas, Transporte na de frota...). Cada bloco diz o ano da edição.
 */
type Item = { q: string; a: string }
type Bloco = { edicao: number; titulo: string; grupos?: { titulo: string; itens?: Item[] }[] }
export type EstruturaDados = {
  blocos?: Record<string, Bloco>; aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
export const NOME_BLOCO: Record<string, string> = {
  habitacao: 'Habitação', transporte: 'Transporte', riscos: 'Gestão de riscos e desastres', meio_ambiente: 'Meio ambiente',
  cultura: 'Cultura', esporte: 'Esporte', mulheres: 'Políticas para mulheres', direitos_humanos: 'Direitos humanos',
  primeira_infancia: 'Primeira infância', governanca: 'Governança e controle', planejamento: 'Planejamento urbano e leis', agropecuaria: 'Agropecuária',
}
const cor = (a: string) => (/^sim\b/i.test(a) ? 'dp-var bom' : /^(n[ãa]o|nenhum)/i.test(a) ? 'dp-var ruim' : undefined)

export function statusEstrutura(d: EstruturaDados | null | undefined, blocos: string[]) {
  if (d === undefined) return 'carregando'
  const tem = blocos.filter((b) => d?.blocos?.[b])
  if (!d || !tem.length) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return tem.map((b) => `${NOME_BLOCO[b] ?? b} (${d.blocos![b].edicao})`).join(' · ')
}

export function EstruturaMunic({ d, blocos, titulo }: { d: EstruturaDados | null | undefined; blocos: string[]; titulo?: string }) {
  if (d === undefined) return null
  const tem = blocos.filter((b) => d?.blocos?.[b])
  if (!d || !tem.length) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>{titulo ?? 'Como a área está organizada'}</b><small>IBGE, perfil dos municípios e dos estados</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'As respostas aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  return (
    <>
      {tem.map((k) => {
        const b = d.blocos![k]
        return (
          <section key={k} className="bloco dp-card dp-pagina">
            <div className="dp-tit"><b>{NOME_BLOCO[k] ?? b.titulo}: como está organizado ({b.edicao})</b><small>respostas que o próprio governo deu ao IBGE</small></div>
            {(b.grupos ?? []).map((g, i) => (
              <details key={i} className="dp-grupo" open={i < 2}>
                <summary className="dp-sec">{g.titulo.toUpperCase()}</summary>
                {(g.itens ?? []).map((it, j) => (
                  <div key={j} className="dp-t"><span>{it.q}</span><b className={cor(it.a)}>{it.a}</b></div>
                ))}
              </details>
            ))}
            {d.aviso && <p className="dica">{d.aviso}</p>}
            <Referente d={{ ...(d as unknown as Record<string, unknown>), periodo_rotulo: `${d.fonte?.includes('ESTADIC') ? 'ESTADIC' : 'MUNIC'} ${b.edicao}` }} />
            <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'IBGE'} · cada área é perguntada num ano diferente</span></p>
            <Desatualizado d={d} />
          </section>
        )
      })}
    </>
  )
}
