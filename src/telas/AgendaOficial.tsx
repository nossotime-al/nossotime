import { pedirSenha } from './PedirSenha'
import { useEffect, useState } from 'react'
import { onValue, push, ref, remove, set } from 'firebase/database'
import { db, INST, limpo, ORG } from '../lib/firebase'
import { cargoChefe, doCampo, ehNucleo, paraCampo, tituloChefe, type Membro } from '../lib/modelo'
import { useAcao } from '../ui'
import { BotaoRelatorio } from './Relatorio'
import { Icone } from '../icones'
import { NaAgendaA } from './NaAgenda'
import { deCompromisso } from '../lib/naAgenda'

/*
 * Agenda oficial do Chefe Maior (Diretriz v15): compromissos do Secretário/Prefeito que todo o time vê.
 * Só o Núcleo (Secretário, Gabinete, Assessoria) marca, muda ou tira.
 */
export type Compromisso = { id: string; titulo: string; quando: number; local?: string; tipo: string; obs?: string; por: string; por_nome: string }
const TIPOS = ['Evento', 'Reunião externa', 'Visita', 'Viagem', 'Entrevista', 'Outro']
const noAgenda = (org: string, ...p: string[]) => ref(db, ['instituicoes', INST, 'orgaos', org, 'agenda', ...p].join('/'))

/** Os compromissos da agenda oficial do órgão, em ordem de data. Dono 28/12: o celular (Mosaico) mostra os mesmos. */
export function useAgenda(org = ORG) {
  const [lista, setLista] = useState<Compromisso[]>([])
  useEffect(() => onValue(noAgenda(org), (s) => setLista(Object.entries((s.val() ?? {}) as Record<string, Omit<Compromisso, 'id'>>).map(([id, x]) => ({ ...x, id })).sort((a, b) => a.quando - b.quando)), () => setLista([])), [org])
  return lista
}
/** Quem marca, muda ou tira compromisso: o Núcleo (Secretário, Gabinete, Assessoria) e o dono. */
export const podeNaAgenda = (eu: Membro, podeEditar?: boolean) => podeEditar ?? (ehNucleo(eu.tipo) || Boolean(eu.dono))
export const relatorioAgenda = (lista: Compromisso[], tituloAgenda?: string) => (d: number) => {
  const hoje0 = new Date(); hoje0.setHours(0, 0, 0, 0)
  const l = lista.filter((c) => c.quando >= (d || 0))
  return { titulo: tituloAgenda ?? 'Agenda oficial', sub: 'Compromissos marcados na agenda', numeros: [{ rotulo: 'Compromissos', valor: l.length }, { rotulo: 'Próximos', valor: l.filter((c) => c.quando >= hoje0.getTime()).length }],
    secoes: [{ titulo: 'Compromissos', colunas: ['Data e hora', 'Compromisso', 'Tipo', 'Local', 'Marcado por'], linhas: l.map((c) => [new Date(c.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), c.titulo, c.tipo, c.local ?? '-', c.por_nome]) }] }
}
/** Tira um compromisso, com a senha. */
export const tirarCompromisso = (c: Compromisso, org = ORG) => pedirSenha(`Tirar "${c.titulo}" da agenda.`).then((ok) => (ok ? remove(noAgenda(org, c.id)) : undefined))

/** O formulário de marcar compromisso (o mesmo na tela grande e no celular). */
export function NovoCompromisso({ eu, org = ORG, fim }: { eu: Membro; org?: string; fim: () => void }) {
  const [titulo, setTitulo] = useState('')
  const [data, setData] = useState(paraCampo(Date.now() + 864e5))
  const [local, setLocal] = useState('')
  const [tipo, setTipo] = useState(TIPOS[0])
  const [obs, setObs] = useState('')
  const { ocupado, executar, Mensagens } = useAcao()
  return (
    <form className="form" onSubmit={(e) => {
      e.preventDefault()
      void executar(async () => {
        if (!titulo.trim()) throw new Error('Escreva o compromisso.')
        const q = doCampo(data); if (!q) throw new Error('Escolha a data e a hora.')
        await set(push(noAgenda(org)), limpo({ titulo: titulo.trim(), quando: q, local: local.trim() || undefined, tipo, obs: obs.trim() || undefined, por: eu.id, por_nome: eu.nome }))
        setTitulo(''); setLocal(''); setObs(''); fim()
      })
    }}>
      <Mensagens />
      <label className="campo">Compromisso<input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} placeholder="Ex.: Inauguração da EM Padre Brandão" /></label>
      <label className="campo">Tipo<select value={tipo} onChange={(e) => setTipo(e.target.value)}>{TIPOS.map((t) => <option key={t}>{t}</option>)}</select></label>
      <label className="campo">Data e hora<input type="datetime-local" value={data} onChange={(e) => setData(e.target.value)} /></label>
      <label className="campo">Local (opcional)<input value={local} onChange={(e) => setLocal(e.target.value)} /></label>
      <label className="campo">Observação (opcional)<input value={obs} onChange={(e) => setObs(e.target.value)} /></label>
      <div className="linha-botoes"><button className="primario" disabled={ocupado}>Salvar na agenda</button><button type="button" className="quieto" onClick={fim}>Voltar</button></div>
    </form>
  )
}

/** org: de qual órgão é a agenda (padrão: o órgão aberto). B2-18: a antessala cuida da agenda do Gabinete do chefe maior. */
export function AgendaOficial({ eu, org = ORG, podeEditar, titulo: tituloAgenda }: { eu: Membro; org?: string; podeEditar?: boolean; titulo?: string }) {
  const lista = useAgenda(org)
  const [nova, setNova] = useState(false)
  const [verTudo, setVerTudo] = useState(false)
  const { ocupado, executar, Mensagens } = useAcao()
  const pode = podeNaAgenda(eu, podeEditar)
  const hoje0 = new Date(); hoje0.setHours(0, 0, 0, 0)
  const proximos = lista.filter((c) => c.quando >= hoje0.getTime())
  const mostrar = verTudo ? proximos : proximos.slice(0, 5)
  const chefe = tituloChefe(eu.tipo === 'secretario' ? eu : undefined)
  return (
    <section className="bloco">
      <div className="rel-canto"><BotaoRelatorio rotulo={<><Icone n="documento" t={15} /> Relatório da agenda</>} gerar={relatorioAgenda(lista, tituloAgenda)} /></div>
      <h2>{tituloAgenda ?? `Agenda oficial do(a) ${chefe === cargoChefe() ? cargoChefe() : 'Chefe'}`}</h2>
      <Mensagens />
      {!proximos.length && <p className="dica">Nenhum compromisso marcado.</p>}
      {mostrar.map((c) => {
        const dia = new Date(c.quando); const ehHoje = dia.toDateString() === new Date().toDateString()
        return (
          <div key={c.id} className={'agenda-linha' + (ehHoje ? ' hoje' : '')}>
            <span className="agenda-data"><b>{dia.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</b><small>{dia.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small></span>
            <span className="agenda-txt"><strong>{c.titulo}</strong><small>{c.tipo}{c.local ? ` · ${c.local}` : ''}{ehHoje ? ' · HOJE' : ''}</small>{c.obs && <small>{c.obs}</small>}</span>
            {/* sugestão 11 (14/12, desenho A): pôr na agenda do celular */}
            <NaAgendaA evento={deCompromisso(c)} />
            {pode && <button className="mini" disabled={ocupado} title="Tirar da agenda" onClick={() => void executar(() => tirarCompromisso(c, org))}>✕</button>}
          </div>
        )
      })}
      {proximos.length > 5 && <button className="quieto largo" onClick={() => setVerTudo(!verTudo)}>{verTudo ? 'Mostrar menos' : `Ver todos (${proximos.length})`}</button>}
      {pode && !nova && <button className="quieto largo" onClick={() => setNova(true)}>+ Marcar compromisso</button>}
      {pode && nova && <NovoCompromisso eu={eu} org={org} fim={() => setNova(false)} />}
    </section>
  )
}
