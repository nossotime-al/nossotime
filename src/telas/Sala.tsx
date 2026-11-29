import { useEffect, useMemo, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { escutarItensDe, escutarSecretarias } from '../lib/dados'
import { db, ORG } from '../lib/firebase'
import { atrasado, fechado, numeros, type Item, type Membro } from '../lib/modelo'
import logoEscuro from '../assets/nosso-time-escuro.svg'

/**
 * Sala de Comando · modo telão (Modelo A "Noite executiva", aprovado pelo dono em 29/11).
 * Tela cheia, letras grandes, 4 números vitais e os gargalos. Atualiza ao vivo. Esc ou o botão Sair fecham.
 */
export function Sala({ itens, membros, marca, nomeOrg, gabinete }: { itens: Item[]; membros: Membro[]; marca: string; nomeOrg: string; gabinete: boolean }) {
  const [agora, setAgora] = useState(Date.now())
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  const [outros, setOutros] = useState<Record<string, Item[]>>({})
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 30000); return () => clearInterval(t) }, [])
  useEffect(() => { if (gabinete) return escutarSecretarias(setSecs) }, [gabinete])
  // Time Operação: chamados das escolas (mesmo Firebase, só leitura)
  type Ch = { unidade_nome: string; prioridade: string; status: string; prazo: number; resolvido_em?: number }
  const [chs, setChs] = useState<Ch[] | null>(null)
  useEffect(() => onValue(ref(db, `orgaos/${ORG}/chamados`), (x) => setChs(Object.values((x.val() ?? {}) as Record<string, Ch>)), () => setChs(null)), [])
  useEffect(() => {
    const fins = secs.filter((s) => s.org !== ORG).map((s) => escutarItensDe(s.org, (l) => setOutros((d) => ({ ...d, [s.org]: l ?? [] }))))
    return () => fins.forEach((f) => f())
  }, [secs.map((s) => s.org).join()])
  useEffect(() => {
    document.documentElement.requestFullscreen?.().catch(() => undefined)
    return () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined) }
  }, [])

  // grupos: em Modo Prefeitura, cada secretaria; senão, cada setor desta secretaria
  const grupos = useMemo(() => {
    if (gabinete && secs.length > 1) return secs.map((s) => ({ nome: s.nome, itens: s.org === ORG ? itens : outros[s.org] ?? [] }))
    const m = new Map<string, Item[]>()
    for (const i of itens) for (const pid of Object.keys(i.participantes ?? {})) {
      const p = membros.find((x) => x.id === pid); const k = p ? (p.tipo === 'setor' ? p.setor_nome || 'Setor' : 'Núcleo') : '—'
      m.set(k, [...(m.get(k) ?? []), i])
    }
    return [...m].map(([nome, l]) => ({ nome, itens: l }))
  }, [gabinete, secs, outros, itens, membros])
  const todos = gabinete && secs.length > 1 ? grupos.flatMap((g) => g.itens) : itens
  const n = numeros(todos, agora)
  const porGrupo = grupos.map((g) => ({ nome: g.nome, ...numeros(g.itens, agora) })).filter((g) => g.andamento + g.concluidas > 0)
  const gargalos = [...porGrupo].sort((a, b) => b.urgentes + b.atrasados - (a.urgentes + a.atrasados)).filter((g) => g.urgentes + g.atrasados > 0).slice(0, 2)
  const melhor = [...porGrupo].sort((a, b) => b.pct - a.pct)[0]
  const hora = new Date(agora).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' ·')
  const urgentesAgora = todos.filter((i) => !fechado(i) && i.nivel === 'urgente' && atrasado(i, agora)).length
  return (
    <div className="sala">
      <div className="sala-hd">
        <img src={logoEscuro} alt="Nosso Time" />
        <span className="ao-vivo">● AO VIVO</span>
        <div className="r"><b>Nosso Time {marca}</b>{gabinete && secs.length > 1 ? 'Gabinete' : nomeOrg} · Sala de Comando · {hora}</div>
      </div>
      <div className="sala-big">
        <div><b>{n.andamento}</b><span>em andamento</span></div>
        <div><b className="verde">{n.concluidas.toLocaleString('pt-BR')}</b><span>entregas concluídas</span></div>
        <div><b className="vermelho">{n.urgentes}</b><span>urgentes agora{urgentesAgora ? ` · ${urgentesAgora} atrasados` : ''}</span></div>
        <div><b className="ouro">{n.pct}%</b><span>no prazo (ritmo)</span></div>
      </div>
      <div className="sala-gar">
        {gargalos.map((g, k) => <div key={g.nome}><p>GARGALO {k + 1}</p><h3>{g.nome} · {g.urgentes ? `${g.urgentes} urgente${g.urgentes > 1 ? 's' : ''}` : `${g.atrasados} atrasado${g.atrasados > 1 ? 's' : ''}`}</h3><div className="bar"><span style={{ width: g.pct + '%' }} /></div></div>)}
        {!gargalos.length && <div><p>GARGALOS</p><h3>Nenhum gargalo agora</h3><div className="bar"><span style={{ width: '100%' }} /></div></div>}
        {melhor && <div><p>MELHOR RITMO</p><h3>{melhor.nome} · {melhor.pct}%</h3><div className="bar"><span style={{ width: melhor.pct + '%' }} /></div></div>}
      </div>
      {chs && chs.length > 0 && (() => {
        const ab = chs.filter((c) => c.status === 'aberto' || c.status === 'andamento')
        const res = chs.filter((c) => c.status === 'resolvido')
        const atr = ab.filter((c) => c.prazo < agora).length
        const esc = new Map<string, number>()
        for (const c of ab) esc.set(c.unidade_nome, (esc.get(c.unidade_nome) ?? 0) + 1)
        const pior = [...esc].sort((a, b) => b[1] - a[1])[0]
        return (
          <div className="sala-op">
            <p>TIME OPERAÇÃO · CHAMADOS DAS UNIDADES</p>
            <div><b>{ab.length}</b><span>abertos</span></div>
            <div><b className="vermelho">{ab.filter((c) => c.prioridade === 'Urgente').length}</b><span>urgentes</span></div>
            <div><b className="verde">{res.length}</b><span>resolvidos</span></div>
            <div><b className="ouro">{atr}</b><span>atrasados</span></div>
            {pior && <div className="pior"><span>Mais pendências</span><b>{pior[0]} · {pior[1]}</b></div>}
          </div>
        )
      })()}
      <button className="sala-sair" onClick={() => history.back()}>Sair ✕</button>
    </div>
  )
}
