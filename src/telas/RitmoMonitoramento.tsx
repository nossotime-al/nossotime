import { Icone } from '../icones'
import { useOrbita } from './fone/Orbita'
/*
 * Dono 21/12 (item 9, peça do Monitoramento): todo monitoramento, dentro ou fora do Plano da gestão, mostra o feito
 * contra o previsto para hoje e avisa antes de atrasar (a mesma conta do Plano: src/lib/plano.ts, lerProjeto).
 * E o monitoramento solto pode entrar num objetivo do Plano sem perder o que já foi feito.
 */
import { useEffect, useState, type CSSProperties } from 'react'
import { destinosNoPlano, escutarPlanos, lerProjeto, ligarAoPlano, type Plano } from '../lib/plano'
import { contaEtapas } from '../lib/etapas'
import { fechado, type Item } from '../lib/modelo'
import './ritmo.css'
import { Ajuda } from './Ajuda'

const COR = { bom: 'var(--ok)', reg: 'var(--ouro)', pes: 'var(--alerta)' } as const
/** Dono 23/12: sem porcentagem. Mostra quantas etapas já foram feitas, quantas eram esperadas hoje e uma frase só. */
export function RitmoDoMonitoramento({ i }: { i: Item }) {
  const l = lerProjeto(i), c = contaEtapas(i.etapas), aberto = !fechado(i)
  if (!c.total) return null
  const esperadas = Math.min(c.total, Math.floor((l.previsto * c.total) / 100))
  const passou = aberto && i.prazo < Date.now()
  const aviso = !aberto ? '' : c.feitas === c.total ? 'Todas as etapas foram feitas. Já pode concluir.' : passou ? 'O prazo já passou.'
    : l.atraso ? `No ritmo de hoje, termina ${l.atraso} ${l.atraso === 1 ? 'dia' : 'dias'} depois do prazo.` : 'No ritmo para terminar no prazo.'
  return (
    <section className="it-ritmo" aria-label="Etapas feitas e previsto para hoje" style={{ '--c': COR[l.e], '--p': c.pct, '--h': aberto ? l.previsto : 100 } as CSSProperties}>
      <p className="it-ritmo-n"><b>{c.feitas}</b> de {c.total} {c.total === 1 ? 'etapa feita' : 'etapas feitas'}</p>
      <i className="it-ritmo-barra" aria-hidden="true" />
      {aviso && <p className="it-ritmo-t"><b>{aviso}</b>{aberto && c.feitas < c.total && !passou && <> O previsto para hoje {esperadas === 1 ? 'é 1 etapa' : `são ${esperadas} etapas`}.</>}</p>}
    </section>
  )
}

export function LigarAoPlano({ i }: { i: Item }) {
  const [aberto, setAberto] = useState(false)
  const [planos, setPlanos] = useState<Plano[]>([])
  const [esc, setEsc] = useState('')
  const [estado, setEstado] = useState<'' | 'gravando' | 'erro'>('')
  useEffect(() => (aberto ? escutarPlanos(setPlanos) : undefined), [aberto])
  const op = destinosNoPlano(planos), orbita = useOrbita()
  if (!aberto) return <button type="button" onClick={() => setAberto(true)}>{orbita && <Icone n="alvo" t={18} />}Ligar a uma meta<Ajuda chave="g1-ligar-meta" /></button>
  return (
    <span className="lp">
      <select aria-label="Meta e grupo" value={esc} onChange={(e) => setEsc(e.target.value)}>
        <option value="">{op.length ? 'Escolha a meta e o grupo' : 'Nenhuma meta valendo'}</option>
        {op.map((o) => <option key={o.pid + o.programa} value={o.pid + '|' + o.programa}>{o.rotulo}</option>)}
      </select>
      <button type="button" className="primario" disabled={!esc || estado === 'gravando'} onClick={() => {
        const [pid, pr] = esc.split('|'); setEstado('gravando')
        ligarAoPlano(i, pid, pr).then(() => setAberto(false), () => setEstado('erro'))
      }}>{estado === 'gravando' ? 'Ligando…' : 'Ligar'}<Ajuda chave="g1-ligar" /></button>
      <button type="button" className="quieto" onClick={() => setAberto(false)}>Cancelar</button>
      {estado === 'erro' && <small className="erro">Não deu para ligar agora.</small>}
    </span>
  )
}
