/*
 * Central, aba Metas: a primeira tela (dono 23/12, "meta primeiro" e "Central viva"). Cada linha é uma meta andando até o prazo:
 * o traço cheio é o que já passou, o pontilhado é a conta do ritmo de hoje, a bandeira é o prazo e o ponto é quando ela chega.
 * Entram os objetivos com projetos e as metas dos Dados públicos que ainda não têm gestão. Contas em src/lib/metaCentral.ts.
 */
import { useState } from 'react'
import { Icone } from '../icones'
import type { Objetivo } from '../lib/arvore'
import { diasSemNovidade } from '../lib/arvore'
import { DIA } from '../lib/gestao'
import { mudarMeta, type Plano } from '../lib/plano'
import { informarIndice, ligarIndice } from '../lib/dados'
import { serieDaMeta } from '../lib/indiceMeta'
import { LinhaDoIndice } from './IndiceDaMeta'
import { fraseDaMeta, mostrar, noMes, type LeituraMeta } from '../lib/metaCentral'
import { paraCampo } from '../lib/modelo'
import { ORG } from '../lib/firebase'
import { FolhaMeta } from './Metas'
import type { ExtrasPlano } from './Gestao'
import { Bandeira, JanelaCentral } from './CentralCaminho'
import { Paginas, PorCima } from './TelaFixa'
import './caminho.css'
import { Ajuda } from './Ajuda'

export type MetaNaTela = { o: Objetivo; m: LeituraMeta }
const ORDEM = { pes: 0, reg: 1, bom: 2 }
export const ordenarMetas = (l: MetaNaTela[]) => [...l].sort((a, b) => ORDEM[a.m.e] - ORDEM[b.m.e] || ((b.m.chega ?? 0) - b.m.prazo) - ((a.m.chega ?? 0) - a.m.prazo))

export function CentralMetas({ metas, soltos, abrir, nova, irSoltos }: { metas: MetaNaTela[]; /** projetos que ainda não ajudam nenhuma meta */ soltos: number; abrir: (id: string, em?: { x: number; y: number }) => void; /** só chefes e super secretaria (dono 27/12) */ nova?: () => void; irSoltos: () => void }) {
  const agora = Date.now(), l = ordenarMetas(metas)
  if (!l.length) return (
    <div className="gv-primeira">
      {nova ? <><b>Escreva aonde quer chegar.</b><p>Pode ser um número dos dados públicos, um número do aplicativo, uma obra ou qualquer coisa que você queira mudar. Depois vêm os projetos, quem cuida e as reuniões.</p>
      <button type="button" className="gs-prim" onClick={nova}>Criar a primeira meta <Ajuda chave="g4-primeira-meta" /></button></> : <><b>Ainda não há meta.</b><p>Quem cria meta são os chefes e a super secretaria.</p></>}
      {soltos > 0 && <button type="button" className="gs-link" onClick={irSoltos}>{soltos === 1 ? 'Um projeto ainda não tem meta' : `${soltos} projetos ainda não têm meta`} <Ajuda chave="g4-projetos-soltos" /></button>}
    </div>
  )
  // a régua é a mesma para todas: "hoje" fica sempre no mesmo lugar e a vista alcança o prazo mais longe
  const teto = agora + 3 * 365 * DIA, ini = Math.max(agora - 540 * DIA, Math.min(agora - 60 * DIA, ...l.map(({ m }) => m.desde)))
  const fim = Math.min(teto, Math.max(agora + 60 * DIA, ...l.map(({ m }) => Math.max(m.prazo, m.chega ?? 0))))
  const HOJE = 46, FIM = 86 // o que sobra à direita é do texto "5 meses depois"
  const pos = (t: number) => (t <= agora ? Math.max(0, ((t - ini) / (agora - ini)) * HOJE) : HOJE + (Math.min(1, (t - agora) / (fim - agora))) * (FIM - HOJE))
  const anos = [1, 2, 3].map((k) => new Date(new Date().getFullYear() + k, 0, 1).getTime()).filter((t) => t < fim - 20 * DIA && pos(t) > HOJE + 6)
  return (
    <div className="gv-metas">
      <Paginas niveis={2} nome="Páginas das metas"><div className="gv-linhas">
        {l.map(({ o, m }, k) => { const parado = o.ps.length ? Math.min(...o.ps.map((x) => diasSemNovidade(x, agora))) : 0, chega = m.chega ?? null, pc = chega == null ? null : pos(chega), pp = pos(m.prazo), ponta = Math.max(pc ?? 0, pp, HOJE); return (
          <button key={m.id} type="button" className={`gv-meta e-${m.e}${k === 0 && m.e === 'pes' ? ' pior' : ''}`} style={{ '--i': k } as React.CSSProperties} onClick={(e) => abrir(m.id, { x: e.clientX, y: e.clientY })}
            aria-label={`${m.titulo}. Hoje ${m.hoje}, ${m.alvo}. ${m.quando}. Entrar`}>
            <span className="gv-meta-t"><b>{m.titulo}</b><span><strong>{m.hoje}</strong><small>{m.alvo}</small></span></span>
            <span className="gv-trilho">
              <i className="gv-base" style={{ left: `${pos(m.desde)}%`, width: `${ponta - pos(m.desde)}%` }} />
              <i className="gv-fita" style={{ left: `${pos(m.desde)}%`, width: `${Math.max(1.5, HOJE - pos(m.desde))}%` }} />
              {pc != null && !m.alcancada && <s className="gv-pontos" style={{ left: `${HOJE}%`, width: `${Math.max(0, pc - HOJE)}%` }} />}
              {m.prazo > agora - 400 * DIA && <span className="gv-prazo" style={{ left: `${pp}%` }} title={`Prazo: ${noMes(m.prazo)}`}><Bandeira /></span>}
              {pc != null && <u className="gv-ponto" style={{ left: `${pc}%` }} />}
              <em style={{ left: `${ponta}%` }}>{m.quando}{parado > 20 && m.e !== 'bom' ? <small>parada há {parado} dias</small> : null}</em>
            </span>
          </button>) })}
      </div></Paginas>
      <div className="gv-tempo" aria-hidden="true"><span /><span className="gv-trilho"><b style={{ left: `${HOJE}%` }}>hoje</b>{anos.map((t) => <small key={t} style={{ left: `${pos(t)}%` }}>{noMes(t)}</small>)}</span></div>
      {soltos > 0 && <button type="button" className="gs-link gv-soltos" onClick={irSoltos}>{soltos === 1 ? 'Um projeto ainda não ajuda nenhuma meta' : `${soltos} projetos ainda não ajudam nenhuma meta`} <Ajuda chave="g4-projetos-soltos" /></button>}
    </div>
  )
}

/** Tocar no número grande: ver de onde ele vem, informar o valor novo (meta escrita à mão), mudar a meta ou o prazo. */
export function MudarMeta({ p, m, extras, pode, ir, fechar }: { p: Plano; m: LeituraMeta; extras: ExtrasPlano; pode: 'todas' | 'pasta' | null; ir: (h: string) => void; fechar: () => void }) {
  const real = !p.id.startsWith('_'), k = p.indicador ?? (p.meta?.de === 'publico' ? p.meta.k : undefined), n = extras.ind.find((x) => x.id === k), metas = extras.metas ?? {}
  const [novo, setNovo] = useState(''), [meta, setMeta] = useState(p.meta ? String(p.meta.meta).replace('.', ',') : ''), [dia, setDia] = useState(() => paraCampo(p.prazo).slice(0, 10))
  const [publica, setPublica] = useState(false), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('')
  const ler = (t: string) => { const v = Number(t.trim().replace(/\s|R\$|%/g, '').replace(/\./g, '').replace(',', '.')); return t.trim() && Number.isFinite(v) ? v : null }
  const editaPublica = n && (pode === 'todas' || (pode === 'pasta' && (!metas[n.id] || metas[n.id].org === ORG)))
  if (publica && n) return <PorCima><FolhaMeta ind={extras.ind} metas={metas} inicial={n.id} pasta={pode === 'pasta'} fechar={fechar} /></PorCima>
  const v = ler(novo), alvo = ler(meta), prazo = dia ? new Date(dia + 'T18:00:00').getTime() : 0, numerica = p.meta && p.meta.de !== 'obra'
  const gravar = async () => {
    setOcupado(true); setErro('')
    try {
      if (p.meta?.de === 'mao' && v != null) await informarIndice({ pid: p.id, v })
      const mud: Record<string, unknown> = {}
      if (prazo !== p.prazo && prazo > Date.now()) mud.prazo = prazo
      if (numerica && alvo != null && alvo !== p.meta!.meta) { const nova = { ...p.meta!, meta: alvo, sentido: alvo < p.meta!.base ? 'descer' as const : 'subir' as const }; mud['meta/meta'] = alvo; mud['meta/sentido'] = nova.sentido; if (p.objetivo === fraseDaMeta(p.meta!)) mud.objetivo = fraseDaMeta(nova) }
      if (Object.keys(mud).length) { await mudarMeta(p.id, mud); void ligarIndice({ pid: p.id }).catch(() => undefined) }
      fechar()
    } catch { setErro('Não deu para guardar agora. Tente de novo.'); setOcupado(false) }
  }
  const atual = p.meta?.de === 'publico' || p.meta?.de === 'app' ? [...extras.ind, ...(extras.doApp ?? [])].find((y) => y.id === p.meta!.k)?.atual : null
  return (
    <JanelaCentral titulo={m.titulo} fechar={fechar}>
      <p>{m.de === 'obra' || m.de === 'projetos' ? `O número é a média do que já foi feito nos projetos. Hoje: ${m.hoje}.` : <>Hoje: <b>{m.hoje}</b>, {m.alvo}. {m.de === 'mao' ? (p.meta?.quem ? `${p.meta.quem.nome} alimenta este número em cada etapa.` : p.programas ? 'Os responsáveis escolhem entre eles quem alimenta este número.' : 'Quem informa este número é você.') : `Vem de ${m.fonte} e se atualiza sozinho.`}</>} {m.pelo === 'projetos' ? 'A data de chegada é a conta do ritmo dos projetos.' : m.pelo === 'numero' ? 'A data de chegada é a conta do ritmo do próprio número.' : ''}</p>
      {p.meta?.de === 'mao' && <label className="nmt-c"><span>Quanto está hoje</span><input className="gs-campo" inputMode="decimal" value={novo} placeholder={mostrar(p.meta, p.meta.atual ?? p.meta.base)} onChange={(e) => setNovo(e.target.value)} /></label>}
      {numerica && <LinhaDoIndice s={serieDaMeta(p.meta!, atual)} />}
      {real && <div className="nmt-lado">{numerica && <label className="nmt-c"><span>Meta</span><input className="gs-campo" inputMode="decimal" value={meta} onChange={(e) => setMeta(e.target.value)} /></label>}<label className="nmt-c"><span>Prazo</span><input className="gs-campo" type="date" value={dia} onChange={(e) => setDia(e.target.value)} /></label></div>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="ca-acoes">{real && <button type="button" className="gs-prim" disabled={ocupado} aria-busy={ocupado} onClick={() => void gravar()}>Guardar</button>}{editaPublica && !p.meta && <button type="button" className={real ? 'gs-sec' : 'gs-prim'} onClick={() => setPublica(true)}><Icone n="lapis" t={16} />Mudar a meta</button>}{n && <button type="button" className="gs-link" onClick={() => ir('#dados/' + n.painel)}>Abrir o dado</button>}</div>
    </JanelaCentral>
  )
}
