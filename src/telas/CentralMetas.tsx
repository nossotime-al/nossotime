/*
 * Central, aba Metas (dono 23/12 18h19: "eu quero saber onde ficam as metas... acabei me perdendo"). Todas as metas da gestão num
 * lugar só, com o número de hoje, o caminho até a meta e o objetivo que ela ajuda. São as mesmas metas dos Dados públicos
 * (src/telas/Metas.tsx): a folha de pôr e mudar é a mesma. O "Mês a mês" dos projetos também mora aqui.
 */
import { useState } from 'react'
import { ref, update } from 'firebase/database'
import { Icone } from '../icones'
import { db, INST, ORG } from '../lib/firebase'
import type { Plano } from '../lib/plano'
import type { Objetivo } from '../lib/arvore'
import type { Estado } from '../lib/gestao'
import { contaMeta, FolhaMeta, fmt, fraseMeta, ORDEM, SIT, type Indicador, type Situacao } from './Metas'
import { Escolher, type ExtrasPlano } from './Gestao'
import { Barra, MesAMes } from './CentralArvore'
import { JanelaCentral } from './CentralCaminho'
import { Paginas, PorCima } from './TelaFixa'
import './caminho.css'

const EST: Record<Situacao, Estado> = { atras: 'pes', rumo: 'bom', ok: 'bom', sem: 'reg' }
type P = Plano & { indicador?: string }

export function CentralMetas({ arv, extras, pode, exemplo, ir, criando, setCriando, abrirObjetivo }: { arv: Objetivo[]; extras: ExtrasPlano; pode: 'todas' | 'pasta' | null; exemplo: boolean; ir: (h: string) => void; criando: boolean; setCriando: (v: boolean) => void; abrirObjetivo: (id: string) => void }) {
  const [mes, setMes] = useState(false)
  const [mudar, setMudar] = useState<string | null>(null)
  const [ligar, setLigar] = useState<Indicador | null>(null)
  const [aviso, setAviso] = useState('')
  const metas = extras.metas ?? {}
  const lista = extras.ind.filter((i) => metas[i.id]).map((i) => ({ i, m: metas[i.id], c: contaMeta(metas[i.id], i.atual, i.sentido) })).sort((a, b) => ORDEM[a.c.sit] - ORDEM[b.c.sit] || a.i.nome.localeCompare(b.i.nome, 'pt-BR'))
  const editaveis = pode === 'todas' ? extras.ind : pode === 'pasta' ? extras.ind.filter((i) => !metas[i.id] || metas[i.id].org === ORG) : []
  const reais = exemplo ? [] : arv.filter((o) => !o.p.id.startsWith('_'))
  const doObjetivo = (id: string) => reais.find((o) => (o.p as P).indicador === id)
  const ligarA = async (pid: string) => { if (!ligar) return; try { await update(ref(db, `instituicoes/${INST}/orgaos/${ORG}/planos/${pid}`), { indicador: ligar.id }); setAviso('Meta ligada ao objetivo. Ela aparece no fim do caminho dele.') } catch { setAviso('Não deu para ligar agora. Tente de novo.') } }
  return (
    <section className="gs-card cm-pag" aria-label="Metas da gestão">
      <div className="cm-cab">
        <div className="ca-vistas" role="tablist" aria-label="Metas ou mês a mês">
          <button type="button" role="tab" aria-selected={!mes} className={mes ? '' : 'on'} onClick={() => setMes(false)}>Metas {lista.length || ''}</button>
          <button type="button" role="tab" aria-selected={mes} className={mes ? 'on' : ''} onClick={() => setMes(true)}>Projetos mês a mês</button>
        </div>
        {aviso && <p className="ca-aviso" role="status">{aviso}</p>}
        {!mes && editaveis.some((i) => i.atual != null) && <button type="button" className="gs-prim" onClick={() => setCriando(true)}><Icone n="mais" t={16} />Nova meta</button>}
      </div>
      <Paginas key={String(mes)} niveis={2} nome="Páginas das metas">
        {mes ? <>{exemplo && <p className="gs-mut">Exemplo com dados fictícios. Some quando você criar o primeiro objetivo.</p>}<MesAMes arv={arv} escolherObj={abrirObjetivo} /></>
          : !lista.length ? <div className="gs-vazio-c"><Icone n="alvo" t={30} /><b>Nenhuma meta ainda</b><span className="gs-mut">{pode ? 'Escolha um número público e diga aonde quer chegar. Esta página mostra quanto falta e avisa quando o ritmo não dá.' : 'As metas aparecem aqui quando o Gabinete puser a primeira.'}</span></div>
          : <div className="cm-metas">{lista.map(({ i, m, c }) => { const o = doObjetivo(i.id), livre = editaveis.some((x) => x.id === i.id); return (
            <article key={i.id} className={'cm-meta e-' + EST[c.sit]}>
              <div><button type="button" className="cm-nome" onClick={() => ir('#dados/' + i.painel)} title="Abrir o dado"><b>{i.nome}</b></button>
                <small>{i.fonte}. {o ? <>Ajuda o objetivo <button type="button" className="gs-link" onClick={() => abrirObjetivo(o.p.id)}>{o.p.objetivo}</button></> : reais.length ? <button type="button" className="gs-link" onClick={() => setLigar(i)}>Ligar a um objetivo</button> : null}</small></div>
              <div className="cm-v"><b>{i.atual != null ? fmt(i, i.atual) : 'sem dado'}</b><small>meta {fmt(i, m.meta)} até {m.ate}</small></div>
              <Barra feito={Math.round(c.p * 100)} devia={Math.round(c.tempo * 100)} e={EST[c.sit]} />
              <em className={'e-' + EST[c.sit]} title={fraseMeta(i, m)}>{SIT[c.sit]}</em>
              {livre ? <button type="button" className="cm-lapis" aria-label={`Mudar a meta de ${i.curto}`} onClick={() => setMudar(i.id)}><Icone n="lapis" t={16} /></button> : <span />}
            </article>) })}
            <p className="ca-leg">Os números chegam sozinhos das fontes oficiais. O risco na barra é onde a meta devia estar hoje.</p></div>}
      </Paginas>
      {(criando || mudar) && (editaveis.some((i) => i.atual != null)
        ? <PorCima><FolhaMeta key={mudar ?? 'nova'} ind={editaveis} metas={metas} inicial={mudar ?? undefined} pasta={pode === 'pasta'} fechar={(a) => { setCriando(false); setMudar(null); if (a) setAviso(a) }} /></PorCima>
        : <JanelaCentral titulo="Nova meta" fechar={() => setCriando(false)}><p>{pode ? 'Os números ainda não chegaram da primeira coleta. Tente mais tarde.' : 'Quem põe as metas é o Gabinete.'}</p></JanelaCentral>)}
      {ligar && <Escolher titulo={`Que objetivo “${ligar.curto}” ajuda?`} vazio="Ainda não há objetivos valendo." opcoes={reais.map((o) => ({ id: o.p.id, t: o.p.objetivo, s: (o.p as P).indicador ? 'já tem um dado ligado, este entra no lugar' : 'ainda sem dado ligado' }))} escolher={(id) => void ligarA(id)} fechar={() => setLigar(null)} />}
    </section>
  )
}
