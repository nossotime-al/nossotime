import { useEffect, useMemo, useState } from 'react'
import { SeloCobrado } from './SeloCobrado'
import { escutarComandosFora, escutarSecretarias } from '../lib/dados'
import { atrasado, fechado, type Item, type Membro } from '../lib/modelo'
import { cienciaDoItem, CIENCIA_DESDE } from '../lib/ciencia'
import { paraQuem, situacao } from './ChefeMandou'
import './gabinete.css'
import './antessala.css'
import { BotaoRelatorio, relatorioItens } from './Relatorio'
import { Icone } from '../icones'
import { FotoOu } from '../lib/fotoPerfil'

/*
 * B2-17 · Modelo C (dono, 06/12): "Meu gabinete" no painel do chefe. Prefeito/Governador e Vice veem o Gabinete
 * deles (perfil gabinete_prefeito); o Secretário vê o Gabinete do Secretário (perfil gabinete). Rostos com online e
 * atrasos; tocar abre Conversar, Mandar comando e Ver comandos. Embaixo, o que o gabinete mandou em nome do chefe.
 */
type ItemO = Item & { org?: string; org_nome?: string }
const CL: Record<string, string> = { urgente: 'urg', media: 'med', normal: 'nor' }
const dia = (n: number) => new Date(n).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit' })
const hora = (n: number) => {
  const d = new Date(n), hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })
  const h = d.toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' }).replace(':', 'h')
  return d.toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) === hoje ? h : `${dia(n)} ${h}`
}
const iniciais = (n?: string) => (n ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()
const primeiro = (n: string) => (n || '').trim().split(/\s+/)[0]
const VERBO: Record<string, string> = { comentario: 'comentou em', progresso: 'informou avanço em', fechamento: 'concluiu', cobranca: 'cobrou', entrega: 'registrou entrega em', parte: 'concluiu a parte em', repasse: 'repassou', apoio: 'pediu apoio em' }

export const tipoGabineteDe = (eu: Membro) => (eu.tipo === 'prefeito' || eu.tipo === 'vice_prefeito' ? 'gabinete_prefeito' : eu.tipo === 'secretario' ? 'gabinete' : '')

export function MeuGabinete({ eu, itens, membros, online, ir }: { eu: Membro; itens: Item[]; membros: Membro[]; online: Set<string>; ir: (h: string) => void }) {
  const tipoGab = tipoGabineteDe(eu)
  const equipe = membros.filter((m) => m.ativo && m.tipo === tipoGab && m.id !== eu.id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const ids = equipe.map((m) => m.id).join()
  // comandos que o Gabinete do Prefeito mandou direto para as secretarias (B2-13)
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  useEffect(() => (tipoGab === 'gabinete_prefeito' ? escutarSecretarias(setSecs) : undefined), [tipoGab])
  const [fora, setFora] = useState<Record<string, ItemO[]>>({})
  useEffect(() => {
    if (!secs.length || !ids) return
    const fins = ids.split(',').map((uid) => escutarComandosFora(uid, secs, (l) => setFora((f) => ({ ...f, [uid]: l }))))
    return () => fins.forEach((x) => x())
  }, [ids, secs.map((s) => s.org).join()])
  const [aberto, setAberto] = useState('')
  const [verDe, setVerDe] = useState('')
  const todosItens: ItemO[] = useMemo(() => [...itens, ...Object.values(fora).flat()], [itens, fora])
  if (!tipoGab) return null
  const agora = Date.now()
  const doGab = new Set(equipe.map((m) => m.id))
  const abertos = todosItens.filter((i) => !fechado(i))
  const daPessoa = (uid: string) => abertos.filter((i) => i.criador === uid || i.participantes?.[uid])
  const mandados = abertos.filter((i) => doGab.has(i.criador)).sort((a, b) => Number(atrasado(b, agora)) - Number(atrasado(a, agora)) || a.prazo - b.prazo)
  const doGabTudo = abertos.filter((i) => doGab.has(i.criador) || equipe.some((m) => i.participantes?.[m.id]))
  const n = { abertos: doGabTudo.length, atr: doGabTudo.filter((i) => atrasado(i, agora)).length, ciencia: mandados.filter((i) => i.criado_em >= CIENCIA_DESDE && cienciaDoItem(i).faltam.length > 0).length }
  const ultima = (uid: string) => {
    let r: { em: number; t: string } | null = null
    for (const i of todosItens) for (const x of Object.values(i.registros ?? {})) if (x.uid === uid && (!r || x.em > r.em)) r = { em: x.em, t: `${VERBO[x.tipo] ?? 'mexeu em'} ${i.titulo}` }
    return r ? `${r.t} · ${hora(r.em)}` : 'sem ação registrada'
  }
  const sel = equipe.find((m) => m.id === aberto)
  const lista = verDe ? daPessoa(verDe) : mandados
  return (
    <section className="bloco mg">
      <h2 className="cm-cab">Meu gabinete <b className="mg-cont">{equipe.length}</b><BotaoRelatorio classe="cm-rel" rotulo={<><Icone n="documento" t={15} /> Relatório</>} gerar={(d) => {
        const r = relatorioItens(doGabTudo, d, 'Meu gabinete', eu.nome)
        return { ...r, secoes: [{ titulo: 'Pessoas do gabinete', colunas: ['Pessoa', 'Setor', 'Em aberto', 'Atrasados', 'Última ação'], linhas: equipe.map((m) => [m.nome + (m.antessala ? ' (antessala)' : ''), m.setor_nome || 'Gabinete', daPessoa(m.id).length, daPessoa(m.id).filter((i) => atrasado(i, agora)).length, ultima(m.id)]) }, ...r.secoes] }
      }} /></h2>
      {!equipe.length ? <p className="dica">Ninguém no seu gabinete ainda. O Time ADM cadastra a equipe do gabinete.</p> : <>
        <div className="mg-caixa">
          <div className="mg-nums">
            <span><b>{n.abertos}</b><small>em aberto</small></span>
            <span className={n.atr ? 'verm' : ''}><b>{n.atr}</b><small>atrasados</small></span>
            <span className={n.ciencia ? 'ouro' : ''}><b>{n.ciencia}</b><small>sem ciência</small></span>
          </div>
          <div className="mg-rostos">
            {equipe.map((m) => {
              const atr = daPessoa(m.id).filter((i) => atrasado(i, agora)).length
              return (
                <button key={m.id} className={'mg-rosto' + (aberto === m.id ? ' on' : '')} onClick={() => setAberto(aberto === m.id ? '' : m.id)} aria-label={m.nome}>
                  <span className="mg-av"><FotoOu uid={m.id}>{iniciais(m.nome)}</FotoOu><i className={online.has(m.id) ? 'on' : ''} />{atr > 0 && <em>{atr}</em>}</span>
                  <small>{primeiro(m.nome)}</small>
                </button>
              )
            })}
          </div>
          {sel && (
            <div className="mg-pessoa">
              <b>{sel.nome}{sel.antessala && <span className="etq-antessala">Antessala</span>}</b>
              <small>{sel.setor_nome || 'Gabinete'}{online.has(sel.id) ? ' · online agora' : ''} · {daPessoa(sel.id).length} em aberto</small>
              <small>Última ação: {ultima(sel.id)}</small>
              <div className="mg-acoes">
                <button onClick={() => ir('#chat/' + sel.id)}>Conversar</button>
                <button onClick={() => { try { sessionStorage.setItem('pre_item', JSON.stringify({ destino: sel.id })) } catch { /* */ } ir('#novo') }}>Mandar comando</button>
                <button className={verDe === sel.id ? 'on' : ''} onClick={() => setVerDe(verDe === sel.id ? '' : sel.id)}>Ver comandos</button>
              </div>
            </div>
          )}
        </div>
        <h3 className="mg-sub">{verDe ? `Comandos com ${primeiro(equipe.find((m) => m.id === verDe)?.nome ?? '')}` : 'O gabinete mandou em seu nome'}{verDe && <button className="quieto" onClick={() => setVerDe('')}>voltar</button>}</h3>
        {!lista.length ? <p className="dica">{verDe ? 'Nada em aberto com essa pessoa.' : 'O gabinete não mandou comandos em aberto.'}</p> : (
          <div className="mg-lista">
            {lista.slice(0, 6).map((i) => {
              const c = cienciaDoItem(i)
              return (
                <button key={(i.org ?? '') + i.id} className={'mg-cm ' + (atrasado(i, agora) ? 'urg' : CL[i.nivel] ?? 'nor')} onClick={() => ir(i.org ? `#fora/${i.org}/${i.id}` : '#item/' + i.id)}>
                  <b>{i.titulo}</b>
                  <small>{primeiro(i.criador_nome)} → {i.org_nome ?? paraQuem(i)} · {atrasado(i, agora) ? 'atrasado' : `prazo ${dia(i.prazo)} · ${situacao(i)}`}{c.total > 0 && i.criado_em >= CIENCIA_DESDE ? ` · ciência ${c.deram.length} de ${c.total}` : ''}</small>
                  <SeloCobrado i={i} />
                </button>
              )
            })}
            {lista.length > 6 && <small className="mg-mais">e mais {lista.length - 6}</small>}
          </div>
        )}
      </>}
    </section>
  )
}
