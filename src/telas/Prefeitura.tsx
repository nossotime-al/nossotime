import { useEffect, useState } from 'react'
import { escutarItensDe, escutarSecretarias } from '../lib/dados'
import { INST, ORG } from '../lib/firebase'
import type { OrgaoNT } from '../lib/acesso'
import { fechado, nomeGoverno, numeros, quando, type Item } from '../lib/modelo'
import { Titulo } from '../ui'

/**
 * Modo Prefeitura · painel único (Modelo 2 Mosaico, escolhido pelo dono em 29/11).
 * Todas as secretarias numa tela. Verde = você é membro (vê e resolve). Vermelho = só vê.
 */
export function Prefeitura({ orgaos, trocar }: { orgaos: OrgaoNT[]; trocar: (o: OrgaoNT) => void }) {
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  const [dados, setDados] = useState<Record<string, Item[] | null>>({})
  const [aberta, setAberta] = useState('')
  const [itemVer, setItemVer] = useState('')
  useEffect(() => escutarSecretarias(setSecs), [])
  useEffect(() => {
    const fins = secs.map((s) => escutarItensDe(s.org, (l) => setDados((d) => ({ ...d, [s.org]: l }))))
    return () => fins.forEach((f) => f())
  }, [secs.map((s) => s.org).join()])
  const minha = (org: string) => orgaos.some((o) => o.inst === INST && o.org === org) || org === ORG
  return (
    <>
      <Titulo sobre="MODO PREFEITURA" titulo="Painel único das secretarias"><p className="dica">Verde: você vê e resolve. Vermelho: você só vê.</p></Titulo>
      {!secs.length && <p className="dica">Nenhuma secretaria cadastrada neste(a) {nomeGoverno().toLowerCase()} ainda (o cadastro é feito no Time ADM).</p>}
      <div className="mosaico">
        {secs.map((s) => {
          const l = dados[s.org]
          const n = l ? numeros(l) : null
          const verde = minha(s.org)
          return (
            <button key={s.org} className={'tile ' + (verde ? 'v' : 'x') + (aberta === s.org ? ' on' : '')}
              onClick={() => { if (verde && s.org !== ORG) { const o = orgaos.find((x) => x.inst === INST && x.org === s.org); if (o) trocar(o) } else setAberta(aberta === s.org ? '' : s.org) }}>
              <span className="nm">{s.nome}</span>
              <span><span className="n">{n ? n.andamento : '—'}</span><small>{n ? `abertos · ${n.urgentes} urgente${n.urgentes === 1 ? '' : 's'}` : l === null ? 'sem leitura liberada' : 'carregando…'}</small></span>
              <small>{verde ? '✓ você resolve' : '👁 só vê'}{n ? ` · ${n.pct}% no prazo` : ''}</small>
            </button>
          )
        })}
      </div>
      {aberta && (dados[aberta] ?? []).length > 0 && (
        <section className="bloco">
          <h2>{secs.find((s) => s.org === aberta)?.nome}: em aberto (só leitura)</h2>
          {(dados[aberta] ?? []).filter((i) => !fechado(i)).sort((a, b) => Number(b.nivel === 'urgente') - Number(a.nivel === 'urgente') || a.prazo - b.prazo).slice(0, 20).map((i) => (
            <button key={i.id} className="radar-linha clicavel" aria-expanded={itemVer === i.id} onClick={() => setItemVer(itemVer === i.id ? '' : i.id)}>
              <strong>{i.nivel === 'urgente' ? '🔴 ' : ''}{i.titulo}</strong><small>{i.criador_assinatura} · prazo {quando(i.prazo)}</small>
              {itemVer === i.id && <span className="radar-mais">{i.descricao || 'Sem descrição.'}<small>Com: {Object.values(i.participantes ?? {}).map((p) => p.nome).join(', ') || '—'}{typeof i.progresso === 'number' ? ` · ${i.progresso}% feito` : ''}</small></span>}
            </button>
          ))}
        </section>
      )}
    </>
  )
}
