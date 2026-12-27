import { useEffect, useRef, useState } from 'react'
import { Ajuda } from './Ajuda'
import { onValue, ref, set } from 'firebase/database'
import { auth, db, INST, ORG } from '../lib/firebase'
import { numBR } from '../lib/numero'
import { anotarNucleo } from '../lib/dados'
import { Icone } from '../icones'
import type { NumeroLido } from '../lib/numerosMeta'

/*
 * Sugestão 22 (dono escolheu a opção A em 14/12): metas da Prefeitura (ou do Governo) em cima dos dados públicos.
 * Um quadro "Metas" na grade dos Dados abre esta página: um cartão por meta, com o número de hoje (das coletas
 * automáticas), a meta, a barra do caminho com a marca de onde devia estar hoje e quanto falta. As atrasadas vêm primeiro.
 * Guarda em instituicoes_extensoes/{inst}/metas/{indicador} (regras em scripts/regras.mjs). Nunca se apaga: "tirar" grava tirada_em.
 */

/** dados que o painel de Dados já lê (só o que vira meta) */
export type DadosMetas = {
  ed?: { cidade?: { ideb?: { iniciais?: number; finais?: number; medio?: number }; rendimento?: { aprovacao?: number | null; reprovacao?: number | null; abandono?: number | null } | null; distorcao?: { fundamental?: number | null } | null } } | null
  pn?: { cobertura?: Record<string, { nome: string; cobertura: number | null }> } | null
  sc?: { minimos?: { saude?: { aplicado: number } | null; educacao?: { aplicado: number } | null; fundeb?: { aplicado: number } | null }; pessoal?: { pct?: number } | null } | null
  alfa?: { valor?: number } | null
  /** todos os outros assuntos (src/lib/numerosMeta.ts) */
  nums?: NumeroLido[]
}
export type Indicador = { id: string; area: string | null; /** número de mais de uma pasta */ areas?: string[]; grupo: string; fonte: string; painel: string; nome: string; curto: string; u: '' | '%' | 'un' | 'R$'; coisa?: [string, string]; livre?: boolean; casas: number; sentido: 'subir' | 'descer'; atual: number | null }
/** O número é desta pasta? (area null = Gabinete, vê todas) */
export const daPasta = (i: Pick<Indicador, 'area' | 'areas'>, area: string | null) => area == null || i.area === area || Boolean(i.areas?.includes(area))
export type MetaSalva = { meta: number; ate: number; base: number; desde: number; por: string; em: number; org?: string; tirada_em?: number }

const n0 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
/** id seguro para o banco: só letras minúsculas, números e _ */
export const idSeguro = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50)

/** Os números que podem ganhar meta, com o valor de hoje lido das coletas. area = pasta (null = só o Gabinete). */
export function indicadoresDeMeta(d: DadosMetas): Indicador[] {
  const c = d.ed?.cidade, r = c?.rendimento
  const ed = (id: string, nome: string, curto: string, atual: unknown, u: '' | '%', sentido: 'subir' | 'descer'): Indicador =>
    ({ id, area: 'educacao', grupo: 'Educação', fonte: 'INEP', painel: 'educacao', nome, curto, u, casas: 1, sentido, atual: n0(atual) })
  const lista: Indicador[] = [
    ed('ideb_iniciais', 'IDEB dos anos iniciais', 'IDEB iniciais', c?.ideb?.iniciais, '', 'subir'),
    ed('ideb_finais', 'IDEB dos anos finais', 'IDEB finais', c?.ideb?.finais, '', 'subir'),
    ed('ideb_medio', 'IDEB do ensino médio', 'IDEB médio', c?.ideb?.medio, '', 'subir'),
    ed('aprovacao', 'Aprovação no fundamental', 'Aprovação', r?.aprovacao, '%', 'subir'),
    ed('reprovacao', 'Reprovação no fundamental', 'Reprovação', r?.reprovacao, '%', 'descer'),
    ed('abandono', 'Abandono no fundamental', 'Abandono', r?.abandono, '%', 'descer'),
    ed('distorcao', 'Distorção idade-série no fundamental', 'Distorção idade-série', c?.distorcao?.fundamental, '%', 'descer'),
    { id: 'alfabetizacao', area: 'educacao', grupo: 'Educação', fonte: 'IBGE', painel: 'ibge', nome: 'Alfabetização (15 anos ou mais)', curto: 'Alfabetização', u: '%', casas: 1, sentido: 'subir', atual: n0(d.alfa?.valor) },
    ...Object.entries(d.pn?.cobertura ?? {}).map(([k, v]): Indicador => ({ id: 'vacina_' + idSeguro(k), area: 'saude', grupo: 'Saúde', fonte: 'PNI', painel: 'datasus2', nome: `Vacina ${v.nome}`, curto: v.nome, u: '%', casas: 1, sentido: 'subir', atual: n0(v.cobertura) })),
    { id: 'aplicado_saude', area: 'saude', grupo: 'Saúde', fonte: 'Siconfi', painel: 'siconfi', nome: 'Receita própria aplicada em Saúde', curto: 'Aplicado em Saúde', u: '%', casas: 1, sentido: 'subir', atual: n0(d.sc?.minimos?.saude?.aplicado) },
    { id: 'aplicado_ensino', area: 'educacao', grupo: 'Educação', fonte: 'Siconfi', painel: 'siconfi', nome: 'Receita aplicada no ensino (MDE)', curto: 'Aplicado no ensino', u: '%', casas: 1, sentido: 'subir', atual: n0(d.sc?.minimos?.educacao?.aplicado) },
    { id: 'fundeb_salarios', area: 'educacao', grupo: 'Educação', fonte: 'Siconfi', painel: 'siconfi', nome: 'FUNDEB nos salários dos profissionais', curto: 'FUNDEB nos salários', u: '%', casas: 1, sentido: 'subir', atual: n0(d.sc?.minimos?.fundeb?.aplicado) },
    { id: 'pessoal', area: null, grupo: 'Contas', fonte: 'Siconfi', painel: 'siconfi', nome: 'Despesa com pessoal', curto: 'Despesa com pessoal', u: '%', casas: 1, sentido: 'descer', atual: n0(d.sc?.pessoal?.pct) },
    ...(d.nums ?? []).map(({ areas, no: _no, conta: _conta, ...n }): Indicador => ({ ...n, area: areas?.[0] ?? null, ...(areas && areas.length > 1 ? { areas } : {}) })),
  ]
  return lista
}

export type Situacao = 'ok' | 'rumo' | 'atras' | 'sem'
/** Caminho feito (0 a 1), quanto do prazo passou (0 a 1), situação e quanto falta. "No rumo" = o caminho acompanha o tempo. */
export function contaMeta(m: Pick<MetaSalva, 'meta' | 'ate' | 'base' | 'desde'>, atual: number | null, sentido: 'subir' | 'descer', agora = Date.now()) {
  const fim = new Date(m.ate, 11, 31, 23, 59).getTime()
  const tempo = Math.max(0, Math.min(1, (agora - m.desde) / Math.max(1, fim - m.desde)))
  if (atual == null) return { p: 0, tempo, sit: 'sem' as Situacao, falta: null }
  const total = sentido === 'subir' ? m.meta - m.base : m.base - m.meta
  const feito = sentido === 'subir' ? atual - m.base : m.base - atual
  const chegou = sentido === 'subir' ? atual >= m.meta : atual <= m.meta
  const p = chegou ? 1 : Math.max(0, Math.min(1, total > 0 ? feito / total : 0))
  const sit: Situacao = chegou ? 'ok' : p >= tempo - 0.06 ? 'rumo' : 'atras'
  return { p, tempo, sit, falta: Math.abs(m.meta - atual) }
}
export const SIT: Record<Situacao, string> = { ok: 'Alcançada', rumo: 'No rumo', atras: 'Atrasada', sem: 'Sem dado' }
export const ORDEM: Record<Situacao, number> = { atras: 0, rumo: 1, sem: 2, ok: 3 }
const num = (i: Pick<Indicador, 'casas'>, v: number) => numBR(v, { minimumFractionDigits: i.casas, maximumFractionDigits: i.casas })
type Medida = Pick<Indicador, 'u' | 'casas'>
export const fmt = (i: Medida, v: number) => (i.u === 'R$' ? 'R$ ' : '') + num(i, v) + (i.u === '%' ? '%' : '')
const pontos = (i: Medida & Pick<Indicador, 'coisa'>, d: number) => {
  if (i.u === 'R$') return fmt(i, d)
  const um = Math.abs(d - 1) < 1e-9, nome = i.coisa ?? (i.u ? ['ponto percentual', 'pontos percentuais'] : ['ponto', 'pontos'])
  return `${num(i, d)} ${nome[um ? 0 : 1]}`
}
/** De quanto em quanto a meta anda: contagem grande anda em passos grandes (312 mil anda de 10 em 10 mil). */
export const passoDe = (i: Pick<Indicador, 'u' | 'casas' | 'atual'>) => (i.casas ? 10 ** -i.casas : i.u === 'un' || i.u === 'R$' ? Math.max(1, 10 ** (Math.floor(Math.log10(Math.max(1, Math.abs(i.atual ?? 0)))) - 1)) : 1)
/** Meta sugerida: 5 passos à frente de hoje; em contagem, uns 10%. Nunca abaixo de zero. */
export const sugerida = (i: Indicador) => {
  const p = passoDe(i), a = i.atual ?? 0, lado = i.sentido === 'subir' ? 1 : -1
  const v = i.casas ? a + 5 * p * lado : Math.round((a + Math.max(p, Math.abs(a) * 0.1) * lado) / p) * p
  return Math.max(0, Number(v.toFixed(i.casas)))
}
/** "falta subir 0,5 ponto até 2027" · "chegou em 6,0" */
export function fraseMeta(i: Indicador, m: MetaSalva) {
  const c = contaMeta(m, i.atual, i.sentido)
  if (c.sit === 'sem') return 'aguardando a próxima coleta'
  if (c.sit === 'ok') return `chegou em ${fmt(i, m.meta)}`
  return `${i.sentido === 'subir' ? 'falta subir' : 'falta baixar'} ${pontos(i, c.falta!)} até ${m.ate}`
}

/** Metas gravadas (as tiradas ficam de fora). */
export function useMetas() {
  const [v, setV] = useState<Record<string, MetaSalva> | null | undefined>(undefined)
  useEffect(() => onValue(ref(db, `instituicoes_extensoes/${INST}/metas`), (s) => setV((s.val() as Record<string, MetaSalva> | null) ?? null), () => setV(null)), [])
  if (!v) return v
  return Object.fromEntries(Object.entries(v).filter(([, m]) => m && typeof m.meta === 'number' && !m.tirada_em))
}
/** Linha do quadro na grade: "3 metas · 1 atrasada" */
export function statusMetas(metas: Record<string, MetaSalva> | null | undefined, ind: Indicador[]) {
  if (metas === undefined) return 'carregando'
  const l = ind.filter((i) => metas?.[i.id])
  if (!l.length) return 'nenhuma meta ainda'
  const atras = l.filter((i) => contaMeta(metas![i.id], i.atual, i.sentido).sit === 'atras').length
  return `${l.length} ${l.length === 1 ? 'meta' : 'metas'} · ${atras ? `${atras} ${atras === 1 ? 'atrasada' : 'atrasadas'}` : 'nenhuma atrasada'}`
}

function Trilha({ p, tempo, sit }: { p: number; tempo: number; sit: Situacao }) {
  const [w, setW] = useState(0)
  useEffect(() => { const x = requestAnimationFrame(() => setW(p)); return () => cancelAnimationFrame(x) }, [p])
  return (
    <div className={'mt-trilha ' + sit} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)} aria-label={`${Math.round(p * 100)}% do caminho até a meta`}>
      <i style={{ width: `${Math.max(3, w * 100)}%` }} />
      {sit !== 'ok' && sit !== 'sem' && <s style={{ left: `${tempo * 100}%` }} title="Onde a meta devia estar hoje" />}
    </div>
  )
}

/** Folha de baixo (centro no computador) para pôr, mudar ou tirar uma meta. */
export function FolhaMeta({ ind, metas, inicial, pasta, fechar }: { ind: Indicador[]; metas: Record<string, MetaSalva>; inicial?: string; pasta: boolean; fechar: (aviso?: string) => void }) {
  // o que já está em zero e só pode baixar não tem para onde ir
  const livres = ind.filter((i) => i.atual != null && (metas[i.id] || i.sentido === 'subir' || i.atual > 0))
  const [id, setId] = useState(inicial ?? livres.find((i) => !metas[i.id])?.id ?? livres[0]?.id ?? '')
  const i = livres.find((x) => x.id === id) ?? ind.find((x) => x.id === id)
  const passo = i ? passoDe(i) : 1
  const sugestao = (x: Indicador) => metas[x.id]?.meta ?? sugerida(x)
  const [v, setV] = useState(i ? sugestao(i) : 0)
  const [texto, setTexto] = useState<string | null>(null)
  const ANO = new Date().getFullYear()
  const [ate, setAte] = useState(i ? (metas[i.id]?.ate ?? ANO + 1) : ANO + 1)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const caixa = useRef<HTMLDivElement>(null)
  // foco entra na folha uma vez e volta para o botão que a abriu; Esc fecha (fechar muda a cada render: vai por ref)
  const fecharRef = useRef(fechar)
  fecharRef.current = fechar
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    caixa.current?.focus()
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') fecharRef.current() }
    addEventListener('keydown', k)
    return () => { removeEventListener('keydown', k); antes?.focus?.() }
  }, [])
  if (!i) return null
  const trocar = (n: string) => { const x = ind.find((y) => y.id === n)!; setId(n); setV(sugestao(x)); setTexto(null); setAte(metas[n]?.ate ?? ANO + 1); setErro('') }
  const mexe = (d: number) => { setTexto(null); setV((x) => Math.max(0, Number((x + d * passo).toFixed(i.casas)))) }
  const atual = i.atual ?? 0
  const errado = i.atual != null && (i.sentido === 'subir' ? v <= atual : v >= atual)
  const fora = i.u === '%' && !i.livre && v > 100
  const anos = ate - ANO + 1
  const gravar = async (tirar = false) => {
    const uid = auth.currentUser?.uid
    if (!uid || salvando) return
    setSalvando(true); setErro('')
    const antes = metas[i.id]
    const m: MetaSalva = { meta: tirar ? antes.meta : v, ate: tirar ? antes.ate : ate, base: antes && !tirar ? antes.base : atual, desde: antes && !tirar ? antes.desde : Date.now(), por: uid, em: Date.now(), ...(pasta ? { org: ORG } : antes?.org ? { org: antes.org } : {}), ...(tirar ? { tirada_em: Date.now() } : {}) }
    try {
      // a regra do Secretário confere a secretaria dele em nucleos/{uid}/org: garante o registro antes de gravar
      if (pasta) await anotarNucleo(uid)
      await set(ref(db, `instituicoes_extensoes/${INST}/metas/${i.id}`), m)
      fechar(tirar ? `Meta de ${i.curto} tirada.` : `Meta salva: ${i.curto} em ${fmt(i, v)} até ${ate}.`)
    } catch {
      setErro(pasta ? 'Não deu para salvar. O Secretário põe meta só da pasta dele, e não muda a que o Gabinete pôs.' : 'Não deu para salvar agora. Confira a conexão e tente de novo.')
      setSalvando(false)
    }
  }
  const grupos = [...new Set(livres.map((x) => x.grupo))]
  return (
    <div className="mt-fundo" onClick={() => fechar()}>
      <div className="mt-folha" role="dialog" aria-modal="true" aria-labelledby="mt-folha-t" tabIndex={-1} ref={caixa} onClick={(e) => e.stopPropagation()}>
        <span className="mt-pega" aria-hidden="true" />
        <div className="mt-folha-cab"><Icone n="alvo" t={20} /><b id="mt-folha-t">{inicial ? 'Mudar a meta' : 'Nova meta'}</b><button className="dp-bt" aria-label="Fechar" onClick={() => fechar()}><Icone n="fechar" t={18} /></button></div>
        {!inicial && <>
          <p className="mt-rot">Assunto</p>
          <div className="dp-chips mt-assuntos" role="radiogroup" aria-label="Assunto">{grupos.map((g) => <button key={g} role="radio" aria-checked={g === i.grupo} className={g === i.grupo ? 'on' : ''} onClick={() => { if (g !== i.grupo) trocar((livres.find((x) => x.grupo === g && !metas[x.id]) ?? livres.find((x) => x.grupo === g)!).id) }}>{g}</button>)}</div>
          <div className="mt-grupo">
            <small id="mt-g">Número de {i.grupo}</small>
            <div className="dp-chips" role="radiogroup" aria-labelledby="mt-g">{livres.filter((x) => x.grupo === i.grupo).map((x) => <button key={x.id} role="radio" aria-checked={x.id === id} className={x.id === id ? 'on' : ''} onClick={() => trocar(x.id)}>{x.curto}{metas[x.id] && <i className="mt-ja"> · tem meta</i>}</button>)}</div>
          </div>
        </>}
        <div className="mt-hoje"><span><small>{i.nome}</small><b>{i.atual != null ? `Hoje ${fmt(i, atual)}` : 'Aguardando a coleta'}</b></span><small>{i.fonte} · {i.sentido === 'subir' ? 'quanto maior, melhor' : 'quanto menor, melhor'}</small></div>
        <p className="mt-rot" id="mt-valor-r">Chegar em</p>
        <div className="mt-passo">
          <button aria-label="Diminuir a meta" onClick={() => mexe(-1)}>−</button>
          <label>{i.u === 'R$' && <em>R$</em>}<input inputMode="decimal" aria-labelledby="mt-valor-r" style={{ width: `${Math.max(5.5, num(i, Math.max(v, atual)).length + 0.5)}ch` }} value={texto ?? numBR(v, { minimumFractionDigits: i.casas, maximumFractionDigits: i.casas })}
            onChange={(e) => { setTexto(e.target.value); const n = Number(e.target.value.replace(/\./g, '').replace(',', '.')); if (e.target.value.trim() && Number.isFinite(n)) setV(n) }}
            onBlur={() => setTexto(null)} />{i.u && i.u !== 'R$' && <em>{i.coisa ? i.coisa[1] : i.u}</em>}</label>
          <button aria-label="Aumentar a meta" onClick={() => mexe(1)}>+</button>
        </div>
        <p className="mt-rot" id="mt-ate-r">Até o fim de</p>
        <div className="dp-chips" role="radiogroup" aria-labelledby="mt-ate-r">{[ANO, ANO + 1, ANO + 2, ANO + 3].map((a) => <button key={a} role="radio" aria-checked={a === ate} className={a === ate ? 'on' : ''} onClick={() => setAte(a)}>{a}</button>)}</div>
        <p className={'mt-conta' + (errado || fora ? ' ruim' : '')} aria-live="polite">
          {fora ? 'A meta não passa de 100%.' : errado ? `Para ${i.sentido === 'subir' ? 'subir' : 'baixar'}, a meta precisa ser ${i.sentido === 'subir' ? 'maior' : 'menor'} que hoje (${fmt(i, atual)}).` : `${i.sentido === 'subir' ? 'Subir' : 'Baixar'} ${pontos(i, Math.abs(v - atual))} em ${anos <= 1 ? 'menos de um ano' : `${anos} anos`}.`}
        </p>
        {erro && <p className="mt-conta ruim" role="alert">{erro}</p>}
        <button className="primario mt-salvar" disabled={errado || fora || salvando} onClick={() => void gravar()}>{salvando ? 'Salvando…' : 'Salvar meta'}</button>
        {inicial && metas[i.id] && <button className="mt-tirar" disabled={salvando} onClick={() => void gravar(true)}>Tirar esta meta</button>}
        <p className="mt-quem">{pasta ? 'Você põe metas da sua pasta. O Prefeito e o Gabinete veem todas.' : 'Prefeito e Gabinete põem metas para todas as pastas. Cada secretário põe as da sua pasta.'}</p>
      </div>
    </div>
  )
}

/**
 * Página "Metas" dos Dados públicos. pode: 'todas' (Prefeito, Vice, Gabinete, super secretaria, dono), 'pasta' (Secretário,
 * só as da área dele) ou null (só olha). area = pasta de quem vê (null = vê todas).
 */
export function PainelMetas({ dados, area, pode, governo, abrir }: { dados: DadosMetas; area: string | null; pode: 'todas' | 'pasta' | null; governo: boolean; abrir: (painel: string) => void }) {
  const metas = useMetas()
  const [folha, setFolha] = useState<{ id?: string } | null>(null)
  const [aviso, setAviso] = useState('')
  useEffect(() => { if (!aviso) return; const x = setTimeout(() => setAviso(''), 3500); return () => clearTimeout(x) }, [aviso])
  if (metas === undefined) return null
  const ind = indicadoresDeMeta(dados).filter((i) => daPasta(i, area))
  const editaveis = pode === 'todas' ? ind : pode === 'pasta' ? ind.filter((i) => !metas?.[i.id] || metas[i.id].org === ORG) : []
  const lista = ind.filter((i) => metas?.[i.id]).map((i) => ({ i, m: metas![i.id], c: contaMeta(metas![i.id], i.atual, i.sentido) })).sort((a, b) => ORDEM[a.c.sit] - ORDEM[b.c.sit] || a.i.nome.localeCompare(b.i.nome, 'pt-BR'))
  const n = (s: Situacao) => lista.filter((x) => x.c.sit === s).length
  const quem = governo ? 'do Governo' : 'da Prefeitura'
  return (
    <section className="bloco dp-card dp-pagina mt-pag">
      <div className="mt-pag-cab">
        <div className="dp-tit"><b>Metas {quem}</b><small>o que a gestão quer alcançar, medido com os dados oficiais</small></div>
        {editaveis.some((i) => i.atual != null) && <button className="primario mt-nova" onClick={() => setFolha({})}><Icone n="mais" t={18} />Nova meta<Ajuda chave="g5-meta-nova" /></button>}
      </div>
      {lista.length > 0 && <div className="mt-resumo">
        <div className="atras"><b>{n('atras')}</b><span>{n('atras') === 1 ? 'atrasada' : 'atrasadas'}</span></div>
        <div className="rumo"><b>{n('rumo')}</b><span>no rumo</span></div>
        <div className="ok"><b>{n('ok')}</b><span>{n('ok') === 1 ? 'alcançada' : 'alcançadas'}</span></div>
      </div>}
      {!lista.length && <p className="dp-breve"><Icone n="alvo" t={16} /><span>{pode ? 'Nenhuma meta ainda. Toque em Nova meta e escolha um número dos Dados: o app mostra quanto falta e avisa aqui quando o ritmo não dá para chegar no prazo.' : `Nenhuma meta ainda. As metas ${quem} aparecem aqui quando o Gabinete ou o secretário da pasta puserem.`}</span></p>}
      <div className="mt-cartoes">
        {lista.map(({ i, m, c }) => (
          <article key={i.id} className={'mt-cartao ' + c.sit}>
            <button className="mt-cartao-ab" onClick={() => abrir(i.painel)} aria-label={`${i.nome}: hoje ${i.atual != null ? fmt(i, i.atual) : 'sem dado'}, meta ${fmt(i, m.meta)} até ${m.ate}, ${SIT[c.sit]}. Abrir o painel`}>
              <span className="mt-cartao-t"><small>{i.grupo.toUpperCase()} · {i.fonte}</small><b>{i.nome}</b></span>
              <em className={'mt-sit ' + c.sit}>{SIT[c.sit]}</em>
              <span className="mt-num"><b>{i.atual != null ? fmt(i, i.atual) : '–'}</b><i aria-hidden="true">→</i><span>{fmt(i, m.meta)}<small>meta até {m.ate}</small></span></span>
              <Trilha p={c.p} tempo={c.tempo} sit={c.sit} />
              <small className="mt-falta">{fraseMeta(i, m)}{c.sit === 'atras' ? ' · abaixo do ritmo' : ''}</small>
            </button>
            {editaveis.some((x) => x.id === i.id) && <button className="mt-lapis" aria-label={`Mudar a meta de ${i.curto}`} onClick={() => setFolha({ id: i.id })}><Icone n="lapis" t={16} /></button>}
          </article>
        ))}
      </div>
      {lista.length > 0 && <p className="dp-data"><Icone n="relogio" t={13} /><span>Os números de hoje vêm das coletas automáticas de cada fonte. A marca fina na barra é onde a meta devia estar hoje.</span></p>}
      {folha && metas !== undefined && <FolhaMeta ind={editaveis} metas={metas ?? {}} inicial={folha.id} pasta={pode === 'pasta'} fechar={(a) => { setFolha(null); if (a) setAviso(a) }} />}
      {aviso && <p className="mt-aviso" role="status">{aviso}</p>}
    </section>
  )
}
