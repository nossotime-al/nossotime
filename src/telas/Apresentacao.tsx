import { useEffect, useMemo, useRef, useState } from 'react'
import { onValue, push, ref, remove, set } from 'firebase/database'
import { auth, db, INST } from '../lib/firebase'
import { Icone } from '../icones'
import { pedirSenha } from './PedirSenha'
import type { Analise } from './AnaliseIA'
import { criarItem, criarReuniao } from '../lib/dados'
import { useEquipe } from '../lib/equipeAtual'
import { doCampo, paraCampo, podeMarcar, type Membro } from '../lib/modelo'
import { marcarFeitas } from '../lib/voltaAnalise'
import './apresentacao.css'

/*
 * Dono 21/12 (Modelo C "Sala de comando" aprovado): na Reunião com o time de técnicos, o primeiro quadro é o BRIEFING de uma
 * apresentação especial, montado com os dados da análise. "Concordo, montar a apresentação" abre a apresentação em tela cheia
 * (8 telas animadas) e SALVA com data e hora. "Apresentações salvas" (barra do topo) guarda todas para o chefe usar quando quiser.
 * Tudo sai dos dados da análise: não gasta nada a mais.
 */
type Reuniao = NonNullable<Analise['reuniao']>
export type Apresentacao = {
  id: string; em: number; quadro: string; escopo: string; nome: string
  analise: Omit<Analise, 'id' | 'reuniao'> & { id: string }; reuniao: Reuniao; telas: string[]; estilo?: 'C' | 'B'; quem?: string
  /** dono 21/12: comandos que saíram junto com a aprovação do briefing (antes da reunião) */
  enviados?: { acao: string; tecnico: string; para: string; prazo: number; item?: string }[]
  /** dono 21/12: próxima reunião já marcada na aprovação */
  proxima?: { quando: number; id?: string }
}

const lista = <T,>(v: T[] | Record<string, T> | string | undefined): T[] => (Array.isArray(v) ? v : typeof v === 'string' ? (v.trim() ? [v as unknown as T] : []) : v && typeof v === 'object' ? Object.values(v) : [])
const dataHora = (t: number) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const diaMes = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit' })
const iniciais = (n: string) => (n || '').split(/\s+/).filter((x) => x.length > 2 || /^[A-Z]/.test(x)).slice(0, 2).map((x) => x[0]).join('').toUpperCase() || '·'

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** a análise escreve o técnico por nome ou por cargo: acha a pessoa da equipe pelo nome (primeiro e último) */
function acharPessoa(t: string, l: Membro[]) {
  const ps = semAcento(t).split(/[^a-z]+/).filter((x) => x.length > 2)
  if (!ps.length) return undefined
  const nota = (m: Membro) => { const n = semAcento(m.nome || ''); return ps.filter((p) => new RegExp('\\b' + p + '\\b').test(n)).length }
  const melhor = [...l].sort((a, b) => nota(b) - nota(a))[0]
  return melhor && nota(melhor) > 0 ? melhor : undefined
}
/** prazo "dd/mm" da análise vira data (fim do dia); sem data legível, daqui a 7 dias */
function prazoDe(p: string, desde: number) {
  const d = diasAte(p, desde)
  const t = new Date(desde + (d ?? 7) * 864e5); t.setHours(18, 0, 0, 0)
  return t.getTime()
}
const proximaSemana = (desde: number) => { const t = new Date(desde + 7 * 864e5); t.setHours(9, 0, 0, 0); return t.getTime() }

/** Telas do roteiro e se há dado para cada uma. */
export function roteiro(a: Analise | Apresentacao['analise'], r: Reuniao) {
  return [
    { id: 'abertura', t: 'Abertura', s: 'tema, situação e prazo', ok: true },
    { id: 'numeros', t: 'Onde estamos', s: 'os números do quadro', ok: lista(a.numeros).length > 0 || Boolean(r.quadro_atual) },
    { id: 'mudou', t: 'O que mudou', s: 'desde a última análise', ok: lista(a.mudou).length > 0 },
    { id: 'prioridades', t: 'Prioridades', s: 'por urgência, com o impacto', ok: lista(a.prioridades).length > 0 },
    { id: 'manter', t: 'Manter e corrigir', s: 'o que dá certo e o que trava', ok: lista(r.manter).length + lista(r.corrigir).length > 0 },
    { id: 'acoes', t: 'Ações por técnico', s: 'linha do tempo dos prazos', ok: lista(r.acoes).length > 0 },
    { id: 'urgente', t: 'Não pode esperar', s: 'prioridade 1', ok: lista(r.nao_esperar).length > 0 || Boolean(a.se_nao_melhorar) },
    { id: 'proxima', t: 'Próxima reunião', s: 'o que cobrar', ok: lista(r.cobrar_proxima).length > 0 },
  ]
}

const base = (uid: string) => `instituicoes_extensoes/${INST}/apresentacoes/${uid}`
async function salvar(d: Omit<Apresentacao, 'id'>) {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('Entre de novo para salvar.')
  const no = push(ref(db, base(uid)))
  // o banco não guarda undefined: JSON tira os campos vazios
  await set(no, JSON.parse(JSON.stringify(d)))
  return no.key as string
}

export function useApresentacoes() {
  const uid = auth.currentUser?.uid
  const [l, setL] = useState<Apresentacao[] | null>(null)
  useEffect(() => (uid ? onValue(ref(db, base(uid)), (s) => {
    const v = (s.val() ?? {}) as Record<string, Omit<Apresentacao, 'id'>>
    setL(Object.entries(v).map(([id, x]) => ({ ...x, id })).sort((a, b) => b.em - a.em))
  }, () => setL([])) : undefined), [uid])
  return l
}

/** Primeiro quadro da aba Reunião: o briefing. */
export function BriefingApresentacao({ a, r, quadro, escopo, nome, ir }: { a: Analise; r: Reuniao; quadro: string; escopo: string; nome: string; ir: (h: string) => void }) {
  const rot = roteiro(a, r)
  const [tira, setTira] = useState<string[]>([])
  const [ajustar, setAjustar] = useState(false)
  const [estilo, setEstilo] = useState<'C' | 'B'>('C')
  const [aberta, setAberta] = useState<Apresentacao | null>(null)
  const [erro, setErro] = useState('')
  const telas = rot.filter((x) => x.ok && !tira.includes(x.id)).map((x) => x.id)
  // dono 21/12: ao aprovar, os comandos das ações já saem para os técnicos e a próxima reunião já fica marcada
  const { eu, membros } = useEquipe()
  const possiveis = eu ? membros.filter((m) => m.id !== eu.id && podeMarcar(eu, m)) : []
  const acoes = lista(r.acoes)
  const [envio, setEnvio] = useState(() => acoes.map((x) => ({ vai: true, para: acharPessoa(x.tecnico, possiveis)?.id ?? '', prazo: paraCampo(prazoDe(x.prazo, Date.now())) })))
  useEffect(() => { setEnvio((l) => l.map((e, i) => (e.para ? e : { ...e, para: acharPessoa(acoes[i]?.tecnico ?? '', possiveis)?.id ?? '' }))) }, [possiveis.length])
  const [marcar, setMarcar] = useState(true)
  const [quando, setQuando] = useState(() => paraCampo(proximaSemana(Date.now())))
  const [enviando, setEnviando] = useState(false)
  const vaoSair = envio.filter((e) => e.vai && e.para).length
  // dono 21/12: "e se quiser só salvar no momento?": guarda sem enviar comandos, sem marcar reunião e sem abrir
  const [salva, setSalva] = useState(false)
  const soSalvar = async () => {
    setErro('')
    const { reuniao: _r, ...semReuniao } = a
    try { await salvar({ em: Date.now(), quadro, escopo, nome, analise: semReuniao, reuniao: r, telas, estilo, quem: eu?.nome }); setSalva(true) } catch (e) { setErro('Não foi salva: ' + (e as Error).message) }
  }
  const montar = async () => {
    setErro(''); setEnviando(true)
    const { reuniao: _r, ...semReuniao } = a
    const enviados: NonNullable<Apresentacao['enviados']> = []
    let proxima: Apresentacao['proxima']
    const falhas: string[] = []
    if (eu) {
      for (const [i, e] of envio.entries()) {
        const x = acoes[i], m = possiveis.find((p) => p.id === e.para)
        if (!e.vai || !x || !m) continue
        const prazo = doCampo(e.prazo) ?? prazoDe(x.prazo, Date.now())
        try {
          const id = await criarItem(eu, { tipo: 'comando', nivel: 'normal', formato: 'simples', titulo: x.acao.slice(0, 140), prazo, responsaveis: [m.id],
            descricao: `Da reunião com o time de técnicos de ${nome}: ${x.acao}. Técnico: ${x.tecnico}. Prazo: ${x.prazo}.` }, [m], [])
          enviados.push({ acao: x.acao, tecnico: x.tecnico, para: m.nome, prazo, item: id })
        } catch { falhas.push(x.tecnico) }
      }
      const q = doCampo(quando)
      if (marcar && q) {
        const conv = possiveis.filter((p) => enviados.some((x) => x.para === p.nome))
        try {
          await criarReuniao(eu, { assunto: `Reunião com o time de técnicos · ${nome}`.slice(0, 140), quando: q, pauta: ['O que vamos cobrar:', ...lista(r.cobrar_proxima).map((t) => '• ' + t)].join('\n') }, conv)
          proxima = { quando: q }
        } catch { falhas.push('a reunião') }
      }
      marcarFeitas(a.id, enviados.map((x) => x.tecnico + '|' + x.acao))
    }
    const d: Omit<Apresentacao, 'id'> = { em: Date.now(), quadro, escopo, nome, analise: semReuniao, reuniao: r, telas, estilo, quem: eu?.nome, enviados, proxima }
    // abre na hora; salvar não pode travar a reunião
    setAberta({ ...d, id: 'nova' }); setEnviando(false)
    if (falhas.length) setErro(`Não deu para enviar para: ${falhas.join(', ')}. O resto saiu.`)
    try { await salvar(d) } catch (e) { setErro('A apresentação abriu, mas não foi salva: ' + (e as Error).message) }
  }
  return (
    <section className="apx-brief ai-l3">
      <div className="apx-brief-top"><span>BRIEFING DA APRESENTAÇÃO ESPECIAL</span><b>PRONTO PARA MONTAR</b></div>
      <h3>{nome}: <span>reunião com o time de técnicos</span></h3>
      <p>O time montou este roteiro com os dados desta análise. Se você concordar, a apresentação abre em tela cheia para passar na reunião e fica guardada em Apresentações salvas.</p>
      <div className="apx-rot">
        {rot.filter((x) => x.ok).map((x, i) => {
          const fora = tira.includes(x.id)
          return (
            <label key={x.id} className={fora ? 'fora' : ''}>
              {ajustar && x.id !== 'abertura' && <input type="checkbox" checked={!fora} onChange={() => setTira(fora ? tira.filter((k) => k !== x.id) : [...tira, x.id])} />}
              <small>{String(i + 1).padStart(2, '0')}</small><b>{x.t}</b><span>{x.s}</span>
            </label>
          )
        })}
      </div>
      {(acoes.length > 0 || lista(r.cobrar_proxima).length > 0) && eu && (
        <div className="apx-antes">
          <div className="apx-antes-t"><b>Antes da reunião, já vai junto</b><span>Ao aprovar, os comandos saem para os técnicos e a próxima reunião fica marcada. Na apresentação eles já aparecem como enviados.</span></div>
          {acoes.map((x, i) => {
            const e = envio[i]
            if (!e) return null
            return (
              <div key={i} className={'apx-env' + (e.vai ? '' : ' fora')}>
                <label className="apx-env-ok"><input type="checkbox" checked={e.vai} onChange={() => setEnvio(envio.map((y, k) => (k === i ? { ...y, vai: !y.vai } : y)))} /><span><b>{x.acao}</b><small>Técnico: {x.tecnico}</small></span></label>
                <select aria-label={'Para quem vai: ' + x.acao} value={e.para} disabled={!e.vai} onChange={(ev) => setEnvio(envio.map((y, k) => (k === i ? { ...y, para: ev.target.value } : y)))}>
                  <option value="">Escolha quem recebe…</option>
                  {possiveis.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                </select>
                <input type="datetime-local" aria-label="Prazo" value={e.prazo} disabled={!e.vai} onChange={(ev) => setEnvio(envio.map((y, k) => (k === i ? { ...y, prazo: ev.target.value } : y)))} />
              </div>
            )
          })}
          <div className="apx-env apx-env-reu">
            <label className="apx-env-ok"><input type="checkbox" checked={marcar} onChange={() => setMarcar(!marcar)} /><span><b>Marcar a próxima reunião</b><small>Convida quem recebeu comando; a pauta é o que vamos cobrar</small></span></label>
            <input type="datetime-local" aria-label="Data da próxima reunião" value={quando} disabled={!marcar} onChange={(ev) => setQuando(ev.target.value)} />
          </div>
        </div>
      )}
      <div className="apx-brief-lin">
        <div className="apx-est" role="group" aria-label="Estilo">
          <button type="button" className={estilo === 'C' ? 'on' : ''} onClick={() => setEstilo('C')}>Sala de comando</button>
          <button type="button" className={estilo === 'B' ? 'on' : ''} onClick={() => setEstilo('B')}>Versão clara</button>
        </div>
        <div className="apx-bts">
          <button type="button" className="s" onClick={() => ir('#apresentacoes')}><Icone n="documento" t={16} />Apresentações salvas</button>
          <button type="button" className="s" onClick={() => setAjustar(!ajustar)}>{ajustar ? 'Pronto' : 'Ajustar o roteiro'}</button>
          <button type="button" className="s" disabled={salva} onClick={() => void soSalvar()}>{salva ? '✓ Salva' : 'Só salvar por agora'}</button>
          <button type="button" className="p" disabled={enviando} onClick={() => void montar()}>{enviando ? 'Enviando os comandos…' : vaoSair || marcar ? `Concordo: enviar ${vaoSair ? vaoSair + (vaoSair === 1 ? ' comando' : ' comandos') : ''}${vaoSair && marcar ? ', marcar a reunião' : marcar ? 'marcar a reunião' : ''} e montar` : 'Concordo, montar a apresentação'}</button>
        </div>
      </div>
      <p className="apx-nota">{erro || (salva ? 'Salva em Apresentações salvas, sem enviar comandos nem marcar reunião. ' : '') + `${telas.length} telas · setas do teclado, toque ou passa sozinha${ajustar ? ' · desmarque as telas que não quer' : ''}`}</p>
      {aberta && <TelaApresentacao d={aberta} fechar={() => setAberta(null)} />}
    </section>
  )
}

const meses = (l: Apresentacao[]) => {
  const m = new Map<string, Apresentacao[]>()
  for (const x of l) { const k = new Date(x.em).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', month: 'long', year: 'numeric' }).toUpperCase(); m.set(k, [...(m.get(k) ?? []), x]) }
  return [...m]
}
/** Tela "Apresentações salvas" (#apresentacoes). */
export function ApresentacoesSalvas({ ir }: { ir: (h: string) => void }) {
  const l = useApresentacoes()
  const [aberta, setAberta] = useState<Apresentacao | null>(null)
  // 3 modelos da tela para o dono escolher (21/12); fica o escolhido
  const modelo = (() => { try { return localStorage.getItem('apx_modelo') || 'A' } catch { return 'A' } })()
  const apagar = async (x: Apresentacao) => {
    const uid = auth.currentUser?.uid
    if (!uid) return
    if (await pedirSenha(`Apagar a apresentação "${x.nome}" de ${dataHora(x.em)}.`)) await remove(ref(db, `${base(uid)}/${x.id}`)).catch(() => undefined)
  }
  return (
    <div className="apx-salvas">
      <div className="apx-salvas-cab">
        <div><small>REUNIÃO COM O TIME DE TÉCNICOS</small><h2>Apresentações salvas</h2><p>Cada apresentação montada fica aqui, com a data em que foi criada. Abra quando quiser.</p></div>
        <button className="btn quieto" onClick={() => history.length > 1 ? history.back() : ir('#dados/ibge')}><Icone n="voltar" t={16} />Voltar</button>
      </div>
      {l === null ? <p className="dica">Carregando…</p> : !l.length ? (
        <div className="apx-vazio"><Icone n="documento" t={28} /><b>Nenhuma apresentação salva ainda</b><p>Abra a análise de um dado, vá em "Reunião com o time de técnicos" e toque em "Concordo, montar a apresentação".</p></div>
      ) : (
        modelo === 'B' ? (
          <div className="apx-tempo">
            {meses(l).map(([mes, xs]) => (
              <section key={mes}>
                <h3>{mes}</h3>
                {xs.map((x) => {
                  const sit = x.analise?.situacao ?? 'atencao'
                  return (
                    <article key={x.id} className="apx-linha">
                      <div className="apx-quando"><b>{new Date(x.em).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit' })}</b><small>{new Date(x.em).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', month: 'short' }).replace('.', '').toUpperCase()}</small><small>{new Date(x.em).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' })}</small></div>
                      <button className="apx-linha-abre" onClick={() => setAberta(x)}><span className={'apx-chip c-' + sit}>{sit === 'bom' ? 'BOM' : sit === 'critico' ? 'CRÍTICO' : 'ATENÇÃO'}</span><b>{x.nome}</b><span className="apx-card-res">{x.analise?.resumo}</span><span className="apx-card-pe">Criada em {dataHora(x.em)} · {x.telas?.length ?? 0} telas</span><span className="apx-card-env">{lista(x.enviados).length ? `${lista(x.enviados).length} comandos enviados` : 'Comandos não enviados'}{x.proxima ? ` · próxima reunião ${dataHora(x.proxima.quando)}` : ''}</span></button>
                      <div className="apx-card-bts"><button className="p" onClick={() => setAberta(x)}><Icone n="play" t={15} />Apresentar</button><button onClick={() => void apagar(x)}><Icone n="lixo" t={15} />Apagar</button></div>
                    </article>
                  )
                })}
              </section>
            ))}
          </div>
        ) : modelo === 'C' ? (
          <div className="apx-grade apx-estante">
            {l.map((x) => {
              const sit = x.analise?.situacao ?? 'atencao', n0 = lista(x.analise?.numeros)[0]
              return (
                <article key={x.id} className="apx-mini-card">
                  <button className="apx-mini" onClick={() => setAberta(x)} aria-label={`Apresentar ${x.nome}`}>
                    <span className="apx-mini-hud"><span>NOSSO TIME</span><span className={'c-' + sit}>● {sit === 'bom' ? 'BOM' : sit === 'critico' ? 'CRÍTICO' : 'ATENÇÃO'}</span></span>
                    <span className="apx-mini-t"><b>{x.nome}</b><span>reunião com os técnicos</span></span>
                    {n0 && <span className="apx-mini-n"><b>{n0.valor}</b><small>{n0.indicador}</small></span>}
                    <span className="apx-mini-play"><Icone n="play" t={22} /></span>
                  </button>
                  <div className="apx-mini-pe"><span><Icone n="relogio" t={14} />Criada em {dataHora(x.em)}{lista(x.enviados).length ? ` · ${lista(x.enviados).length} comandos enviados` : ''}</span><button onClick={() => void apagar(x)} aria-label="Apagar"><Icone n="lixo" t={15} /></button></div>
                </article>
              )
            })}
          </div>
        ) : (
        <div className="apx-grade">
          {l.map((x) => {
            const sit = x.analise?.situacao ?? 'atencao'
            return (
              <article key={x.id} className="apx-card">
                <button className="apx-card-abre" onClick={() => setAberta(x)} aria-label={`Abrir a apresentação ${x.nome}`}>
                  <span className={'apx-chip c-' + sit}>{sit === 'bom' ? 'BOM' : sit === 'critico' ? 'CRÍTICO' : 'ATENÇÃO'}</span>
                  <b>{x.nome}</b>
                  <span className="apx-card-res">{x.analise?.resumo}</span>
                  <span className="apx-card-pe"><Icone n="relogio" t={14} />Criada em {dataHora(x.em)} · {x.telas?.length ?? 0} telas</span>
                  <span className="apx-card-env">{lista(x.enviados).length ? `${lista(x.enviados).length} comandos enviados` : 'Comandos não enviados'}{x.proxima ? ` · próxima reunião ${dataHora(x.proxima.quando)}` : ''}</span>
                </button>
                <div className="apx-card-bts">
                  <button className="p" onClick={() => setAberta(x)}><Icone n="play" t={15} />Apresentar</button>
                  <button onClick={() => void apagar(x)} aria-label="Apagar"><Icone n="lixo" t={15} />Apagar</button>
                </div>
              </article>
            )
          })}
        </div>
        )
      )}
      {aberta && <TelaApresentacao d={aberta} fechar={() => setAberta(null)} />}
    </div>
  )
}

/* ------------------------------------------------------------------ apresentação em tela cheia */

const urg = (u?: string) => (u === 'urgente' ? 'rd' : u === 'alta' ? 'or' : 'bl')
/** dias de hoje até um prazo "dd/mm" ou "dd/mm/aaaa"; null se não der para ler */
function diasAte(p: string, desde: number) {
  const m = /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(p || '')
  if (!m) return null
  const hoje = new Date(desde), ano = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : hoje.getFullYear()
  let d = new Date(ano, Number(m[2]) - 1, Number(m[1]))
  if (!m[3] && d.getTime() < desde - 30 * 864e5) d = new Date(ano + 1, Number(m[2]) - 1, Number(m[1]))
  return Math.max(0, Math.round((d.getTime() - desde) / 864e5))
}
/** número grande de um valor em texto ("88%", "R$ 1,2 mi") */
const separa = (v: string) => { const m = /^([^\d-−+]*)([-−+]?[\d.,]+)(.*)$/.exec((v || '').trim()); return m ? { pre: m[1], n: m[2], pos: m[3] } : { pre: '', n: v, pos: '' } }

function Conta({ v }: { v: string }) {
  const { pre, n, pos } = separa(v)
  const alvo = Number(n.replace(/\./g, '').replace(',', '.').replace('−', '-'))
  const casas = (n.split(',')[1] ?? '').length
  const [x, setX] = useState(Number.isFinite(alvo) ? 0 : NaN)
  useEffect(() => {
    if (!Number.isFinite(alvo)) return
    let f = 0; const t0 = performance.now() + 350
    const passo = (t: number) => { const k = Math.max(0, Math.min(1, (t - t0) / 1400)); setX(alvo * (1 - (1 - k) ** 3)); if (k < 1) f = requestAnimationFrame(passo) }
    f = requestAnimationFrame(passo); return () => cancelAnimationFrame(f)
  }, [alvo])
  if (!Number.isFinite(alvo)) return <>{v}</>
  return <>{pre}{x.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}<small>{pos}</small></>
}

export function TelaApresentacao({ d, fechar }: { d: Apresentacao; fechar: () => void }) {
  const a = d.analise, r = d.reuniao
  const ids = useMemo(() => (d.telas?.length ? d.telas : roteiro(a, r).filter((x) => x.ok).map((x) => x.id)), [d])
  const [n, setN] = useState(0)
  const [auto, setAuto] = useState(false)
  const [estilo, setEstilo] = useState<'C' | 'B'>(d.estilo ?? 'C')
  const raiz = useRef<HTMLDivElement>(null)
  const ir = (k: number) => setN(Math.max(0, Math.min(ids.length - 1, k)))
  useEffect(() => {
    void raiz.current?.requestFullscreen?.().catch(() => undefined)
    const tecla = (e: KeyboardEvent) => {
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); setN((k) => Math.min(ids.length - 1, k + 1)) }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); setN((k) => Math.max(0, k - 1)) }
      if (e.key === 'Escape' && !document.fullscreenElement) fechar()
    }
    addEventListener('keydown', tecla)
    return () => { removeEventListener('keydown', tecla); if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined) }
  }, [])
  useEffect(() => { if (!auto) return; if (n >= ids.length - 1) { setAuto(false); return } const t = setTimeout(() => setN(n + 1), 10000); return () => clearTimeout(t) }, [auto, n])
  const x0 = useRef<number | null>(null)
  const sit = a.situacao ?? 'atencao'
  const sitNome = sit === 'bom' ? 'BOM' : sit === 'critico' ? 'CRÍTICO' : 'ATENÇÃO'
  const sitCor = sit === 'bom' ? 'ok' : sit === 'critico' ? 'cr' : 'at'
  const nums = lista(a.numeros)
  const acoes = lista(r.acoes)
  const dias = acoes.map((x) => diasAte(x.prazo, d.em))
  const enviadoPara = (x: { tecnico: string; acao: string }) => lista(d.enviados).find((e) => e.acao === x.acao && e.tecnico === x.tecnico)
  const maxDias = Math.max(14, ...dias.map((x) => x ?? 0)) * 1.1
  const cab = (k: number, sec: string, titulo: React.ReactNode, chip?: [string, string]) => (
    <div className="apx-cab"><div><div className="apx-sec r">{String(k + 1).padStart(2, '0')} · {sec}</div><h2 className="r" style={{ '--d': 1 } as React.CSSProperties}>{titulo}</h2></div>{chip && <span className={'apx-chip r c-' + chip[1]} style={{ '--d': 2 } as React.CSSProperties}>{chip[0]}</span>}</div>
  )
  const D = (k: number) => ({ '--d': k } as React.CSSProperties)

  const tela = (id: string, k: number) => {
    switch (id) {
      case 'abertura': return (
        <div className="apx-ab">
          <div>
            <div className="apx-sec r">{String(k + 1).padStart(2, '0')} · ABERTURA</div>
            <h2 className="r" style={D(1)}>{d.nome}<br /><span>reunião com os técnicos</span></h2>
            <p className="r" style={D(2)}>{a.resumo}</p>
            <div className="apx-g3 r" style={D(3)}>
              <div className="apx-pn apx-kp"><h4>SITUAÇÃO</h4><div className={'apx-kv apx-kv-m ' + (sit === 'bom' ? 'up' : sit === 'critico' ? 'dn' : 'orc')}>{sitNome}</div></div>
              {a.prazo && <div className="apx-pn apx-kp b"><h4>PRAZO</h4><div className="apx-kv apx-kv-m">{a.prazo}</div></div>}
              <div className="apx-pn apx-kp g"><h4>AÇÕES</h4><div className="apx-kv"><Conta v={String(acoes.length)} /></div><div className="apx-ks">para os técnicos</div></div>
            </div>
          </div>
          <div className="apx-anel r" style={D(2)}>
            <svg viewBox="0 0 300 300" aria-hidden="true">
              <g className="gira"><circle cx="150" cy="150" r="146" fill="none" stroke="var(--apx-pb)" strokeDasharray="2 8" /></g>
              <g className="gira2"><circle cx="150" cy="150" r="132" fill="none" stroke="var(--apx-bl)" strokeOpacity=".35" strokeDasharray="60 30 8 30" /></g>
              <circle cx="150" cy="150" r="112" fill="none" stroke="var(--apx-pb)" strokeWidth="14" />
              <circle className="arco" cx="150" cy="150" r="112" fill="none" stroke={`var(--apx-${sit === 'bom' ? 'gr' : sit === 'critico' ? 'rd' : 'or'})`} strokeWidth="14" strokeLinecap="round" transform="rotate(-90 150 150)" style={{ '--p': sit === 'bom' ? 0.85 : sit === 'critico' ? 0.3 : 0.6 } as React.CSSProperties} />
            </svg>
            <div className="cen"><div><small>{nums[0]?.indicador ?? 'SITUAÇÃO'}</small><b>{nums[0] ? <Conta v={nums[0].valor} /> : sitNome}</b><small className="orc">{diaMes(a.em)}</small></div></div>
          </div>
        </div>
      )
      case 'numeros': return (
        <>
          {cab(k, 'ONDE ESTAMOS', <>O quadro <span>de hoje</span></>, [sitNome, sitCor])}
          <div className="apx-g4">{nums.slice(0, 8).map((x, i) => <div key={i} className={'apx-pn apx-kp r ' + ['b', 'g', '', 'rd'][i % 4]} style={D(i + 2)}><h4>{x.indicador}</h4><div className="apx-kv"><Conta v={x.valor} /></div></div>)}</div>
          {r.quadro_atual && <div className="apx-pn r apx-txt" style={D(nums.length + 2)}><h4>QUADRO ATUAL</h4><p>{r.quadro_atual}</p></div>}
        </>
      )
      case 'mudou': {
        const l = lista(a.mudou), sobe = l.filter((m) => m.direcao === 'melhorou').length, cai = l.filter((m) => m.direcao === 'piorou').length
        return (
          <>
            {cab(k, 'O QUE MUDOU DESDE A ÚLTIMA ANÁLISE', <>{sobe} {sobe === 1 ? 'melhorou' : 'melhoraram'}. <span>{cai} {cai === 1 ? 'piorou' : 'pioraram'}.</span></>, [a.anterior_em ? `${diaMes(a.anterior_em)} → ${diaMes(a.em)}` : 'COMPARAÇÃO', 'ok'])}
            <div className="apx-g4">{l.map((m, i) => (
              <div key={i} className={'apx-pn apx-kp r ' + (m.direcao === 'melhorou' ? 'g' : m.direcao === 'piorou' ? 'rd' : 'b')} style={D(i + 2)}>
                <h4>{m.indicador}<em className={m.direcao === 'melhorou' ? 'up' : m.direcao === 'piorou' ? 'dn' : ''}>{m.direcao === 'melhorou' ? '▲ MELHOROU' : m.direcao === 'piorou' ? '▼ PIOROU' : '= IGUAL'}</em></h4>
                <div className="apx-kv">{m.agora}</div><div className="apx-ks">antes: {m.antes}</div>
                <div className="apx-seta"><i style={{ width: '38%' }} /><i className={m.direcao === 'melhorou' ? 'up' : m.direcao === 'piorou' ? 'dn' : ''} /></div>
              </div>))}
            </div>
          </>
        )
      }
      case 'prioridades': return (
        <>
          {cab(k, 'PRIORIDADES', <>Por onde <span>começar</span></>, ['ORDEM DE ATAQUE', 'at'])}
          <div className="apx-t2">
            <div className="apx-pn r" style={D(2)}><h4>EM ORDEM</h4>
              {lista(a.prioridades).sort((x, y) => x.ordem - y.ordem).map((p, i) => <div key={i} className="apx-pr"><span className={'n ' + urg(p.urgencia)}>{p.ordem}</span><b>{p.titulo}</b><span className={'apx-chip c-' + (p.urgencia === 'urgente' ? 'cr' : p.urgencia === 'alta' ? 'at' : 'bl')}>{(p.urgencia ?? 'normal').toUpperCase()}</span></div>)}
            </div>
            <div className="apx-col">
              <div className="apx-pn apx-kp g r" style={D(3)}><h4>RESOLVENDO</h4><p className="apx-imp">{a.impacto?.resolver}</p></div>
              <div className="apx-pn apx-kp rd r" style={D(4)}><h4>DEIXANDO COMO ESTÁ</h4><p className="apx-imp">{a.impacto?.deixar}</p></div>
            </div>
          </div>
        </>
      )
      case 'manter': return (
        <>
          {cab(k, 'MANTER E CORRIGIR', <>O que funciona fica. <span>O que trava, sai.</span></>)}
          <div className="apx-t5">
            <div className="apx-pn apx-kp g r" style={D(2)}><h4>MANTER · DANDO CERTO<em className="up">{lista(r.manter).length}</em></h4>{lista(r.manter).map((t, i) => <div key={i} className="apx-it"><i className="up">✓</i><span>{t}</span></div>)}</div>
            <div className="apx-pn apx-kp rd r" style={D(3)}><h4>CORRIGIR · DANDO ERRADO<em className="dn">{lista(r.corrigir).length}</em></h4>{lista(r.corrigir).map((t, i) => <div key={i} className="apx-it"><i className="dn">!</i><span>{t}</span></div>)}</div>
          </div>
        </>
      )
      case 'acoes': return (
        <>
          {cab(k, 'AÇÕES POR TÉCNICO', <>Quem entrega <span>e quando</span></>, lista(d.enviados).length ? [`${lista(d.enviados).length} COMANDOS JÁ ENVIADOS`, 'ok'] : ['PRAZOS', 'at'])}
          <div className="apx-pn r apx-gt" style={D(2)}>
            <div className="apx-eixo"><span>TÉCNICO</span><span className="dias"><span>HOJE {diaMes(d.em)}</span><span>{diaMes(d.em + maxDias * 864e5 / 2)}</span><span>{diaMes(d.em + maxDias * 864e5)}</span></span><span>PRAZO</span></div>
            {acoes.map((x, i) => {
              const dd = dias[i], u = dd != null && dd <= 7
              const w = dd == null ? 30 + i * 12 : Math.max(10, (dd / maxDias) * 100)
              return (
                <div key={i} className={'apx-gl' + (u ? ' u' : '')}>
                  <div className="qm"><span className="av">{iniciais(enviadoPara(x)?.para ?? x.tecnico)}</span><span><b>{x.tecnico}</b>{enviadoPara(x) && enviadoPara(x)?.para !== x.tecnico && <small className="apx-quem">{enviadoPara(x)?.para}</small>}</span></div>
                  <p className="acm">{x.acao}</p>
                  <div className="tr"><span className="hj" /><i style={{ '--w': Math.min(100, w) + '%', '--d': i } as React.CSSProperties}>{x.acao}</i></div>
                  <div className="st"><b>{x.prazo}</b><small className={u ? 'orc' : 'blc'}>{u ? 'URGENTE' : dd == null ? '' : `${dd} DIAS`}</small>{enviadoPara(x) && <small className="apx-env-chip">✓ ENVIADO</small>}</div>
                </div>
              )
            })}
          </div>
        </>
      )
      case 'urgente': {
        const l = lista(r.nao_esperar)
        return (
          <>
            {cab(k, 'NÃO PODE FICAR PARA DEPOIS', <></>, ['CRÍTICO', 'cr'])}
            <div className="apx-t7">
              <div className="apx-alr r" style={D(1)}><span className="apx-chip c-cr">PRIORIDADE 1</span><p className="big">{l[0] ?? a.se_nao_melhorar}</p>{l[0] && a.se_nao_melhorar && <p className="sm">Se não melhorar: {a.se_nao_melhorar}</p>}</div>
              <div className="apx-col">
                {l.slice(1, 4).map((t, i) => <div key={i} className="apx-pn apx-kp rd r" style={D(i + 2)}><h4>TAMBÉM NÃO PODE ESPERAR</h4><p className="apx-imp">{t}</p></div>)}
                {a.prazo && <div className="apx-pn apx-kp r" style={D(5)}><h4>PRAZO</h4><div className="apx-kv apx-kv-m orc">{a.prazo}</div><div className="apx-ks">antes de virar problema maior</div></div>}
              </div>
            </div>
          </>
        )
      }
      case 'proxima': return (
        <>
          {cab(k, 'PRÓXIMA REUNIÃO', <>O que vamos <span>cobrar na próxima</span></>)}
          <div className="apx-t8">
            <div className="apx-pn r" style={D(2)}><h4>VAMOS COBRAR<em>{lista(r.cobrar_proxima).length} ENTREGAS</em></h4>
              <div className="apx-ck">{lista(r.cobrar_proxima).map((t, i) => <div key={i}><i /><span>{t}</span></div>)}</div>
              <div className="apx-fim"><button className="p" onClick={() => setN(0)}>Passar de novo</button><button onClick={fechar}>Sair da apresentação</button></div>
            </div>
            {d.proxima ? (
              <div className="apx-pn apx-kp r apx-data" style={D(3)}><h4>PRÓXIMA REUNIÃO · JÁ MARCADA</h4><div className="dia">{new Date(d.proxima.quando).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit' })}</div><div className="mes">{new Date(d.proxima.quando).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', month: 'long' }).toUpperCase()} · {new Date(d.proxima.quando).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' })}</div><p>Já está na agenda de quem recebeu comando, com a pauta do que vamos cobrar.</p></div>
            ) : (
              <div className="apx-pn apx-kp r apx-data" style={D(3)}><h4>APRESENTAÇÃO CRIADA</h4><div className="dia">{new Date(d.em).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit' })}</div><div className="mes">{new Date(d.em).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', month: 'long', year: 'numeric' }).toUpperCase()}</div><p>Fica guardada em Apresentações salvas.</p></div>
            )}
          </div>
        </>
      )
    }
    return null
  }
  return (
    <div ref={raiz} className="apx" data-m={estilo} role="dialog" aria-modal="true" aria-label={'Apresentação: ' + d.nome}
      onTouchStart={(e) => { x0.current = e.touches[0].clientX }}
      onTouchEnd={(e) => { if (x0.current == null) return; const dx = e.changedTouches[0].clientX - x0.current; if (Math.abs(dx) > 60) ir(n + (dx < 0 ? 1 : -1)); x0.current = null }}>
      <div className="apx-fx" /><div className="apx-varre" />
      <div className="apx-prog" style={{ width: ((n + 1) / ids.length) * 100 + '%' }} />
      <div className="apx-hud"><span>NOSSO TIME · ANÁLISE DO TIME</span><span className="rel">{d.nome.toUpperCase()} · {dataHora(d.em)}</span><span className="vivo"><i />AO VIVO</span></div>
      {ids.map((id, k) => <section key={id} className={'apx-tela' + (k === n ? ' on' : '')} aria-hidden={k !== n}>{k === n && tela(id, k)}</section>)}
      <nav className="apx-ctl" aria-label="Controles da apresentação">
        <button onClick={() => ir(n - 1)} aria-label="Tela anterior"><Icone n="voltar" t={18} /></button>
        <button onClick={() => ir(n + 1)} aria-label="Próxima tela" className="vira"><Icone n="voltar" t={18} /></button>
        <button onClick={() => setAuto(!auto)} aria-label={auto ? 'Pausar' : 'Passar sozinha'}><Icone n={auto ? 'pausa' : 'play'} t={16} /><span className="tx">{auto ? 'Pausar' : 'Passar sozinha'}</span></button>
        <button onClick={() => setEstilo(estilo === 'C' ? 'B' : 'C')}><span className="tx">{estilo === 'C' ? 'Versão clara' : 'Sala de comando'}</span><span className="tx-c">{estilo === 'C' ? 'Clara' : 'Escura'}</span></button>
        <div className="pts">{ids.map((id, k) => <i key={id} className={k === n ? 'on' : ''} />)}</div>
        <span className="cont">{String(n + 1).padStart(2, '0')} / {String(ids.length).padStart(2, '0')}</span>
        <button onClick={fechar} aria-label="Sair da apresentação"><Icone n="fechar" t={18} /><span className="tx">Sair</span></button>
      </nav>
    </div>
  )
}
