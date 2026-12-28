import { OndeReuniao } from './OndeReuniao'
import type { ModoReuniao } from '../lib/modelo'
import { BuscaPessoa } from './BuscaPessoa'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { onValue, push, ref, remove, set } from 'firebase/database'
import { auth, db, INST } from '../lib/firebase'
import { Icone } from '../icones'
import { pedirSenha } from './PedirSenha'
import type { Analise } from './AnaliseIA'
import { criarItem, criarReuniao, type Editado } from '../lib/dados'
import { useEquipe } from '../lib/equipeAtual'
import { ondeTrabalha } from '../lib/responsaveis'
import { usePessoas } from './Responsaveis'
import { doCampo, euTopo, paraCampo, type Membro } from '../lib/modelo'
import { marcarFeitas } from '../lib/voltaAnalise'
import { estiloCabe, maximoDaTela, medirCabe } from './CabeNaTela'
import { atributos, fazerDiferente, type Visual } from '../lib/diferente'
import { FazerDiferente } from './FazerDiferente'
import { Ajuda } from './Ajuda'
import { CAMPOS_ANALISE, CAMPOS_REUNIAO, JanelaEditar, revisadoPor, type CampoEd } from './EditarIA'
import { ApresViva, BotaoLayoutApres, fatiar, useVistaApres, type Quadro } from './inicio/ApresViva'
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
  analise: Omit<Analise, 'id' | 'reuniao'> & { id: string }; reuniao: Reuniao; telas: string[]; estilo?: 'C' | 'B'; /** "Fazer diferente": o visual com que foi montada; sem ele, o padrão */ visual?: Visual | null; quem?: string
  /** dono 21/12: comandos que saíram junto com a aprovação do briefing (antes da reunião) */
  enviados?: { acao: string; tecnico: string; para: string; prazo: number; item?: string }[]
  /** dono 21/12: próxima reunião já marcada na aprovação */
  proxima?: { quando: number; id?: string }
  /** dono 24/12: a apresentação salva também se edita; o que veio primeiro fica guardado para voltar */
  editado?: Editado; original?: Pick<Apresentacao, 'analise' | 'reuniao' | 'telas' | 'enviados'>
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

/** Lista de textos que o chefe edita antes de aprovar: muda, apaga e acrescenta (dono 21/12). */
function ListaEd({ t, l, mudar, dica }: { t: string; l: string[]; mudar: (l: string[]) => void; dica: string }) {
  return (
    <div className="apx-ed-bl">
      <h5>{t}<small>{l.length}</small></h5>
      {l.map((x, i) => (
        <div key={i} className="apx-ed-li">
          <textarea rows={1} aria-label={`${t} ${i + 1}`} value={x} onChange={(e) => mudar(l.map((y, k) => (k === i ? e.target.value : y)))} />
          <button type="button" className="apx-ed-x" aria-label={`Apagar de ${t}: ${x}`} title="Apagar" onClick={() => mudar(l.filter((_, k) => k !== i))}><Icone n="lixo" t={16} /></button>
        </div>
      ))}
      <button type="button" className="apx-ed-mais" onClick={() => mudar([...l, ''])}>+ {dica}</button>
    </div>
  )
}
/** Enquanto o cadastro não chegou: ninguém para escolher. */
const NINGUEM: Membro = { id: '', nome: '', tipo: 'setor', ativo: false } as Membro
const limpa = (l: string[]) => l.map((x) => x.trim()).filter(Boolean)
type ItemAcao = { acao: string; tecnico: string; vai: boolean; para: string; prazo: string }

/** Primeiro quadro da aba Reunião: o briefing. */
export function BriefingApresentacao({ a: a0, r: r0, quadro, escopo, nome, ir }: { a: Analise; r: Reuniao; quadro: string; escopo: string; nome: string; ir: (h: string) => void }) {
  // dono 21/12: "não pode ser um modelo pronto e engolir o que tá ali sem poder mexer": antes de aprovar, tudo é editável e apagável.
  // As mudanças ficam só nesta apresentação (a análise original continua como veio).
  const [resumo, setResumo] = useState(a0.resumo ?? '')
  const [numeros, setNumeros] = useState(() => lista(a0.numeros).map((n) => ({ ...n })))
  const [mudou, setMudou] = useState(() => lista(a0.mudou))
  const [prioridades, setPrioridades] = useState(() => lista(a0.prioridades).sort((x, y) => x.ordem - y.ordem).map((p) => p.titulo))
  const [seNao, setSeNao] = useState(a0.se_nao_melhorar ?? '')
  const [quadroAtual, setQuadroAtual] = useState(r0.quadro_atual ?? '')
  const [manter, setManter] = useState(() => lista(r0.manter))
  const [corrigir, setCorrigir] = useState(() => lista(r0.corrigir))
  const [naoEsperar, setNaoEsperar] = useState(() => lista(r0.nao_esperar))
  const [cobrar, setCobrar] = useState(() => lista(r0.cobrar_proxima))
  const prioOrig = lista(a0.prioridades)
  const a: Analise = {
    ...a0, resumo: resumo.trim(), se_nao_melhorar: seNao.trim(), mudou,
    numeros: numeros.map((n) => ({ indicador: n.indicador.trim(), valor: n.valor.trim() })).filter((n) => n.indicador || n.valor),
    prioridades: limpa(prioridades).map((titulo, i) => ({ ordem: i + 1, titulo, urgencia: prioOrig.find((p) => p.titulo === titulo)?.urgencia ?? (i === 0 ? 'alta' : 'normal') })),
  }

  const [tira, setTira] = useState<string[]>([])
  const [ajustar, setAjustar] = useState(false)
  const [estilo, setEstilo] = useState<'C' | 'B'>('C')
  const [visual, setVisual] = useState<Visual | null>(null)
  const [aberta, setAberta] = useState<Apresentacao | null>(null)
  const [erro, setErro] = useState('')
  // dono 21/12: ao aprovar, os comandos das ações já saem para os técnicos e a próxima reunião já fica marcada
  const { eu, membros } = useEquipe()
  const possiveis = usePessoas(eu ?? NINGUEM, membros, Boolean(eu && euTopo(eu)))
  const [itens, setItens] = useState<ItemAcao[]>(() => lista(r0.acoes).map((x) => ({ acao: x.acao, tecnico: x.tecnico, vai: true, para: acharPessoa(x.tecnico, possiveis)?.id ?? '', prazo: paraCampo(prazoDe(x.prazo, Date.now())) })))
  useEffect(() => { setItens((l) => l.map((e) => (e.para ? e : { ...e, para: acharPessoa(e.tecnico, possiveis)?.id ?? '' }))) }, [possiveis.length])
  const mudaItem = (i: number, p: Partial<ItemAcao>) => setItens(itens.map((y, k) => (k === i ? { ...y, ...p } : y)))
  const prazoTxt = (e: ItemAcao) => { const t = doCampo(e.prazo); return t ? diaMes(t) : '' }
  const validos = itens.filter((e) => e.acao.trim())
  const r: Reuniao = {
    ...r0, quadro_atual: quadroAtual.trim(), manter: limpa(manter), corrigir: limpa(corrigir), nao_esperar: limpa(naoEsperar), cobrar_proxima: limpa(cobrar),
    acoes: validos.map((e) => ({ acao: e.acao.trim(), tecnico: e.tecnico.trim() || (possiveis.find((p) => p.id === e.para)?.nome ?? ''), prazo: prazoTxt(e) })),
  }
  const rot = roteiro(a, r)
  const telas = rot.filter((x) => x.ok && !tira.includes(x.id)).map((x) => x.id)
  const [marcar, setMarcar] = useState(true), [modo, setModo] = useState<ModoReuniao>('presencial')
  const [quando, setQuando] = useState(() => paraCampo(proximaSemana(Date.now())))
  const [enviando, setEnviando] = useState(false)
  const vaoSair = validos.filter((e) => e.vai && e.para).length
  // dono 21/12: "e se quiser só salvar no momento?": guarda sem enviar comandos, sem marcar reunião e sem abrir
  const [salva, setSalva] = useState(false)
  const soSalvar = async () => {
    setErro('')
    const { reuniao: _r, ...semReuniao } = a
    try { await salvar({ em: Date.now(), quadro, escopo, nome, analise: semReuniao, reuniao: r, telas, estilo, visual, quem: eu?.nome }); setSalva(true) } catch (e) { setErro('Não foi salva: ' + (e as Error).message) }
  }
  // dono 28/12: a reunião com o time de técnicos apareceu duas vezes. Montar de novo (ou tocar duas vezes) só reabre;
  // comandos e reunião saem uma vez só
  const correndo = useRef(false), feita = useRef<Apresentacao | null>(null)
  const montar = async () => {
    if (feita.current) { setAberta(feita.current); return }
    if (correndo.current) return
    correndo.current = true
    setErro(''); setEnviando(true)
    const { reuniao: _r, ...semReuniao } = a
    const enviados: NonNullable<Apresentacao['enviados']> = []
    let proxima: Apresentacao['proxima']
    const falhas: string[] = []
    if (eu) {
      for (const e of validos) {
        const m = possiveis.find((p) => p.id === e.para)
        if (!e.vai || !m) continue
        const acao = e.acao.trim(), tecnico = e.tecnico.trim() || m.nome
        const prazo = doCampo(e.prazo) ?? prazoDe('', Date.now())
        try {
          const id = await criarItem(eu, { tipo: 'comando', nivel: 'normal', formato: 'simples', titulo: acao.slice(0, 140), prazo, responsaveis: [m.id],
            descricao: `Da reunião com o time de técnicos de ${nome}: ${acao}. Técnico: ${tecnico}. Prazo: ${diaMes(prazo)}.` }, [m], [])
          enviados.push({ acao, tecnico, para: m.nome, prazo, item: id })
        } catch { falhas.push(tecnico) }
      }
      const q = doCampo(quando)
      if (marcar && q) {
        const conv = possiveis.filter((p) => !p.org && enviados.some((x) => x.para === p.nome))
        try {
          await criarReuniao(eu, { assunto: `Reunião com o time de técnicos · ${nome}`.slice(0, 140), quando: q, modo, pauta: ['O que vamos cobrar:', ...lista(r.cobrar_proxima).map((t) => '• ' + t)].join('\n') }, conv)
          proxima = { quando: q }
        } catch { falhas.push('a reunião') }
      }
      // marca "✓ Já virou comando" nas linhas da análise que saíram (pelo texto original)
      marcarFeitas(a.id, enviados.map((x) => x.tecnico + '|' + x.acao))
    }
    const d: Omit<Apresentacao, 'id'> = { em: Date.now(), quadro, escopo, nome, analise: semReuniao, reuniao: r, telas, estilo, visual, quem: eu?.nome, enviados, proxima }
    // abre na hora; salvar não pode travar a reunião
    feita.current = { ...d, id: 'nova' }
    setAberta(feita.current); setEnviando(false)
    if (falhas.length) setErro(`Não deu para enviar para: ${falhas.join(', ')}. O resto saiu.`)
    try { await salvar(d) } catch (e) { setErro('A apresentação abriu, mas não foi salva: ' + (e as Error).message) }
  }
  return (
    <section className="apx-brief ai-l3">
      <div className="apx-brief-top"><span>BRIEFING DA APRESENTAÇÃO ESPECIAL</span><b>{ajustar ? 'AJUSTANDO' : 'PRONTO PARA MONTAR'}</b></div>
      <h3>{nome}: <span>reunião com o time de técnicos</span></h3>
      <p>O time montou este roteiro com os dados desta análise. Antes de aprovar, você pode mudar ou apagar o que quiser em "Ajustar o conteúdo". Se concordar, a apresentação abre em tela cheia e fica guardada em Apresentações salvas.</p>
      <div className="apx-rot">
        {rot.filter((x) => x.ok).map((x, i) => {
          const fora = tira.includes(x.id)
          return (
            <label key={x.id} className={fora ? 'fora' : ''}>
              {ajustar && x.id !== 'abertura' && <input type="checkbox" aria-label={'Mostrar a tela ' + x.t} checked={!fora} onChange={() => setTira(fora ? tira.filter((k) => k !== x.id) : [...tira, x.id])} />}
              <small>{String(i + 1).padStart(2, '0')}</small><b>{x.t}</b><span>{x.s}</span>
            </label>
          )
        })}
      </div>
      {ajustar && (
        <div className="apx-ed">
          <div className="apx-antes-t"><b>Ajuste o conteúdo antes de aprovar</b><span>Mude o texto, apague com a lixeira ou acrescente. Desmarque acima as telas que não quer. A análise original não muda.</span></div>
          <div className="apx-ed-bl">
            <h5>Resumo da abertura</h5>
            <textarea rows={3} aria-label="Resumo da abertura" value={resumo} onChange={(e) => setResumo(e.target.value)} />
          </div>
          <div className="apx-ed-bl">
            <h5>Números (Onde estamos)<small>{numeros.length}</small></h5>
            {numeros.map((n, i) => (
              <div key={i} className="apx-ed-li apx-ed-num">
                <input aria-label={`Indicador ${i + 1}`} placeholder="Indicador" value={n.indicador} onChange={(e) => setNumeros(numeros.map((y, k) => (k === i ? { ...y, indicador: e.target.value } : y)))} />
                <input aria-label={`Valor ${i + 1}`} placeholder="Valor" value={n.valor} onChange={(e) => setNumeros(numeros.map((y, k) => (k === i ? { ...y, valor: e.target.value } : y)))} />
                <button type="button" className="apx-ed-x" aria-label={`Apagar o número ${n.indicador}`} title="Apagar" onClick={() => setNumeros(numeros.filter((_, k) => k !== i))}><Icone n="lixo" t={16} /></button>
              </div>
            ))}
            <button type="button" className="apx-ed-mais" onClick={() => setNumeros([...numeros, { indicador: '', valor: '' }])}>+ Acrescentar número</button>
          </div>
          <div className="apx-ed-bl">
            <h5>Quadro atual</h5>
            <textarea rows={2} aria-label="Quadro atual" value={quadroAtual} onChange={(e) => setQuadroAtual(e.target.value)} />
          </div>
          {mudou.length > 0 && (
            <div className="apx-ed-bl">
              <h5>O que mudou<small>{mudou.length}</small></h5>
              {mudou.map((m, i) => (
                <div key={i} className="apx-ed-li">
                  <span className="apx-ed-fixo"><b>{m.indicador}</b> {m.antes} → {m.agora}</span>
                  <button type="button" className="apx-ed-x" aria-label={`Apagar de O que mudou: ${m.indicador}`} title="Apagar" onClick={() => setMudou(mudou.filter((_, k) => k !== i))}><Icone n="lixo" t={16} /></button>
                </div>
              ))}
            </div>
          )}
          <ListaEd t="Prioridades (em ordem)" l={prioridades} mudar={setPrioridades} dica="Acrescentar prioridade" />
          <ListaEd t="Manter (dando certo)" l={manter} mudar={setManter} dica="Acrescentar" />
          <ListaEd t="Corrigir (dando errado)" l={corrigir} mudar={setCorrigir} dica="Acrescentar" />
          <ListaEd t="Não pode esperar" l={naoEsperar} mudar={setNaoEsperar} dica="Acrescentar" />
          <div className="apx-ed-bl">
            <h5>Se não melhorar</h5>
            <textarea rows={2} aria-label="Se não melhorar" value={seNao} onChange={(e) => setSeNao(e.target.value)} />
          </div>
          <ListaEd t="O que cobrar na próxima reunião" l={cobrar} mudar={setCobrar} dica="Acrescentar" />
        </div>
      )}
      <div className="apx-antes">
        <div className="apx-antes-t"><b>Ações por técnico{eu ? ': antes da reunião, já vai junto' : ''}</b><span>{eu ? 'Mude a ação, o técnico, quem recebe e o prazo, ou apague. Ao aprovar, os comandos marcados saem para os técnicos e a próxima reunião fica marcada.' : 'Mude a ação, o técnico e o prazo, ou apague.'}</span></div>
        {itens.map((e, i) => (
          <div key={i} className={'apx-env apx-env-ed' + (e.vai ? '' : ' fora')}>
            {eu && <input type="checkbox" className="apx-env-vai" aria-label={'Enviar: ' + e.acao} title="Enviar este comando" checked={e.vai} onChange={() => mudaItem(i, { vai: !e.vai })} />}
            <div className="apx-env-txt">
              <textarea rows={1} aria-label={`Ação ${i + 1}`} placeholder="O que fazer" value={e.acao} onChange={(ev) => mudaItem(i, { acao: ev.target.value })} />
              <input aria-label={`Técnico da ação ${i + 1}`} placeholder="Técnico ou cargo" value={e.tecnico} onChange={(ev) => mudaItem(i, { tecnico: ev.target.value })} />
            </div>
            {eu && (
              <BuscaPessoa pessoas={possiveis.map((m) => ({ id: m.id, nome: m.nome, usuario: m.usuario, sub: ondeTrabalha(m) }))} valor={e.para} escolher={(id) => mudaItem(i, { para: id })} rotulo={'Para quem vai: ' + e.acao} vazio="Escolha quem recebe" limpar={e.para ? 'Tirar a pessoa' : undefined} trava={!e.vai} />
            )}
            <input type="datetime-local" aria-label={`Prazo da ação ${i + 1}`} value={e.prazo} disabled={!e.vai} onChange={(ev) => mudaItem(i, { prazo: ev.target.value })} />
            <button type="button" className="apx-ed-x" aria-label={'Apagar a ação: ' + e.acao} title="Apagar" onClick={() => setItens(itens.filter((_, k) => k !== i))}><Icone n="lixo" t={16} /></button>
          </div>
        ))}
        <button type="button" className="apx-ed-mais" onClick={() => setItens([...itens, { acao: '', tecnico: '', vai: true, para: '', prazo: paraCampo(prazoDe('', Date.now())) }])}>+ Acrescentar ação</button>
        {eu && (
          <div className="apx-env apx-env-reu">
            <label className="apx-env-ok"><input type="checkbox" checked={marcar} onChange={() => setMarcar(!marcar)} /><span><b>Marcar a próxima reunião</b><small>Convida quem recebeu comando; a pauta é o que vamos cobrar</small></span></label>
            <input type="datetime-local" aria-label="Data da próxima reunião" value={quando} disabled={!marcar} onChange={(ev) => setQuando(ev.target.value)} />
            {marcar && <OndeReuniao valor={modo} mudar={setModo} />}
          </div>
        )}
      </div>
      <div className="apx-brief-lin">
        <div className="apx-est" role="group" aria-label="Estilo">
          <button type="button" className={estilo === 'C' && !visual ? 'on' : ''} onClick={() => { setEstilo('C'); setVisual(null) }}>Sala de comando</button>
          <button type="button" className={estilo === 'B' && !visual ? 'on' : ''} onClick={() => { setEstilo('B'); setVisual(null) }}>Versão clara</button>
          <button type="button" className={visual ? 'on' : ''} title="Cores, letra, arranjo e movimento que ainda não passaram" onClick={() => setVisual(fazerDiferente('tecnicos'))}>Fazer diferente</button>
        </div>
        <div className="apx-bts">
          <button type="button" className="s" onClick={() => ir('#apresentacoes')}><Icone n="documento" t={16} />Apresentações salvas</button>
          <button type="button" className={ajustar ? 'p' : 's'} onClick={() => setAjustar(!ajustar)}>{ajustar ? 'Pronto, terminei de ajustar' : 'Ajustar o conteúdo'}</button>
          <button type="button" className="s" disabled={salva} onClick={() => void soSalvar()}>{salva ? '✓ Salva' : 'Só salvar por agora'}</button>
        </div>
      </div>
      {/* dono 28/12: "concordar, marcar a reunião e montar tem que ser destaque e hoje está escondido": fica sempre à vista enquanto se lê o roteiro */}
      <div className="apx-ok">
        <p><b>{feita.current ? 'A apresentação está pronta.' : 'Está de acordo com o resumo?'}</b><span>{feita.current ? 'Ela também fica em Apresentações salvas.' : !eu ? 'A apresentação abre em tela cheia.' : [vaoSair ? (vaoSair === 1 ? 'Um comando sai para o técnico' : `${vaoSair} comandos saem para os técnicos`) : '', marcar ? 'a próxima reunião fica marcada' : '', 'a apresentação abre em tela cheia'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' e $1').replace(/^./, (c) => c.toUpperCase()) + '.'}</span></p>
        <button type="button" className="p" disabled={enviando} aria-busy={enviando} onClick={() => void montar()}><Icone n={feita.current ? 'tv' : 'ok'} t={22} />{enviando ? 'Enviando os comandos…' : feita.current ? 'Abrir a apresentação de novo' : eu && (vaoSair || marcar) ? `Concordo: ${vaoSair ? `enviar ${vaoSair} ${vaoSair === 1 ? 'comando' : 'comandos'}` : ''}${vaoSair && marcar ? ', marcar a reunião' : marcar ? 'marcar a reunião' : ''} e montar` : 'Concordo, montar a apresentação'}</button>
      </div>
      <p className="apx-nota">{erro || (salva ? 'Salva em Apresentações salvas, sem enviar comandos nem marcar reunião. ' : '') + `${telas.length} telas · setas do teclado, toque ou passa sozinha${ajustar ? ' · desmarque as telas que não quer' : ''}`}</p>
      {aberta && <MostrarApresentacao d={aberta} fechar={() => setAberta(null)} />}
    </section>
  )
}

/** O que aparece nas telas da apresentação, para editar depois de salva (só o que é mostrado; "O que cobrar" da análise não entra). */
const CAMPOS_SALVA: CampoEd[] = [
  ...CAMPOS_ANALISE.filter((c) => !['melhorar', 'cobrar'].includes(c.k)).map((c) => ({ ...c, k: 'analise.' + c.k })),
  ...CAMPOS_REUNIAO.map((c) => ({ ...c, k: 'reuniao.' + c.k })),
]
/** Junta o que o chefe mudou: tela que ganhou texto entra, tela que ficou vazia sai, e a que ele já tinha tirado continua fora. */
export function comEdicao(x: Apresentacao, novo: { analise: Partial<Apresentacao['analise']>; reuniao: Omit<Partial<Reuniao>, 'acoes'> & { acoes?: (NonNullable<Reuniao['acoes']>[number] & { _de?: string })[] } }, quem: Editado): Apresentacao {
  const acoes = lista(novo.reuniao.acoes)
  // o comando que já saiu continua marcado "enviado" na linha dele, mesmo com o texto da linha mudado
  const enviados = x.enviados && lista(x.enviados).map((e) => { const n = acoes.find((y) => y._de === e.tecnico + '|' + e.acao); return n ? { ...e, acao: n.acao, tecnico: n.tecnico } : e })
  const analise = { ...x.analise, ...novo.analise }, reuniao = { ...x.reuniao, ...novo.reuniao, acoes: acoes.map(({ _de, ...y }) => y) } as Reuniao
  const antes = roteiro(x.analise, x.reuniao).filter((t) => t.ok).map((t) => t.id), usadas = x.telas?.length ? x.telas : antes
  const telas = roteiro(analise, reuniao).filter((t) => t.ok && (usadas.includes(t.id) || !antes.includes(t.id))).map((t) => t.id)
  return { ...x, analise, reuniao, telas, enviados, editado: quem, original: x.original ?? { analise: x.analise, reuniao: x.reuniao, telas: usadas, enviados: x.enviados } }
}
const semEdicao = ({ editado: _e, original, ...x }: Apresentacao): Apresentacao => ({ ...x, ...original })
async function regravar({ id, ...d }: Apresentacao) {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('Entre de novo para salvar.')
  await set(ref(db, `${base(uid)}/${id}`), JSON.parse(JSON.stringify(d)))
}

/** Tela "Apresentações salvas" (#apresentacoes). */
export function ApresentacoesSalvas({ ir }: { ir: (h: string) => void }) {
  const l = useApresentacoes()
  const [aberta, setAberta] = useState<Apresentacao | null>(null), [ed, setEd] = useState<Apresentacao | null>(null)
  const { eu } = useEquipe()
  // dono 21/12 escolheu o Modelo C (mini telas) entre os 3 modelos
  // apagar revisado com o dono 21/12: só a própria pessoa apaga a sua (regra do banco libera só o próprio uid) e com a senha de 6 dígitos
  const apagar = async (x: Apresentacao) => {
    const uid = auth.currentUser?.uid
    if (!uid) return
    if (await pedirSenha(`Apagar a apresentação "${x.nome}" de ${dataHora(x.em)}.`)) await remove(ref(db, `${base(uid)}/${x.id}`)).catch(() => undefined)
  }
  return (
    <div className="apx-salvas">
      <div className="apx-salvas-cab">
        <div><small>REUNIÃO COM O TIME DE TÉCNICOS</small><h2>Apresentações salvas</h2><p>Cada apresentação montada fica aqui, com a data em que foi criada. Abra quando quiser.</p></div>
        <button className="btn quieto so-cockpit" onClick={() => history.length > 1 ? history.back() : ir('#dados/ibge')}><Icone n="voltar" t={16} />Voltar</button>
      </div>
      {l === null ? <p className="dica">Carregando…</p> : !l.length ? (
        <div className="apx-vazio"><Icone n="documento" t={28} /><b>Nenhuma apresentação salva ainda</b><p>Abra a análise de um dado, vá em "Reunião com o time de técnicos" e toque em "Concordo, montar a apresentação".</p></div>
      ) : (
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
                  <div className="apx-mini-pe"><span><Icone n="relogio" t={14} />Criada em {dataHora(x.em)}{lista(x.enviados).length ? ` · ${lista(x.enviados).length} comandos enviados` : ''}{x.editado ? <em title={revisadoPor(x.editado)}> · revisada</em> : null}</span>
                    <div className="apx-mini-bts"><button className="ed" onClick={() => setEd(x)} aria-label={`Editar ${x.nome}`}><Icone n="lapis" t={15} />Editar</button><button onClick={() => void apagar(x)} aria-label="Apagar"><Icone n="lixo" t={15} /></button></div></div>
                </article>
              )
            })}
          </div>
      )}
      {ed && <JanelaEditar key={ed.id} titulo="Editar a apresentação" sub={`${ed.nome}, ${dataHora(ed.em)}`} campos={CAMPOS_SALVA} editado={ed.editado}
        dados={{ analise: ed.analise, reuniao: { ...ed.reuniao, acoes: lista(ed.reuniao.acoes).map((y) => ({ ...y, _de: y.tecnico + '|' + y.acao })) } }}
        salvar={(d) => regravar(comEdicao(ed, d as Parameters<typeof comEdicao>[1], { por: auth.currentUser?.uid ?? '', nome: eu?.nome ?? auth.currentUser?.displayName ?? 'você', em: Date.now() }))}
        original={() => regravar(semEdicao(ed))} fechar={() => setEd(null)} />}
      {aberta && <MostrarApresentacao d={aberta} fechar={() => setAberta(null)} />}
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
  const txt = (y: number) => <>{pre}{y.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}<small>{pos}</small></>
  // o número final guarda o lugar enquanto a contagem corre: o slide não muda de tamanho no meio
  return <span className="apx-conta"><span>{txt(alvo)}</span><span aria-hidden="true">{txt(x)}</span></span>
}

/** separa um texto em frases (para dividir um texto comprido entre slides) */
const frasesDe = (t?: string) => (t ?? '').replace(/([.!?])\s+(?=[A-ZÀ-Ú])/g, '$1\n').split('\n').map((x) => x.trim()).filter(Boolean)
/** divide os itens, na ordem, em até P partes parecidas (peso = tamanho do texto) */
export function repartir(pesos: number[], P: number): [number, number][] {
  const partes = (cap: number) => { const l: [number, number][] = []; let de = 0, s = 0; pesos.forEach((w, i) => { if (i > de && s + w > cap) { l.push([de, i]); de = i; s = 0 } s += w }); l.push([de, pesos.length]); return l }
  const caps = pesos.flatMap((_, i) => { let s = 0; return pesos.slice(i).map((w) => (s += w)) }).sort((x, y) => x - y)
  for (const c of caps) { if (c < Math.max(...pesos)) continue; const l = partes(c); if (l.length <= P) return l }
  return [[0, pesos.length]]
}
/** cartões em linhas cheias, sem um sozinho embaixo */
const colunas = (q: number) => ({ '--col': q <= 4 ? q : q <= 6 ? 3 : 4 } as React.CSSProperties)
type Slide = { id: string; de: number; ate: number; p: number; P: number; z: number }

/** As mesmas telas do roteiro, já escritas, para os layouts em cena. Lista comprida vira mais de um assunto. */
export function quadrosDaReuniao(d: Apresentacao): Quadro[] {
  const a = d.analise, r = d.reuniao, ids = d.telas?.length ? d.telas : roteiro(a, r).filter((x) => x.ok).map((x) => x.id)
  const tomSit = a.situacao === 'bom' ? 'bom' as const : a.situacao === 'critico' ? 'ruim' as const : 'atencao' as const, sit = { bom: 'Bom', ruim: 'Crítico', atencao: 'Atenção' }[tomSit]
  const urgente = (u?: string) => (u === 'urgente' ? 'ruim' as const : u === 'alta' ? 'atencao' as const : '' as const)
  type It = NonNullable<Quadro['itens']>[number]
  const varios = (id: string, q: Omit<Quadro, 'k' | 'itens'>, l: It[], fim: It[] = []): Quadro[] => { const p = fatiar([...l, ...fim], (x) => x.nome + (x.detalhe ?? '')); return (p.length ? p : [[]]).map((itens, i) => ({ ...q, k: id + i, olho: q.olho + (p.length > 1 ? `, ${i + 1} de ${p.length}` : ''), ...(i ? { apoio: undefined } : {}), itens })) }
  const quadro = (id: string): Quadro[] => {
    switch (id) {
      case 'abertura': return [{ k: id, olho: 'Reunião com os técnicos', titulo: d.nome, curto: 'Abertura', apoio: a.resumo, tom: tomSit, itens: [{ nome: 'situação', valor: sit, tom: tomSit }, ...(a.prazo ? [{ nome: 'prazo', valor: a.prazo }] : []), { nome: 'ações para os técnicos', valor: String(lista(r.acoes).length) }] }]
      case 'numeros': return varios(id, { olho: 'Onde estamos', titulo: 'O quadro de hoje', apoio: r.quadro_atual, tom: tomSit }, lista(a.numeros).map((x) => ({ nome: x.indicador, valor: x.valor })))
      case 'mudou': { const l = lista(a.mudou), s = l.filter((m) => m.direcao === 'melhorou').length, c = l.filter((m) => m.direcao === 'piorou').length
        return varios(id, { olho: 'O que mudou desde a última análise', titulo: `${s} ${s === 1 ? 'melhorou' : 'melhoraram'}, ${c} ${c === 1 ? 'piorou' : 'pioraram'}`, curto: 'O que mudou', tom: c > s ? 'ruim' : c ? 'atencao' : 'bom' }, l.map((m) => ({ nome: m.indicador, valor: m.agora, detalhe: `antes: ${m.antes}`, tom: m.direcao === 'melhorou' ? 'bom' : m.direcao === 'piorou' ? 'ruim' : '' }))) }
      case 'prioridades': return varios(id, { olho: 'Prioridades', titulo: 'Por onde começar', tom: 'atencao' }, [...lista(a.prioridades)].sort((x, y) => x.ordem - y.ordem).map((x) => ({ nome: x.titulo, valor: `${x.ordem}º`, tom: urgente(x.urgencia) })),
        [...(a.impacto?.resolver ? [{ nome: 'Resolvendo', detalhe: a.impacto.resolver, tom: 'bom' as const }] : []), ...(a.impacto?.deixar ? [{ nome: 'Deixando como está', detalhe: a.impacto.deixar, tom: 'ruim' as const }] : [])])
      case 'manter': return [...(lista(r.manter).length ? varios('manter', { olho: 'Dando certo', titulo: 'O que funciona fica', tom: 'bom' }, lista(r.manter).map((t) => ({ nome: t, tom: 'bom' }))) : []), ...(lista(r.corrigir).length ? varios('corrigir', { olho: 'Dando errado', titulo: 'O que trava, sai', tom: 'ruim' }, lista(r.corrigir).map((t) => ({ nome: t, tom: 'ruim' }))) : [])]
      case 'acoes': return varios(id, { olho: 'Ações por técnico', titulo: 'Quem entrega e quando', tom: '' }, lista(r.acoes).map((x) => { const e = lista(d.enviados).find((y) => y.acao === x.acao && y.tecnico === x.tecnico), dd = diasAte(x.prazo, d.em); return { nome: x.tecnico + (e && e.para !== x.tecnico ? `, ${e.para}` : ''), valor: x.prazo, detalhe: x.acao + (e ? ' (comando já enviado)' : ''), tom: dd != null && dd <= 7 ? 'atencao' : '', cmd: [x.tecnico, x.acao, x.prazo] as [string, string, string] } }))
      case 'urgente': { const [um, ...o] = lista(r.nao_esperar).length ? lista(r.nao_esperar) : [a.se_nao_melhorar ?? '']
        return [{ k: id, olho: 'Não pode ficar para depois', titulo: um, curto: 'Não pode esperar', tom: 'ruim', ...(lista(r.nao_esperar).length && a.se_nao_melhorar ? { apoio: `Se não melhorar: ${a.se_nao_melhorar}` } : {}), itens: [...o.map((t) => ({ nome: t, tom: 'ruim' as const })), ...(a.prazo ? [{ nome: 'prazo, antes de virar problema maior', valor: a.prazo, tom: 'atencao' as const }] : [])] }] }
      case 'proxima': return varios(id, { olho: 'Próxima reunião', titulo: 'O que vamos cobrar na próxima', curto: 'Próxima reunião', tom: '', ...(d.proxima ? { apoio: `Já marcada: ${dataHora(d.proxima.quando)}.` } : {}) }, lista(r.cobrar_proxima).map((t) => ({ nome: t })))
    }
    return []
  }
  return ids.flatMap(quadro)
}
/** Abre a apresentação no layout escolhido: a de sempre ou uma das que correm em cena. */
function MostrarApresentacao({ d, fechar }: { d: Apresentacao; fechar: () => void }) {
  const vista = useVistaApres(), [k, setK] = useState(0), quadros = useMemo(() => quadrosDaReuniao(d), [d])
  return vista && quadros.length ? <ApresViva vista={vista} tipo="tecnicos" titulo={d.nome} quadros={quadros} k={k} ir={setK} fechar={fechar} visual={d.visual} /> : <TelaApresentacao d={d} fechar={fechar} />
}

export function TelaApresentacao({ d, fechar }: { d: Apresentacao; fechar: () => void }) {
  const a = d.analise, r = d.reuniao
  const ids = useMemo(() => (d.telas?.length ? d.telas : roteiro(a, r).filter((x) => x.ok).map((x) => x.id)), [d])
  const [n, setN] = useState(0)
  const [auto, setAuto] = useState(false)
  const [estilo, setEstilo] = useState<'C' | 'B'>(d.estilo ?? 'C')
  const [visual, setVisual] = useState<Visual | null>(d.visual ?? null)
  const [jaCheia] = useState(() => Boolean(document.fullscreenElement)) // já estava na tela toda: fechar a apresentação não tira
  const area = useRef<HTMLDivElement>(null), medidor = useRef<HTMLDivElement>(null)
  // dono 23/12: cada tela do roteiro vira 1 ou mais slides, sempre inteiros na tela de quem apresenta (sem rolar)
  const [slides, setSlides] = useState<Slide[]>([])
  const [medir, setMedir] = useState<Record<string, number> | null>(() => ({}))
  const total = useRef(1); total.current = Math.max(1, slides.length)
  const ir = (k: number) => setN(Math.max(0, Math.min(total.current - 1, k)))
  useEffect(() => {
    // a página inteira vai para a tela toda (e não só este quadro), para a janela do Layout aparecer por cima
    if (!jaCheia) void document.documentElement.requestFullscreen?.().catch(() => undefined)
    const tecla = (e: KeyboardEvent) => {
      if (document.querySelector('.ini-veu')) return
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); setN((k) => Math.min(total.current - 1, k + 1)) }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); setN((k) => Math.max(0, k - 1)) }
      if (e.key === 'Escape' && !document.fullscreenElement) fechar()
    }
    addEventListener('keydown', tecla, true)
    return () => { removeEventListener('keydown', tecla, true); if (!jaCheia && document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined) }
  }, [])
  useEffect(() => { if (!auto) return; if (n >= slides.length - 1) { setAuto(false); return } const t = setTimeout(() => setN(n + 1), 10000); return () => clearTimeout(t) }, [auto, n, slides.length])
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
  const resumo = useMemo(() => frasesDe(a.resumo), [a]), atual = useMemo(() => frasesDe(r.quadro_atual), [r])
  const mudou = lista(a.mudou), manter = lista(r.manter), corrigir = lista(r.corrigir), naoEsperar = lista(r.nao_esperar), cobrar = lista(r.cobrar_proxima)
  const prios = [...lista(a.prioridades)].sort((x, y) => x.ordem - y.ordem)
  const urgentes = naoEsperar.length ? naoEsperar : [a.se_nao_melhorar ?? '']

  /** Pedaços de cada tela, na ordem em que aparecem (peso = tamanho do texto): é por eles que uma tela comprida se divide. */
  const pesos = (id: string): number[] => {
    const t = (l: string[]) => l.map((x) => 45 + x.length)
    switch (id) {
      case 'abertura': return [...t(resumo), Math.max(230, t(resumo).reduce((x, y) => x + y, 0))]
      case 'numeros': return [...nums.map(() => 70), ...t(atual)]
      case 'mudou': return mudou.map(() => 100)
      case 'prioridades': return [...t(prios.map((p) => p.titulo)), ...t([a.impacto?.resolver ?? '', a.impacto?.deixar ?? ''])]
      case 'manter': return t([...manter, ...corrigir])
      case 'acoes': return t(acoes.map((x) => x.acao + x.tecnico))
      case 'urgente': return [...t(urgentes).map((w, i) => (i ? w : w * 2 + (naoEsperar.length ? (a.se_nao_melhorar ?? '').length : 0))), ...(a.prazo ? [80] : [])]
      case 'proxima': return [...t(cobrar), 160]
    }
    return [1]
  }

  /** Uma tela do roteiro com os pedaços de `de` até `ate`; `P` = em quantos slides ela se dividiu. */
  const tela = (k: number, { id, de, ate, p, P }: Omit<Slide, 'z'>) => {
    /** os itens da lista que caem neste slide; `ini` = onde a lista começa na contagem de pedaços */
    const corte = <T,>(l: T[], ini = 0) => l.map((x, i) => ({ x, i })).filter(({ i }) => i + ini >= de && i + ini < ate)
    const tem = (i: number) => i >= de && i < ate
    const parte = P > 1 ? ` · ${p + 1} DE ${P}` : ''
    switch (id) {
      case 'abertura': {
        const fr = corte(resumo).map(({ x }) => x).join(' '), quadro = tem(resumo.length)
        return (
          <div className={'apx-ab' + (fr && quadro ? '' : ' so')}>
            <div>
              <div className="apx-sec r">{String(k + 1).padStart(2, '0')} · ABERTURA{parte}</div>
              {p === 0 && <h2 className="r" style={D(1)}>{d.nome}<br /><span>reunião com os técnicos</span></h2>}
              {fr && <p className="r" style={D(2)}>{fr}</p>}
              {quadro && <div className="apx-g3 r" style={D(3)}>
                <div className="apx-pn apx-kp"><h4>SITUAÇÃO</h4><div className={'apx-kv apx-kv-m ' + (sit === 'bom' ? 'up' : sit === 'critico' ? 'dn' : 'orc')}>{sitNome}</div></div>
                {a.prazo && <div className="apx-pn apx-kp b"><h4>PRAZO</h4><div className="apx-kv apx-kv-m">{a.prazo}</div></div>}
                <div className="apx-pn apx-kp g"><h4>AÇÕES</h4><div className="apx-kv apx-kv-m"><Conta v={String(acoes.length)} /> <small>para os técnicos</small></div></div>
              </div>}
            </div>
            {quadro && <div className="apx-anel r" style={D(2)}>
              <svg viewBox="0 0 300 300" aria-hidden="true">
                <g className="gira"><circle cx="150" cy="150" r="146" fill="none" stroke="var(--apx-pb)" strokeDasharray="2 8" /></g>
                <g className="gira2"><circle cx="150" cy="150" r="132" fill="none" stroke="var(--apx-bl)" strokeOpacity=".35" strokeDasharray="60 30 8 30" /></g>
                <circle cx="150" cy="150" r="112" fill="none" stroke="var(--apx-pb)" strokeWidth="14" />
                <circle className="arco" cx="150" cy="150" r="112" fill="none" stroke={`var(--apx-${sit === 'bom' ? 'gr' : sit === 'critico' ? 'rd' : 'or'})`} strokeWidth="14" strokeLinecap="round" transform="rotate(-90 150 150)" style={{ '--p': sit === 'bom' ? 0.85 : sit === 'critico' ? 0.3 : 0.6 } as React.CSSProperties} />
              </svg>
              <div className="cen"><div><small>{nums[0]?.indicador ?? 'SITUAÇÃO'}</small><b>{nums[0] ? <Conta v={nums[0].valor} /> : sitNome}</b><small className="orc">{diaMes(a.em)}</small></div></div>
            </div>}
          </div>
        )
      }
      case 'numeros': {
        const l = corte(nums), fr = corte(atual, nums.length).map(({ x }) => x).join(' ')
        return (
          <>
            {cab(k, 'ONDE ESTAMOS' + parte, <>O quadro <span>de hoje</span></>, [sitNome, sitCor])}
            <div className="apx-corpo">
              {l.length > 0 && <div className="apx-g4" style={colunas(l.length)}>{l.map(({ x, i }) => <div key={i} className={'apx-pn apx-kp r ' + ['b', 'g', '', 'rd'][i % 4]} style={D(i - de + 2)}><h4>{x.indicador}</h4><div className="apx-kv"><Conta v={x.valor} /></div></div>)}</div>}
              {fr && <div className="apx-pn r apx-txt" style={D(l.length + 2)}><h4>QUADRO ATUAL</h4><p>{fr}</p></div>}
            </div>
          </>
        )
      }
      case 'mudou': {
        const sobe = mudou.filter((m) => m.direcao === 'melhorou').length, cai = mudou.filter((m) => m.direcao === 'piorou').length
        return (
          <>
            {cab(k, 'O QUE MUDOU DESDE A ÚLTIMA ANÁLISE' + parte, <>{sobe} {sobe === 1 ? 'melhorou' : 'melhoraram'}. <span>{cai} {cai === 1 ? 'piorou' : 'pioraram'}.</span></>, [a.anterior_em ? `${diaMes(a.anterior_em)} → ${diaMes(a.em)}` : 'COMPARAÇÃO', 'ok'])}
            <div className="apx-corpo"><div className="apx-g4" style={colunas(ate - de)}>{corte(mudou).map(({ x: m, i }) => (
              <div key={i} className={'apx-pn apx-kp r ' + (m.direcao === 'melhorou' ? 'g' : m.direcao === 'piorou' ? 'rd' : 'b')} style={D(i - de + 2)}>
                <h4>{m.indicador}<em className={m.direcao === 'melhorou' ? 'up' : m.direcao === 'piorou' ? 'dn' : ''}>{m.direcao === 'melhorou' ? '▲ MELHOROU' : m.direcao === 'piorou' ? '▼ PIOROU' : '= IGUAL'}</em></h4>
                <div className="apx-kv">{m.agora}</div><div className="apx-ks">antes: {m.antes}</div>
                <div className="apx-seta"><i style={{ width: '38%' }} /><i className={m.direcao === 'melhorou' ? 'up' : m.direcao === 'piorou' ? 'dn' : ''} /></div>
              </div>))}
            </div></div>
          </>
        )
      }
      case 'prioridades': {
        const l = corte(prios), bom = tem(prios.length), ruim = tem(prios.length + 1)
        return (
          <>
            {cab(k, 'PRIORIDADES' + parte, <>Por onde <span>começar</span></>, ['ORDEM DE ATAQUE', 'at'])}
            <div className={'apx-corpo apx-t2' + (l.length && (bom || ruim) ? '' : ' so')}>
              {l.length > 0 && <div className="apx-pn r" style={D(2)}><h4>EM ORDEM</h4>
                {l.map(({ x: p1, i }) => <div key={i} className="apx-pr"><span className={'n ' + urg(p1.urgencia)}>{p1.ordem}</span><b>{p1.titulo}</b><span className={'apx-chip c-' + (p1.urgencia === 'urgente' ? 'cr' : p1.urgencia === 'alta' ? 'at' : 'bl')}>{(p1.urgencia ?? 'normal').toUpperCase()}</span></div>)}
              </div>}
              {(bom || ruim) && <div className="apx-col">
                {bom && <div className="apx-pn apx-kp g r" style={D(3)}><h4>RESOLVENDO</h4><p className="apx-imp">{a.impacto?.resolver}</p></div>}
                {ruim && <div className="apx-pn apx-kp rd r" style={D(4)}><h4>DEIXANDO COMO ESTÁ</h4><p className="apx-imp">{a.impacto?.deixar}</p></div>}
              </div>}
            </div>
          </>
        )
      }
      case 'manter': {
        const m = corte(manter), c = corte(corrigir, manter.length)
        return (
          <>
            {cab(k, 'MANTER E CORRIGIR' + parte, <>O que funciona fica. <span>O que trava, sai.</span></>)}
            <div className={'apx-corpo apx-t5' + (m.length && c.length ? '' : ' so')}>
              {m.length > 0 && <div className="apx-pn apx-kp g r" style={D(2)}><h4>MANTER · DANDO CERTO<em className="up">{manter.length}</em></h4>{m.map(({ x: t, i }) => <div key={i} className="apx-it"><i className="up">✓</i><span>{t}</span></div>)}</div>}
              {c.length > 0 && <div className="apx-pn apx-kp rd r" style={D(3)}><h4>CORRIGIR · DANDO ERRADO<em className="dn">{corrigir.length}</em></h4>{c.map(({ x: t, i }) => <div key={i} className="apx-it"><i className="dn">!</i><span>{t}</span></div>)}</div>}
            </div>
          </>
        )
      }
      case 'acoes': return (
        <>
          {cab(k, 'AÇÕES POR TÉCNICO' + parte, <>Quem entrega <span>e quando</span></>, lista(d.enviados).length ? [`${lista(d.enviados).length} COMANDOS JÁ ENVIADOS`, 'ok'] : ['PRAZOS', 'at'])}
          <div className="apx-corpo"><div className="apx-pn r apx-gt" style={D(2)}>
            <div className="apx-eixo"><span>TÉCNICO</span><span className="dias"><span>HOJE {diaMes(d.em)}</span><span>{diaMes(d.em + maxDias * 864e5 / 2)}</span><span>{diaMes(d.em + maxDias * 864e5)}</span></span><span>PRAZO</span></div>
            {corte(acoes).map(({ x, i }) => {
              const dd = dias[i], u = dd != null && dd <= 7
              const w = dd == null ? 30 + i * 12 : Math.max(10, (dd / maxDias) * 100)
              return (
                <div key={i} className={'apx-gl' + (u ? ' u' : '')}>
                  <div className="qm"><span className="av">{iniciais(enviadoPara(x)?.para ?? x.tecnico)}</span><span><b>{x.tecnico}</b>{enviadoPara(x) && enviadoPara(x)?.para !== x.tecnico && <small className="apx-quem">{enviadoPara(x)?.para}</small>}</span></div>
                  <p className="acm">{x.acao}</p>
                  <div className="tr"><span className="hj" /><i style={{ '--w': Math.min(100, w) + '%', '--d': i - de } as React.CSSProperties} /></div>
                  <div className="st"><b>{x.prazo}</b><small className={u ? 'orc' : 'blc'}>{u ? 'URGENTE' : dd == null ? '' : `${dd} DIAS`}</small>{enviadoPara(x) && <small className="apx-env-chip">✓ ENVIADO</small>}</div>
                </div>
              )
            })}
          </div></div>
        </>
      )
      case 'urgente': {
        const l = corte(urgentes), um = l.find(({ i }) => i === 0), outros = l.filter(({ i }) => i > 0), prazo = Boolean(a.prazo) && tem(urgentes.length)
        return (
          <>
            {cab(k, 'NÃO PODE FICAR PARA DEPOIS' + parte, <></>, ['CRÍTICO', 'cr'])}
            <div className={'apx-corpo apx-t7' + (um && (outros.length || prazo) ? '' : ' so')}>
              {um && <div className="apx-alr r" style={D(1)}><span className="apx-chip c-cr">PRIORIDADE 1</span><p className="big">{um.x}</p>{naoEsperar.length > 0 && a.se_nao_melhorar && <p className="sm">Se não melhorar: {a.se_nao_melhorar}</p>}</div>}
              {(outros.length > 0 || prazo) && <div className="apx-col">
                {outros.map(({ x: t, i }) => <div key={i} className="apx-pn apx-kp rd r" style={D(i - de + 2)}><h4>TAMBÉM NÃO PODE ESPERAR</h4><p className="apx-imp">{t}</p></div>)}
                {prazo && <div className="apx-pn apx-kp r" style={D(5)}><h4>PRAZO</h4><div className="apx-kv apx-kv-m orc">{a.prazo}</div><div className="apx-ks">antes de virar problema maior</div></div>}
              </div>}
            </div>
          </>
        )
      }
      case 'proxima': {
        const l = corte(cobrar), data = tem(cobrar.length)
        const fim = p === P - 1 && <div className="apx-fim"><button className="p" onClick={() => setN(0)}>Passar de novo</button><button onClick={fechar}>Sair da apresentação</button></div>
        return (
          <>
            {cab(k, 'PRÓXIMA REUNIÃO' + parte, <>O que vamos <span>cobrar na próxima</span></>)}
            <div className={'apx-corpo apx-t8' + (l.length && data ? '' : ' so')}>
              {l.length > 0 && <div className="apx-pn r" style={D(2)}><h4>VAMOS COBRAR<em>{cobrar.length} ENTREGAS</em></h4>
                <div className="apx-ck">{l.map(({ x: t, i }) => <div key={i}><i /><span>{t}</span></div>)}</div>
                {fim}
              </div>}
              {data && (d.proxima ? (
                <div className="apx-pn apx-kp r apx-data" style={D(3)}><h4>PRÓXIMA REUNIÃO · JÁ MARCADA</h4><div className="dia">{new Date(d.proxima.quando).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit' })}</div><div className="mes">{new Date(d.proxima.quando).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', month: 'long' }).toUpperCase()} · {new Date(d.proxima.quando).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' })}</div><p>Já está na agenda de quem recebeu comando, com a pauta do que vamos cobrar.</p>{!l.length && fim}</div>
              ) : (
                <div className="apx-pn apx-kp r apx-data" style={D(3)}><h4>APRESENTAÇÃO CRIADA</h4><div className="dia">{new Date(d.em).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit' })}</div><div className="mes">{new Date(d.em).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', month: 'long', year: 'numeric' }).toUpperCase()}</div><p>Fica guardada em Apresentações salvas.</p>{!l.length && fim}</div>
              ))}
            </div>
          </>
        )
      }
    }
    return null
  }

  const partesDe = (id: string, P: number): Omit<Slide, 'z'>[] => { const l = repartir(pesos(id), P); return l.map(([de, ate], p) => ({ id, de, ate, p, P: l.length })) }
  const emTeste = medir ? ids.flatMap((id) => partesDe(id, medir[id] ?? 1)) : []
  // mede tudo antes de mostrar: diminui até o menor tamanho que ainda se lê e, se não couber, divide a tela em mais um slide
  useLayoutEffect(() => {
    const el = area.current, m = medidor.current
    if (!medir || !el || !m) return
    const c = getComputedStyle(el), W = el.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), H = el.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom)
    if (W <= 0 || H <= 0) return
    const min = H < 420 ? 0.75 : 0.8, max = maximoDaTela(W, H)
    const med = emTeste.map((s, i) => ({ s, ...medirCabe(m.children[i] as HTMLElement, W, H, min, max) }))
    const mais = { ...medir }
    let falta = false
    for (const id of ids) if (med.some((x) => x.s.id === id && !x.cabe) && (medir[id] ?? 1) < pesos(id).length) { mais[id] = (medir[id] ?? 1) + 1; falta = true }
    if (falta) { setMedir(mais); return }
    // um pedaço sozinho que ainda não coube (texto enorme) diminui o quanto precisar: cortar ou rolar, nunca
    med.forEach((x, i) => { if (!x.cabe) x.z = medirCabe(m.children[i] as HTMLElement, W, H, 0.2, min).z })
    const novos = med.map((x) => ({ ...x.s, z: Math.min(...med.filter((y) => y.s.id === x.s.id).map((y) => y.z)) }))
    // virou o celular ou mudou o tamanho da janela: continua no mesmo assunto
    const eu = slides[n]
    if (eu) setN(Math.max(0, novos.findIndex((x) => x.id === eu.id && eu.de >= x.de && eu.de < x.ate)))
    setSlides(novos); setMedir(null)
  }, [medir])
  const remedir = useCallback(() => setMedir({}), [])
  // outra letra muda o tamanho das coisas: mede de novo
  const vestir = (v: Visual | null) => { setVisual(v); remedir() }
  useEffect(() => {
    const el = area.current
    if (!el) return
    let t = 0, tam = `${el.clientWidth}x${el.clientHeight}`
    const o = new ResizeObserver(() => { const x = `${el.clientWidth}x${el.clientHeight}`; if (x === tam) return; tam = x; clearTimeout(t); t = window.setTimeout(remedir, 120) })
    o.observe(el)
    if (document.fonts && document.fonts.status !== 'loaded') void document.fonts.ready.then(remedir)
    return () => { clearTimeout(t); o.disconnect() }
  }, [remedir])
  return (
    <div className="apx" data-m={estilo} {...atributos(visual)} role="dialog" aria-modal="true" aria-label={'Apresentação: ' + d.nome}
      onTouchStart={(e) => { x0.current = e.touches[0].clientX }}
      onTouchEnd={(e) => { if (x0.current == null) return; const dx = e.changedTouches[0].clientX - x0.current; if (Math.abs(dx) > 60) ir(n + (dx < 0 ? 1 : -1)); x0.current = null }}>
      <div className="apx-fx" /><div className="apx-varre" />
      <div className="apx-prog" style={{ width: ((n + 1) / total.current) * 100 + '%' }} />
      <div className="apx-hud"><span>NOSSO TIME · ANÁLISE DO TIME</span><span className="rel">{d.nome.toUpperCase()} · {dataHora(d.em)}</span><span className="vivo"><i />AO VIVO</span></div>
      <div ref={area} className="apx-tela apx-area" aria-hidden="true" />
      {medir && <div ref={medidor} className="apx-med" aria-hidden="true" inert>{emTeste.map((s, k) => <div key={k} className="apx-cabe">{tela(k, s)}</div>)}</div>}
      {slides.map((s, k) => <section key={s.id + s.de} className={'apx-tela' + (k === n ? ' on' : '')} aria-hidden={k !== n}>{k === n && <div className="apx-cabe" style={estiloCabe(s.z)}>{tela(k, s)}</div>}</section>)}
      <nav className="apx-ctl" aria-label="Controles da apresentação">
        <button onClick={() => ir(n - 1)} aria-label="Tela anterior"><Icone n="voltar" t={18} /></button>
        <button onClick={() => ir(n + 1)} aria-label="Próxima tela" className="vira"><Icone n="voltar" t={18} /></button>
        <button onClick={() => setAuto(!auto)} aria-label={auto ? 'Pausar' : 'Passar sozinha'}><Icone n={auto ? 'pausa' : 'play'} t={16} /><span className="tx">{auto ? 'Pausar' : 'Passar sozinha'}</span></button>
        <BotaoLayoutApres /><FazerDiferente tipo="tecnicos" visual={visual} mudar={vestir} />
        {!visual && <button onClick={() => setEstilo(estilo === 'C' ? 'B' : 'C')}><span className="tx">{estilo === 'C' ? 'Versão clara' : 'Sala de comando'}</span><span className="tx-c">{estilo === 'C' ? 'Clara' : 'Escura'}</span></button>}
        <div className="pts">{slides.map((s, k) => <i key={s.id + s.de} className={k === n ? 'on' : ''} />)}</div>
        <span className="cont">{String(n + 1).padStart(2, '0')} / {String(total.current).padStart(2, '0')}</span>
        <button onClick={fechar} aria-label="Sair da apresentação"><Icone n="fechar" t={18} /><span className="tx">Sair</span></button>
        <Ajuda chave="g3-apx-controles" />
      </nav>
    </div>
  )
}
