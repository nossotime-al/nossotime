import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db } from '../lib/firebase'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'
import { Mapa } from './TimeEmCampo'

/*
 * Raio-x da Saúde (dono 11/12): "um verdadeiro raio x para o gestor". Cada informação é um cartão da página Saúde, no
 * mesmo modelo dos cartões que já existem (abre em tela cheia só dela). Os dados vêm dos robôs de functions/raiox.js,
 * gravados em instituicoes_extensoes/{inst}/indicadores/rx_*. Cidade = a cidade do cliente; governo = o estado.
 * Quem vê: Saúde é só de prefeito, governador, gabinete, super secretaria e secretaria de saúde (DadosTela/vePara).
 */

type Periodo = { de?: string | number; ate?: string | number }
type Hosp = { cnes: string | null; nome: string; internacoes: number; valor: number; dias: number; obitos: number; media_dias: number | null; mortalidade: number | null }
type Cir = { cnes: string | null; nome: string; eletivas: number; urgencia: number; total: number }
export type RxHospitais = { internacoes?: { periodo?: Periodo; unidades?: Hosp[]; total_unidades: number }; cirurgias?: { periodo?: Periodo; eletivas: number; urgencia: number; total: number; unidades?: Cir[] }; faltou?: string[]; aviso?: string; coletado_em?: number; fonte?: string }
type Qtd = { nome: string; existentes: number; sus: number; nao_sus?: number; em_uso?: number }
type Cat = { id: string; nome: string; total?: number; sus?: number; quantidade?: number }
export type RxEstrutura = {
  leitos?: { periodo?: Periodo; existentes: number; sus: number; nao_sus: number; tipos?: Qtd[] }; uti?: { periodo?: Periodo; existentes: number; sus: number; nao_sus: number; tipos?: Qtd[] }
  aparelhos?: { periodo?: Periodo; principais?: Qtd[]; todos?: Qtd[] }; unidades?: { periodo?: Periodo; total: number; destaque?: { nome: string; quantidade: number }[]; tipos?: { nome: string; quantidade: number }[] }
  profissionais?: { periodo?: Periodo; total: number; sus: number; categorias?: Cat[] }; medicos?: { periodo?: Periodo; total: number; sus: number; especialidades?: { nome: string; total: number; sus: number }[] }
  faltou?: string[]; aviso?: string; coletado_em?: number; fonte?: string
}
type Item = { codigo?: string | null; nome: string; quantidade: number; valor: number }
type Soma = { quantidade: number; valor: number; itens?: string[] }
export type RxProducao = {
  por_profissional?: { periodo?: Periodo; total: number; categorias?: Cat[]; ocupacoes?: { codigo: string | null; nome: string; quantidade: number }[] }
  alta_complexidade?: { periodo?: Periodo; quantidade: number; valor: number; itens?: Item[] }; media_complexidade?: { periodo?: Periodo; quantidade: number; valor: number; itens?: Item[] }
  medicamentos?: { periodo?: Periodo; quantidade: number; valor: number; itens?: Item[]; total_itens: number }
  formas?: { periodo?: Periodo } & Record<'caps' | 'bucal' | 'hemodialise' | 'quimioterapia' | 'radioterapia' | 'transplante' | 'sangue' | 'tomografia' | 'ressonancia' | 'mamografia' | 'preventivo', Soma>
  faltou?: string[]; aviso?: string; coletado_em?: number; fonte?: string
}
export type RxEvitaveis = { valor: number; periodo?: Periodo; total_internacoes: number; percentual: number | null; valor_gasto: number; causas?: { nome: string; internacoes: number; valor: number }[]; aviso?: string; coletado_em?: number; fonte?: string }
type Ano = { ano: number; n: number }
export type RxVida = {
  infantil?: { taxa?: { ano: number; obitos: number; nascidos: number; por_mil: number }[] }; evitaveis?: { periodo?: Periodo; evitaveis: number | null; demais: number | null; causas?: { nome: string; n: number }[] }
  maternas?: { serie?: Ano[]; razao?: { ano: number; obitos: number; por_100mil: number }[] }; nascidos?: { serie?: Ano[] }
  adolescentes?: { periodo?: Periodo; serie?: { ano: number; nascidos: number; ate14: number; de15a19: number; adolescentes: number; pct: number | null }[] }
  prenatal?: { serie?: { ano: number; nascidos: number; sete_ou_mais: number; nenhuma: number; pct_sete: number | null }[] }; inicio_prenatal?: { pct_ate_3_meses: number | null }
  faltou?: string[]; aviso?: string; coletado_em?: number; fonte?: string
}
export type RxDoencas = { doencas?: { id: string; nome: string; medida?: string; serie?: Ano[]; ultimo: Ano }[]; faltou?: string[]; aviso?: string; coletado_em?: number; fonte?: string }
export type RxCancer = { valor: number | null; periodo?: Periodo; casos: number; no_prazo: number; atrasado: number; sem_informacao: number; faixas?: { nome: string; casos: number }[]; aviso?: string; coletado_em?: number; fonte?: string }
export type RxPlanos = { valor: number; competencia?: string; serie?: { competencia: string; beneficiarios: number }[]; aviso?: string; coletado_em?: number; fonte?: string }
export type RxAps = { valor: number | null; competencia?: string; populacao: number; pessoas_cobertas: number; equipes: { esf: number; eap: number; ecr: number; prisional: number }; acs?: { ativos: number; pessoas_cobertas: number; cobertura: number | null } | null; nota?: NotaAps | null; aviso?: string; coletado_em?: number; fonte?: string }
/** Nota das equipes no pagamento do Ministério (relatório de pagamento da APS, parcela mais recente). */
export type NotaAps = {
  parcela: string; cidades: number; qualidade: string | null; vinculo: string | null; equidade: string | null
  notas_qualidade: Record<string, number>; notas_vinculo: Record<string, number>
  esf: { pagas: number; a100: number; a75: number; a50: number; a25: number; fixo: number; vinculo: number; qualidade: number; total: number }
  eap: { pagas: number; qualidade: number; total: number }; emulti: { pagas: number; nota: string | null; qualidade: number; total: number }
  bucal: { nota: string | null; qualidade: number }; repasse: number; descontos: number; planos?: { nome: string; valor: number }[]
  abaixo_de_bom?: { nome: string; qualidade: string | null; vinculo: string | null }[]
}
/** Contas oficiais (Siconfi, RREO Anexo 02 e 14): só a parte da saúde. */
export type ContasSaude = {
  periodo_rotulo?: string; coletado_em?: number; fonte?: string; ano?: number; periodo?: number
  areas?: { saude?: { nome: string; dotacao?: number; empenhado?: number; liquidado?: number; subfuncoes?: { nome: string; dotacao?: number; empenhado?: number; liquidado?: number }[] } }
  minimos?: { saude?: { aplicado: number; minimo: number | null; valor: number | null } | null }
}
/** Boletins da Secretaria de Saúde do estado, lidos dos PDFs pelo robô de arquivos (functions/boletins-sesau.js). */
type DoencaBol = { id: string; nome: string; casos: number; variacao: number | null; obitos: number | null; gestantes: number | null; incidencia: number | null; periodos?: { rotulo: string; casos: number }[]; estagio?: string }
type PctVirus = { nome: string; pct: number }
export type BoletimSesau = {
  orgao?: string; pagina?: string
  arboviroses?: { numero: number | null; se_de: number | null; se_ate: number | null; ano: number | null; tabulado_em?: string | null; url?: string; doencas?: DoencaBol[]; mapas?: Record<string, { faixas?: string[]; cidades: Record<string, number> }>; aviso_mapas?: string } | null
  respiratorios?: { numero: number | null; se_ate: number | null; ano: number | null; url?: string
    covid: { casos: number; incidencia: number | null; obitos: number | null; letalidade: number | null; variacao: number | null; periodos?: { rotulo: string; casos: number; obitos: number }[] }
    laboratorio?: { mes: string | null; exames: number | null; positivos?: PctVirus[] }
    srag?: { casos: number | null; obitos: number | null; recente?: { rotulo: string | null; casos: number; casos_com_virus: number; obitos: number; obitos_com_virus: number } | null; predominio_casos?: PctVirus[]; predominio_obitos?: PctVirus[] }
    sentinela?: { total: number | null; virus?: PctVirus[] } } | null
  nomes_cidades?: Record<string, string>; local_codigo?: string
  aviso?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
export type Raiox = { bol?: BoletimSesau | null; contas?: ContasSaude | null; hosp?: RxHospitais | null; est?: RxEstrutura | null; prod?: RxProducao | null; evit?: RxEvitaveis | null; vida?: RxVida | null; doen?: RxDoencas | null; cancer?: RxCancer | null; planos?: RxPlanos | null; aps?: RxAps | null }
/** Leitos por hospital (fonte "leitos", que já existe) e rede própria (fonte "cnes"), para a ocupação e o selo "rede própria". */
export type Apoio = { leitosHosp?: { cnes: string; sus: number; existentes: number }[]; rede?: Record<string, unknown>; redeNome?: string }

function useNo<T>(caminho: string) {
  const [v, setV] = useState<T | null | undefined>(undefined)
  useEffect(() => onValue(ref(db, caminho), (s) => setV((s.val() as T | null) ?? null), () => setV(null)), [caminho])
  return v
}
/** Lê as fontes do raio-x de uma vez (a página Saúde chama uma vez só). */
export function useRaiox(base: string): Raiox {
  return {
    hosp: useNo<RxHospitais>(`${base}/rx_hospitais`), est: useNo<RxEstrutura>(`${base}/rx_estrutura`), prod: useNo<RxProducao>(`${base}/rx_producao`),
    evit: useNo<RxEvitaveis>(`${base}/rx_evitaveis`), vida: useNo<RxVida>(`${base}/rx_vida`), doen: useNo<RxDoencas>(`${base}/rx_doencas`),
    cancer: useNo<RxCancer>(`${base}/rx_cancer`), planos: useNo<RxPlanos>(`${base}/rx_planos`), aps: useNo<RxAps>(`${base}/rx_aps`),
    contas: useNo<ContasSaude>(`${base}/siconfi`), bol: useNo<BoletimSesau>(`${base}/boletins_sesau`),
  }
}

const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const um = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const reais = (v: number) => numBR(v || 0, { style: 'currency', currency: 'BRL', notation: v >= 1e5 ? 'compact' : 'standard', maximumFractionDigits: v >= 1e5 ? 1 : 0 })
const mesAno = (p?: string | number) => { const s = String(p ?? ''); return /^\d{4}-\d\d$/.test(s) ? `${s.slice(5)}/${s.slice(0, 4)}` : s }
const faixa = (p?: Periodo) => (!p?.de ? '' : p.de === p.ate ? mesAno(p.de) : `${mesAno(p.de)} a ${mesAno(p.ate)}`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const semAc = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const ult = <T,>(l?: T[]) => (l && l.length ? l[l.length - 1] : undefined)

/** Assuntos e cartões (dono 11/12: "organize assunto por assunto"). Página 4 = datasus, página 5 = datasus2. */
export const ASSUNTOS_SAUDE: { pagina: 'datasus' | 'datasus2'; assunto: string; cartoes: [string, string, string][] }[] = [
  { pagina: 'datasus', assunto: 'Hospitais e UPAs', cartoes: [['rx_hosp', 'Hospital por hospital', 'SIH'], ['rx_cir', 'Cirurgias marcadas e de urgência', 'SIH'], ['sih', 'Internações', 'SIH'], ['rx_evit', 'Internações que dava para evitar', 'SIH'], ['leitos', 'Leitos', 'CNES'], ['rx_leitos', 'Leitos por tipo e UTI', 'CNES']] },
  { pagina: 'datasus', assunto: 'Estrutura da rede', cartoes: [['rx_aps', 'Atenção primária: quem tem equipe', 'APS'], ['rx_nota', 'Nota das equipes no pagamento do Ministério', 'APS'], ['rx_gasto', 'Gasto da saúde por tipo', 'SICONFI'], ['cnes', 'Unidades de saúde', 'CNES'], ['rx_unid', 'CAPS, SAMU, UPAs e outras unidades', 'CNES'], ['rx_apar', 'Aparelhos', 'CNES'], ['rx_prof', 'Profissionais', 'CNES'], ['rx_planos', 'Quem depende só do SUS', 'ANS']] },
  { pagina: 'datasus', assunto: 'Atendimento e produção', cartoes: [['sia', 'Atendimentos ambulatoriais', 'SIA'], ['rx_prodprof', 'Produção por profissional', 'SIA'], ['rx_alto', 'Exames e tratamentos de alto custo', 'SIA'], ['rx_remed', 'Remédios de alto custo', 'SIA'], ['rx_mental', 'Saúde mental', 'CNES'], ['rx_bucal', 'Saúde bucal', 'SIA']] },
  { pagina: 'datasus2', assunto: 'Mulheres e crianças', cartoes: [['rx_prenatal', 'Pré-natal', 'SINASC'], ['rx_bebes', 'Mortes de bebês e de mães', 'SIM'], ['rx_adolesc', 'Gravidez na adolescência', 'SINASC'], ['sinasc', 'Nascimentos', 'SINASC'], ['siscan', 'Rastreamento de câncer', 'SISCAN'], ['sisvan', 'Situação nutricional', 'SISVAN'], ['pni', 'Vacinação', 'PNI']] },
  { pagina: 'datasus2', assunto: 'Doenças e mortes', cartoes: [['sinan', 'Dengue e arboviroses', 'SINAN'], ['rx_doen', 'Outras doenças', 'SINAN'], ['rx_cancer', 'Câncer: espera pelo tratamento', 'PAINEL'], ['sim', 'Mortalidade', 'SIM'], ['rx_boletim', 'Boletim da Secretaria de Saúde do estado', 'SESAU']] },
]
export const RAIOX_IDS = new Set(ASSUNTOS_SAUDE.flatMap((a) => a.cartoes.map(([k]) => k)).filter((k) => k.startsWith('rx_')))

/** Situação curta do cartão. */
export function statusRaiox(k: string, d: Raiox): string {
  const ag = 'aguardando coleta'
  const { hosp, est, prod, evit, vida, doen, cancer, planos, aps, contas, bol } = d
  switch (k) {
    case 'rx_boletim': { const g = (bol?.arboviroses?.doencas ?? []).find((x) => x.id === 'dengue'); return !bol ? ag : g ? `${n(g.casos)} casos de dengue no estado${g.estagio ? ` · ${g.estagio.toLowerCase()}` : ''}` : bol.respiratorios ? `${n(bol.respiratorios.covid.casos)} casos de covid no estado` : ag }
    case 'rx_gasto': { const s = contas?.areas?.saude; const b = s?.subfuncoes?.find((x) => /aten[cç][aã]o b[aá]sica/i.test(x.nome)); return !s ? ag : b && s.liquidado ? `${um(((b.liquidado ?? 0) / s.liquidado) * 100)}% na atenção básica` : `${reais(s.liquidado ?? s.empenhado ?? 0)} gastos` }
    case 'rx_aps': return !aps ? ag : aps.valor == null ? `${n(aps.equipes.esf)} equipes de saúde da família` : `${um(aps.valor)}% da população coberta`
    case 'rx_nota': { const t = aps?.nota; return !t ? ag : t.qualidade ? `nota ${t.qualidade.toLowerCase()} · ${reais(t.repasse)} no mês` : `${n(t.notas_qualidade.BOM ?? 0)} de ${n(t.cidades)} cidades com nota boa` }
    case 'rx_cancer': return !cancer ? ag : cancer.valor == null ? `${n(cancer.casos)} casos` : `${um(cancer.valor)}% começaram em até 60 dias`
    case 'rx_planos': return !planos ? ag : `${n(planos.valor)} com plano de saúde`
    case 'rx_hosp': return hosp === undefined || !hosp?.internacoes ? ag : `${n(hosp.internacoes.total_unidades)} hospitais e UPAs`
    case 'rx_cir': return !hosp?.cirurgias ? ag : `${n(hosp.cirurgias.eletivas)} marcadas · ${n(hosp.cirurgias.urgencia)} de urgência`
    case 'rx_evit': return !evit ? ag : `${um(evit.percentual)}% das internações`
    case 'rx_leitos': return !est?.uti ? (est?.leitos ? `${n(est.leitos.existentes)} leitos` : ag) : `${n(est.uti.existentes)} leitos de UTI`
    case 'rx_unid': { const c = (est?.unidades?.destaque ?? []).find((x) => /psicossocial|caps/.test(semAc(x.nome))); return !est?.unidades ? ag : c ? `${n(c.quantidade)} CAPS` : `${n(est.unidades.total)} unidades` }
    case 'rx_apar': { const t = (est?.aparelhos?.principais ?? []).find((x) => /tomograf/.test(semAc(x.nome))); return !est?.aparelhos ? ag : t ? `${n(t.existentes)} tomógrafos (${n(t.sus)} no SUS)` : 'aparelhos do CNES' }
    case 'rx_prof': { const m = (est?.profissionais?.categorias ?? []).find((x) => x.id === 'medicos'); return !est?.profissionais ? ag : m ? `${n(m.total)} médicos` : `${n(est.profissionais.total)} profissionais` }
    case 'rx_prodprof': return !prod?.por_profissional ? ag : `${n(prod.por_profissional.total)} procedimentos em 12 meses`
    case 'rx_alto': return !prod?.alta_complexidade ? ag : `${reais(prod.alta_complexidade.valor)} em 12 meses`
    case 'rx_remed': return !prod?.medicamentos ? ag : `${reais(prod.medicamentos.valor)} em 12 meses`
    case 'rx_prenatal': { const p = ult(vida?.prenatal?.serie ?? []); return !p ? ag : `${um(p.pct_sete)}% com 7 consultas ou mais` }
    case 'rx_bebes': { const t = ult(vida?.infantil?.taxa); return !t ? ag : `${um(t.por_mil)} mortes por mil nascidos` }
    case 'rx_doen': return !doen ? ag : `${(doen.doencas ?? []).length} doenças acompanhadas`
    case 'rx_adolesc': { const a = ult(vida?.adolescentes?.serie ?? []); return !a ? ag : `${um(a.pct)}% dos bebês de mães até 19 anos` }
    case 'rx_mental': { const c = capsDe(est); return !est?.unidades ? ag : `${n(c)} CAPS` }
    case 'rx_bucal': { const b = prod?.formas?.bucal; return !b ? ag : `${n(b.quantidade)} atendimentos em 12 meses` }
    default: return ag
  }
}

/* ------------------------------------------------------------------ peças */
function Cab({ sec, tit, sub, p }: { sec: string; tit: string; sub: string; p?: Periodo }) {
  return <>
    <p className="dp-sec">{sec}{p?.de ? ` · ${faixa(p).toUpperCase()}` : ''}</p>
    <div className="dp-tit"><b>{tit}</b><small>{sub}</small></div>
  </>
}
const Rodape = ({ d }: { d?: { coletado_em?: number; fonte?: string; aviso?: string; competencia?: string; periodo_rotulo?: string } | null }) => d ? <>
  {d.aviso && <p className="dp-aviso">{d.aviso}</p>}
  <Referente d={d as unknown as Record<string, unknown>} />
  <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado em {dia(d.coletado_em)} · {d.fonte}</span></p>
  <Desatualizado d={d} />
</> : null
const Espera = ({ o }: { o: string }) => <p className="dica">{o} aparece aqui depois da primeira coleta automática (uma vez por semana).</p>
function Barra({ nome, valor, max, texto, sub, ruim }: { nome: string; valor: number; max: number; texto: string; sub?: string; ruim?: boolean }) {
  return (
    <div className={'dp-linha' + (ruim ? ' ruim' : '')}>
      <div className="dp-t"><span>{nome}</span><b>{texto}</b></div>
      <div className="dp-trilho"><i style={{ width: `${Math.max(2, Math.min(100, (valor / (max || 1)) * 100))}%` }} /></div>
      {sub && <small className="dp-doenca-r">{sub}</small>}
    </div>
  )
}
function Lista<T>({ itens, ini = 8, chave, linha }: { itens: T[]; ini?: number; chave: (x: T, i: number) => string; linha: (x: T) => React.ReactNode }) {
  const [todos, setTodos] = useState(false)
  const vis = todos ? itens : itens.slice(0, ini)
  return <>
    {vis.map((x, i) => <div key={chave(x, i)}>{linha(x)}</div>)}
    {itens.length > ini && <button className="dp-mais" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar menos' : `Ver todos os ${n(itens.length)}`}</button>}
  </>
}

/* ------------------------------------------------------------------ cartões */
function Hospitais({ h, apoio, estado }: { h: RxHospitais | null; apoio: Apoio; estado?: boolean }) {
  const [busca, setBusca] = useState('')
  const [so, setSo] = useState<'todos' | 'rede'>('todos')
  const [ordem, setOrdem] = useState<'internacoes' | 'valor' | 'mortalidade' | 'ocupacao'>('internacoes')
  if (!h?.internacoes) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · SIH" tit="Hospital por hospital" sub="internações, dias, mortes e valor pago pelo SUS" /><Espera o="A lista de hospitais e UPAs" /></section>
  const leitos = new Map((apoio.leitosHosp ?? []).map((l) => [l.cnes, l]))
  const rede = apoio.rede ?? {}
  const meses = 12
  const lista = (h.internacoes.unidades ?? []).map((u) => {
    const l = u.cnes ? leitos.get(u.cnes) : undefined
    const base = l?.sus || l?.existentes || 0
    const ocupacao = base ? Math.min(100, Math.round((u.dias / (base * 30.4 * meses)) * 100)) : null
    return { ...u, ocupacao, leitos: base, propria: Boolean(u.cnes && rede[u.cnes]) }
  }).filter((u) => (so === 'todos' || u.propria) && (!busca || semAc(`${u.nome} ${u.cnes ?? ''}`).includes(semAc(busca))))
    .sort((a, b) => (ordem === 'ocupacao' ? (b.ocupacao ?? -1) - (a.ocupacao ?? -1) : ordem === 'mortalidade' ? (b.mortalidade ?? 0) - (a.mortalidade ?? 0) : b[ordem] - a[ordem]))
  const tot = (h.internacoes.unidades ?? []).reduce((s, u) => ({ i: s.i + u.internacoes, v: s.v + u.valor, o: s.o + u.obitos }), { i: 0, v: 0, o: 0 })
  const temRede = (h.internacoes.unidades ?? []).some((u) => u.cnes && rede[u.cnes])
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · SIH · POR UNIDADE" p={h.internacoes.periodo} tit={estado ? 'Hospitais e UPAs do estado' : 'Hospitais e UPAs da cidade'} sub="internações, dias, mortes e valor pago pelo SUS, nos últimos 12 meses" />
      <div className="dp-kpis">
        <div><b>{n(h.internacoes.total_unidades)}</b><small>unidades que internam</small></div>
        <div><b>{n(tot.i)}</b><small>internações</small></div>
        <div><b>{reais(tot.v)}</b><small>pagos pelo SUS</small></div>
      </div>
      <div className="dp-chips">
        {temRede && <><button className={so === 'todos' ? 'on' : ''} onClick={() => setSo('todos')}>Todas</button><button className={so === 'rede' ? 'on' : ''} onClick={() => setSo('rede')}>Só a {apoio.redeNome ?? 'rede própria'}</button></>}
        {([['internacoes', 'Mais internações'], ['valor', 'Mais dinheiro'], ['mortalidade', 'Mais mortes'], ['ocupacao', 'Mais cheios']] as const).map(([k, t]) => <button key={k} className={ordem === k ? 'on' : ''} onClick={() => setOrdem(k)}>{t}</button>)}
      </div>
      <input className="dp-busca" placeholder="Buscar hospital, UPA ou código CNES" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <Lista itens={lista} ini={10} chave={(u, i) => `${u.cnes ?? u.nome}${i}`} linha={(u) => (
        <div className="dp-item"><span>
          <b>{u.nome}{u.propria ? ' · rede própria' : ''}</b>
          <small>{n(u.internacoes)} internações · {um(u.media_dias)} dias em média · {n(u.obitos)} mortes ({um(u.mortalidade)}%)</small>
          <small>{u.ocupacao != null ? `Ocupação estimada ${u.ocupacao}% de ${n(u.leitos)} leitos SUS` : 'Sem leitos SUS no cadastro para estimar a ocupação'}{u.cnes ? ` · CNES ${u.cnes}` : ''}</small>
        </span><span className="dp-v"><b>{reais(u.valor)}</b><small>pagos</small></span></div>
      )} />
      <p className="dica">Ocupação estimada = dias de internação pelo SUS divididos pelos leitos SUS do cadastro. Não é a ocupação de hoje: essa não é pública.</p>
      <Rodape d={h} />
    </section>
  )
}

function Cirurgias({ h, estado }: { h: RxHospitais | null; estado?: boolean }) {
  const c = h?.cirurgias
  if (!c) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · SIH · CIRURGIAS" tit="Cirurgias" sub="marcadas e de urgência" /><Espera o="As cirurgias" /></section>
  const pctEl = c.total ? Math.round((c.eletivas / c.total) * 100) : 0
  const max = Math.max(1, ...(c.unidades ?? []).map((u) => u.total))
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · SIH · CIRURGIAS" p={c.periodo} tit={estado ? 'Cirurgias no estado' : 'Cirurgias na cidade'} sub="internações para cirurgia pagas pelo SUS, nos últimos 12 meses" />
      <div className="dp-kpis">
        <div><b>{n(c.total)}</b><small>cirurgias</small></div>
        <div><b>{n(c.eletivas)}</b><small>marcadas (eletivas), {pctEl}%</small></div>
        <div><b>{n(c.urgencia)}</b><small>de urgência</small></div>
      </div>
      <p className="dp-sec">POR HOSPITAL</p>
      <Lista itens={c.unidades ?? []} chave={(u, i) => `${u.cnes ?? u.nome}${i}`} linha={(u) => (
        <Barra nome={u.nome} valor={u.total} max={max} texto={n(u.total)} sub={`${n(u.eletivas)} marcadas · ${n(u.urgencia)} de urgência`} />
      )} />
      <Rodape d={h} />
    </section>
  )
}

function Evitaveis({ e, estado }: { e: RxEvitaveis | null; estado?: boolean }) {
  if (!e) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · SIH" tit="Internações que dava para evitar" sub="com um posto de saúde funcionando bem" /><Espera o="Este dado" /></section>
  const max = Math.max(1, ...(e.causas ?? []).map((c) => c.internacoes))
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · SIH · ATENÇÃO PRIMÁRIA" p={e.periodo} tit="Internações que dava para evitar" sub={`${estado ? 'no estado' : 'na cidade'}, com o cuidado certo no posto de saúde`} />
      <div className="dp-kpis">
        <div><b>{n(e.valor)}</b><small>internações evitáveis</small></div>
        <div className={(e.percentual ?? 0) > 20 ? 'ruim' : ''}><b>{um(e.percentual)}%</b><small>das internações ({n(e.total_internacoes)} no total)</small></div>
        <div><b>{reais(e.valor_gasto)}</b><small>gastos com elas</small></div>
      </div>
      <p className="dp-sec">AS QUE MAIS PESAM</p>
      <Lista itens={e.causas ?? []} chave={(c) => c.nome} linha={(c) => <Barra nome={c.nome} valor={c.internacoes} max={max} texto={n(c.internacoes)} sub={reais(c.valor)} />} />
      <Rodape d={e} />
    </section>
  )
}

function LeitosTipo({ s, estado }: { s: RxEstrutura | null; estado?: boolean }) {
  const l = s?.leitos, u = s?.uti
  if (!l && !u) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · CNES · LEITOS" tit="Leitos por tipo e UTI" sub="SUS e particulares" /><Espera o="Os leitos por tipo" /></section>
  const maxL = Math.max(1, ...(l?.tipos ?? []).map((x) => x.existentes))
  const maxU = Math.max(1, ...(u?.tipos ?? []).map((x) => x.existentes))
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · CNES · LEITOS" p={l?.periodo ?? u?.periodo} tit={estado ? 'Leitos do estado por tipo' : 'Leitos da cidade por tipo'} sub="quantos existem, quantos são do SUS e quantos são particulares" />
      <div className="dp-kpis">
        {l && <div><b>{n(l.existentes)}</b><small>leitos de internação ({n(l.sus)} SUS)</small></div>}
        {u && <div><b>{n(u.existentes)}</b><small>leitos de UTI e complementares ({n(u.sus)} SUS)</small></div>}
      </div>
      {u && (u.tipos ?? []).length > 0 && <><p className="dp-sec">UTI E COMPLEMENTARES</p>
        <Lista itens={u.tipos ?? []} chave={(x) => x.nome} linha={(x) => <Barra nome={x.nome} valor={x.existentes} max={maxU} texto={n(x.existentes)} sub={`${n(x.sus)} SUS · ${n(x.nao_sus)} particulares`} />} /></>}
      {l && (l.tipos ?? []).length > 0 && <><p className="dp-sec">INTERNAÇÃO POR ESPECIALIDADE</p>
        <Lista itens={l.tipos ?? []} chave={(x) => x.nome} linha={(x) => <Barra nome={x.nome} valor={x.existentes} max={maxL} texto={n(x.existentes)} sub={`${n(x.sus)} SUS · ${n(x.nao_sus)} particulares`} />} /></>}
      <Rodape d={s} />
    </section>
  )
}

/** Mapa da rede própria (CNES: latitude e longitude de cada unidade). Dono 17/12: mapa das unidades e do SAMU. */
type UnidRede = { cnes?: string; nome?: string; tipo?: string; tipo_codigo?: string; bairro?: string; lat?: number; lng?: number }
const GRUPOS_MAPA: { id: string; nome: string; tipos: string[] }[] = [
  { id: 'todas', nome: 'Todas', tipos: [] },
  { id: 'urgencia', nome: 'SAMU, UPA e pronto-socorro', tipos: ['20', '21', '42', '73', '76'] },
  { id: 'basica', nome: 'Postos e UBS', tipos: ['1', '2', '71'] },
  { id: 'hospital', nome: 'Hospitais', tipos: ['5', '7', '15', '62'] },
  { id: 'caps', nome: 'CAPS', tipos: ['70'] },
]
function MapaRede({ rede, nomeRede, estado }: { rede?: Record<string, unknown>; nomeRede?: string; estado?: boolean }) {
  const [g, setG] = useState('todas')
  const todas = Object.values(rede ?? {}) as UnidRede[]
  if (!todas.length) return null
  const urg = GRUPOS_MAPA[1].tipos
  const grupo = GRUPOS_MAPA.find((x) => x.id === g)!
  const lista = todas.filter((u) => g === 'todas' || grupo.tipos.includes(String(u.tipo_codigo)))
  const pontos = lista.filter((u) => Number.isFinite(u.lat) && Number.isFinite(u.lng)).map((u) => ({ lat: u.lat!, lng: u.lng!, ruim: urg.includes(String(u.tipo_codigo)), titulo: `${u.nome ?? ''} · ${u.tipo ?? ''}${u.bairro ? ` · ${u.bairro}` : ''}` }))
  return <>
    <p className="dp-sec">MAPA DA REDE {estado ? 'ESTADUAL' : 'MUNICIPAL'}{nomeRede ? ` (${nomeRede.toUpperCase()})` : ''}</p>
    <div className="dp-chips">{GRUPOS_MAPA.map((x) => <button key={x.id} className={g === x.id ? 'on' : ''} onClick={() => setG(x.id)}>{x.nome}</button>)}</div>
    <Mapa pontos={pontos} vazio="Nenhuma unidade deste tipo com endereço no mapa." />
    <p className="dica">{n(pontos.length)} de {n(lista.length)} unidades com o ponto no mapa (cadastro do CNES). Em vermelho: SAMU, UPA e pronto-socorro.</p>
  </>
}

function Unidades({ s, prod, estado, apoio }: { s: RxEstrutura | null; prod: RxProducao | null; estado?: boolean; apoio?: Apoio }) {
  const u = s?.unidades
  if (!u) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · CNES" tit="CAPS, SAMU, UPAs e outras unidades" sub="quantas existem" /><Espera o="As unidades por tipo" /></section>
  const max = Math.max(1, ...(u.tipos ?? []).map((x) => x.quantidade))
  const caps = prod?.formas?.caps
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · CNES · UNIDADES" p={u.periodo} tit={estado ? 'Unidades de saúde do estado por tipo' : 'Unidades de saúde da cidade por tipo'} sub="públicas e particulares, pelo cadastro do Ministério" />
      <div className="dp-kpis">
        {(u.destaque ?? []).slice(0, 4).map((x) => <div key={x.nome}><b>{n(x.quantidade)}</b><small>{x.nome}</small></div>)}
      </div>
      {caps && caps.quantidade > 0 && <p className="dp-var">Os CAPS fizeram {n(caps.quantidade)} atendimentos psicossociais em 12 meses ({reais(caps.valor)}).</p>}
      <p className="dp-sec">TODOS OS TIPOS</p>
      <Lista itens={u.tipos ?? []} chave={(x) => x.nome} linha={(x) => <Barra nome={x.nome} valor={x.quantidade} max={max} texto={n(x.quantidade)} />} />
      <MapaRede rede={apoio?.rede} nomeRede={apoio?.redeNome} estado={estado} />
      <Rodape d={s} />
    </section>
  )
}

function Aparelhos({ s, estado }: { s: RxEstrutura | null; estado?: boolean }) {
  const a = s?.aparelhos
  const [todos, setTodos] = useState(false)
  if (!a) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · CNES · APARELHOS" tit="Aparelhos" sub="tomógrafos, mamógrafos, raio-x e outros" /><Espera o="Os aparelhos" /></section>
  const l = (todos ? a.todos : a.principais) ?? []
  const max = Math.max(1, ...l.map((x) => x.existentes))
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · CNES · APARELHOS" p={a.periodo} tit={estado ? 'Aparelhos no estado' : 'Aparelhos na cidade'} sub="quantos existem, quantos funcionam e quantos atendem o SUS" />
      <div className="dp-chips"><button className={!todos ? 'on' : ''} onClick={() => setTodos(false)}>Principais</button><button className={todos ? 'on' : ''} onClick={() => setTodos(true)}>Todos ({(a.todos ?? []).length})</button></div>
      {l.map((x) => <Barra key={x.nome} nome={x.nome} valor={x.existentes} max={max} texto={n(x.existentes)} ruim={(x.em_uso ?? 0) < x.existentes} sub={`${n(x.em_uso)} funcionando · ${n(x.sus)} no SUS${(x.em_uso ?? 0) < x.existentes ? ` · ${n(x.existentes - (x.em_uso ?? 0))} parados` : ''}`} />)}
      <Rodape d={s} />
    </section>
  )
}

function Profissionais({ s, pop, estado }: { s: RxEstrutura | null; pop?: number | null; estado?: boolean }) {
  const p = s?.profissionais, m = s?.medicos
  if (!p && !m) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · CNES · PROFISSIONAIS" tit="Profissionais" sub="médicos, enfermeiros e todas as categorias" /><Espera o="Os profissionais" /></section>
  const porMil = (v?: number) => (pop && v ? numBR((v / pop) * 1000, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : null)
  const maxC = Math.max(1, ...(p?.categorias ?? []).map((x) => x.total ?? 0))
  const maxE = Math.max(1, ...(m?.especialidades ?? []).map((x) => x.total))
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · CNES · PROFISSIONAIS" p={p?.periodo ?? m?.periodo} tit={estado ? 'Profissionais de saúde no estado' : 'Profissionais de saúde na cidade'} sub={pop ? 'quantos são, quantos atendem o SUS e quantos há para cada mil moradores' : 'quantos são e quantos atendem o SUS'} />
      <div className="dp-kpis">
        {p && <div><b>{n(p.total)}</b><small>vínculos de profissionais ({n(p.sus)} no SUS)</small></div>}
        {m && <div><b>{n(m.total)}</b><small>vínculos de médicos{porMil(m.total) ? ` · ${porMil(m.total)} por mil moradores` : ''}</small></div>}
      </div>
      {p && <><p className="dp-sec">POR CATEGORIA</p>
        {(p.categorias ?? []).map((c) => <Barra key={c.id} nome={c.nome} valor={c.total ?? 0} max={maxC} texto={n(c.total)} sub={`${n(c.sus)} no SUS${porMil(c.total) ? ` · ${porMil(c.total)} por mil moradores` : ''}`} />)}</>}
      {m && (m.especialidades ?? []).length > 0 && <><p className="dp-sec">MÉDICOS POR ESPECIALIDADE</p>
        <Lista itens={m.especialidades ?? []} chave={(x) => x.nome} linha={(x) => <Barra nome={x.nome} valor={x.total} max={maxE} texto={n(x.total)} sub={`${n(x.sus)} no SUS`} />} /></>}
      <Rodape d={s} />
    </section>
  )
}

function ProducaoProf({ p, estado }: { p: RxProducao | null; estado?: boolean }) {
  const x = p?.por_profissional
  const [ver, setVer] = useState<'cat' | 'ocup'>('cat')
  if (!x) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · SIA" tit="Produção por profissional" sub="o que cada categoria fez no SUS" /><Espera o="A produção por profissional" /></section>
  const l = ver === 'cat' ? (x.categorias ?? []).map((c) => ({ nome: c.nome, q: c.quantidade ?? 0 })) : (x.ocupacoes ?? []).map((o) => ({ nome: o.nome, q: o.quantidade }))
  const max = Math.max(1, ...l.map((y) => y.q))
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · SIA · PRODUÇÃO" p={x.periodo} tit={estado ? 'Produção dos profissionais no estado' : 'Produção dos profissionais na cidade'} sub="procedimentos aprovados no SUS por categoria, sem nome de ninguém" />
      <div className="dp-kpis"><div><b>{n(x.total)}</b><small>procedimentos em 12 meses</small></div></div>
      <div className="dp-chips"><button className={ver === 'cat' ? 'on' : ''} onClick={() => setVer('cat')}>Por categoria</button><button className={ver === 'ocup' ? 'on' : ''} onClick={() => setVer('ocup')}>Por ocupação</button></div>
      <Lista itens={l} chave={(y) => y.nome} linha={(y) => <Barra nome={y.nome} valor={y.q} max={max} texto={n(y.q)} />} />
      <p className="dica">Farmacêuticos aparecem alto porque cada remédio entregue nas farmácias especializadas conta como um procedimento. Postos e UBS registram no SISAB, não aqui.</p>
      <Rodape d={p} />
    </section>
  )
}

function AltoCusto({ p, estado }: { p: RxProducao | null; estado?: boolean }) {
  const a = p?.alta_complexidade, m = p?.media_complexidade, f = p?.formas
  const [ver, setVer] = useState<'alta' | 'media'>('alta')
  if (!a && !m) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · SIA" tit="Exames e tratamentos de alto custo" sub="tomografia, ressonância, quimioterapia, hemodiálise" /><Espera o="Este dado" /></section>
  const atual = ver === 'alta' ? a : m
  const max = Math.max(1, ...(atual?.itens ?? []).map((x) => x.valor))
  const destaques = f ? ([['Hemodiálise', f.hemodialise], ['Quimioterapia', f.quimioterapia], ['Radioterapia', f.radioterapia], ['Tomografia', f.tomografia], ['Ressonância', f.ressonancia], ['Transplantes', f.transplante], ['Sangue', f.sangue]] as const).filter(([, s]) => s && s.quantidade > 0) : []
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · SIA · ALTO CUSTO" p={a?.periodo ?? m?.periodo} tit={estado ? 'Exames e tratamentos no estado' : 'Exames e tratamentos na cidade'} sub="média e alta complexidade, pagos pelo SUS nos últimos 12 meses" />
      <div className="dp-kpis">
        {a && <div><b>{reais(a.valor)}</b><small>alta complexidade ({n(a.quantidade)})</small></div>}
        {m && <div><b>{reais(m.valor)}</b><small>média complexidade ({n(m.quantidade)})</small></div>}
      </div>
      {destaques.length > 0 && <><p className="dp-sec">DESTAQUES</p>
        {destaques.map(([nome, s]) => <div key={nome} className="dp-item"><span><b>{nome}</b><small>{n(s.quantidade)} procedimentos</small></span><span className="dp-v"><b>{reais(s.valor)}</b></span></div>)}</>}
      <div className="dp-chips"><button className={ver === 'alta' ? 'on' : ''} onClick={() => setVer('alta')}>Alta complexidade</button><button className={ver === 'media' ? 'on' : ''} onClick={() => setVer('media')}>Média complexidade</button></div>
      <Lista itens={atual?.itens ?? []} chave={(x) => `${x.codigo}${x.nome}`} linha={(x) => <Barra nome={x.nome} valor={x.valor} max={max} texto={reais(x.valor)} sub={`${n(x.quantidade)} procedimentos`} />} />
      <Rodape d={p} />
    </section>
  )
}

function Remedios({ p, estado }: { p: RxProducao | null; estado?: boolean }) {
  const r = p?.medicamentos
  const [busca, setBusca] = useState('')
  if (!r) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · SIA" tit="Remédios de alto custo" sub="um por um" /><Espera o="Os remédios de alto custo" /></section>
  const l = (r.itens ?? []).filter((x) => !busca || semAc(x.nome).includes(semAc(busca)))
  const max = Math.max(1, ...(r.itens ?? []).map((x) => x.valor))
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · SIA · MEDICAMENTOS" p={r.periodo} tit={estado ? 'Remédios de alto custo no estado' : 'Remédios de alto custo na cidade'} sub="componente especializado, um por um, nos últimos 12 meses" />
      <div className="dp-kpis"><div><b>{reais(r.valor)}</b><small>pagos pelo SUS</small></div><div><b>{n(r.quantidade)}</b><small>unidades entregues</small></div><div><b>{n(r.total_itens)}</b><small>remédios diferentes</small></div></div>
      <input className="dp-busca" placeholder="Buscar remédio" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <Lista itens={l} chave={(x) => `${x.codigo}${x.nome}`} linha={(x) => <Barra nome={x.nome} valor={x.valor} max={max} texto={reais(x.valor)} sub={`${n(x.quantidade)} unidades`} />} />
      <p className="dica">A entrega nas farmácias dos postos (remédios básicos) não é pública por cidade.</p>
      <Rodape d={p} />
    </section>
  )
}

function Prenatal({ v, estado }: { v: RxVida | null; estado?: boolean }) {
  const s = v?.prenatal?.serie ?? []
  const u = ult(s)
  if (!u) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · SINASC" tit="Pré-natal" sub="se as gestantes fazem as consultas" /><Espera o="O pré-natal" /></section>
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · SINASC · PRÉ-NATAL" tit={estado ? 'Pré-natal no estado' : 'Pré-natal na cidade'} sub="consultas feitas pelas mães dos bebês nascidos, por ano" />
      <div className="dp-kpis">
        <div className={(u.pct_sete ?? 100) < 70 ? 'ruim' : ''}><b>{um(u.pct_sete)}%</b><small>com 7 consultas ou mais em {u.ano}</small></div>
        {v?.inicio_prenatal?.pct_ate_3_meses != null && <div><b>{um(v.inicio_prenatal.pct_ate_3_meses)}%</b><small>começaram nos 3 primeiros meses</small></div>}
        <div className={u.nenhuma > 0 ? 'ruim' : ''}><b>{n(u.nenhuma)}</b><small>mães sem nenhuma consulta</small></div>
      </div>
      <p className="dp-sec">ANO A ANO</p>
      {s.map((x) => <Barra key={x.ano} nome={String(x.ano)} valor={x.pct_sete ?? 0} max={100} texto={`${um(x.pct_sete)}%`} sub={`${n(x.sete_ou_mais)} de ${n(x.nascidos)} nascidos`} />)}
      <p className="dica">O Ministério recomenda pelo menos 7 consultas. O último ano pode ainda estar incompleto.</p>
      <Rodape d={v} />
    </section>
  )
}

/* Mapa da gestão (17/12): gravidez na adolescência, saúde mental e saúde bucal */
const capsDe = (s?: RxEstrutura | null) => (s?.unidades?.tipos ?? []).filter((x) => /psicossocial|caps/.test(semAc(x.nome))).reduce((t, x) => t + x.quantidade, 0)
const porMilHab = (v: number, pop?: number | null) => (pop ? um((v / pop) * 1000) : null)

function Adolescentes({ v, estado }: { v: RxVida | null; estado?: boolean }) {
  const s = v?.adolescentes?.serie ?? []
  const u = ult(s)
  if (!u) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · SINASC" tit="Gravidez na adolescência" sub="bebês de mães com até 19 anos" /><Espera o="A gravidez na adolescência" /></section>
  const max = Math.max(1, ...s.map((x) => x.pct ?? 0))
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · SINASC · ADOLESCÊNCIA" p={v?.adolescentes?.periodo} tit={estado ? 'Gravidez na adolescência no estado' : 'Gravidez na adolescência na cidade'} sub="bebês nascidos de mães com até 19 anos, por residência da mãe" />
      <div className="dp-kpis">
        <div className={(u.pct ?? 0) >= 15 ? 'ruim' : ''}><b>{um(u.pct)}%</b><small>dos bebês de mães até 19 anos ({u.ano})</small></div>
        <div className={u.ate14 > 0 ? 'ruim' : ''}><b>{n(u.ate14)}</b><small>bebês de meninas com até 14 anos</small></div>
        <div><b>{n(u.de15a19)}</b><small>bebês de mães de 15 a 19 anos</small></div>
      </div>
      <p className="dp-sec">ANO A ANO</p>
      {s.map((x) => <Barra key={x.ano} nome={String(x.ano)} valor={x.pct ?? 0} max={max} texto={`${um(x.pct)}%`} sub={`${n(x.adolescentes)} de ${n(x.nascidos)} nascidos`} />)}
      <p className="dica">Gravidez até os 14 anos é sempre caso para a rede de proteção. O último ano pode ainda estar incompleto.</p>
      <Rodape d={v} />
    </section>
  )
}

function Mental({ s, p, pop, estado }: { s: RxEstrutura | null; p: RxProducao | null; pop?: number | null; estado?: boolean }) {
  const caps = (s?.unidades?.tipos ?? []).filter((x) => /psicossocial|caps/.test(semAc(x.nome)))
  const leitos = (s?.leitos?.tipos ?? []).filter((x) => /psiquiatr|saude mental/.test(semAc(x.nome)))
  const psi = (s?.profissionais?.categorias ?? []).find((x) => x.id === 'psicologos')
  const at = p?.formas?.caps
  if (!s?.unidades && !at) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · CNES E SIA" tit="Saúde mental" sub="CAPS, leitos e atendimentos" /><Espera o="A saúde mental" /></section>
  const nLeitos = leitos.reduce((t, x) => t + x.existentes, 0), nLeitosSus = leitos.reduce((t, x) => t + x.sus, 0)
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · CNES E SIA · SAÚDE MENTAL" p={s?.unidades?.periodo} tit={estado ? 'Saúde mental no estado' : 'Saúde mental na cidade'} sub="a rede de atenção psicossocial" />
      <div className="dp-kpis">
        <div><b>{n(capsDe(s))}</b><small>CAPS</small></div>
        {at && <div><b>{n(at.quantidade)}</b><small>atendimentos nos CAPS em 12 meses ({reais(at.valor)})</small></div>}
        <div><b>{n(nLeitos)}</b><small>leitos de psiquiatria ({n(nLeitosSus)} no SUS)</small></div>
        {psi && <div><b>{n(psi.total ?? 0)}</b><small>psicólogos{porMilHab(psi.total ?? 0, pop) ? ` (${porMilHab(psi.total ?? 0, pop)} por mil habitantes)` : ''}</small></div>}
      </div>
      {caps.length > 0 && <><p className="dp-sec">CAPS POR TIPO</p>{caps.map((x) => <Barra key={x.nome} nome={x.nome} valor={x.quantidade} max={Math.max(1, ...caps.map((c) => c.quantidade))} texto={n(x.quantidade)} />)}</>}
      <p className="dica">Leitos e unidades do último mês do CNES; atendimentos aprovados no SUS nos últimos 12 meses.</p>
      <Rodape d={s ?? p} />
    </section>
  )
}

function Bucal({ s, p, pop, estado }: { s: RxEstrutura | null; p: RxProducao | null; pop?: number | null; estado?: boolean }) {
  const b = p?.formas?.bucal
  const dent = (s?.profissionais?.categorias ?? []).find((x) => x.id === 'dentistas')
  if (!b && !dent) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · SIA E CNES" tit="Saúde bucal" sub="dentistas e tratamentos" /><Espera o="A saúde bucal" /></section>
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · SIA E CNES · SAÚDE BUCAL" p={p?.formas?.periodo} tit={estado ? 'Saúde bucal no estado' : 'Saúde bucal na cidade'} sub="tratamentos de dente e dentistas" />
      <div className="dp-kpis">
        {b && <div><b>{n(b.quantidade)}</b><small>tratamentos odontológicos no SUS em 12 meses ({reais(b.valor)})</small></div>}
        {b && porMilHab(b.quantidade, pop) && <div><b>{porMilHab(b.quantidade, pop)}</b><small>tratamentos por mil habitantes</small></div>}
        {dent && <div><b>{n(dent.total)}</b><small>dentistas ({n(dent.sus)} atendem no SUS)</small></div>}
      </div>
      {b?.itens && b.itens.length > 0 && <><p className="dp-sec">O QUE ENTRA NA CONTA</p><p className="dica">{b.itens.join(' · ')}</p></>}
      <p className="dica">Produção dos dentistas fora dos postos de saúde. O que é feito nas UBS entra pelo sistema da atenção primária.</p>
      <Rodape d={p ?? s} />
    </section>
  )
}

function Bebes({ v, estado }: { v: RxVida | null; estado?: boolean }) {
  const t = v?.infantil?.taxa ?? [], r = v?.maternas?.razao ?? [], ev = v?.evitaveis
  if (!t.length && !r.length) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · SIM" tit="Mortes de bebês e de mães" sub="por ano" /><Espera o="Este dado" /></section>
  const u = ult(t), ur = ult(r)
  const maxT = Math.max(1, ...t.map((x) => x.por_mil))
  const maxE = Math.max(1, ...(ev?.causas ?? []).map((x) => x.n))
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · SIM E SINASC" tit={estado ? 'Mortes de bebês e de mães no estado' : 'Mortes de bebês e de mães na cidade'} sub="por residência da mãe, por ano" />
      <div className="dp-kpis">
        {u && <div><b>{um(u.por_mil)}</b><small>mortes de bebês por mil nascidos ({u.ano})</small></div>}
        {ur && <div><b>{n(ur.por_100mil)}</b><small>mortes de mães por 100 mil nascidos ({ur.ano}, {n(ur.obitos)} mães)</small></div>}
        {ev?.evitaveis != null && <div className="ruim"><b>{n(ev.evitaveis)}</b><small>mortes de crianças até 4 anos que dava para evitar ({faixa(ev.periodo)})</small></div>}
      </div>
      {t.length > 0 && <><p className="dp-sec">BEBÊS ATÉ 1 ANO, POR MIL NASCIDOS</p>
        {t.map((x) => <Barra key={x.ano} nome={String(x.ano)} valor={x.por_mil} max={maxT} texto={um(x.por_mil)} sub={`${n(x.obitos)} mortes · ${n(x.nascidos)} nascidos`} />)}</>}
      {ev && (ev.causas ?? []).length > 0 && <><p className="dp-sec">O QUE EVITARIA AS MORTES DE CRIANÇAS</p>
        <Lista itens={ev.causas ?? []} chave={(x) => x.nome} linha={(x) => <Barra nome={x.nome} valor={x.n} max={maxE} texto={n(x.n)} />} /></>}
      <Rodape d={v} />
    </section>
  )
}

function Doencas2({ d, estado }: { d: RxDoencas | null; estado?: boolean }) {
  if (!d) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · SINAN" tit="Outras doenças" sub="tuberculose, sífilis, aids, violência e outras" /><Espera o="As outras doenças" /></section>
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · SINAN · NOTIFICAÇÕES" tit={estado ? 'Outras doenças no estado' : 'Outras doenças na cidade'} sub="casos notificados por ano (aids: mortes por ano)" />
      {(d.doencas ?? []).map((x) => {
        const ant = (x.serie ?? []).find((y) => y.ano === x.ultimo.ano - 1)
        const max = Math.max(1, ...(x.serie ?? []).map((y) => y.n))
        const sobe = ant && x.ultimo.n > ant.n * 1.15 && x.ultimo.n >= 20
        return (
          <div key={x.id} className="dp-item"><span style={{ flex: 1 }}>
            <b>{x.nome}</b>
            <small>{n(x.ultimo.n)} {x.medida ?? 'casos'} em {x.ultimo.ano}{ant ? ` · ${n(ant.n)} em ${ant.ano}` : ''}{sobe ? ' · subiu' : ''}</small>
            <div className="dp-semanas dp-meses" aria-label={`${x.nome} por ano`}>{(x.serie ?? []).map((y, i) => <i key={y.ano} title={`${y.ano}: ${n(y.n)}`} className={i === (x.serie ?? []).length - 1 ? 'deste' : ''} style={{ height: `${Math.max(3, (y.n / max) * 100)}%` }} />)}</div>
          </span></div>
        )
      })}
      <Rodape d={d} />
    </section>
  )
}

function Aps({ a, estado }: { a: RxAps | null; estado?: boolean }) {
  if (!a) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · ATENÇÃO PRIMÁRIA" tit="Atenção primária" sub="equipes de saúde da família e agentes comunitários" /><Espera o="A cobertura da atenção primária" /></section>
  const fora = Math.max(0, a.populacao - a.pessoas_cobertas)
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec={`SAÚDE · ATENÇÃO PRIMÁRIA${a.competencia ? ` · ${mesAno(a.competencia)}` : ''}`} tit={estado ? 'Atenção primária no estado' : 'Atenção primária na cidade'} sub="quantas pessoas as equipes conseguem acompanhar" />
      <div className="dp-kpis">
        {a.valor != null && <div className={a.valor < 70 ? 'ruim' : undefined}><b>{um(a.valor)}%</b><small>da população coberta</small></div>}
        <div><b>{n(fora)}</b><small>pessoas fora da cobertura</small></div>
        {a.acs?.cobertura != null && <div><b>{um(a.acs.cobertura)}%</b><small>cobertas por agentes comunitários ({n(a.acs.ativos)} agentes)</small></div>}
      </div>
      <p className="dp-sec">EQUIPES</p>
      <Barra nome="Saúde da família" valor={a.equipes.esf} max={Math.max(1, a.equipes.esf)} texto={n(a.equipes.esf)} />
      <Barra nome="Atenção primária" valor={a.equipes.eap} max={Math.max(1, a.equipes.esf)} texto={n(a.equipes.eap)} />
      <Barra nome="Consultório na rua" valor={a.equipes.ecr} max={Math.max(1, a.equipes.esf)} texto={n(a.equipes.ecr)} />
      {a.equipes.prisional > 0 && <Barra nome="Saúde no presídio" valor={a.equipes.prisional} max={Math.max(1, a.equipes.esf)} texto={n(a.equipes.prisional)} />}
      <Rodape d={a} />
    </section>
  )
}

const cap = (t?: string | null) => (t ? t.charAt(0) + t.slice(1).toLowerCase() : '-')
const notaRuim = (t?: string | null) => /SUFICIENTE|REGULAR/.test(String(t ?? ''))
function NotaEquipes({ a, estado }: { a: RxAps | null; estado?: boolean }) {
  const t = a?.nota
  if (!a || !t) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · ATENÇÃO PRIMÁRIA" tit="Nota das equipes" sub="como o Ministério avalia e paga as equipes" /><Espera o="A nota das equipes" /></section>
  const maxEq = Math.max(1, t.esf.pagas)
  const maxPl = Math.max(1, ...(t.planos ?? []).map((x) => x.valor))
  const notas = (c: Record<string, number>) => Object.entries(c).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${n(v)} ${cap(k).toLowerCase()}`).join(' · ')
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec={`SAÚDE · PAGAMENTO DA ATENÇÃO PRIMÁRIA · PARCELA ${mesAno(t.parcela)}`} tit={estado ? 'Nota das equipes no estado' : 'Nota das equipes na cidade'} sub="como o Ministério avalia e quanto paga, mês a mês" />
      <div className="dp-kpis">
        {t.qualidade && <div className={notaRuim(t.qualidade) ? 'ruim' : undefined}><b>{cap(t.qualidade)}</b><small>nota de qualidade das equipes</small></div>}
        {t.vinculo && <div className={notaRuim(t.vinculo) ? 'ruim' : undefined}><b>{cap(t.vinculo)}</b><small>nota de vínculo com a população</small></div>}
        {!t.qualidade && <div className={Object.keys(t.notas_qualidade).some(notaRuim) ? 'ruim' : Object.keys(t.notas_qualidade).length ? 'bom' : undefined}><b>{notas(t.notas_qualidade) || '-'}</b><small>cidades por nota de qualidade</small></div>}
        <div><b>{reais(t.repasse)}</b><small>pagos na parcela{t.descontos > 0 ? ` (${reais(t.descontos)} descontados)` : ''}</small></div>
      </div>
      <p className="dp-sec">EQUIPES DE SAÚDE DA FAMÍLIA, PELO QUANTO RECEBERAM</p>
      <Barra nome="Receberam 100%" valor={t.esf.a100} max={maxEq} texto={n(t.esf.a100)} />
      <Barra nome="Receberam 75%" valor={t.esf.a75} max={maxEq} texto={n(t.esf.a75)} ruim={t.esf.a75 > 0} />
      {t.esf.a50 > 0 && <Barra nome="Receberam 50%" valor={t.esf.a50} max={maxEq} texto={n(t.esf.a50)} ruim />}
      <Barra nome="Receberam 25%" valor={t.esf.a25} max={maxEq} texto={n(t.esf.a25)} ruim={t.esf.a25 > 0} />
      <p className="dp-sec">DINHEIRO DAS EQUIPES DE SAÚDE DA FAMÍLIA</p>
      <Barra nome="Parte fixa" valor={t.esf.fixo} max={Math.max(1, t.esf.total)} texto={reais(t.esf.fixo)} />
      <Barra nome="Parte pelo vínculo" valor={t.esf.vinculo} max={Math.max(1, t.esf.total)} texto={reais(t.esf.vinculo)} />
      <Barra nome="Parte pela qualidade" valor={t.esf.qualidade} max={Math.max(1, t.esf.total)} texto={reais(t.esf.qualidade)} />
      {(t.emulti.nota || t.bucal.nota || t.equidade) && <p className="dica">
        {t.emulti.nota && <>Equipes multiprofissionais: nota {cap(t.emulti.nota).toLowerCase()}. </>}
        {t.bucal.nota && <>Saúde bucal: nota {t.bucal.nota.toLowerCase()}. </>}
        {t.equidade && <>Faixa de equidade: {cap(t.equidade).toLowerCase()} (quanto maior a vulnerabilidade, mais o Ministério paga).</>}
      </p>}
      {!t.qualidade && <p className="dica">Nota de vínculo: {notas(t.notas_vinculo) || '-'}.</p>}
      {(t.abaixo_de_bom?.length ?? 0) > 0 && <><p className="dp-sec">CIDADES ABAIXO DE BOM</p>
        {t.abaixo_de_bom!.map((x) => <div key={x.nome} className="dp-linha ruim"><div className="dp-t"><span>{cap(x.nome)}</span><b>qualidade {cap(x.qualidade).toLowerCase()} · vínculo {cap(x.vinculo).toLowerCase()}</b></div></div>)}</>}
      <p className="dp-sec">PARA QUE VEIO O DINHEIRO</p>
      {(t.planos ?? []).map((x) => <Barra key={x.nome} nome={x.nome} valor={x.valor} max={maxPl} texto={reais(x.valor)} />)}
      <Rodape d={{ ...a, competencia: t.parcela, periodo_rotulo: `parcela de ${mesAno(t.parcela)}`, aviso: `Nota e pagamento da parcela ${mesAno(t.parcela)} do Ministério da Saúde${estado ? `, soma das ${t.cidades} cidades` : ''}. Notas: ótimo, bom, suficiente e regular; abaixo de bom, a equipe recebe menos.` }} />
    </section>
  )
}

const TIPO_GASTO: [RegExp, string][] = [[/aten[cç][aã]o b[aá]sica/i, 'postos, equipes de saúde da família e agentes'], [/hospitalar/i, 'hospitais, UPAs, consultas e exames especializados'],
  [/profil[aá]tico/i, 'remédios e vacinas'], [/epidemiol/i, 'dengue, vacinação e controle de doenças'], [/sanit[aá]ria/i, 'fiscalização de lojas, alimentos e serviços'], [/administra/i, 'gestão da secretaria'], [/alimenta/i, 'alimentação e nutrição']]
function GastoSaude({ c, pop, estado }: { c: ContasSaude | null; pop?: number | null; estado?: boolean }) {
  const s = c?.areas?.saude
  if (!c || !s) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · CONTAS OFICIAIS" tit="Gasto da saúde por tipo" sub="atenção básica, hospitais, vigilância e remédios" /><Espera o="O gasto da saúde por tipo" /></section>
  const subs = s.subfuncoes ?? []
  const total = s.liquidado ?? s.empenhado ?? 0
  const max = Math.max(1, ...subs.map((x) => x.liquidado ?? x.empenhado ?? 0))
  const m = c.minimos?.saude
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec={`SAÚDE · CONTAS OFICIAIS${c.periodo_rotulo ? ` · ${c.periodo_rotulo.toUpperCase()}` : ''}`} tit={estado ? 'Gasto da saúde do governo, por tipo' : 'Gasto da saúde da prefeitura, por tipo'} sub="o que já foi entregue (liquidado) no ano, pelo relatório enviado ao Tesouro" />
      <div className="dp-kpis">
        <div><b>{reais(total)}</b><small>gastos com saúde no ano{s.dotacao ? ` (${um((total / s.dotacao) * 100)}% do orçamento)` : ''}</small></div>
        {pop ? <div><b>{reais(total / pop)}</b><small>por habitante</small></div> : null}
        {m && <div className={m.minimo != null && m.aplicado < m.minimo ? 'ruim' : undefined}><b>{um(m.aplicado)}%</b><small>dos impostos aplicados em saúde (mínimo {m.minimo != null ? `${um(m.minimo)}%` : estado ? '12%' : '15%'})</small></div>}
      </div>
      {subs.length > 0 ? <><p className="dp-sec">POR TIPO DE GASTO</p>
        {subs.map((x) => { const v = x.liquidado ?? x.empenhado ?? 0; const o = TIPO_GASTO.find(([re]) => re.test(x.nome)); return <Barra key={x.nome} nome={x.nome} valor={v} max={max} texto={`${reais(v)} · ${um(total ? (v / total) * 100 : 0)}%`} sub={o?.[1]} /> })}</>
        : <p className="dica">O último relatório não separou o gasto da saúde por tipo.</p>}
      <Rodape d={{ ...c, aviso: 'Do relatório bimestral (RREO) que a prefeitura ou o governo manda ao Tesouro, somado desde janeiro. O mínimo da lei vale no fim do ano.' }} />
    </section>
  )
}

function Cancer({ c, estado }: { c: RxCancer | null; estado?: boolean }) {
  if (!c) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · PAINEL DE ONCOLOGIA" tit="Câncer: espera pelo tratamento" sub="do diagnóstico ao começo do tratamento" /><Espera o="A espera pelo tratamento do câncer" /></section>
  const max = Math.max(1, ...(c.faixas ?? []).map((x) => x.casos))
  const atraso = c.no_prazo + c.atrasado ? (c.atrasado / (c.no_prazo + c.atrasado)) * 100 : 0
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec="SAÚDE · PAINEL DE ONCOLOGIA" p={c.periodo} tit={estado ? 'Câncer no estado: espera pelo tratamento' : 'Câncer na cidade: espera pelo tratamento'} sub="do diagnóstico ao começo do tratamento, pela cidade de quem mora" />
      <div className="dp-kpis">
        {c.valor != null && <div><b>{um(c.valor)}%</b><small>começaram em até 60 dias, como manda a lei</small></div>}
        <div className={atraso > 30 ? 'ruim' : undefined}><b>{n(c.atrasado)}</b><small>esperaram mais de 60 dias</small></div>
        <div><b>{n(c.casos)}</b><small>casos diagnosticados</small></div>
      </div>
      {c.sem_informacao > 0 && <p className="dica">{n(c.sem_informacao)} casos ainda sem data de começo do tratamento no sistema.</p>}
      <p className="dp-sec">TEMPO ATÉ COMEÇAR O TRATAMENTO</p>
      {(c.faixas ?? []).map((x) => <Barra key={x.nome} nome={x.nome} valor={x.casos} max={max} texto={n(x.casos)} ruim={/mais de|acima/.test(semAc(x.nome))} />)}
      <Rodape d={c} />
    </section>
  )
}

function Planos({ p, pop, estado }: { p: RxPlanos | null; pop?: number | null; estado?: boolean }) {
  if (!p) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · ANS" tit="Quem depende só do SUS" sub="pessoas com e sem plano de saúde" /><Espera o="Quem depende só do SUS" /></section>
  const cobre = pop ? Math.min(100, (p.valor / pop) * 100) : null
  const max = Math.max(1, ...(p.serie ?? []).map((x) => x.beneficiarios))
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec={`SAÚDE · ANS${p.competencia ? ` · ${p.competencia.toUpperCase()}` : ''}`} tit={estado ? 'Quem depende só do SUS no estado' : 'Quem depende só do SUS na cidade'} sub="plano de saúde médico, pela cidade de quem tem o plano" />
      <div className="dp-kpis">
        {cobre != null && pop && <div><b>{um(100 - cobre)}%</b><small>dependem só do SUS (cerca de {n(Math.max(0, pop - p.valor))} pessoas)</small></div>}
        <div><b>{n(p.valor)}</b><small>têm plano de saúde médico{cobre != null ? ` (${um(cobre)}%)` : ''}</small></div>
      </div>
      {(p.serie ?? []).length > 1 && <><p className="dp-sec">PESSOAS COM PLANO, POR TRIMESTRE</p>
        {(p.serie ?? []).map((x) => <Barra key={x.competencia} nome={x.competencia} valor={x.beneficiarios} max={max} texto={n(x.beneficiarios)} />)}</>}
      <Rodape d={p} />
    </section>
  )
}

const semanas = (b?: { se_de?: number | null; se_ate?: number | null; ano?: number | null; numero?: number | null } | null) =>
  !b ? '' : `${b.numero ? `BOLETIM Nº ${b.numero} · ` : ''}${b.se_ate ? `SEMANAS ${b.se_de ?? 1} A ${b.se_ate}` : ''}${b.ano ? ` DE ${b.ano}` : ''}`
const sinal = (v?: number | null) => (v == null ? '-' : `${v > 0 ? '+' : ''}${um(v)}%`)
const ESTAGIO_RUIM = /alerta|emerg|crise/i
/** Boletim da Secretaria de Saúde do estado (robô de arquivos: baixa o PDF, lê, apaga). Os números são do estado inteiro. */
/** Faixa de cada cidade lida do mapa do boletim (robô: print do mapa + mapa do IBGE por cima). */
function MapasPorCidade({ a, b, estado }: { a: NonNullable<BoletimSesau['arboviroses']>; b: BoletimSesau; estado?: boolean }) {
  const ms = Object.entries(a.mapas ?? {})
  if (!ms.length) return a.aviso_mapas ? <p className="dica">{a.aviso_mapas}</p> : null
  const nomeDoenca = (id: string) => (a.doencas ?? []).find((d) => d.id === id)?.nome ?? id
  return <>
    <p className="dp-sec">POR CIDADE · CASOS POR 100 MIL HABITANTES NAS ÚLTIMAS 4 SEMANAS</p>
    <p className="dica">Lido do mapa do boletim, cidade por cidade. O mapa mostra a faixa, não o número exato.</p>
    {!estado && b.local_codigo && ms.map(([id, m]) => {
      const f = m.cidades[b.local_codigo!]
      return f == null ? null : <div key={id} className={'dp-linha' + (f >= 2 ? ' ruim' : '')}><div className="dp-t"><span>{nomeDoenca(id)}</span><b>{(m.faixas ?? [])[f]}</b></div></div>
    })}
    {estado && ms.map(([id, m]) => {
      const altas = Object.entries(m.cidades).filter(([, f]) => f >= 2).sort((x, y) => y[1] - x[1])
      const conta = (m.faixas ?? []).map((_, i) => Object.values(m.cidades).filter((f) => f === i).length)
      return (
        <div key={id}>
          <p className="dica"><b>{nomeDoenca(id)}</b>: {(m.faixas ?? []).map((r, i) => `${n(conta[i])} cidades com ${r}`).join(' · ')}</p>
          {altas.map(([c, f]) => <div key={c} className="dp-linha ruim"><div className="dp-t"><span>{b.nomes_cidades?.[c] ?? c}</span><b>{(m.faixas ?? [])[f]}</b></div></div>)}
        </div>
      )
    })}
  </>
}

function BoletimEstado({ b, estado }: { b: BoletimSesau | null; estado?: boolean }) {
  const orgao = b?.orgao ?? 'Secretaria de Saúde do estado'
  if (!b) return <section className="bloco dp-card dp-pagina"><Cab sec="SAÚDE · BOLETIM DO ESTADO" tit="Boletim da Secretaria de Saúde do estado" sub="dengue, arboviroses e vírus respiratórios" /><Espera o="O boletim da Secretaria de Saúde" /></section>
  const a = b.arboviroses, r = b.respiratorios
  const maxLab = Math.max(1, ...(r?.laboratorio?.positivos ?? []).map((x) => x.pct))
  const maxSrag = Math.max(1, ...(r?.srag?.predominio_casos ?? []).map((x) => x.pct))
  return (
    <section className="bloco dp-card dp-pagina">
      <Cab sec={`SAÚDE · ${orgao.toUpperCase()}`} tit={`Boletim da ${orgao}: números do estado inteiro`} sub="lidos dos boletins em PDF que a secretaria publica, com a faixa de cada cidade tirada do mapa; o arquivo é apagado depois de lido" />
      {a && <>
        <p className="dp-sec">DENGUE, CHIKUNGUNYA E ZIKA · {semanas(a)}</p>
        {(a.doencas ?? []).map((d) => (
          <div key={d.id}>
            <p className="dica"><b>{d.nome}</b>{d.estagio ? ` · estágio do plano estadual: ${d.estagio}` : ''}</p>
            <div className="dp-kpis">
              <div><b>{n(d.casos)}</b><small>casos prováveis no ano</small></div>
              <div className={(d.variacao ?? 0) > 0 ? 'ruim' : undefined}><b>{sinal(d.variacao)}</b><small>nas últimas 4 semanas, contra as 4 anteriores</small></div>
              {d.gestantes != null ? <div><b>{n(d.gestantes)}</b><small>gestantes com caso provável</small></div> : <div className={(d.obitos ?? 0) > 0 ? 'ruim' : undefined}><b>{n(d.obitos)}</b><small>mortes confirmadas</small></div>}
              <div><b>{um(d.incidencia)}</b><small>casos por 100 mil habitantes</small></div>
            </div>
            {d.estagio && ESTAGIO_RUIM.test(d.estagio) && <p className="dp-aviso">{d.nome}: o estado está em {d.estagio.toLowerCase()} no plano de enfrentamento.</p>}
            {(d.periodos ?? []).map((p) => <p key={p.rotulo} className="dica">{p.rotulo}: {n(p.casos)} casos</p>)}
          </div>
        ))}
        <MapasPorCidade a={a} b={b} estado={estado} />
        {a.tabulado_em && <p className="dica">Dados do SINAN contados em {a.tabulado_em}.</p>}
      </>}
      {r && <>
        <p className="dp-sec">COVID-19 · {semanas(r)}</p>
        <div className="dp-kpis">
          <div><b>{n(r.covid.casos)}</b><small>casos no ano</small></div>
          <div className={(r.covid.variacao ?? 0) > 0 ? 'ruim' : undefined}><b>{sinal(r.covid.variacao)}</b><small>últimas 4 semanas, contra as 4 anteriores</small></div>
          <div><b>{n(r.covid.obitos)}</b><small>mortes{r.covid.letalidade != null ? ` (${um(r.covid.letalidade)}% dos casos)` : ''}</small></div>
          <div><b>{um(r.covid.incidencia)}</b><small>casos por 100 mil habitantes</small></div>
        </div>
        {r.srag && <>
          <p className="dp-sec">SRAG (SÍNDROME RESPIRATÓRIA AGUDA GRAVE)</p>
          <div className="dp-kpis">
            <div><b>{n(r.srag.casos)}</b><small>casos no ano</small></div>
            <div className={(r.srag.obitos ?? 0) > 0 ? 'ruim' : undefined}><b>{n(r.srag.obitos)}</b><small>mortes no ano</small></div>
            {r.srag.recente && <div><b>{n(r.srag.recente.casos)}</b><small>casos nas {r.srag.recente.rotulo ?? 'últimas semanas'} ({n(r.srag.recente.obitos)} mortes)</small></div>}
          </div>
          {(r.srag.predominio_casos ?? []).length > 0 && <><p className="dica">Vírus achado nos casos de SRAG das últimas semanas:</p>
            {(r.srag.predominio_casos ?? []).map((x) => <Barra key={x.nome} nome={x.nome} valor={x.pct} max={maxSrag} texto={`${um(x.pct)}%`} />)}</>}
        </>}
        {r.laboratorio && (r.laboratorio.positivos ?? []).length > 0 && <>
          <p className="dp-sec">EXAMES DO LABORATÓRIO{r.laboratorio.mes ? ` · ${r.laboratorio.mes.toUpperCase()}` : ''}</p>
          {r.laboratorio.exames != null && <p className="dica">{n(r.laboratorio.exames)} exames de painel viral; quanto deu positivo para cada vírus:</p>}
          {(r.laboratorio.positivos ?? []).map((x) => <Barra key={x.nome} nome={x.nome} valor={x.pct} max={maxLab} texto={`${um(x.pct)}%`} />)}
        </>}
      </>}
      <p className="dica">{[a?.url && <a key="a" href={a.url} target="_blank" rel="noopener noreferrer">Abrir o boletim das arboviroses</a>, r?.url && <a key="r" href={r.url} target="_blank" rel="noopener noreferrer">Abrir o boletim dos vírus respiratórios</a>].filter(Boolean).reduce<React.ReactNode[]>((l, x, i) => (i ? [...l, ' · ', x] : [x]), [])}</p>
      <Rodape d={b} />
    </section>
  )
}

/** Um cartão do raio-x em tela cheia. */
export function RaioxSaude({ k, d, apoio, pop, estado }: { k: string; d: Raiox; apoio: Apoio; pop?: number | null; estado?: boolean }) {
  const { hosp, est, prod, evit, vida, doen, cancer, planos, aps, contas, bol } = d
  switch (k) {
    case 'rx_boletim': return bol === undefined ? null : <BoletimEstado b={bol} estado={estado} />
    case 'rx_gasto': return contas === undefined ? null : <GastoSaude c={contas} pop={pop} estado={estado} />
    case 'rx_aps': return aps === undefined ? null : <Aps a={aps} estado={estado} />
    case 'rx_nota': return aps === undefined ? null : <NotaEquipes a={aps} estado={estado} />
    case 'rx_cancer': return cancer === undefined ? null : <Cancer c={cancer} estado={estado} />
    case 'rx_planos': return planos === undefined ? null : <Planos p={planos} pop={pop} estado={estado} />
    case 'rx_hosp': return hosp === undefined ? null : <Hospitais h={hosp} apoio={apoio} estado={estado} />
    case 'rx_cir': return hosp === undefined ? null : <Cirurgias h={hosp} estado={estado} />
    case 'rx_evit': return evit === undefined ? null : <Evitaveis e={evit} estado={estado} />
    case 'rx_leitos': return est === undefined ? null : <LeitosTipo s={est} estado={estado} />
    case 'rx_unid': return est === undefined ? null : <Unidades s={est} prod={prod ?? null} estado={estado} apoio={apoio} />
    case 'rx_apar': return est === undefined ? null : <Aparelhos s={est} estado={estado} />
    case 'rx_prof': return est === undefined ? null : <Profissionais s={est} pop={pop} estado={estado} />
    case 'rx_prodprof': return prod === undefined ? null : <ProducaoProf p={prod} estado={estado} />
    case 'rx_alto': return prod === undefined ? null : <AltoCusto p={prod} estado={estado} />
    case 'rx_remed': return prod === undefined ? null : <Remedios p={prod} estado={estado} />
    case 'rx_prenatal': return vida === undefined ? null : <Prenatal v={vida} estado={estado} />
    case 'rx_bebes': return vida === undefined ? null : <Bebes v={vida} estado={estado} />
    case 'rx_doen': return doen === undefined ? null : <Doencas2 d={doen} estado={estado} />
    case 'rx_adolesc': return vida === undefined ? null : <Adolescentes v={vida} estado={estado} />
    case 'rx_mental': return est === undefined && prod === undefined ? null : <Mental s={est ?? null} p={prod ?? null} pop={pop} estado={estado} />
    case 'rx_bucal': return prod === undefined && est === undefined ? null : <Bucal s={est ?? null} p={prod ?? null} pop={pop} estado={estado} />
    default: return null
  }
}
