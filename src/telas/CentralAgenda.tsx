/*
 * Central, aba Reuniões, parte "Agenda" (dono 23/12 19h12: "elas vão ser agendadas na central"). Junta o que estava na página
 * Reuniões e nos cartões das páginas iniciais: marcar, convidar, responder, ver a pauta, fazer a ata e os compromissos da agenda
 * oficial. O formulário e a tela da reunião são os mesmos de src/telas/Reunioes.tsx, abertos em janela, sem sair da Central.
 * No celular a Central não abre: lá continua a página Reuniões.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { onValue, ref } from 'firebase/database'
import { Icone } from '../icones'
import { db, INST, ORG } from '../lib/firebase'
import type { Membro, Reuniao } from '../lib/modelo'
import { AgendaOficial } from './AgendaOficial'
import { JanelaCentral } from './CentralCaminho'
import type { PreReuniao } from './ComandoVoz'
import { BotaoRelatorio, relatorioReunioes } from './Relatorio'
import { lerPreReuniao, NovaReuniao, ReuniaoTela } from './Reunioes'
import { Paginas } from './TelaFixa'

// sempre no horário de Maceió, como o formulário e os avisos
const DIA = 864e5, FUSO = 3 * 36e5, TZ = { timeZone: 'America/Maceio' } as const
const hora = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { ...TZ, hour: '2-digit', minute: '2-digit' })
const meiaNoite = (t: number) => Math.floor((t - FUSO) / DIA) * DIA + FUSO
export const nomeDoDia = (t: number, agora = Date.now()) => {
  const n = Math.round((meiaNoite(t) - meiaNoite(agora)) / DIA), d = new Date(t).toLocaleDateString('pt-BR', { ...TZ, weekday: 'long', day: 'numeric', month: 'long' })
  return n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : n === -1 ? 'Ontem' : d.charAt(0).toUpperCase() + d.slice(1)
}
/** O que vem, o que passou sem ata e o que já foi encerrado. A reunião de hoje conta como próxima até o fim do dia. */
export function separarAgenda(rs: Reuniao[], agora = Date.now()) {
  const hoje = meiaNoite(agora), abertas = rs.filter((r) => r.status !== 'encerrada')
  return {
    proximas: abertas.filter((r) => r.quando >= hoje).sort((a, b) => a.quando - b.quando),
    semAta: abertas.filter((r) => r.quando < hoje).sort((a, b) => b.quando - a.quando),
    encerradas: rs.filter((r) => r.status === 'encerrada').sort((a, b) => b.quando - a.quando),
  }
}
export function fraseAgenda(rs: Reuniao[], agora = Date.now()): string {
  const { proximas } = separarAgenda(rs, agora), viva = proximas.filter((r) => r.status === 'ativa').length, hoje = proximas.filter((r) => meiaNoite(r.quando) === meiaNoite(agora)).length
  return viva ? (viva === 1 ? 'Uma reunião está acontecendo agora.' : `${viva} reuniões estão acontecendo agora.`) : hoje ? (hoje === 1 ? 'Uma reunião hoje.' : `${hoje} reuniões hoje.`) : proximas.length ? 'Nenhuma reunião hoje.' : 'Nenhuma reunião marcada.'
}

/** Marcar uma reunião sem sair da Central (também com a pauta dos projetos já escrita). */
export function MarcarReuniao({ eu, membros, fechar, pre, dica }: { eu: Membro; membros: Membro[]; fechar: () => void; pre?: PreReuniao; dica?: string }) {
  return <JanelaCentral titulo="Marcar reunião" fechar={fechar}><div className="cg-form"><NovaReuniao eu={eu} membros={membros} fim={fechar} pre={pre} dica={dica} embutida /></div></JanelaCentral>
}
export function JanelaReuniao({ r, eu, membros, ir, fechar }: { r: Reuniao; eu: Membro; membros: Membro[]; ir: (h: string) => void; fechar: () => void }) {
  return <JanelaCentral titulo={r.assunto} larga fechar={fechar}><div className="cg-form"><ReuniaoTela r={r} eu={eu} membros={membros} adm={Boolean(eu.adm || eu.dono)} ir={ir} fechar={fechar} /></div></JanelaCentral>
}

type Oficial = { id: string; titulo: string; quando: number; local?: string; tipo: string }
export function CentralAgenda({ eu, reunioes, membros, ir, marcando, setMarcando, partes }: { eu: Membro; reunioes: Reuniao[]; membros: Membro[]; ir: (h: string) => void; marcando: boolean; setMarcando: (v: boolean) => void; partes: ReactNode }) {
  const agora = Date.now()
  const [oficiais, setOficiais] = useState<Oficial[]>([])
  useEffect(() => onValue(ref(db, `instituicoes/${INST}/orgaos/${ORG}/agenda`), (s) => setOficiais(Object.entries((s.val() ?? {}) as Record<string, Omit<Oficial, 'id'>>).map(([id, x]) => ({ ...x, id }))), () => setOficiais([])), [])
  // reunião falada no "Por voz" do Criar: chega pronta e abre o formulário preenchido
  const [pre, setPre] = useState<PreReuniao | undefined>()
  useEffect(() => { const p = lerPreReuniao(); if (p) { setPre(p); setMarcando(true) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [aberta, setAberta] = useState<string | null>(null)
  const [oficial, setOficial] = useState(false)
  const { proximas, semAta, encerradas } = useMemo(() => separarAgenda(reunioes, agora), [reunioes]) // eslint-disable-line react-hooks/exhaustive-deps
  const linhas = [...proximas.map((r) => ({ k: r.id, em: r.quando, no: <Linha key={r.id} r={r} eu={eu} abrir={() => setAberta(r.id)} /> })),
    ...oficiais.filter((c) => c.quando >= meiaNoite(agora)).map((c) => ({ k: 'o' + c.id, em: c.quando, no: <button key={'o' + c.id} type="button" className="ca-linha cg-l" onClick={() => setOficial(true)}><time>{hora(c.quando)}</time><span><b>{c.titulo}</b><small>{['Agenda oficial', c.tipo, c.local].filter(Boolean).join(' · ')}</small></span></button> }))].sort((a, b) => a.em - b.em)
  const dias = [...new Set(linhas.map((l) => meiaNoite(l.em)))]
  const r = aberta ? reunioes.find((x) => x.id === aberta) : undefined
  return (
    <div className="cg">
      <div className="cg-cab">{partes}
        <div className="cg-acoes"><BotaoRelatorio classe="gs-sec" rotulo={<><Icone n="documento" t={16} />Relatório</>} gerar={(d) => relatorioReunioes(reunioes, d)} />
          <button type="button" className="gs-sec" onClick={() => setOficial(true)}>Agenda oficial</button>
          <button type="button" className="gs-prim" onClick={() => { setPre(undefined); setMarcando(true) }}><Icone n="mais" t={16} />Marcar reunião</button></div>
      </div>
      <div className="cg-duas">
        <section className="gs-card" aria-label="Próximas reuniões">
          <h2>Próximas</h2>
          {!linhas.length && <div className="gs-vazio-c"><Icone n="reunioes" t={30} /><b>Nada marcado</b><span className="gs-mut">Toque em “Marcar reunião”, escolha o dia e quem participa. O convite chega para cada pessoa.</span></div>}
          {linhas.length > 0 && <Paginas niveis={1} nome="Páginas das próximas reuniões">{dias.map((d) => <div className="cg-dia" key={d}><h3>{nomeDoDia(d, agora)}</h3>{linhas.filter((l) => meiaNoite(l.em) === d).map((l) => l.no)}</div>)}</Paginas>}
        </section>
        <div className="cg-lado">
          <section className="gs-card" aria-label="Falta a ata">
            <h2>Falta a ata {semAta.length > 0 && <small>{semAta.length}</small>}</h2>
            {semAta.length ? <Paginas niveis={0} nome="Páginas das reuniões sem ata">{semAta.map((x) => <Linha key={x.id} r={x} eu={eu} abrir={() => setAberta(x.id)} passada />)}</Paginas> : <p className="gs-mut">Todas as reuniões que já passaram têm ata.</p>}
          </section>
          <section className="gs-card" aria-label="Já aconteceram">
            <h2>Já aconteceram {encerradas.length > 0 && <small>{encerradas.length}</small>}</h2>
            {encerradas.length ? <Paginas niveis={0} nome="Páginas das reuniões encerradas">{encerradas.slice(0, 40).map((x) => <Linha key={x.id} r={x} eu={eu} abrir={() => setAberta(x.id)} passada />)}</Paginas> : <p className="gs-mut">Quando uma reunião for encerrada, a ata fica guardada aqui.</p>}
          </section>
        </div>
      </div>
      {marcando && <MarcarReuniao eu={eu} membros={membros} pre={pre} fechar={() => { setMarcando(false); setPre(undefined) }} />}
      {r && <JanelaReuniao r={r} eu={eu} membros={membros} ir={ir} fechar={() => setAberta(null)} />}
      {oficial && <JanelaCentral titulo="Agenda oficial" fechar={() => setOficial(false)}><div className="cg-form"><AgendaOficial eu={eu} titulo="Compromissos que todo o time vê" /></div></JanelaCentral>}
    </div>
  )
}

function Linha({ r, eu, abrir, passada }: { r: Reuniao; eu: Membro; abrir: () => void; passada?: boolean }) {
  const ps = Object.values(r.participantes ?? {}), meu = r.participantes?.[eu.id]?.status, faltam = ps.filter((p) => p.status === 'convidado').length, pedidos = ps.filter((p) => p.status === 'pedido').length
  const s = r.status === 'encerrada' ? null : r.status === 'ativa' ? { t: 'Acontecendo agora', e: 'pes' } : passada ? { t: 'Fazer a ata', e: 'reg' } : meu === 'convidado' ? { t: 'Responder', e: 'reg' } : r.criador === eu.id && pedidos ? { t: pedidos === 1 ? '1 pediu para entrar' : `${pedidos} pediram para entrar`, e: 'reg' } : r.criador === eu.id && faltam ? { t: faltam === 1 ? 'Falta 1 resposta' : `Faltam ${faltam} respostas`, e: '' } : null
  return <button type="button" className="ca-linha cg-l" onClick={abrir}><time>{passada ? new Date(r.quando).toLocaleDateString('pt-BR', { ...TZ, day: '2-digit', month: '2-digit' }) : hora(r.quando)}</time>
    <span><b>{r.assunto}</b><small>{[r.criador === eu.id ? 'Marcada por você' : `Marcada por ${r.criador_nome}`, r.local || (r.link ? 'online' : ''), ps.length ? `${ps.length} ${ps.length === 1 ? 'pessoa' : 'pessoas'}` : ''].filter(Boolean).join(' · ')}</small></span>{s && <em className={s.e ? 'e-' + s.e : ''}>{s.t}</em>}</button>
}
