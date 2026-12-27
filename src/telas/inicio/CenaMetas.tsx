/*
 * A Central em cena (dono 24/12 0h30: "na central também ter essa opção do padrão e outras opções"). A régua de sempre
 * (CentralMetas) é o padrão oficial e não muda; aqui ficam só as opções. Mesmas metas, mesma ordem e mesma conta.
 */
import { useState, type ReactNode } from 'react'
import { Icone } from '../../icones'
import { porQue, situacaoProjeto } from '../../lib/arvore'
import type { ProjetoG } from '../../lib/gestao'
import { useDispositivo } from '../../lib/bloqueio'
import { escolherLayoutCentral, LAYOUTS_CENTRAL, useLayoutCentral, type LayoutCentral } from '../../lib/layoutInicio'
import { fraseChegada, type LeituraMeta } from '../../lib/metaCentral'
import { ordenarMetas, type MetaNaTela } from '../CentralMetas'
import { CenaDados, MINI, type ItemCena } from './CenaDados'
import { EscolherLayout } from './Inicio'
import { Ajuda } from '../Ajuda'

export type VistaCentral = Exclude<LayoutCentral, 'regua'>
const MINIS: Record<LayoutCentral, ReactNode> = {
  regua: <>{[14, 32, 50].map((y, i) => <g key={y}><rect x="8" y={y - 4} width="22" height="8" rx="3" className="tc" /><path d={`M36 ${y}H64`} className="z m" /><path d={`M64 ${y}H${84 + i * 5}`} className="l" /></g>)}<path d="M64 6V58" className="l" /></>,
  nascente: MINI.nascente, historia: MINI.historia, numeros: MINI.numeros, origem: MINI.origem, mural: MINI.mural, orbita: MINI.orbita, degraus: MINI.degraus, cidade: MINI.cidade, capa: MINI.capa,
}
export function BotaoLayoutCentral() {
  const l = useLayoutCentral()
  return useDispositivo() === 'celular' ? null : <span className="gv-layout"><EscolherLayout tela="central" atual={l} opcoes={LAYOUTS_CENTRAL} mini={MINIS} escolher={escolherLayoutCentral} /></span>
}
/** A opção escolhida; null = a régua de sempre (no celular, sempre ela). */
export function useVistaCentral(): VistaCentral | null {
  const l = useLayoutCentral(), cel = useDispositivo() === 'celular'
  return cel || l === 'regua' ? null : l
}

/*
 * As outras abas e o que abre dentro delas (dono 24/12 9h36: "quando você vai em gestão, não tem; acompanho, reunião, relatórios, não tem").
 * A cena mostra o principal; "Ver tudo" abre a tela inteira de sempre, com todas as funções, e volta para a cena.
 */
export function useCenaDaAba() {
  const vista = useVistaCentral(), [tudo, setTudo] = useState(false)
  return { vista, cena: vista && !tudo ? vista : null, verTudo: () => setTudo(true), volta: vista && tudo ? <button type="button" className="gs-sec gv-volta-cena" onClick={() => setTudo(false)}><Icone n="voltar" t={16} />Voltar ao resumo</button> : null }
}
export function CenaDaCentral({ vista, itens, chave, agir, extra, focarEm, vazio, children }: { vista: VistaCentral; itens: ItemCena[]; chave: string; agir: (i: ItemCena) => void; extra?: (i: ItemCena) => ReactNode; focarEm?: string; /** o que dizer quando não há nada */ vazio?: ReactNode; /** filtros e o caminho para a tela inteira */ children?: ReactNode }) {
  return <div className="gv-cena">{!itens.length && <div className="gv-cena-vazia">{vazio}</div>}<CenaDados vista={vista} itens={itens} chave={chave} agir={agir} extra={extra} focarEm={focarEm} pe={<nav className="cd-assuntos" aria-label="Mais opções">{children}</nav>} /></div>
}
/** Um projeto na cena: o que foi feito, com a cor da situação. */
export function itemDoProjeto(x: ProjetoG, comMeta = true): ItemCena {
  const s = situacaoProjeto(x), p = porQue(x)
  return { k: x.i.id, nome: x.i.titulo, valor: `${x.l.feito}%`, detalhe: `${s.t}. ${x.i.responsavel_nome ? `${x.i.responsavel_nome} cuida` : 'Sem responsável'}`, tom: tomDoEstado(s.e), seta: '', acao: 'Abrir o projeto',
    lido: { u: '%', casas: 0, prev: {}, frase: `${s.t}. Era para estar em ${x.l.previsto}%. ${p.causa}${comMeta && x.plano.objetivo ? ` Meta: ${x.plano.objetivo.replace(/\.$/, '')}.` : ''}` } }
}
export const piorPrimeiro = (a: ItemCena, b: ItemCena) => PESO_TOM[a.tom] - PESO_TOM[b.tom]
const PESO_TOM: Record<ItemCena['tom'], number> = { ruim: 0, atencao: 1, '': 2, bom: 3 }

export const tomDoEstado = (e: LeituraMeta['e']): ItemCena['tom'] => (e === 'pes' ? 'ruim' : e === 'reg' ? 'atencao' : 'bom')
const mes = (t: number) => new Date(t).toISOString().slice(0, 7)
/** O caminho do número escrito à mão: de onde partiu, cada valor informado e a meta. Os outros números não guardam o caminho aqui. */
export function caminho({ o, m }: MetaNaTela): ItemCena['lido'] {
  const p = o.p.meta, frase = `${m.alvo.charAt(0).toUpperCase()}${m.alvo.slice(1)}, ${m.quando}. ${fraseChegada(m).replace(/\.$/, '')}.`
  if (!p || p.de !== 'mao') return { u: 'n', prev: {}, frase }
  const l = Object.values(p.leituras ?? {}).sort((a, b) => a.em - b.em).map((x) => ({ t: mes(x.em), v: x.v })), fim = p.atual ?? p.base
  const serie = [{ t: mes(p.desde), v: p.base }, ...l, ...(l.at(-1)?.v !== fim ? [{ t: mes(Date.now()), v: fim }] : [])]
  return { u: p.u, casas: p.casas, prev: {}, frase, ...(serie.length > 1 ? { serie, meta: p.meta, meta_mostra: m.alvo.replace(/^meta /, '') } : {}) }
}

export function CenaMetas({ vista, metas, soltos, abrir, irSoltos }: { vista: VistaCentral; metas: MetaNaTela[]; soltos: number; abrir: (id: string) => void; irSoltos: () => void }) {
  const itens = ordenarMetas(metas).map((x): ItemCena => ({ k: x.m.id, nome: x.m.titulo, valor: x.m.hoje, detalhe: `${x.m.alvo}, ${x.m.quando}`, tom: tomDoEstado(x.m.e), seta: '', acao: x.m.de === 'obra' ? 'Entrar na obra' : 'Entrar na meta', lido: caminho(x) }))
  return <div className="gv-cena"><CenaDados vista={vista} itens={itens} chave="metas" agir={(i) => abrir(i.k)}
    pe={soltos > 0 && <button type="button" className="gs-link" onClick={irSoltos}>{soltos === 1 ? 'Um projeto ainda não ajuda nenhuma meta' : `${soltos} projetos ainda não ajudam nenhuma meta`} <Ajuda chave="g4-projetos-soltos" /></button>} /></div>
}
