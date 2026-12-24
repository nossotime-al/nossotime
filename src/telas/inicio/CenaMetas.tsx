/*
 * As metas da Central em cena (dono 24/12 0h30: "na central também ter essa opção do padrão e outras opções"). A régua de sempre
 * (CentralMetas) é o padrão oficial e não muda; aqui ficam só as opções. Mesmas metas, mesma ordem e mesma conta.
 */
import type { ReactNode } from 'react'
import { useDispositivo } from '../../lib/bloqueio'
import { escolherLayoutCentral, LAYOUT_CENTRAL_PADRAO, LAYOUTS_CENTRAL, useLayoutCentral, type LayoutCentral } from '../../lib/layoutInicio'
import { fraseChegada, type LeituraMeta } from '../../lib/metaCentral'
import { ordenarMetas, type MetaNaTela } from '../CentralMetas'
import { CenaDados, MINI, type ItemCena } from './CenaDados'
import { EscolherLayout } from './Inicio'

export type VistaCentral = Exclude<LayoutCentral, 'regua'>
const MINIS: Record<LayoutCentral, ReactNode> = {
  regua: <>{[14, 32, 50].map((y, i) => <g key={y}><rect x="8" y={y - 4} width="22" height="8" rx="3" className="tc" /><path d={`M36 ${y}H64`} className="z m" /><path d={`M64 ${y}H${84 + i * 5}`} className="l" /></g>)}<path d="M64 6V58" className="l" /></>,
  nascente: MINI.nascente, historia: MINI.historia, numeros: MINI.numeros,
}
export function BotaoLayoutCentral() {
  const l = useLayoutCentral()
  return useDispositivo() === 'celular' ? null : <span className="gv-layout"><EscolherLayout atual={l} padrao={LAYOUT_CENTRAL_PADRAO} opcoes={LAYOUTS_CENTRAL} mini={MINIS} escolher={escolherLayoutCentral} /></span>
}
/** A opção escolhida; null = a régua de sempre (no celular, sempre ela). */
export function useVistaCentral(): VistaCentral | null {
  const l = useLayoutCentral(), cel = useDispositivo() === 'celular'
  return cel || l === 'regua' ? null : l
}

const tomDe = (e: LeituraMeta['e']): ItemCena['tom'] => (e === 'pes' ? 'ruim' : e === 'reg' ? 'atencao' : 'bom')
const mes = (t: number) => new Date(t).toISOString().slice(0, 7)
/** O caminho do número escrito à mão: de onde partiu, cada valor informado e a meta. Os outros números não guardam o caminho aqui. */
function caminho({ o, m }: MetaNaTela): ItemCena['lido'] {
  const p = o.p.meta, frase = `${m.alvo.charAt(0).toUpperCase()}${m.alvo.slice(1)}, ${m.quando}. ${fraseChegada(m).replace(/\.$/, '')}.`
  if (!p || p.de !== 'mao') return { u: 'n', prev: {}, frase }
  const l = Object.values(p.leituras ?? {}).sort((a, b) => a.em - b.em).map((x) => ({ t: mes(x.em), v: x.v })), fim = p.atual ?? p.base
  const serie = [{ t: mes(p.desde), v: p.base }, ...l, ...(l.at(-1)?.v !== fim ? [{ t: mes(Date.now()), v: fim }] : [])]
  return { u: p.u, casas: p.casas, prev: {}, frase, ...(serie.length > 1 ? { serie, meta: p.meta, meta_mostra: m.alvo.replace(/^meta /, '') } : {}) }
}

export function CenaMetas({ vista, metas, soltos, abrir, irSoltos }: { vista: VistaCentral; metas: MetaNaTela[]; soltos: number; abrir: (id: string) => void; irSoltos: () => void }) {
  const itens = ordenarMetas(metas).map((x): ItemCena => ({ k: x.m.id, nome: x.m.titulo, valor: x.m.hoje, detalhe: `${x.m.alvo}, ${x.m.quando}`, tom: tomDe(x.m.e), seta: '', acao: 'Entrar na meta', lido: caminho(x) }))
  return <div className="gv-cena"><CenaDados vista={vista} itens={itens} chave="metas" agir={(i) => abrir(i.k)}
    pe={soltos > 0 && <button type="button" className="gs-link" onClick={irSoltos}>{soltos === 1 ? 'Um projeto ainda não ajuda nenhuma meta' : `${soltos} projetos ainda não ajudam nenhuma meta`}</button>} /></div>
}
