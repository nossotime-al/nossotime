/*
 * Recursos federais (pedido do dono 11/12): dinheiro da União que chega à cidade ou ao estado, separado por assunto
 * como a Saúde (cartões; cada um abre em tela cheia só dele). Ordem combinada: saúde primeiro (páginas 4 e 5), depois
 * IBGE, Emendas (ganha "para as cidades do estado" no governo), Siconfi, Repasses, Educação, Assistência e, em seguida, uma
 * página para cada assunto federal: Transferências da União (Saúde, Educação, Assistência Social, outros repasses),
 * Convênios federais (em vigor, prazo de prestação de contas, por ministério, cidades do estado) e Benefícios federais
 * (Bolsa Família, BPC, Pé-de-Meia, Gás do Povo, Garantia-Safra, Seguro-Defeso; mapa no estado). O número da página sai
 * da lista FONTES de DadosTela; o secretário vê só as páginas e os cartões da pasta dele.
 * Lê o que functions/federal.js guarda em instituicoes_extensoes/{inst}/indicadores. Sem IA na tela (a análise é pelo BotoesAnalise).
 * Usa só as classes que já existem em dados-publicos.css (dp-*), mais o mapa (dp-mapa*).
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Desatualizado, type ComFalha } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'
import { numBR } from '../lib/numero'
import { BotoesAnalise } from './AnaliseIA'

const reais = (v: number) => numBR(v || 0, { style: 'currency', currency: 'BRL', notation: Math.abs(v) >= 1e5 ? 'compact' : 'standard', maximumFractionDigits: Math.abs(v) >= 1e5 ? 1 : 0 })
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const diaIso = (iso?: string) => (iso ? iso.split('-').reverse().join('/') : '')
const Data = ({ em, fonte, d }: { em?: number; fonte?: string; d?: ComFalha }) => <><Referente d={d as Record<string, unknown>} /><p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado em {dia(em)} · {fonte}</span></p><Desatualizado d={d} /></>
const Aguarda = ({ o }: { o: string }) => <p className="dica">{o} aparecem aqui depois da primeira coleta automática (todo dia às 6h).</p>

type Comum = { coletado_em?: number; fonte?: string; erro?: string; aviso?: string; parcial?: boolean }
type Cidade = { codigo: string; nome: string; valor: number }

/* ------------------------------------------------------------------ cartões no modelo da Saúde */
type Cartao = { k: string; nome: string; sigla: string; icone: string; st: string }
function Cartoes({ itens, abrir }: { itens: Cartao[]; abrir: (k: string) => void }) {
  return (
    <div className="dp-cartoes">
      {itens.map((c) => (
        <button key={c.k} className="dp-cartao" onClick={() => abrir(c.k)}>
          <span className="dp-cartao-topo"><Icone n={c.icone} t={20} /><small>{c.sigla}</small></span>
          <b>{c.nome}</b>
          <span className="dp-cartao-st">{c.st}</span>
          <span className="dp-cartao-abre"><Icone n="tela-cheia" t={15} />Abrir em tela cheia</span>
        </button>
      ))}
    </div>
  )
}
/** Dono 16/12 ("todo painel tem que ter análise"): análise da página inteira, acima dos cartões (some ao abrir um cartão,
 *  que tem a análise própria). Aparece também sem dado coletado: a IA analisa o que dá e diz o que falta. */
function AnalisePagina({ quadro, nome, area, ir }: { quadro: string; nome: string; area: string | null; ir: (h: string) => void }) {
  return <BotoesAnalise key={quadro} faixa quadro={quadro} nomeQuadro={nome} area={area} ir={ir} />
}
function Cheia({ voltar, rotuloVolta, quadro, nome, area, ir, children }: { voltar: () => void; rotuloVolta: string; quadro: string; nome: string; area: string | null; ir: (h: string) => void; children: ReactNode }) {
  return (
    <div className="dp-item-cheia">
      <div className="dp-fx"><button className="dp-bt" onClick={voltar}><Icone n="voltar" t={19} />{rotuloVolta}</button></div>
      <BotoesAnalise key={quadro} faixa quadro={quadro} nomeQuadro={nome} area={area} ir={ir} />
      {children}
    </div>
  )
}
/** Lista de cidades do estado, com barra, as 12 maiores e "ver todas". */
function ListaCidades({ cidades, titulo, valor = (c: Cidade) => reais(c.valor), sub }: { cidades: Cidade[]; titulo: string; valor?: (c: Cidade) => string; sub?: (c: Cidade) => string }) {
  const [todas, setTodas] = useState(false)
  if (!cidades.length) return null
  const max = Math.max(1, ...cidades.map((c) => c.valor))
  return <>
    <p className="dp-sec">{titulo}</p>
    {(todas ? cidades : cidades.slice(0, 12)).map((c) => (
      <div key={c.codigo} className="dp-linha">
        <div className="dp-t"><span>{c.nome}{sub ? <small> · {sub(c)}</small> : null}</span><b>{valor(c)}</b></div>
        <div className="dp-trilho"><i style={{ width: `${Math.max(2, (c.valor / max) * 100)}%` }} /></div>
      </div>
    ))}
    {cidades.length > 12 && <div className="dp-chips"><button onClick={() => setTodas(!todas)}>{todas ? 'Ver só as 12 maiores' : `Ver as ${cidades.length} cidades`}</button></div>}
  </>
}
const Avisos = ({ d }: { d: Comum | null | undefined }) => <>
  {d?.erro && !d.coletado_em && <p className="dp-aviso">A busca não deu certo ({d.erro}). Tentamos de novo na próxima coleta.</p>}
  {d?.aviso && <p className="dp-aviso">{d.aviso}</p>}
</>

/* ------------------------------------------------------------------ página 5: emendas para as cidades do estado */
type EmendasMais = Comum & { cidades?: (Cidade & { empenhado: number; pago: number; quantidade: number; autores?: string[] })[]; cidades_total?: { empenhado: number; pago: number; quantidade: number }
  autores?: { autor: string; cargo?: string; empenhado: number; pago: number; quantidade: number; para_o_estado?: number; cidades?: number }[]; com_bancada?: boolean }
/** Abaixo do quadro de emendas que já existe (sem mudar nada nele): no governo, as emendas que foram para as cidades do estado. */
export function EmendasDasCidades({ em }: { em: EmendasMais | null | undefined }) {
  if (!em?.cidades?.length) return null
  const t = em.cidades_total
  const cidades = em.cidades.map((c) => ({ ...c, valor: c.empenhado }))
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">EMENDAS PARA AS CIDADES DO ESTADO</p>
      <div className="dp-tit"><b>Para onde foram as emendas no estado</b><small>deputados federais, senadores e bancada, por cidade</small></div>
      {t && <div className="dp-kpis">
        <div><b>{reais(t.empenhado)}</b><small>empenhado para as cidades</small></div>
        <div><b>{reais(t.pago)}</b><small>já pago</small></div>
        <div><b>{n(em.cidades.length)}</b><small>cidades com emenda</small></div>
      </div>}
      <ListaCidades cidades={cidades} titulo="POR CIDADE" sub={(c) => `pago ${reais((c as typeof cidades[number]).pago)}`} />
      {!!em.autores?.length && <><p className="dp-sec">CADA PARLAMENTAR NO ESTADO</p>
        {em.autores.map((a) => (
          <div key={a.autor} className="dp-item"><span><b>{a.autor}</b><small>{a.cargo ?? 'Parlamentar'}{a.cidades ? ` · ${a.cidades} ${a.cidades === 1 ? 'cidade' : 'cidades'}` : ''}{a.para_o_estado ? ` · ${reais(a.para_o_estado)} para o Estado` : ''}</small></span><span className="dp-v"><b>{reais(a.empenhado)}</b><small>pago {reais(a.pago)}</small></span></div>
        ))}</>}
      <Data em={em.coletado_em} fonte={em.fonte} d={em} />
    </section>
  )
}

/* ------------------------------------------------------------------ página 6: transferências da União por ministério */
type MesValor = { mes: string; mes_rotulo?: string; valor: number }
type SaudeBlocos = { blocos: { id: string; nome: string; valor: number; pct: number }[]; total: number; meses: number; outros?: { nome: string; valor: number }[] }
type Ministerio = { nome: string; origem?: string; total: number; serie?: MesValor[]; acoes?: { nome: string; valor: number }[]; cidades?: Cidade[]; cidades_total?: number }
export type Transferencias = Comum & { ministerios?: Record<string, Ministerio>; ate_mes_rotulo?: string; meses?: number; saude_blocos?: SaudeBlocos; educacao_programas?: SaudeBlocos }
const MIN: Record<string, { sigla: string; icone: string; area: string; texto: string }> = {
  saude: { sigla: 'MS · FNS', icone: 'saude', area: 'saude', texto: 'Fundo Nacional de Saúde: atenção básica, média e alta complexidade, vigilância, remédios' },
  educacao: { sigla: 'MEC · FNDE', icone: 'escolas', area: 'educacao', texto: 'FNDE e Fundeb: merenda, transporte escolar, dinheiro direto na escola' },
  assistencia: { sigla: 'MDS · FNAS', icone: 'equipe', area: 'assistencia-social', texto: 'Fundo Nacional de Assistência Social: CRAS, CREAS, proteção social' },
  outras: { sigla: 'UNIÃO', icone: 'dinheiro', area: '', texto: 'Fundo de participação, royalties e os demais ministérios' },
}
/** Ministério da pasta do secretário (null = vê todos: Prefeito, Governador, Gabinete, super secretaria). */
const pastaDe = (area: string | null) => (area ? Object.keys(MIN).find((k) => MIN[k].area === area) ?? '-' : null)
export const statusTransferencias = (tf: Transferencias | null | undefined, area: string | null = null) => {
  if (!tf) return 'aguardando coleta'
  const p = pastaDe(area)
  const total = p ? (tf.ministerios?.[p]?.total ?? 0) : Object.values(tf.ministerios ?? {}).reduce((t, m) => t + (m.total || 0), 0)
  return `${reais(total)} em ${tf.meses ?? 12} meses`
}

export function PainelTransferencias({ tf, area, estado, ir }: { tf: Transferencias | null | undefined; area: string | null; estado?: boolean; ir: (h: string) => void }) {
  const [item, setItem] = useState<string | null>(null)
  if (tf === undefined) return null
  // Secretário vê só o ministério da área dele; Prefeito, Governador e Gabinete veem todos
  const p = pastaDe(area)
  const lista = p ? [p].filter((k) => MIN[k]) : Object.keys(MIN)
  const topo = <AnalisePagina quadro="transferencias" nome="Transferências da União" area={area} ir={ir} />
  if (!tf) return <>{topo}<section className="bloco dp-card dp-pagina"><p className="dp-sec">TRANSFERÊNCIAS DA UNIÃO</p><Aguarda o="As transferências de cada ministério" /></section></>
  const m = item ? tf.ministerios?.[item] : null
  if (item) return (
    <Cheia voltar={() => setItem(null)} rotuloVolta="Voltar para Transferências" quadro={'transferencias_' + item} nome={`Transferências da União: ${m?.nome ?? ''}`} area={area} ir={ir}>
      <MinisterioCheio m={m} k={item} tf={tf} estado={estado} />
    </Cheia>
  )
  return <>
    {topo}
    <Avisos d={tf} />
    <Cartoes abrir={setItem} itens={lista.map((k) => {
      const x = tf.ministerios?.[k]
      return { k, nome: x?.nome ?? k, sigla: MIN[k].sigla, icone: MIN[k].icone, st: x ? (x.total ? `${reais(x.total)} em ${tf.meses ?? 12} meses${estado && x.cidades_total ? ` · ${reais(x.cidades_total)} para as cidades` : ''}` : 'nenhum repasse no período') : 'aguardando coleta' }
    })} />
  </>
}
function MinisterioCheio({ m, k, tf, estado }: { m: Ministerio | null | undefined; k: string; tf: Transferencias; estado?: boolean }) {
  const serie = (m?.serie ?? []).filter((x) => x.valor > 0)
  const max = Math.max(1, ...serie.map((x) => x.valor))
  const ultimo = m?.serie?.[m.serie.length - 1]
  return (
    <section className="bloco dp-card dp-pagina">
      <p className="dp-sec">TRANSFERÊNCIAS DA UNIÃO · {(m?.nome ?? '').toUpperCase()}{tf.ate_mes_rotulo ? ` · ATÉ ${tf.ate_mes_rotulo.toUpperCase()}` : ''}</p>
      <div className="dp-tit"><b>{estado ? `${m?.nome ?? ''}: dinheiro para o Governo do Estado` : `${m?.nome ?? ''}: dinheiro da União para a cidade`}</b><small>{MIN[k]?.texto}</small></div>
      {!m && <Aguarda o="Os repasses deste ministério" />}
      {m && <>
        <div className="dp-kpis">
          <div><b>{reais(m.total)}</b><small>nos últimos {tf.meses ?? 12} meses</small></div>
          {ultimo && <div><b>{reais(ultimo.valor)}</b><small>em {ultimo.mes_rotulo ?? ultimo.mes}</small></div>}
          {estado && m.cidades_total != null && <div><b>{reais(m.cidades_total)}</b><small>para as cidades do estado</small></div>}
        </div>
        {serie.length > 1 && <>
          <p className="dp-sec">MÊS A MÊS</p>
          <div className="dp-semanas dp-meses" aria-label="Repasses mês a mês">
            {(m.serie ?? []).map((x, i, a) => <i key={x.mes} title={`${x.mes_rotulo ?? x.mes}: ${reais(x.valor)}`} className={i === a.length - 1 ? 'deste' : ''} style={{ height: `${Math.max(3, (x.valor / max) * 100)}%` }} />)}
          </div>
        </>}
        {k === 'saude' && !!tf.saude_blocos?.blocos.length && <><p className="dp-sec">POR BLOCO DO SUS</p>
          {tf.saude_blocos.blocos.map((b) => <div key={b.id} className="dp-item"><span><b>{b.nome}</b><small> · {String(b.pct).replace('.', ',')}%</small></span><span className="dp-v"><b>{reais(b.valor)}</b></span></div>)}
          <p className="dica">Separado pelo nome de cada repasse do Fundo Nacional de Saúde, nos últimos {tf.saude_blocos.meses} meses.</p></>}
        {k === 'educacao' && !!tf.educacao_programas?.blocos.length && <><p className="dp-sec">POR PROGRAMA DO FNDE</p>
          {tf.educacao_programas.blocos.map((b) => <div key={b.id} className="dp-item"><span><b>{b.nome}</b><small> · {String(b.pct).replace('.', ',')}%</small></span><span className="dp-v"><b>{reais(b.valor)}</b></span></div>)}
          <p className="dica">Separado pelo nome de cada repasse do FNDE e do MEC (Fundeb, salário-educação, merenda, transporte, PDDE e outros), nos últimos {tf.educacao_programas.meses} meses.</p></>}
        {!!m.acoes?.length && <><p className="dp-sec">PARA QUE VEIO</p>
          {m.acoes.map((a) => <div key={a.nome} className="dp-item"><span><b>{a.nome}</b></span><span className="dp-v"><b>{reais(a.valor)}</b></span></div>)}</>}
        {estado && <ListaCidades cidades={m.cidades ?? []} titulo={`${(m.nome ?? '').toUpperCase()} · PARA CADA CIDADE DO ESTADO`} />}
        <Data em={tf.coletado_em} fonte={tf.fonte} d={tf} />
      </>}
    </section>
  )
}

/* ------------------------------------------------------------------ página 7: convênios federais */
type Convenio = { numero: string; objeto: string; situacao: string; orgao: string; convenente: string; ministerio: string; valor: number; liberado: number; fim?: string; dias?: number }
type SomaConv = { valor: number; liberado: number; quantos: number }
export type Convenios = Comum & { total?: SomaConv; vigentes?: SomaConv; terminando?: Convenio[]; lista?: Convenio[]; por_ministerio?: Record<string, SomaConv & { nome: string }>; cidades?: (Cidade & SomaConv & { terminando: number })[]; dia?: string }
export const statusConvenios = (cv: Convenios | null | undefined, area: string | null = null) => {
  if (!cv) return 'aguardando coleta'
  const p = pastaDe(area)
  const term = (cv.terminando ?? []).filter((c) => !p || c.ministerio === p).length
  if (term) return `${term} com prazo em até 90 dias`
  return p ? `${n(cv.por_ministerio?.[p]?.quantos)} convênios da pasta` : `${n(cv.vigentes?.quantos)} em vigor`
}

export function PainelConvenios({ cv, area, estado, ir }: { cv: Convenios | null | undefined; area: string | null; estado?: boolean; ir: (h: string) => void }) {
  const [item, setItem] = useState<string | null>(null)
  if (cv === undefined) return null
  const topo = <AnalisePagina quadro="convenios" nome="Convênios federais" area={area} ir={ir} />
  if (!cv) return <>{topo}<section className="bloco dp-card dp-pagina"><p className="dp-sec">CONVÊNIOS FEDERAIS</p><Aguarda o="Os convênios com o Governo Federal" /></section></>
  // Secretário: só os convênios do ministério da pasta dele
  const minha = pastaDe(area)
  const filtrar = (l: Convenio[] = []) => (minha ? l.filter((c) => c.ministerio === minha) : l)
  const vig = minha ? (() => { const l = filtrar(cv.lista).filter((c) => !c.fim || c.fim >= (cv.dia ?? '')); return { quantos: l.length, valor: l.reduce((t, c) => t + c.valor, 0), liberado: l.reduce((t, c) => t + c.liberado, 0) } })() : cv.vigentes
  const term = filtrar(cv.terminando)
  const cartoes: Cartao[] = [
    { k: 'vigentes', nome: 'Convênios em vigor', sigla: 'VIGÊNCIA', icone: 'documento', st: `${n(vig?.quantos)} em vigor · ${reais(vig?.valor ?? 0)}` },
    { k: 'prazo', nome: 'Prazo e prestação de contas', sigla: '90 DIAS', icone: 'relogio', st: term.length ? `${term.length} terminam em até 90 dias` : 'nenhum prazo nos próximos 90 dias' },
    ...(minha ? [] : [{ k: 'ministerios', nome: 'Por ministério', sigla: 'ORIGEM', icone: 'contas', st: `${Object.keys(cv.por_ministerio ?? {}).length} ministérios · ${reais(cv.total?.liberado ?? 0)} liberados` }]),
    ...(!minha && estado && cv.cidades?.length ? [{ k: 'cidades', nome: 'Convênios das cidades do estado', sigla: 'CIDADES', icone: 'grafico', st: `${cv.cidades.length} cidades com convênio federal` }] : []),
  ]
  const nome = cartoes.find((c) => c.k === item)?.nome ?? ''
  if (item) return (
    <Cheia voltar={() => setItem(null)} rotuloVolta="Voltar para Convênios" quadro={'convenios_' + item} nome={`Convênios federais: ${nome}`} area={area} ir={ir}>
      <section className="bloco dp-card dp-pagina">
        <p className="dp-sec">CONVÊNIOS FEDERAIS · {nome.toUpperCase()}</p>
        {item === 'vigentes' && <>
          <div className="dp-tit"><b>{estado ? 'Convênios do Governo do Estado com a União' : 'Convênios da prefeitura com a União'}</b><small>em vigor hoje, do que termina antes para o que termina depois</small></div>
          <div className="dp-kpis">
            <div><b>{n(vig?.quantos)}</b><small>em vigor{minha ? ' na pasta' : ''}</small></div>
            <div><b>{reais(vig?.valor ?? 0)}</b><small>valor combinado</small></div>
            <div><b>{reais(vig?.liberado ?? 0)}</b><small>já liberado</small></div>
          </div>
          <ListaConvenios l={filtrar(cv.lista).filter((c) => !c.fim || c.fim >= (cv.dia ?? ''))} />
        </>}
        {item === 'prazo' && <>
          <div className="dp-tit"><b>Convênios que terminam em até 90 dias</b><small>depois do fim da vigência vem a prestação de contas ao ministério</small></div>
          {!filtrar(cv.terminando).length && <p className="dica">Nenhum convênio termina nos próximos 90 dias.</p>}
          <ListaConvenios l={filtrar(cv.terminando)} prazo />
        </>}
        {item === 'ministerios' && <>
          <div className="dp-tit"><b>De qual ministério vem cada convênio</b><small>valor combinado e o que já foi liberado</small></div>
          {Object.entries(cv.por_ministerio ?? {}).sort(([, a], [, b]) => b.valor - a.valor).map(([k, x]) => (
            <div key={k} className="dp-item"><span><b>{x.nome}</b><small>{x.quantos} {x.quantos === 1 ? 'convênio' : 'convênios'}</small></span><span className="dp-v"><b>{reais(x.valor)}</b><small>liberado {reais(x.liberado)}</small></span></div>
          ))}
        </>}
        {item === 'cidades' && <>
          <div className="dp-tit"><b>Convênios federais das prefeituras do estado</b><small>valor combinado, por cidade</small></div>
          <ListaCidades cidades={(cv.cidades ?? []).map((c) => ({ ...c, valor: c.valor }))} titulo="POR CIDADE" sub={(c) => { const x = cv.cidades!.find((y) => y.codigo === c.codigo)!; return `${x.quantos} convênios${x.terminando ? ` · ${x.terminando} com prazo perto` : ''}` }} />
        </>}
        <Data em={cv.coletado_em} fonte={cv.fonte} d={cv} />
      </section>
    </Cheia>
  )
  return <>{topo}<Avisos d={cv} /><Cartoes abrir={setItem} itens={cartoes} /></>
}
function ListaConvenios({ l, prazo }: { l: Convenio[]; prazo?: boolean }) {
  const [todos, setTodos] = useState(false)
  return <>
    {(todos ? l : l.slice(0, 15)).map((c) => (
      <div key={c.numero || c.objeto} className="dp-item">
        <span><b>{c.objeto || `Convênio ${c.numero}`}</b><small>{c.numero ? `nº ${c.numero} · ` : ''}{c.orgao}{c.situacao ? ` · ${c.situacao}` : ''}</small>
          {c.fim && <small>{prazo && c.dias != null ? `termina em ${c.dias} ${c.dias === 1 ? 'dia' : 'dias'} (${diaIso(c.fim)})` : `vigência até ${diaIso(c.fim)}`}</small>}</span>
        <span className="dp-v"><b>{reais(c.valor)}</b><small>liberado {reais(c.liberado)}</small></span>
      </div>
    ))}
    {l.length > 15 && <div className="dp-chips"><button onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver os ${l.length}`}</button></div>}
  </>
}

/* ------------------------------------------------------------------ página 8: benefícios federais */
type CidadeBenef = { codigo: string; nome: string; beneficiados: number; valor: number }
type Programa = { nome: string; quem: string; mes?: string; mes_rotulo?: string; beneficiados?: number; valor?: number; sem_dado?: boolean; cidades?: CidadeBenef[]; cidades_lidas?: number; cidades_total?: number; parcial?: boolean }
export type Beneficios = Comum & { programas?: Record<string, Programa>; indisponiveis?: string[] }
/** area: pasta que acompanha cada benefício (o secretário vê só os da pasta dele). */
const PROG: Record<string, { sigla: string; icone: string; area: string }> = {
  bolsa_familia: { sigla: 'MDS', icone: 'equipe', area: 'assistencia-social' }, bpc: { sigla: 'INSS · MDS', icone: 'pessoa', area: 'assistencia-social' }, pe_de_meia: { sigla: 'MEC', icone: 'escolas', area: 'educacao' },
  gas_do_povo: { sigla: 'MME', icone: 'dinheiro', area: 'assistencia-social' }, garantia_safra: { sigla: 'MDA', icone: 'grafico', area: 'agricultura' }, seguro_defeso: { sigla: 'MPA', icone: 'grafico', area: 'agricultura' },
}
const progsDa = (bf: Beneficios, area: string | null) => Object.entries(bf.programas ?? {}).filter(([k]) => PROG[k] && (!area || PROG[k].area === area))
export const statusBeneficios = (bf: Beneficios | null | undefined, area: string | null = null) => (!bf ? 'aguardando coleta' : `${reais(progsDa(bf, area).reduce((t, [, p]) => t + (p.valor || 0), 0))} no mês`)

export function PainelBeneficios({ bf, area, estado, uf, ir }: { bf: Beneficios | null | undefined; area: string | null; estado?: boolean; uf?: string; ir: (h: string) => void }) {
  const [item, setItem] = useState<string | null>(null)
  if (bf === undefined) return null
  const topo = <AnalisePagina quadro="beneficios" nome="Benefícios federais" area={area} ir={ir} />
  if (!bf) return <>{topo}<section className="bloco dp-card dp-pagina"><p className="dp-sec">BENEFÍCIOS FEDERAIS</p><Aguarda o="Os benefícios pagos pelo Governo Federal" /></section></>
  const progs = progsDa(bf, area)
  const p = item && progs.some(([k]) => k === item) ? bf.programas?.[item] : null
  if (item && p) return (
    <Cheia voltar={() => setItem(null)} rotuloVolta="Voltar para Benefícios" quadro={'beneficios_' + item} nome={`Benefícios federais: ${p.nome}`} area={area} ir={ir}>
      <section className="bloco dp-card dp-pagina">
        <p className="dp-sec">BENEFÍCIOS FEDERAIS · {p.nome.toUpperCase()}{p.mes_rotulo ? ` · ${p.mes_rotulo.toUpperCase()}` : ''}</p>
        <div className="dp-tit"><b>{estado ? `${p.nome} no estado` : `${p.nome} na cidade`}</b><small>pago direto às pessoas pelo Governo Federal, uma vez por semana</small></div>
        {p.sem_dado && <p className="dica">O Portal não tem pagamentos deste benefício aqui nos últimos meses.</p>}
        {!p.sem_dado && <>
          <div className="dp-kpis">
            <div><b>{n(p.beneficiados)}</b><small>{p.quem} no mês</small></div>
            <div><b>{reais(p.valor ?? 0)}</b><small>pagos em {p.mes_rotulo}</small></div>
            {!!p.beneficiados && !!p.valor && <div><b>{reais((p.valor ?? 0) / (p.beneficiados || 1))}</b><small>em média por {p.quem === 'famílias' ? 'família' : 'pessoa'}</small></div>}
          </div>
          {estado && p.parcial && <p className="dp-aviso">{p.cidades_lidas} de {p.cidades_total} cidades lidas até agora; o mapa completa nas próximas rodadas.</p>}
          {estado && uf && !!p.cidades?.length && <MapaCidades uf={uf} valores={Object.fromEntries(p.cidades.map((c) => [c.codigo, c.beneficiados]))} nomes={Object.fromEntries(p.cidades.map((c) => [c.codigo, c.nome]))} rotulo={p.quem} />}
          {estado && <ListaCidades cidades={(p.cidades ?? []).map((c) => ({ codigo: c.codigo, nome: c.nome, valor: c.beneficiados }))} titulo="POR CIDADE" valor={(c) => `${n(c.valor)} ${p.quem}`} sub={(c) => reais(p.cidades!.find((x) => x.codigo === c.codigo)?.valor ?? 0)} />}
        </>}
        <Data em={bf.coletado_em} fonte={bf.fonte} d={bf} />
      </section>
    </Cheia>
  )
  return <>
    {topo}
    <Avisos d={bf} />
    <Cartoes abrir={setItem} itens={progs.map(([k, x]) => ({ k, nome: x.nome, sigla: PROG[k].sigla, icone: PROG[k].icone, st: x.sem_dado ? 'sem pagamento aqui nos últimos meses' : `${n(x.beneficiados)} ${x.quem} · ${reais(x.valor ?? 0)} em ${x.mes_rotulo}` }))} />
  </>
}

/* ------------------------------------------------------------------ mapa das cidades do estado (malha do IBGE, desenhada em SVG) */
type Geo = { type: string; features: { properties: { codarea: string }; geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][] } }[] }
const malhas: Record<string, Promise<Geo | null>> = {}
const malha = (uf: string) => (malhas[uf] ||= fetch(`https://servicodados.ibge.gov.br/api/v3/malhas/estados/${uf}?formato=application/vnd.geo%2Bjson&intrarregiao=municipio&qualidade=minima`)
  .then((r) => (r.ok ? (r.json() as Promise<Geo>) : null)).catch(() => null))
/** Mapa de calor por cidade. Sem a malha (IBGE fora do ar), não aparece: a lista por cidade logo abaixo já tem tudo. */
function MapaCidades({ uf, valores, nomes, rotulo }: { uf: string; valores: Record<string, number>; nomes: Record<string, string>; rotulo: string }) {
  const [geo, setGeo] = useState<Geo | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  useEffect(() => { let vivo = true; void malha(uf).then((g) => { if (vivo) setGeo(g) }); return () => { vivo = false } }, [uf])
  const desenho = useMemo(() => {
    if (!geo?.features?.length) return null
    const aneis = (g: Geo['features'][number]['geometry']) => (g.type === 'Polygon' ? (g.coordinates as number[][][]) : (g.coordinates as number[][][][]).flat())
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const f of geo.features) for (const a of aneis(f.geometry)) for (const [x, y] of a) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180) // corrige a largura pela latitude
    const L = 640, esc = L / Math.max((x1 - x0) * k, y1 - y0)
    const w = (x1 - x0) * k * esc, h = (y1 - y0) * esc
    return { w, h, partes: geo.features.map((f) => ({ cod: String(f.properties.codarea), d: aneis(f.geometry).map((a) => 'M' + a.map(([x, y]) => `${((x - x0) * k * esc).toFixed(1)},${((y1 - y) * esc).toFixed(1)}`).join('L') + 'Z').join('') })) }
  }, [geo])
  if (!desenho) return null
  const max = Math.max(1, ...Object.values(valores))
  const nivel = (v?: number) => (v ? 0.18 + 0.82 * Math.sqrt(v / max) : 0)
  const s = sel ? desenho.partes.find((p) => p.cod === sel) : null
  return (
    <figure className="dp-mapa">
      <svg viewBox={`-4 -4 ${desenho.w + 8} ${desenho.h + 8}`} role="img" aria-label={`Mapa das cidades do estado: ${rotulo} por cidade`}>
        {desenho.partes.map((p) => (
          <path key={p.cod} d={p.d} tabIndex={0} role="button" aria-label={`${nomes[p.cod] ?? 'Cidade'}: ${n(valores[p.cod])} ${rotulo}`} className={(p.cod === sel ? 'on' : '') + (valores[p.cod] ? '' : ' vazio')}
            style={valores[p.cod] ? { fillOpacity: nivel(valores[p.cod]) } : undefined} onClick={() => setSel(p.cod === sel ? null : p.cod)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(p.cod) } }} />
        ))}
      </svg>
      <figcaption>{s ? `${nomes[s.cod] ?? 'Cidade'}: ${n(valores[s.cod])} ${rotulo}` : `Cor mais forte, mais ${rotulo}. Toque numa cidade.`}</figcaption>
    </figure>
  )
}
