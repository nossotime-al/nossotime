/*
 * Dono 27/12: "dizer para onde vai aquela informação". O dado que outro sistema manda (Time ADM > Conexões) aparece na página do
 * painel escolhida lá, num quadro próprio com o nome do órgão e a data, ou numa página só dele. Os números que a página já tinha
 * não mudam. Quem grava é o servidor (functions/conexoes.js), já sem dado pessoal; aqui só lê.
 * A secretaria lê o que foi marcado para ela; Prefeito, Governador, gabinetes e supersecretaria (topo) leem o de todas.
 */
import { useEffect, useMemo, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, INST, ORG } from '../lib/firebase'
import { numBR } from '../lib/numero'
import { Icone } from '../icones'
import './dados-recebidos.css'

type Celula = string | number
/** Linha com buraco volta do banco como objeto ({0: 'x', 2: 'y'}): os dois jeitos são lidos pela posição. */
type Linha = Record<number, Celula | undefined>
export type Recebido = { id: string; orgao: string; traz: string; em: number; a_cada_h?: number; pagina: string; titulo?: string; cliente_nome?: string; total: number; colunas?: string[]; linhas?: Linha[]; tirou?: number }

/** Junta o que veio de cada secretaria: o mesmo dado na mesma página aparece uma vez só. */
export function juntarRecebidos(v: unknown, topo: boolean): Recebido[] {
  const porOrg = (topo ? Object.values((v ?? {}) as object) : [v]) as (Record<string, Omit<Recebido, 'id'>> | null)[]
  const l = new Map<string, Recebido>()
  for (const o of porOrg) for (const [id, r] of Object.entries(o ?? {})) {
    if (!r?.pagina || !r.em) continue
    const k = `${id}|${r.pagina}`, ja = l.get(k)
    if (!ja || ja.em < r.em) l.set(k, { ...r, id })
  }
  return [...l.values()].sort((a, b) => a.traz.localeCompare(b.traz, 'pt-BR'))
}
export function useRecebidos(ver: boolean, topo: boolean): Recebido[] {
  const [v, setV] = useState<unknown>(null)
  useEffect(() => {
    setV(null)
    return ver ? onValue(ref(db, `instituicoes_extensoes/${INST}/dados_recebidos${topo ? '' : '/' + ORG}`), (s) => setV(s.val()), () => setV(null)) : undefined
  }, [ver, topo])
  return useMemo(() => juntarRecebidos(v, topo), [v, topo])
}

/** Página só do dado recebido ("Página nova" no Time ADM). */
const paginaNova = (r: Recebido) => `recebido_${r.id}`
/** As páginas novas entram depois das outras, num assunto só delas. */
export const paginasRecebidas = (l: Recebido[]) => l.filter((r) => r.pagina === 'nova').map((r) => ({ id: paginaNova(r), nome: r.titulo || r.traz, icone: 'grafico', assunto: 'Dados recebidos' }))
export const naPagina = (l: Recebido[], pagina: string) => l.filter((r) => (r.pagina === 'nova' ? paginaNova(r) : r.pagina) === pagina)
export const statusRecebido = (r?: Recebido) => (r ? `${numBR(r.total)} ${r.total === 1 ? 'registro' : 'registros'}` : '')

const quando = (t: number) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const deQuanto = (h: number) => (h === 24 ? 'uma vez por dia' : h === 1 ? 'de hora em hora' : `a cada ${h} horas`)
const POR_VEZ = 20

export function QuadroRecebido({ r }: { r: Recebido }) {
  const [ver, setVer] = useState(POR_VEZ)
  const linhas = r.linhas ?? [], colunas = r.colunas ?? []
  // coluna de número alinha à direita, no formato do Brasil; ano e código ficam como vieram
  const numero = colunas.map((c, i) => linhas.some((l) => typeof l[i] === 'number') && !/(^|\s)(ano|c[oó]d(igo)?|id|ibge|cnes|inep|m[eê]s)(\s|$)/i.test(c))
  const mostra = (x: Celula | undefined, i: number) => (typeof x === 'number' && numero[i] ? numBR(x, { maximumFractionDigits: 2 }) : String(x ?? ''))
  return (
    <section className="bloco dp-card dp-pagina rcb" aria-label={`${r.traz}, de ${r.orgao}`}>
      <div className="dp-tit"><b>{r.traz}</b><small>enviado por {r.orgao}</small></div>
      <p className="rcb-total"><b>{numBR(r.total)}</b> {r.total === 1 ? 'registro' : 'registros'}</p>
      {linhas.length > 0 && colunas.length > 0 ? (
        <div className="rcb-rola" tabIndex={0} role="region" aria-label={`Tabela: ${r.traz}`}>
          <table>
            <thead><tr>{colunas.map((c, i) => <th key={i} scope="col" className={numero[i] ? 'n' : undefined}>{c}</th>)}</tr></thead>
            <tbody>{linhas.slice(0, ver).map((l, k) => <tr key={k}>{colunas.map((_, i) => <td key={i} className={numero[i] ? 'n' : undefined}>{mostra(l[i], i)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : <p className="dica">{r.total ? 'O órgão mandou o dado, mas sem nada que possa aparecer aqui.' : 'O órgão ainda não mandou nenhum registro.'}</p>}
      {linhas.length > ver && <button type="button" className="btn quieto rcb-mais" onClick={() => setVer(ver + 60)}>Mostrar mais</button>}
      {r.total > linhas.length && linhas.length > 0 && ver >= linhas.length && <p className="dica">Aqui aparecem os primeiros {numBR(linhas.length)} de {numBR(r.total)}.</p>}
      {Boolean(r.tirou) && linhas.length > 0 && <p className="dica">Dados que identificam pessoas não aparecem aqui.</p>}
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Recebido em {quando(r.em)} · {r.orgao}{r.a_cada_h ? ` · atualiza ${deQuanto(r.a_cada_h)}` : ''}</span></p>
    </section>
  )
}
