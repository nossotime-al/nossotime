import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { auth } from '../lib/firebase'
import { pedirSenha } from './PedirSenha'
import { Icone } from '../icones'
import { BotaoCentral, nomeQuem, type BaseCentral } from './NaCentral'
import { lerPente, temCentral } from '../lib/central'
import { abrirComandoPreenchido } from '../lib/preComando'
import { entregarArquivo } from '../lib/entregarArquivo'
import './pente-fino.css'

/*
 * Pente-fino dos contratos e gastos (dono 21/12): página EXCLUSIVA dos chefes, aberta só com a senha de 6 dígitos.
 * Governador vê o estado todo, Prefeito a prefeitura toda, super secretaria igual aos chefes, secretário só a pasta dele.
 * Modelo escolhido: B (mesa de investigação) junto com a capa e as explicações do A e a apresentação do C
 * ("junte tudo em um só, tem que ser um verdadeiro show; se não couber em uma página, cria outra").
 * Os dados NÃO ficam no aparelho nem no banco aberto: vêm da função penteFino, que confere crachá, senha e cargo.
 * Robô próprio todo dia às 6h (functions/pente-fino.js, .github/workflows/pente-fino.yml).
 */
export const URL_PENTE_FINO = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/penteFino'

type Flag = { nivel: 'grave' | 'atencao'; nome: string; texto: string }
type Eq = { id: string; n: number; nome: string; um: string }
type Item = {
  id: string; sec: string; sec_nome: string; area: string | null; objeto: string; mod: number; modalidade: string; amparo?: string
  valor: number; dia: string; srp?: boolean; link: string; classe: string; flags: Flag[]; fornecedores?: { cnpj: string; nome: string; valor: number }[]
  risco: number; nivel: 'grave' | 'atencao' | 'ok'; necessidade: { rotulo: string; texto: string }; impacto: string; daria: Eq[]
  origem?: 'portal' | 'pagamentos' | 'diario' | 'tce'; fornecedor?: string; vigencia?: [string, string]; fiscal?: string
  /** despesas (pagamentos do ano): quantos pagamentos, quais órgãos pagaram e quanto há de contrato publicado */
  pagamentos?: number; orgaos?: { nome: string; valor: number }[]; n_orgaos?: number; contratado?: number
  /** despesas: quanto foi pago em cada mês (AAAA-MM), para o filtro de período */
  meses?: Record<string, number>
}
type Gasto = { elemento: number; nome: string; nome_oficial: string; valor: number; por_habitante: number; mediana: number; posicao: number | null; de: number; variacao: number | null; sinais: string[]; nivel: 'grave' | 'atencao' | 'ok'; explica: string | null }
/** Leitura em partes do portal (dono 21/12): quanto já foi lido, o que cada dia leu e em quantos dias termina. */
type Leitura = { unidade?: string; total: number; lidos: number; pct: number; pct_dia: number; dias_para_terminar: number | null; rodadas: { dia: number; meses: number }[] }
function textoLeitura(l: Leitura) {
  const de = l.unidade === 'edições' ? 'das edições desde dez/2025' : l.unidade === 'dias' ? 'dos dias de diário desde dez/2025' : 'dos meses desde dez/2025'
  if (l.pct >= 100) return `Leitura completa: 100% ${de}.`
  const fim = l.dias_para_terminar ? ` No ritmo de ${l.pct_dia}% por dia, termina em ${l.dias_para_terminar} ${l.dias_para_terminar === 1 ? 'dia' : 'dias'}.` : ''
  return `Dados grandes, lidos em partes: ${l.pct}% ${de} já lidos.${fim}`
}
/** Barra da leitura em partes, com a data e a parte que cada rodada leu. */
function LeituraEmPartes({ l }: { l: Leitura }) {
  return (
    <div className="pf-leit" aria-label={`Leitura: ${l.pct}% lido`}>
      <div className="pf-leit-barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={l.pct}><span style={{ width: `${l.pct}%` }} /></div>
      <p className="pf-sub">{textoLeitura(l)}</p>
      <div className="pf-leit-dias">{l.rodadas.slice(-7).map((r) => <span key={r.dia} className="pf-chip n">{quando(r.dia)}: +{Math.round((r.meses / l.total) * 100)}%</span>)}</div>
    </div>
  )
}
type Vigia = { nome: string; link: string; ok: boolean; tentado_em: number; lido_em?: number; contratos?: number; meses_pagos?: number; erro?: string; fechado_desde?: number; aviso?: string; parcial?: boolean; leitura?: Leitura }
export type PenteFinoDados = {
  vazio?: boolean; quem: 'topo' | 'pasta'; area: string | null
  lugar: { tipo: 'estado' | 'municipio'; nome: string; uf: string }
  resumo: { compras: number; valor: number; graves: number; atencao: number; sem_alerta: number; valor_graves: number; pode_esperar: { n: number; valor: number; daria: Eq[] }; por_alerta: { nome: string; n: number; valor: number }[]; secretarias: { sec: string; nome: string; n: number; valor: number; graves: number; alertas: number }[] }
  itens: Item[]; gastos: null | { ano: number; grupo: string; comparados: number; total: number; itens: Gasto[]; alertas: number; fonte: string; erro?: string; aviso?: string }
  portal?: Vigia | null; diario?: Vigia | null; tce?: Vigia | null; regua: { id: string; nome: string; valor: number; fonte: string }[]
  fonte: string; periodo: string; coletado_em: number; aviso: string; aviso_cgu?: string; parcial?: boolean
}

const reais = (v: number) => (v >= 1e9 ? `R$ ${(v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} bi` : v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : v >= 1e3 ? `R$ ${(v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} mil` : `R$ ${Math.round(v).toLocaleString('pt-BR')}`)
const reaisCheio = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const diaBr = (iso?: string) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')
const quando = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const num = (n: number) => n.toLocaleString('pt-BR')
/** Nome da pasta como veio da fonte, com a primeira letra maiúscula ("gabinete Civil" → "Gabinete Civil"). */
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const NIVEL = { grave: 'Grave', atencao: 'De olho', ok: 'Sem alerta' } as const

/** Pede o pente-fino ao servidor com a senha. Lança Error com a frase para a pessoa. */
async function buscar(inst: string, org: string, pin: string): Promise<PenteFinoDados> {
  const u = auth.currentUser
  if (!u) throw new Error('Entre de novo no app.')
  const tk = await u.getIdToken()
  const r = await fetch(URL_PENTE_FINO, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` }, body: JSON.stringify({ inst, org, pin }) })
    .catch(() => { throw new Error('Sem conexão. Confira a internet e tente de novo.') })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { erro?: string }).erro || 'Não deu para abrir agora. Tente de novo em instantes.')
  return normalizar(j)
}

/**
 * Dono 21/12 (tela da SEMED não abriu: "Cannot read properties of undefined (reading 'length')"): o banco não guarda
 * lista vazia, então um item sem alerta chega sem "flags", uma pasta sem dado chega sem "itens". Toda lista que a tela
 * lê passa por aqui e vira [] quando falta. Trava em scripts/travas.mjs.
 */
const lista = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : v && typeof v === 'object' ? (Object.values(v) as T[]) : [])
export function normalizar(j: unknown): PenteFinoDados {
  const d = (j && typeof j === 'object' ? j : {}) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  const r = (d.resumo && typeof d.resumo === 'object' ? d.resumo : {}) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  const pe = (r.pode_esperar && typeof r.pode_esperar === 'object' ? r.pode_esperar : {}) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  const leit = (v: any) => (v && v.leitura ? { ...v, leitura: { ...v.leitura, rodadas: lista(v.leitura.rodadas) } } : v) // eslint-disable-line @typescript-eslint/no-explicit-any
  return {
    ...d,
    itens: lista<any>(d.itens).map((i) => ({ ...i, flags: lista(i?.flags), daria: lista(i?.daria), fornecedores: lista(i?.fornecedores), orgaos: lista(i?.orgaos), objeto: String(i?.objeto ?? ''), sec_nome: String(i?.sec_nome ?? '') })), // eslint-disable-line @typescript-eslint/no-explicit-any
    resumo: { compras: 0, valor: 0, graves: 0, atencao: 0, sem_alerta: 0, valor_graves: 0, ...r, pode_esperar: { n: 0, valor: 0, ...pe, daria: lista(pe.daria) }, por_alerta: lista(r.por_alerta), secretarias: lista(r.secretarias) },
    gastos: d.gastos ? { ...d.gastos, itens: lista<any>(d.gastos.itens).map((g) => ({ ...g, sinais: lista(g?.sinais) })) } : null, // eslint-disable-line @typescript-eslint/no-explicit-any
    regua: lista(d.regua),
    portal: leit(d.portal) ?? null,
    diario: leit(d.diario) ?? null,
    tce: leit(d.tce) ?? null,
  } as PenteFinoDados
}

function Nota({ v, nivel, g = false }: { v: number; nivel: Item['nivel']; g?: boolean }) {
  return <span className={'pf-nota ' + nivel + (g ? ' g' : '')} title={`Nota de risco ${v} de 100`}><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.5" className="pf-nota-f" /><circle cx="18" cy="18" r="15.5" className="pf-nota-v" strokeDasharray={`${(v / 100) * 97.4} 97.4`} /></svg><b>{v}</b></span>
}
const Chip = ({ n }: { n: Item['nivel'] }) => <span className={'pf-chip ' + n}>{NIVEL[n]}</span>
const ICONE_EQ: Record<string, string> = { ambulancia: 'M3 16V8h11v8M14 11h4l3 3v2h-7M6.5 18.5a1.5 1.5 0 1 0 0-.01M17.5 18.5a1.5 1.5 0 1 0 0-.01M8 10v4M6 12h4', professor: 'M12 4l9 4-9 4-9-4 9-4zM6 10v5c2 2 10 2 12 0v-5', ubs: 'M4 20V9l8-5 8 5v11zM12 10v6M9 13h6', creche: 'M4 20V10l8-6 8 6v10M9 20v-5h6v5M12 9.5a1 1 0 1 0 0-.01' }
const Eqs = ({ l, grande = false }: { l: Eq[]; grande?: boolean }) => (
  <div className={'pf-eqs' + (grande ? ' g' : '')}>{l.map((e) => <div key={e.id}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONE_EQ[e.id] ?? 'M12 4v16M4 12h16'} /></svg><b>{num(e.n)}</b><span>{e.n === 1 ? e.um : e.nome}</span></div>)}</div>
)

/* ---------- Tela ---------- */
/** Quem abriu a página e se tem a Central (para a opção "Colocar na central" em cada contrato e cada tipo de gasto). */
type QuemCentral = { quem: string } | null
let quemCentral: QuemCentral = null
/** Página aberta: a senha fica só na memória enquanto a página está aberta, para pedir a explicação sem digitar de novo. */
let aberta: { inst: string; org: string; pin: string } | null = null
export function PenteFino({ inst, org, nomeOrg, eu }: { inst: string; org: string; nomeOrg: string; eu?: { nome?: string; dono?: unknown; tipo?: string } }) {
  quemCentral = temCentral(eu) ? { quem: nomeQuem(eu?.nome) } : null
  const [d, setD] = useState<PenteFinoDados | null>(null)
  const [erro, setErro] = useState('')
  const [aba, setAba] = useState<'capa' | 'mesa' | 'gastos' | 'fontes'>('capa')
  // pacotão item 13 (dono 22/12): tudo clicável; cada número, pasta, alerta, empresa e fiscal abre a mesa já filtrada
  const [foco, setFoco] = useState<Foco>({})
  const irMesa = (f: Foco) => { setFoco({ ...f, n: (foco.n ?? 0) + 1 }); setAba('mesa'); scrollTo({ top: 0, behavior: 'smooth' }) }
  const [show, setShow] = useState(false)
  async function abrir() {
    setErro('')
    let dados: PenteFinoDados | null = null
    const ok = await pedirSenha('Abrir o Pente-fino dos contratos e gastos. Página exclusiva.', async (pin) => { dados = await buscar(inst, org, pin); aberta = { inst, org, pin } })
    if (ok && dados) setD(dados)
  }
  // fecha ao sair da página: nada fica guardado no aparelho
  useEffect(() => () => { setD(null); aberta = null }, [])
  if (!d) return <Portao abrir={() => void abrir().catch((e) => setErro((e as Error).message))} erro={erro} nomeOrg={nomeOrg} />
  if (d.vazio) return <div className="pf pf-vazio"><Icone n="relogio" t={28} /><h2>O primeiro pente-fino ainda está sendo montado</h2><p>O robô roda todo dia às 6h. Volte depois da próxima rodada.</p></div>
  const pasta = d.quem === 'pasta'
  return (
    <div className="pf">
      <header className="pf-topo">
        <div className="pf-tit">
          <span className="pf-kick"><Icone n="cadeado" t={14} />Exclusivo · {pasta ? 'só a sua pasta' : d.lugar.tipo === 'estado' ? 'Governo do Estado' : 'Prefeitura'}</span>
          <h1>Pente-fino dos contratos e gastos</h1>
          <p className="pf-sub">{d.lugar.nome} · {d.periodo === '12 meses' ? 'últimos 12 meses' : d.periodo} · conferido em {quando(d.coletado_em)} · o robô passa de novo amanhã às 6h</p>
        </div>
        <button className="pf-btn p" onClick={() => setShow(true)} aria-label="Modo apresentação" title="Modo apresentação"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v11H3zM8 21h8M12 16v5M10 8.5v4l3.5-2z" /></svg><span>Modo apresentação</span></button>
      </header>
      <nav className="pf-abas" role="tablist">
        {([['capa', 'Capa', 'M4 5h16v14H4zM4 10h16'], ['mesa', 'Mesa de investigação', 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20'], ['gastos', 'Gastos fora da curva', 'M4 19h16M7 16V9M12 16V5M17 16v-4'], ['fontes', 'Como funciona', 'M12 3v3M12 18v3M3 12h3M18 12h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z']] as const).map(([id, nome, ic]) =>
          <button key={id} role="tab" aria-selected={aba === id} className={aba === id ? 'on' : ''} onClick={() => setAba(id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ic} /></svg><span>{nome}</span>{id === 'mesa' && d.resumo.graves > 0 && <i>{d.resumo.graves}</i>}</button>)}
      </nav>
      {aba === 'capa' && <Capa d={d} ir={setAba} irMesa={irMesa} />}
      {aba === 'mesa' && <Mesa key={foco.n ?? 0} d={d} foco={foco} irMesa={irMesa} />}
      {aba === 'gastos' && <Gastos d={d} />}
      {aba === 'fontes' && <Fontes d={d} />}
      <p className="pf-rodape">{d.portal?.ok && d.portal.leitura && d.portal.leitura.pct < 100 ? `${textoLeitura(d.portal.leitura)} ` : ''}{d.aviso} Fonte: {d.fonte}.</p>
      {show && <Apresentacao d={d} fechar={() => setShow(false)} />}
    </div>
  )
}

function Portao({ abrir, erro, nomeOrg }: { abrir: () => void; erro: string; nomeOrg: string }) {
  return (
    <div className="pf pf-portao">
      <div className="pf-portao-c">
        <svg viewBox="0 0 24 24" className="pf-portao-ic" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14.5v2.5" /></svg>
        <span className="pf-kick">Página exclusiva</span>
        <h1>Pente-fino dos contratos e gastos</h1>
        <p>Cada compra, contrato e pagamento de {nomeOrg || 'sua gestão'} passa por uma conferência todo dia às 6h: indícios, se é necessário de fato, o impacto e o que daria para fazer com o dinheiro em outra área.</p>
        <ul>
          <li><Icone n="olho" t={16} />Abre com a sua senha de 6 dígitos. Nada fica guardado no aparelho.</li>
        </ul>
        <button className="pf-btn p g" onClick={abrir}><Icone n="cadeado-aberto" t={18} />Abrir com a senha</button>
        {erro && <p className="erro" role="alert">{erro}</p>}
      </div>
    </div>
  )
}

/* ---------- Capa (modelo A) ---------- */
type Foco = { filtro?: 'todos' | 'grave' | 'atencao'; sec?: string; alerta?: string; busca?: string; n?: number }

function Capa({ d, ir, irMesa }: { d: PenteFinoDados; ir: (a: 'mesa' | 'gastos') => void; irMesa: (f: Foco) => void }) {
  const r = d.resumo
  const total = Math.max(1, r.compras)
  const topSec = r.secretarias.slice(0, 6)
  const maxSec = Math.max(1, ...topSec.map((s) => s.alertas))
  const gastosRuins = (d.gastos?.itens ?? []).filter((g) => g.sinais.length).slice(0, 4)
  return (
    <section className="pf-capa">
      <div className="pf-hero pf-cart">
        <div>
          <span className="pf-kick">O que o robô conferiu</span>
          <button type="button" className="pf-clique pf-big" onClick={() => irMesa({})} title="Ver na mesa de investigação">{num(r.compras)}</button>
          <p className="pf-sub">compras, contratos e pagamentos · {reais(r.valor)}</p>
          <div className="pf-medidor">
            <button type="button" className="grave pf-clique" onClick={() => irMesa({ filtro: 'grave' })}><b>{num(r.graves)}</b><span>graves</span></button>
            <button type="button" className="atencao pf-clique" onClick={() => irMesa({ filtro: 'atencao' })}><b>{num(r.atencao)}</b><span>de olho</span></button>
            <div className="ok"><b>{num(r.sem_alerta)}</b><span>sem alerta</span></div>
          </div>
          <div className="pf-barra" aria-hidden="true"><i className="grave" style={{ width: `${(r.graves / total) * 100}%` }} /><i className="atencao" style={{ width: `${(r.atencao / total) * 100}%` }} /><i className="ok" style={{ flex: 1 }} /></div>
          <button className="pf-btn" onClick={() => ir('mesa')}>Abrir a mesa de investigação<Icone n="seta" t={16} /></button>
        </div>
        <div className="pf-esperar">
          <span className="pf-kick ouro">Dinheiro que pode esperar</span>
          <b className="pf-big ouro">{reais(r.pode_esperar.valor)}</b>
          <p className="pf-sub">{num(r.pode_esperar.n)} contratações de shows, festas, patrocínios e publicidade. Com esse dinheiro daria para:</p>
          <Eqs l={r.pode_esperar.daria} grande />
        </div>
      </div>
      <div className="pf-grade">
        <div className="pf-cart pf-lst">
          <h3>Onde mais acende alerta</h3>
          {topSec.map((s) => <button type="button" key={s.sec} className="pf-row pf-clique" onClick={() => irMesa({ sec: s.sec })}><span className="pf-row-n">{cap(s.nome)}</span><span className="pf-row-b"><i style={{ width: `${(s.alertas / maxSec) * 100}%` }} className={s.graves ? 'grave' : 'atencao'} /></span><span className="pf-row-v">{s.alertas} alerta{s.alertas === 1 ? '' : 's'}{s.graves ? ` · ${s.graves} grave${s.graves === 1 ? '' : 's'}` : ''}</span></button>)}
          {!topSec.length && <p className="pf-sub">Nenhuma pasta com alerta.</p>}
        </div>
        <div className="pf-cart pf-lst">
          <h3>Os alertas que mais aparecem</h3>
          {r.por_alerta.slice(0, 7).map((a) => <button type="button" key={a.nome} className="pf-row pf-clique" onClick={() => irMesa({ alerta: a.nome })}><span className="pf-row-n">{a.nome}</span><span className="pf-row-v">{a.n}×</span><span className="pf-row-v forte">{reais(a.valor)}</span></button>)}
        </div>
      </div>
      {gastosRuins.length > 0 && <div className="pf-cart pf-lst pf-capa-gastos">
        <h3>Gastos fora da curva ({d.gastos!.ano}, comparado com {d.gastos!.grupo})</h3>
        <div className="pf-gq">{gastosRuins.map((g) => <button key={g.elemento} onClick={() => ir('gastos')} className={'pf-gq-i ' + g.nivel}><b>{g.nome}</b><span>{reais(g.valor)}</span><small>{g.sinais.join(' · ')}</small></button>)}</div>
      </div>}
    </section>
  )
}

/* ---------- Período (dono 22/12): o chefe escolhe o período, do início de dezembro de 2025 em diante ---------- */
export const INICIO_PENTE = '2025-12-01'
const hojeIso = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Maceio' })
/** Valor do item dentro do período, ou null se ele fica fora. Despesa soma só os meses do período; compra e contrato vão pela data. */
export function noPeriodo(i: Pick<Item, 'origem' | 'dia' | 'valor' | 'meses'>, de: string, ate: string): number | null {
  if (i.origem === 'pagamentos') {
    const ms = Object.entries(i.meses ?? {})
    if (!ms.length) return i.valor
    const v = ms.filter(([m]) => m >= de.slice(0, 7) && m <= ate.slice(0, 7)).reduce((t, [, x]) => t + (Number(x) || 0), 0)
    return v > 0 ? v : null
  }
  if (!i.dia) return i.valor
  return i.dia >= de && i.dia <= ate ? i.valor : null
}
const PERIODOS: [string, string, () => [string, string]][] = [
  ['tudo', 'Tudo desde dez/2025', () => [INICIO_PENTE, hojeIso()]],
  ['mes', 'Este mês', () => { const h = hojeIso(); return [h.slice(0, 8) + '01', h] }],
  ['tri', 'Últimos 3 meses', () => { const h = new Date(hojeIso() + 'T12:00:00Z'); h.setUTCMonth(h.getUTCMonth() - 2, 1); const de = h.toISOString().slice(0, 10); return [de < INICIO_PENTE ? INICIO_PENTE : de, hojeIso()] }],
  ['ano', 'Este ano', () => { const h = hojeIso(); const de = h.slice(0, 4) + '-01-01'; return [de < INICIO_PENTE ? INICIO_PENTE : de, h] }],
]
function FiltroPeriodo({ de, ate, mudar }: { de: string; ate: string; mudar: (de: string, ate: string) => void }) {
  const atual = PERIODOS.find(([, , f]) => { const [a, b] = f(); return a === de && b === ate })?.[0] ?? 'datas'
  return (
    <div className="pf-filt pf-periodo" role="group" aria-label="Período">
      {PERIODOS.map(([id, nome, f]) => <button key={id} className={'pf-chip-b' + (atual === id ? ' on' : '')} onClick={() => { const [a, b] = f(); mudar(a, b) }}>{nome}</button>)}
      <label>De <input type="date" min={INICIO_PENTE} max={ate} value={de} onChange={(e) => e.target.value && mudar(e.target.value < INICIO_PENTE ? INICIO_PENTE : e.target.value, ate)} /></label>
      <label>Até <input type="date" min={de} max={hojeIso()} value={ate} onChange={(e) => e.target.value && mudar(de, e.target.value)} /></label>
    </div>
  )
}

/* ---------- Mesa de investigação: modelo Triagem (dono 22/12: "Tem muita informação aqui! Tá poluído" → escolheu "Triagem") ----------
 * Coluna fixa à esquerda com a busca, os três números (graves, de olho, do portal), as pastas e o período; a lista vira uma
 * tabela limpa (nota, o que foi comprado, pasta, alerta principal, valor); o caso abre numa gaveta lateral com anterior e
 * próximo (setas do teclado também) e só os indícios à vista; o resto abre com um toque. Versão anterior guardada no ramo
 * versao-anterior/mesa-investigacao-2026-12-22. Trava em scripts/travas.mjs.
 */
function Mesa({ d, foco = {}, irMesa }: { d: PenteFinoDados; foco?: Foco; irMesa: (f: Foco) => void }) {
  const [filtro, setFiltro] = useState<'todos' | 'grave' | 'atencao' | 'portal'>(foco.filtro ?? 'todos')
  const [sec, setSec] = useState(foco.sec ?? '')
  const [alerta, setAlerta] = useState(foco.alerta ?? '')
  const [busca, setBusca] = useState(foco.busca ?? '')
  const [sel, setSel] = useState<string | null>(null)
  const [aberto, setAberto] = useState(() => typeof innerWidth === 'undefined' || innerWidth >= 1400) // em tela menor a lista vem primeiro e o caso abre por cima
  const [todasPastas, setTodasPastas] = useState(false)
  const [verPeriodo, setVerPeriodo] = useState(false)
  const [periodo, setPeriodo] = useState<[string, string]>(() => [INICIO_PENTE, hojeIso()])
  const temPortal = d.itens.some((i) => i.origem)
  // tudo menos gravidade e pasta: os números da coluna e a lista de pastas contam com a busca, o alerta e o período
  const base = useMemo(() => {
    const b = busca.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    return d.itens.filter((i) => i.flags.length && noPeriodo(i, periodo[0], periodo[1]) != null && (!alerta || i.flags.some((f) => f.nome === alerta))
      && (!b || `${i.objeto} ${i.sec_nome} ${i.fornecedor ?? ''} ${(i.fornecedores ?? []).map((f) => f.nome).join(' ')} ${i.fiscal ?? ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(b)))
  }, [d.itens, alerta, busca, periodo])
  const daGravidade = (i: Item) => filtro === 'todos' || (filtro === 'portal' ? Boolean(i.origem) : i.nivel === filtro)
  const lista = useMemo(() => base.filter((i) => daGravidade(i) && (!sec || i.sec === sec)).sort((a, b2) => b2.risco - a.risco || b2.valor - a.valor), [base, filtro, sec]) // eslint-disable-line react-hooks/exhaustive-deps
  const naPasta = base.filter((i) => !sec || i.sec === sec)
  const conta = { grave: naPasta.filter((i) => i.nivel === 'grave').length, atencao: naPasta.filter((i) => i.nivel === 'atencao').length, portal: naPasta.filter((i) => i.origem).length }
  const pastas = useMemo(() => {
    const m = new Map<string, { nome: string; n: number }>()
    for (const i of base) if (daGravidade(i)) { const x = m.get(i.sec) ?? { nome: i.sec_nome, n: 0 }; x.n++; m.set(i.sec, x) }
    return [...m.entries()].sort((a, b2) => b2[1].n - a[1].n || a[1].nome.localeCompare(b2[1].nome))
  }, [base, filtro]) // eslint-disable-line react-hooks/exhaustive-deps
  const atual = lista.find((i) => i.id === sel) ?? lista[0]
  const pos = atual ? lista.indexOf(atual) : -1
  const ir = (k: number) => { const n = lista[Math.max(0, Math.min(lista.length - 1, pos + k))]; if (n) { setSel(n.id); setAberto(true); setTimeout(() => document.getElementById('pf-l-' + n.id)?.scrollIntoView({ block: 'nearest' }), 20) } }
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, select, textarea')) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ir(e.key === 'ArrowDown' ? 1 : -1) } else if (e.key === 'Escape') setAberto(false)
    }
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  })
  const escolher = (f: typeof filtro) => setFiltro(filtro === f ? 'todos' : f)
  const titulo = filtro === 'grave' ? `${num(lista.length)} grave${lista.length === 1 ? '' : 's'}` : filtro === 'atencao' ? `${num(lista.length)} de olho` : filtro === 'portal' ? `${num(lista.length)} do portal` : `${num(lista.length)} com alerta`
  const nomePeriodo = PERIODOS.find(([, , f]) => { const [x, y] = f(); return x === periodo[0] && y === periodo[1] })?.[1] ?? `${diaBr(periodo[0])} a ${diaBr(periodo[1])}`
  const mostrar = todasPastas ? pastas : pastas.slice(0, 5)
  return (
    <section className={'pf-mesa pf-tri' + (aberto && atual ? ' com-gaveta' : '')}>
      <aside className="pf-tri-l" aria-label="Filtros">
        <label className="pf-tri-busca"><Icone n="busca" t={16} /><input type="search" placeholder="Empresa, objeto ou fiscal" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar empresa, objeto ou fiscal" /></label>
        <div className="pf-tri-nums">
          <button type="button" className={'pf-tri-n grave' + (filtro === 'grave' ? ' on' : '')} aria-pressed={filtro === 'grave'} onClick={() => escolher('grave')}><span>Graves</span><b>{num(conta.grave)}</b></button>
          <button type="button" className={'pf-tri-n atencao' + (filtro === 'atencao' ? ' on' : '')} aria-pressed={filtro === 'atencao'} onClick={() => escolher('atencao')}><span>De olho</span><b>{num(conta.atencao)}</b></button>
          {temPortal && <button type="button" className={'pf-tri-n portal' + (filtro === 'portal' ? ' on' : '')} aria-pressed={filtro === 'portal'} onClick={() => escolher('portal')}><span>Do portal</span><b>{num(conta.portal)}</b></button>}
        </div>
        {pastas.length > 1 && <div className="pf-tri-pastas">
          <h4>Pastas</h4>
          {mostrar.map(([k, p]) => <button type="button" key={k} className={'pf-tri-p' + (sec === k ? ' on' : '')} aria-pressed={sec === k} onClick={() => setSec(sec === k ? '' : k)}><span>{cap(p.nome)}</span><small>{sec === k ? '✕' : p.n}</small></button>)}
          {sec && !mostrar.some(([k]) => k === sec) && <button type="button" className="pf-tri-p on" onClick={() => setSec('')}><span>{cap(d.itens.find((i) => i.sec === sec)?.sec_nome ?? sec)}</span><small>✕</small></button>}
          {pastas.length > 5 && <button type="button" className="pf-tri-mais" onClick={() => setTodasPastas(!todasPastas)}>{todasPastas ? 'Mostrar menos' : `Ver todas as ${pastas.length}`}</button>}
        </div>}
        <div className="pf-tri-per">
          <button type="button" className="pf-tri-perb" aria-expanded={verPeriodo} onClick={() => setVerPeriodo(!verPeriodo)}><span>{nomePeriodo}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d={verPeriodo ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} /></svg></button>
          {verPeriodo && <FiltroPeriodo de={periodo[0]} ate={periodo[1]} mudar={(a, b) => setPeriodo([a, b])} />}
        </div>
      </aside>
      <div className="pf-tri-m">
        <div className="pf-tri-cab">
          <h2>{titulo}</h2><span className="pf-sub">do maior risco para o menor</span>
          {alerta && <button type="button" className="pf-chip-b on" onClick={() => setAlerta('')} aria-label={`Tirar o filtro ${alerta}`}>{alerta} ✕</button>}
          {filtro !== 'todos' && <button type="button" className="pf-tri-tudo" onClick={() => setFiltro('todos')}>Ver todos os alertas</button>}
        </div>
        <div className="pf-tri-th" aria-hidden="true"><span>Nota</span><span>O que foi comprado</span><span>Pasta</span><span>Alerta principal</span><span>Valor</span></div>
        <div className="pf-lista pf-tri-lista" role="listbox" aria-label="Compras, contratos e pagamentos com alerta">
          {lista.slice(0, 300).map((i) => <button key={i.id} id={'pf-l-' + i.id} role="option" aria-selected={atual?.id === i.id} className={'pf-it pf-tri-it' + (atual?.id === i.id && aberto ? ' on' : '')} onClick={() => { setSel(i.id); setAberto(true) }}>
            <Nota v={i.risco} nivel={i.nivel} />
            <span className="pf-tri-o">{i.objeto}</span>
            <span className="pf-tri-s">{cap(i.sec_nome)}</span>
            <span className="pf-tri-a"><span className={'pf-chip ' + i.nivel}>{i.flags[0]?.nome}</span>{i.flags.length > 1 && <small>+{i.flags.length - 1}</small>}</span>
            <span className="pf-it-v">{reais(noPeriodo(i, periodo[0], periodo[1]) ?? i.valor)}</span>
          </button>)}
          {!lista.length && <p className="pf-sub pf-tri-nada">Nada com esse filtro.</p>}
        </div>
      </div>
      {aberto && atual && <aside className="pf-gaveta" aria-label="Caso aberto">
        <div className="pf-gaveta-topo">
          <span>Caso {num(pos + 1)} de {num(lista.length)}</span>
          <div>
            <button type="button" className="pf-gaveta-b" onClick={() => ir(-1)} disabled={pos <= 0} aria-label="Caso anterior" title="Caso anterior (seta para cima)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg></button>
            <button type="button" className="pf-gaveta-b" onClick={() => ir(1)} disabled={pos >= lista.length - 1} aria-label="Próximo caso" title="Próximo caso (seta para baixo)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
            <button type="button" className="pf-gaveta-b" onClick={() => setAberto(false)} aria-label="Fechar o caso" title="Fechar (Esc)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
          </div>
        </div>
        <Dossie i={atual} d={d} irMesa={irMesa} />
      </aside>}
    </section>
  )
}

function Dossie({ i, d, irMesa }: { i: Item; d: PenteFinoDados; irMesa: (f: Foco) => void }) {
  const imprimir = (extra?: string) => {
    const w = window.open('', '_blank', 'width=900,height=1000')
    if (!w) return
    const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
    w.document.write(`<!doctype html><meta charset="utf-8"><title>Dossiê</title><style>body{font-family:system-ui,sans-serif;max-width:780px;margin:30px auto;line-height:1.5;color:#111}h1{font-size:20px}h2{font-size:14px;text-transform:uppercase;letter-spacing:1px;margin-top:22px}small{color:#555}</style>
<small>Pente-fino dos contratos e gastos · ${esc(d.lugar.nome)} · conferido em ${quando(d.coletado_em)} · documento exclusivo</small>
<h1>${esc(i.objeto)}</h1><p><b>${esc(i.sec_nome)}</b> · ${esc(i.modalidade)} · ${diaBr(i.dia)} · <b>${reaisCheio(i.valor)}</b> · nota de risco ${i.risco}/100</p>
<h2>Indícios</h2><ul>${i.flags.map((f) => `<li><b>${esc(f.nome)}</b>: ${esc(f.texto)}</li>`).join('')}</ul>
<h2>É necessário?</h2><p><b>${esc(i.necessidade.rotulo)}</b>. ${esc(i.necessidade.texto)}</p><h2>Impacto</h2><p>${esc(i.impacto)}</p>
${i.daria.length ? `<h2>Com esse dinheiro daria para</h2><p>${i.daria.map((e) => `${num(e.n)} ${esc(e.n === 1 ? e.um : e.nome)}`).join(' · ')}</p>` : ''}
${i.link ? `<h2>Fonte</h2><p>${esc(i.link)}</p>` : ''}${extra ? `<h2>Mais explicação do Nosso Time</h2><pre style="white-space:pre-wrap;font:inherit">${esc(extra)}</pre>` : ''}<p><small>${esc(d.aviso)}</small></p>`)
    w.document.close(); w.focus(); setTimeout(() => w.print(), 300)
  }
  const forn = i.fornecedor ? [{ nome: i.fornecedor, valor: i.valor, cnpj: '' }] : (i.fornecedores ?? [])
  return (
    <article id="pf-dossie" className="pf-dossie pf-tri-dossie" aria-live="polite">
      <div className="pf-dossie-cab">
        <Nota v={i.risco} nivel={i.nivel} g />
        <div>
          <div className="pf-chips"><Chip n={i.nivel} /><span className="pf-chip n">{i.modalidade}</span>{i.origem === 'portal' && <span className="pf-chip n">Portal da transparência</span>}{i.origem === 'diario' && <span className="pf-chip n">Diário Oficial</span>}{i.origem === 'tce' && <span className="pf-chip n">TCE-AL</span>}</div>
          <h2>{i.objeto}</h2>
          <p className="pf-sub"><button type="button" className="pf-clique pf-link" onClick={() => irMesa({ sec: i.sec })} title="Tudo desta pasta">{cap(i.sec_nome)}</button> · {i.origem === 'pagamentos' ? 'desde dez/2025' : diaBr(i.dia)}</p>
        </div>
      </div>
      <div className="pf-tri-valor"><b className="pf-valor">{reaisCheio(i.valor)}</b>{forn[0] && <p className="pf-sub">{i.origem === 'pagamentos' ? 'pagos a ' : 'para '}<button type="button" className="pf-clique pf-link" onClick={() => irMesa({ busca: forn[0].nome })} title="Tudo desta empresa">{forn[0].nome}</button>{forn.length > 1 ? ` e mais ${forn.length - 1}` : ''}</p>}</div>
      <div className="pf-tri-ind"><h3>Indícios</h3>
        <ul>{i.flags.map((f) => <li key={f.nome} className={f.nivel}><b>{f.nome}</b><span>{f.texto}</span></li>)}</ul>
      </div>
      {i.origem === 'pagamentos' && <details className="pf-tri-d"><summary>Em poucas palavras</summary>{i.origem === 'pagamentos' && <PoucasPalavras i={i} />}</details>}
      <details className="pf-tri-d"><summary><span>É necessário?</span><small>{i.necessidade.rotulo}</small></summary><p>{i.necessidade.texto}</p></details>
      <details className="pf-tri-d"><summary><span>Impacto</span><small>{i.impacto.length > 80 ? i.impacto.slice(0, 78).trimEnd() + '…' : i.impacto}</small></summary><p>{i.impacto}</p></details>
      {i.daria.length > 0 && <details className="pf-tri-d ouro"><summary><span>Com esse dinheiro, em outra área, daria para</span><small>{i.daria.slice(0, 2).map((e) => `${num(e.n)} ${e.n === 1 ? e.um : e.nome}`).join(' · ')}</small></summary><Eqs l={i.daria} /></details>}
      {(forn.length > 0 || i.fiscal || i.vigencia) && <details className="pf-tri-d"><summary><span>Quem recebe</span><small>{forn[0]?.nome ?? (i.fiscal ? 'Fiscal: ' + i.fiscal : '')}</small></summary>
        {forn.map((f) => <p key={f.nome}><button type="button" className="pf-clique pf-link" onClick={() => irMesa({ busca: f.nome })} title="Tudo desta empresa">{f.nome}</button>{f.cnpj ? ` · CNPJ ${f.cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')}` : ''} · {reais(f.valor)}</p>)}
        {i.vigencia && i.vigencia[0] && <p className="pf-sub">Vale de {diaBr(i.vigencia[0])} a {diaBr(i.vigencia[1])}</p>}
        {i.fiscal && <p className="pf-sub">Fiscal: <button type="button" className="pf-clique pf-link" onClick={() => irMesa({ busca: i.fiscal })} title="Tudo deste fiscal">{i.fiscal}</button></p>}
      </details>}
      <MaisExplicacao key={i.id} chave={i.id} titulo={i.objeto} link={i.link} dossie={imprimir} nivel={i.nivel} valor={`${reais(i.valor)} · nota ${i.risco}`} base={{ tipo: 'pente', ref: 'c:' + i.id, nome: i.objeto, origem: `Pente-fino · ${cap(i.sec_nome)}` }} />
      <div className="pf-acoes pf-tri-acoes">
        {i.link && <a className="pf-btn" href={i.link} target="_blank" rel="noopener noreferrer"><Icone n="documento" t={16} />Ver na fonte oficial</a>}
        <button className="pf-btn" onClick={() => imprimir()}><Icone n="baixar" t={16} />Baixar dossiê</button>
        {quemCentral && <BotaoCentral classe="pf-btn" onde="pente-contrato" quem={quemCentral.quem} ler={() => lerPente(i.nivel, `${reais(i.valor)} · nota ${i.risco}`)}
          base={{ tipo: 'pente', ref: 'c:' + i.id, nome: i.objeto, origem: `Pente-fino · ${cap(i.sec_nome)}` }} />}
      </div>
    </article>
  )
}


/* ---------- Mais explicação do Nosso Time (dono 22/12) ----------
 * Em cada contrato, despesa e tipo de gasto: a explicação só roda quando o chefe pede (gasta do limite do mês do
 * cliente) e fica guardada no dia. Os alertas continuam vindo das regras. Dentro dela: baixar, virar comando,
 * dossiê completo, colocar na central e ver na fonte. Nada de "IA" no texto: quem analisa é o Nosso Time.
 */
type Explicacao = { resumo?: string; o_que_e?: string; quem_recebe?: string; por_que_atencao?: string[]; comparacao?: string; o_que_pedir?: string[]; o_que_fazer?: { quem: string; oque: string; ate: string }[]; falta_saber?: string[] }
async function pedirExplicacao(chave: string, nova: boolean): Promise<{ explicacao: Explicacao; em: number; link: string }> {
  const u = auth.currentUser
  if (!u || !aberta) throw new Error('Abra o pente-fino de novo com a senha.')
  const tk = await u.getIdToken()
  const r = await fetch(URL_PENTE_FINO, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` }, body: JSON.stringify({ ...aberta, explicar: chave, nova }) })
    .catch(() => { throw new Error('Sem conexão. Confira a internet e tente de novo.') })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { erro?: string }).erro || 'Não deu para explicar agora. Tente de novo em instantes.')
  const x = j as { explicacao?: Explicacao; em?: number; link?: string }
  const e = x.explicacao ?? {}
  return { explicacao: { ...e, por_que_atencao: lista<string>(e.por_que_atencao), o_que_pedir: lista<string>(e.o_que_pedir), o_que_fazer: lista(e.o_que_fazer), falta_saber: lista<string>(e.falta_saber) }, em: x.em ?? Date.now(), link: x.link ?? '' }
}
function textoExplicacao(titulo: string, e: Explicacao) {
  const l = (t: string, v?: string | string[]) => (Array.isArray(v) ? (v.length ? `${t}\n${v.map((x) => '- ' + x).join('\n')}\n` : '') : v ? `${t}\n${v}\n` : '')
  return [`Mais explicação do Nosso Time: ${titulo}`, l('Em resumo', e.resumo), l('O que é', e.o_que_e), l('Quem recebe', e.quem_recebe), l('Por que chamou atenção', e.por_que_atencao), l('Comparado com o normal', e.comparacao),
    l('O que pedir à secretaria', e.o_que_pedir), l('O que fazer', (e.o_que_fazer ?? []).map((f) => `${f.quem}: ${f.oque} (até ${f.ate})`)), l('O que os dados não mostram', e.falta_saber)].filter(Boolean).join('\n')
}
function MaisExplicacao({ chave, titulo, link, base, dossie, nivel, valor }: { chave: string; titulo: string; link?: string; base: BaseCentral; dossie?: (extra?: string) => void; nivel: 'grave' | 'atencao' | 'ok'; valor: string }) {
  const [e, setE] = useState<{ explicacao: Explicacao; em: number; link: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  useEffect(() => { setE(null); setErro('') }, [chave])
  const pedir = async (nova: boolean) => { setOcupado(true); setErro(''); try { setE(await pedirExplicacao(chave, nova)) } catch (x) { setErro((x as Error).message) } finally { setOcupado(false) } }
  if (!e) return (
    <div className="pf-mais">
      <button className="pf-btn p" disabled={ocupado} onClick={() => void pedir(false)}><Icone n="busca" t={16} />{ocupado ? 'O Nosso Time está analisando…' : 'Mais explicação do Nosso Time'}</button>
      {erro && <p className="pf-sub pf-erro" role="alert">{erro}</p>}
    </div>
  )
  const x = e.explicacao
  const fonte = e.link || link
  const baixar = () => {
    void entregarArquivo(new Blob([textoExplicacao(titulo, x)], { type: 'text/plain;charset=utf-8' }), `explicacao-${chave.replace(/[^\w-]/g, '_').slice(0, 40)}.txt`, 'text/plain', { baixar: true })
  }
  const comando = () => {
    const f = (x.o_que_fazer ?? [])[0]
    abrirComandoPreenchido(f?.oque || `Conferir: ${titulo}`, `Do pente-fino dos contratos e gastos: ${titulo}. ${x.resumo ?? ''}${x.o_que_pedir?.length ? ' Pedir: ' + x.o_que_pedir.join(' ') : ''}${f ? ` Quem: ${f.quem}. Até: ${f.ate}.` : ''}`)
  }
  return (
    <div className="pf-blk pf-mais-ex" aria-live="polite">
      <h3><Icone n="busca" t={16} />Mais explicação do Nosso Time</h3>
      {x.resumo && <p><b>{x.resumo}</b></p>}
      {x.o_que_e && <p><b>O que é.</b> {x.o_que_e}</p>}
      {x.quem_recebe && <p><b>Quem recebe.</b> {x.quem_recebe}</p>}
      {!!x.por_que_atencao?.length && <><p><b>Por que chamou atenção</b></p><ul>{x.por_que_atencao.map((t) => <li key={t}>{t}</li>)}</ul></>}
      {x.comparacao && <p><b>Comparado com o normal.</b> {x.comparacao}</p>}
      {!!x.o_que_pedir?.length && <><p><b>O que pedir à secretaria</b></p><ul>{x.o_que_pedir.map((t) => <li key={t}>{t}</li>)}</ul></>}
      {!!x.o_que_fazer?.length && <><p><b>O que fazer</b></p><ul>{x.o_que_fazer.map((f) => <li key={f.oque}>{f.quem}: {f.oque} (até {f.ate})</li>)}</ul></>}
      {!!x.falta_saber?.length && <p className="pf-sub">O que os dados não mostram: {x.falta_saber.join(' · ')}</p>}
      <p className="pf-sub">Explicado em {quando(e.em)}. Os alertas vêm das regras do pente-fino; a explicação ajuda a entender e não acusa ninguém.</p>
      <div className="pf-acoes">
        <button className="pf-btn" onClick={baixar}><Icone n="baixar" t={16} />Baixar a explicação</button>
        <button className="pf-btn" onClick={comando}><Icone n="demandas" t={16} />Virar comando</button>
        {dossie && <button className="pf-btn" onClick={() => dossie(textoExplicacao(titulo, x))}><Icone n="documento" t={16} />Baixar o dossiê completo</button>}
        {quemCentral && <BotaoCentral classe="pf-btn" onde="pente-explicacao" quem={quemCentral.quem} ler={() => lerPente(nivel, valor)} base={base} />}
        {fonte && <a className="pf-btn" href={fonte} target="_blank" rel="noopener noreferrer"><Icone n="documento" t={16} />Ver na fonte</a>}
        <button className="pf-btn" disabled={ocupado} onClick={() => void pedir(true)}><Icone n="atualizar" t={16} />{ocupado ? 'Analisando…' : 'Explicar de novo'}</button>
      </div>
      {erro && <p className="pf-sub pf-erro" role="alert">{erro}</p>}
    </div>
  )
}

/* ---------- Em poucas palavras (só nas despesas, dono 22/12), pelas regras, sem análise ---------- */
function PoucasPalavras({ i }: { i: Item }) {
  const quem = i.fornecedor ?? ''
  const orgaos = i.orgaos ?? []
  const perguntas = [
    i.contratado ? 'Quais aditivos ou contratos explicam o valor pago acima do contratado?' : 'Qual contrato ou processo autorizou esses pagamentos?',
    'Quais notas fiscais e o que foi entregue em cada pagamento?',
    ...(i.flags.some((f) => /pequenos/.test(f.nome)) ? ['Por que a compra não foi feita de uma vez, com licitação?'] : []),
    ...((i.n_orgaos ?? 0) >= 3 ? ['Por que tantos órgãos pagam a mesma empresa? Existe ata de registro de preço?'] : []),
  ].slice(0, 3)
  return (
    <div className="pf-blk pf-poucas">
      <h3><Icone n="documento" t={16} />Em poucas palavras</h3>
      <ol>
        <li><b>O que é.</b> Pagamentos do governo a {quem} desde dezembro de 2025.</li>
        <li><b>Quem recebeu.</b> {quem} recebeu {reaisCheio(i.valor)}{i.pagamentos ? ` em ${num(i.pagamentos)} pagamentos` : ''}{orgaos.length ? `, de ${i.n_orgaos ?? orgaos.length} ${(i.n_orgaos ?? orgaos.length) === 1 ? 'órgão' : 'órgãos'}: ${orgaos.slice(0, 3).map((o) => `${cap(o.nome.toLowerCase())} (${reais(o.valor)})`).join(', ')}` : ''}.</li>
        <li><b>Por que chamou atenção.</b> {i.flags.map((f) => f.nome).join('; ')}.</li>
        <li><b>Comparado com o normal.</b> {i.contratado ? `Os contratos publicados desta empresa somam ${reaisCheio(i.contratado)}; foi pago ${Math.round((i.valor / i.contratado) * 100)}% disso.` : 'Nenhum contrato desta empresa foi achado nas fontes lidas.'}{i.pagamentos ? ` A média por pagamento foi de ${reais(i.valor / i.pagamentos)}.` : ''}</li>
        <li><b>O que pedir.</b> {perguntas.join(' ')}</li>
      </ol>
    </div>
  )
}

/* ---------- Gastos ---------- */
function Gastos({ d }: { d: PenteFinoDados }) {
  if (d.quem === 'pasta') return <div className="pf-cart pf-lst"><h3>Gastos por tipo</h3><p className="pf-sub">Os gastos por tipo são do {d.lugar.tipo === 'estado' ? 'governo' : 'município'} inteiro, por isso só o chefe vê. Aqui você vê os contratos da sua pasta na mesa de investigação.</p></div>
  const g = d.gastos
  if (!g || g.erro) return <div className="pf-cart pf-lst"><h3>Gastos por tipo</h3><p className="pf-sub">{g?.erro ?? 'O balanço anual ainda não foi lido.'}</p></div>
  return (
    <section className="pf-gastos">
      <div className="pf-cart pf-lst">
        <h3>Gastos de {g.ano} comparados com {g.grupo} e com o ano anterior</h3>
        <p className="pf-sub">Total gasto no ano: {reais(g.total)}. {g.alertas} tipos de gasto fora da curva. Valor por habitante, para comparar lugares de tamanhos diferentes.{g.aviso ? ` ${g.aviso}` : ''}</p>
      </div>
      <div className="pf-gq grande">
        {g.itens.map((x) => {
          const max = Math.max(x.por_habitante, x.mediana * 1.05, 0.01)
          return <div key={x.elemento} className={'pf-cart pf-gc ' + x.nivel}>
            <div className="pf-gc-cab"><Chip n={x.nivel} /><b>{x.nome}</b></div>
            <p className="pf-gc-v">{reais(x.valor)}{x.variacao != null && <span className={x.variacao > 0 ? 'sobe' : 'desce'}>{x.variacao > 0 ? '+' : ''}{Math.round(x.variacao * 100)}% em 1 ano</span>}</p>
            <div className="pf-gc-bar"><span>Aqui</span><i style={{ width: `${(x.por_habitante / max) * 100}%` }} className="eu" /><em>R$ {x.por_habitante.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} por habitante</em></div>
            <div className="pf-gc-bar"><span>Comum</span><i style={{ width: `${(x.mediana / max) * 100}%` }} /><em>R$ {x.mediana.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</em></div>
            {x.posicao && <p className="pf-sub">{x.posicao}º maior por habitante entre {x.de}</p>}
            {x.sinais.length > 0 && <p className="pf-gc-s">{x.sinais.join(' · ')}</p>}
            {x.explica && <p className="pf-sub">{x.explica}</p>}
            {quemCentral && <BotaoCentral classe="pf-btn" onde="pente-gasto" quem={quemCentral.quem} ler={() => lerPente(x.nivel, `${reais(x.valor)} em ${g.ano}`)}
              base={{ tipo: 'pente', ref: 'g:' + x.elemento, nome: x.nome, origem: `Pente-fino · gastos de ${g.ano}` }} />}
            <MaisExplicacao chave={'g:' + x.elemento} titulo={x.nome} nivel={x.nivel} valor={`${reais(x.valor)} em ${g.ano}`} base={{ tipo: 'pente', ref: 'g:' + x.elemento, nome: x.nome, origem: `Pente-fino · gastos de ${g.ano}` }} />
          </div>
        })}
      </div>
      <p className="pf-rodape">{g.fonte}.</p>
    </section>
  )
}

/* ---------- Como funciona (o garimpo) ---------- */
function Fontes({ d }: { d: PenteFinoDados }) {
  const passos = [
    ['Todo dia às 6h', 'Um robô só do pente-fino lê tudo de novo. As compras já lidas ficam guardadas; ele busca só o que é novo.'],
    ['Compras e contratos', 'Portal Nacional de Contratações Públicas: todas as modalidades desde dezembro de 2025, itens comprados e quem venceu.'],
    ['Portal do próprio cliente', 'Contratos, fiscal de cada contrato e pagamentos por empresa no portal da transparência de cada um (estado do estado, prefeitura da prefeitura).'],
    ['Empresas punidas', 'Cadastros da CGU (CEIS e CNEP) do dia, conferidos para cada empresa que recebeu.'],
    ['Gastos por tipo', 'Balanço anual entregue ao Tesouro Nacional, comparado por habitante com lugares parecidos e com o ano anterior.'],
    ['Nota de risco', 'Cada sinal pesa na nota de 0 a 100. Grave: o que a lei proíbe ou já deu errado. De olho: o que merece pergunta.'],
  ]
  const v = d.portal
  const dio = d.diario
  return (
    <section className="pf-fontes">
      <div className="pf-passos">{passos.map(([t, x], k) => <div key={t} className="pf-cart pf-passo"><i>{k + 1}</i><b>{t}</b><p>{x}</p></div>)}</div>
      <div className="pf-cart pf-lst">
        <h3>Vigia das fontes</h3>
        <div className="pf-vig"><span className="pf-chip ok">Abriu</span><b>Portal Nacional de Contratações Públicas</b><span className="pf-sub">conferido em {quando(d.coletado_em)}{d.parcial ? ' · parte das compras fica para a próxima rodada' : ''}</span></div>
        <div className="pf-vig"><span className={'pf-chip ' + (d.aviso_cgu ? 'atencao' : 'ok')}>{d.aviso_cgu ? 'Não abriu' : 'Abriu'}</span><b>CGU, empresas punidas</b><span className="pf-sub">{d.aviso_cgu ?? 'cadastros do dia'}</span></div>
        <div className="pf-vig"><span className={'pf-chip ' + (d.gastos?.erro ? 'atencao' : 'ok')}>{d.gastos?.erro ? 'Não abriu' : 'Abriu'}</span><b>Tesouro Nacional, balanço anual</b><span className="pf-sub">{d.gastos?.erro ?? d.gastos?.aviso ?? (d.gastos ? `ano ${d.gastos.ano}` : 'só o chefe vê')}</span></div>
        {v && <div className="pf-vig"><span className={'pf-chip ' + (v.ok ? 'ok' : 'grave')}>{v.ok ? 'Abriu' : 'Fechado'}</span><b><a href={v.link} target="_blank" rel="noopener noreferrer">{v.nome}</a></b>
          <span className="pf-sub">{v.ok ? `${num(v.contratos ?? 0)} contratos e ${v.meses_pagos ?? 0} meses de pagamentos lidos em ${quando(v.lido_em)}${v.parcial ? ' · o resto entra na próxima rodada' : ''}${v.aviso ? ` · ${v.aviso}` : ''}` : `${v.erro} Tentando todo dia desde ${quando(v.fechado_desde)}${v.lido_em ? `; última leitura em ${quando(v.lido_em)}` : ''}.`}</span></div>}
        {v?.ok && v.leitura && <LeituraEmPartes l={v.leitura} />}
        {dio && <div className="pf-vig"><span className={'pf-chip ' + (dio.ok ? 'ok' : 'grave')}>{dio.ok ? 'Abriu' : 'Fechado'}</span><b><a href={dio.link} target="_blank" rel="noopener noreferrer">{dio.nome}</a></b>
          <span className="pf-sub">{dio.ok ? `${num(dio.contratos ?? 0)} extratos de contratos lidos em ${quando(dio.lido_em)}${dio.parcial ? ' · o resto entra na próxima rodada' : ''}` : `${dio.erro} Tentando todo dia desde ${quando(dio.fechado_desde)}.`}</span></div>}
        {dio?.ok && dio.leitura && <LeituraEmPartes l={dio.leitura} />}
        {d.tce && <div className="pf-vig"><span className={'pf-chip ' + (d.tce.ok ? 'ok' : 'grave')}>{d.tce.ok ? 'Abriu' : 'Fechado'}</span><b><a href={d.tce.link} target="_blank" rel="noopener noreferrer">{d.tce.nome}</a></b>
          <span className="pf-sub">{d.tce.ok ? `${num(d.tce.contratos ?? 0)} decisões sobre o cliente lidas em ${quando(d.tce.lido_em)}${d.tce.parcial ? ' · o resto entra na próxima rodada' : ''}` : `${d.tce.erro} Tentando todo dia desde ${quando(d.tce.fechado_desde)}.`}</span></div>}
        {d.tce?.ok && d.tce.leitura && <LeituraEmPartes l={d.tce.leitura} />}
      </div>
      <div className="pf-cart pf-lst">
        <h3>Régua do "daria para"</h3>
        {d.regua.map((r) => <div key={r.id} className="pf-row"><span className="pf-row-n">{r.nome}</span><span className="pf-row-v forte">{reaisCheio(r.valor)}</span><span className="pf-sub">{r.fonte}</span></div>)}
      </div>
    </section>
  )
}

/* ---------- Modo apresentação (modelo C) ---------- */
function Apresentacao({ d, fechar }: { d: PenteFinoDados; fechar: () => void }) {
  const r = d.resumo
  // casos para a apresentação: os graves de maior peso (nota × valor); valor de erro de cadastro (≥ R$ 1 bi) não puxa a fila
  const peso = (i: Item) => i.risco * Math.min(i.valor, 5e8)
  const graves = d.itens.filter((i) => i.nivel === 'grave').sort((a, b) => peso(b) - peso(a)).slice(0, 5)
  const gastos = (d.gastos?.itens ?? []).filter((g) => g.sinais.length).slice(0, 3)
  const slides: { kick: string; tit: string; corpo: ReactNode }[] = [
    { kick: 'Pente-fino · ' + d.lugar.nome, tit: `${num(r.compras)} compras conferidas, ${reais(r.valor)}`, corpo: <div className="pf-s-cols"><div className="pf-s-card grave"><b>{num(r.graves)}</b><span>graves</span></div><div className="pf-s-card atencao"><b>{num(r.atencao)}</b><span>de olho</span></div><div className="pf-s-card ok"><b>{num(r.sem_alerta)}</b><span>sem alerta</span></div></div> },
    { kick: 'Dinheiro que pode esperar', tit: `${reais(r.pode_esperar.valor)} em shows, festas, patrocínios e publicidade`, corpo: <><p className="pf-s-sub">Com esse dinheiro daria para:</p><Eqs l={r.pode_esperar.daria} grande /></> },
    ...graves.map((i, k) => ({ kick: `Caso grave ${k + 1} de ${graves.length} · ${cap(i.sec_nome)}`, tit: i.objeto.slice(0, 140), corpo: <div className="pf-s-caso"><div><Nota v={i.risco} nivel={i.nivel} g /><b className="pf-s-valor">{reais(i.valor)}</b></div><ul>{i.flags.map((f) => <li key={f.nome}><b>{f.nome}.</b> {f.texto}</li>)}</ul></div> })),
    ...(gastos.length ? [{ kick: `Gastos fora da curva · ${d.gastos!.ano}`, tit: `Comparado com ${d.gastos!.grupo}`, corpo: <div className="pf-s-cols">{gastos.map((g) => <div key={g.elemento} className={'pf-s-card ' + g.nivel}><span>{g.nome}</span><b>{reais(g.valor)}</b><small>{g.sinais.join(' · ')}</small></div>)}</div> }] : []),
    { kick: 'Onde agir primeiro', tit: 'As pastas com mais alertas', corpo: <div className="pf-s-lista">{r.secretarias.slice(0, 5).map((s) => <div key={s.sec}><b>{cap(s.nome)}</b><span>{s.alertas} alertas · {s.graves} graves · {reais(s.valor)}</span></div>)}</div> },
  ]
  const [k, setK] = useState(0)
  useEffect(() => {
    const el = document.documentElement
    if (!document.fullscreenElement) void el.requestFullscreen?.().catch(() => undefined)
    const tecla = (e: KeyboardEvent) => { if (e.key === 'ArrowRight' || e.key === ' ') setK((x) => Math.min(slides.length - 1, x + 1)); if (e.key === 'ArrowLeft') setK((x) => Math.max(0, x - 1)); if (e.key === 'Escape') fechar() }
    addEventListener('keydown', tecla)
    return () => { removeEventListener('keydown', tecla); if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined) }
  }, [slides.length, fechar])
  const s = slides[k]
  return (
    <div className="pf-show" role="dialog" aria-modal="true" aria-label="Modo apresentação">
      <div className="pf-show-sl" key={k}>
        <span className="pf-kick ouro">{s.kick}</span>
        <h2 className="pf-s-tit">{s.tit}</h2>
        {s.corpo}
      </div>
      <div className="pf-show-nav">
        <button className="pf-btn" onClick={() => setK(Math.max(0, k - 1))} disabled={k === 0} aria-label="Anterior">‹</button>
        <div className="pf-prog"><i style={{ width: `${((k + 1) / slides.length) * 100}%` }} /></div>
        <span className="pf-sub">{k + 1} / {slides.length}</span>
        <button className="pf-btn" onClick={() => setK(Math.min(slides.length - 1, k + 1))} disabled={k === slides.length - 1} aria-label="Próxima">›</button>
        <button className="pf-btn" onClick={fechar}>Sair</button>
      </div>
    </div>
  )
}
