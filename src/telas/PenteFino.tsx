import { MarcaNoAlto } from './fone/Completa'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { auth } from '../lib/firebase'
import { pedirSenha } from './PedirSenha'
import { useEspelho } from '../lib/espelho'
import { atributos, chaveVisual, type Visual } from '../lib/diferente'
import { FazerDiferente } from './FazerDiferente'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import { BotaoCentral, nomeQuem, type BaseCentral } from './NaCentral'
import { lerPente, temCentral } from '../lib/central'
import { abrirComandoPreenchido } from '../lib/preComando'
import { comandoDoPente, type ExplicacaoPente } from '../lib/comandoPente'
import { chegouNoPente, guardarVolta } from '../lib/voltaAnalise'
import { entregarArquivo } from '../lib/entregarArquivo'
import { entrarCheia } from '../lib/telaCheia'
import { dispositivoAgora } from '../lib/bloqueio'
import { escolherLayoutPente, LAYOUTS_PENTE, useLayoutPente, type LayoutPente } from '../lib/layoutInicio'
import { useDispositivo } from '../lib/bloqueio'
import { esquecerLugar, lembrado, lembrar, marcarVolta, useLugar, useRolagem, venceuPente } from '../lib/penteLugar'
import { daGestaoDe, nomeGestao } from '../lib/nomeGestao'
import { useIndicador } from './banco/dados'
import { CenaDados, MINI, type ItemCena } from './inicio/CenaDados'
import { EscolherLayout } from './inicio/Inicio'
import { ApresViva, BotaoLayoutApres, useVistaApres, type Quadro } from './inicio/ApresViva'
import './pente-fino.css'
import { rolarTela } from '../lib/rolarTela'

/*
 * Pente-fino dos contratos e gastos (dono 21/12): página EXCLUSIVA dos chefes, aberta só com a senha de 6 dígitos.
 * Governador vê o estado todo, Prefeito a prefeitura toda, super secretaria igual aos chefes, secretário só a pasta dele.
 * Modelo escolhido: B (mesa de investigação) junto com a capa e as explicações do A e a apresentação do C
 * ("junte tudo em um só, tem que ser um verdadeiro show; se não couber em uma página, cria outra").
 * Os dados NÃO ficam no aparelho nem no banco aberto: vêm da função penteFino, que confere crachá, senha e cargo.
 * Robô próprio às 6h, 13h e 20h e depois de cada leitura nova do portal (functions/pente-fino.js, gcp/rotina.sh).
 */
export const URL_PENTE_FINO = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/penteFino'

type Flag = { nivel: 'grave' | 'atencao'; nome: string; texto: string }
/** Comparação "daria para" (functions/pente-fino-comparar.js): uso de uma vez, com a conta (nota) e a fonte. */
type Eq = { id: string; n: number; nome: string; um: string; nota?: string; fonte?: string; aprox?: boolean }
type Item = {
  id: string; sec: string; sec_nome: string; area: string | null; objeto: string; mod: number; modalidade: string; amparo?: string
  valor: number; dia: string; srp?: boolean; link: string; classe: string; flags: Flag[]; fornecedores?: { cnpj: string; nome: string; valor: number }[]
  risco: number; nivel: 'grave' | 'atencao' | 'ok'; necessidade: { rotulo: string; texto: string }; impacto: string; daria: Eq[]
  origem?: 'portal' | 'pagamentos' | 'diario' | 'tce'; fornecedor?: string; vigencia?: [string, string]; fiscal?: string
  /** despesas (pagamentos do ano): quantos pagamentos, quais órgãos pagaram e quanto há de contrato publicado */
  pagamentos?: number; orgaos?: { nome: string; valor: number }[]; n_orgaos?: number; contratado?: number
  /** despesas: quanto foi pago em cada mês (AAAA-MM), para o filtro de período */
  meses?: Record<string, number>
  /** dono 23/12: caso gritante, aparece em Gastos absurdos e não na Mesa */
  absurdo?: Gritante
}
type Gritante = 'dobro' | 'ritmo' | 'sinais'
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
/** Fora da curva pelo portal (functions/pente-fino-curva.js, dono 23/12): um cartão por empresa, com todos os sinais dela; folha e órgãos à parte. */
type Curva = { id: string; regra: 'mes' | 'empresa' | 'nova' | 'repetido' | 'domina' | 'tipo' | 'fim_de_ano' | 'eleicao'; grupo?: 'empresa' | 'orgao'; n_sinais?: number; criterio?: string; nome: string; orgao: string; credor?: string; mes: string; valor: number; media: number; vezes: number; a_mais: number; nivel: 'grave' | 'atencao'; sinais: string[]; explica: string; meses?: Record<string, number>; absurdo?: Gritante; previsto?: 'decimo' | 'precatorio'; tambem?: 'mesa' | 'absurdos' }
/** Tipo de gasto que disparou (filtro do portal, por órgão). */
type CurvaTipo = { id?: string; regra: 'tipo_disparou'; orgao: string; titulo: string; valor: number; media: number; vezes: number; mes: string; detalhe: string; previsto?: Curva['previsto'] }
/** Gasto que não devia ter sido feito (filtro do portal e do Diário). */
type Absurdo = { id?: string; regra: 'luxo' | 'funcao' | 'preco' | 'quantidade' | 'fornecedor' | 'escala' | 'peso' | Gritante; nivel?: 'grave' | 'atencao'; fonte: string; orgao: string; titulo: string; valor?: number; detalhe: string; palavra?: string; processo?: string
  /** quanto foi pago em cada mês (AAAA-MM), para o filtro de período */
  meses?: Record<string, number>
  // compra fora da escala (dono 22/12): em que pé está o dinheiro e o histórico de pagamentos
  pe?: 'previsto' | 'contratado' | 'pago'; quantidade?: number; unitario?: number; normal_q?: number; normal_u?: number; previsto?: number; contratado?: number; pago?: number; pagos_meses?: [string, number][]; quem_pagou?: [string, number][]; vencedor?: string; link?: string; dia?: string
  // peso do gasto no órgão (dono 22/12): os sinais somados e as empresas que mais receberam
  sinais?: number; motivos?: string[]; empresas?: [string, number][] }
type Vigia = { nome: string; link: string; ok: boolean; tentado_em: number; lido_em?: number; contratos?: number; meses_pagos?: number; erro?: string; fechado_desde?: number; aviso?: string; parcial?: boolean; leitura?: Leitura; ultima?: string; conferir?: { total: number; itens: ParaConferir[] } }
/** Publicação de contrato no Diário que o leitor não entendeu (dono 29/12): aparece com o link, nunca some. */
type ParaConferir = { dia?: string; link?: string; trecho: string; motivo?: string }
/** Contratado e pago separados (dono 23/12, modelo A da capa): o mesmo dinheiro nunca é somado duas vezes. */
export type Dinheiro = { contratado: { n: number; valor: number; novos: number; novos_valor: number; fora?: number }; pago: { n: number; valor: number; empresas: number; orgaos: number } }
export type PenteFinoDados = {
  dinheiro?: Dinheiro | null
  vazio?: boolean; quem: 'topo' | 'pasta'; area: string | null
  lugar: { tipo: 'estado' | 'municipio'; nome: string; uf: string }
  resumo: { compras: number; valor: number; graves: number; atencao: number; sem_alerta: number; valor_graves: number; pode_esperar: { n: number; valor: number; daria: Eq[] }; por_alerta: { nome: string; n: number; valor: number }[]; secretarias: { sec: string; nome: string; n: number; valor: number; graves: number; alertas: number }[] }
  itens: Item[]; gastos: null | { ano: number; grupo: string; comparados: number; total: number; itens: Gasto[]; alertas: number; fonte: string; erro?: string; aviso?: string }
  curva?: { itens: Curva[]; fonte?: string } | null; filtro?: { curva: CurvaTipo[]; absurdos: Absurdo[]; listas?: Record<string, { n: number; em: number }> }
  /** o que nenhuma regra pegou: os maiores pagamentos e contratos fora do comum de cada órgão (dono 22/12) */
  sem_regra?: { itens: SemRegra[] }
  /** salvos para monitorar e marcas de certo ou errado, só do cliente aberto (functions/pente-fino-marcas.js) */
  salvos?: Record<string, Salvo>; marcas?: Record<string, Marca>
  portal?: Vigia | null; diario?: Vigia | null; tce?: Vigia | null; regua: { id: string; nome: string; valor: number; fonte: string; nota?: string }[]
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
/** Palavras curtas que, num texto todo em maiúsculas, são palavras comuns e não siglas (o resto até 4 letras fica como sigla: SES, AL, UTI). */
const COMUNS = new Set(('a à ao aos as às até cada com da das de do dos e é em na nas no nos o os ou para pela pelas pelo pelos por que se sem seu seus sua suas sob '
  + 'um uma uns umas lote rede obra sala área sede novo nova meio uso via vias tipo fase item gás água luz mês ano anos dia dias kit kits bem bens peça café óleo '
  + 'pão mão leite ar fim sul mar rio vale casa são rua mesa vida paz boa bom alto alta nome real mil meta base data hora cor aço sal mel gel chá pó soro gaze '
  + 'cama mãe pai filho arte mais vez ida volta capa fita cabo tubo copo prato saco caixa ver ser ter dar ir fio fios peso fogo gado').split(' '))
/**
 * Dono 22/12 (proposta A): o portal manda o objeto e o órgão TODO EM MAIÚSCULAS. Para ler, vira frase normal ("Aquisição de
 * medicamentos para a SES"), guardando as siglas de até 4 letras e os números romanos. Texto que já vem normal fica como está.
 */
export function frase(t: string): string {
  const letras = String(t ?? '').replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '')
  if (letras.length < 4 || letras.replace(/[^A-ZÀ-ÖØ-Þ]/g, '').length / letras.length < 0.7) return String(t ?? '')
  let primeira = true
  return String(t).replace(/[A-Za-zÀ-ÖØ-öø-ÿ0-9]+/g, (w, i: number, tudo: string) => {
    const min = w.toLocaleLowerCase('pt-BR')
    // palavra de 4 letras presa por hífen a outra ("PULA-PULA") é palavra, não sigla
    const composta = w.length === 4 && (tudo[i - 1] === '-' || tudo[i + 4] === '-')
    const sigla = /\d/.test(w) || /^[IVX]{1,4}$/.test(w) || (/^[A-ZÀ-ÖØ-Þ]{2,4}$/.test(w) && !COMUNS.has(min) && !composta)
    const fora = min === 'ltda' ? 'Ltda' : sigla ? w : min
    if (!primeira) return fora
    primeira = false
    return fora.charAt(0).toLocaleUpperCase('pt-BR') + fora.slice(1)
  })
}
const LIGAM = new Set('a à ao aos as às com da das de do dos e em na nas no nos o os para pela pelas pelo pelos por sem sob'.split(' '))
/** Nome de pasta ou órgão para ler: é nome próprio, então cada palavra com maiúscula ("Secretaria de Estado da Saúde"). */
const nomeOrgao = (t: string) => {
  const f = frase(t)
  return f === String(t ?? '') ? cap(f) : f.replace(/(^|[\s(/-])([a-zà-öø-ÿ])([a-zà-öø-ÿ]*)/g, (m, p: string, a: string, r: string) => (LIGAM.has(a + r) ? m : p + a.toLocaleUpperCase('pt-BR') + r))
}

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
  const fl = (d.filtro && typeof d.filtro === 'object' ? d.filtro : {}) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
  const leit = (v: any) => (v && v.leitura ? { ...v, leitura: { ...v.leitura, rodadas: lista(v.leitura.rodadas) }, ...(v.conferir ? { conferir: { total: Number(v.conferir.total) || 0, itens: lista(v.conferir.itens) } } : {}) } : v) // eslint-disable-line @typescript-eslint/no-explicit-any
  return {
    ...d,
    itens: lista<any>(d.itens).map((i) => ({ ...i, flags: lista(i?.flags), daria: lista(i?.daria), fornecedores: lista(i?.fornecedores), orgaos: lista(i?.orgaos), objeto: String(i?.objeto ?? ''), sec_nome: String(i?.sec_nome ?? '') })), // eslint-disable-line @typescript-eslint/no-explicit-any
    resumo: { compras: 0, valor: 0, graves: 0, atencao: 0, sem_alerta: 0, valor_graves: 0, ...r, pode_esperar: { n: 0, valor: 0, ...pe, daria: lista(pe.daria) }, por_alerta: lista(r.por_alerta), secretarias: lista(r.secretarias) },
    gastos: d.gastos ? { ...d.gastos, itens: lista<any>(d.gastos.itens).map((g) => ({ ...g, sinais: lista(g?.sinais) })) } : null, // eslint-disable-line @typescript-eslint/no-explicit-any
    regua: lista(d.regua),
    curva: d.curva ? { ...d.curva, itens: lista<any>(d.curva.itens).map((c) => ({ ...c, sinais: lista(c?.sinais), nome: String(c?.nome ?? ''), orgao: String(c?.orgao ?? '') })) } : null, // eslint-disable-line @typescript-eslint/no-explicit-any
    filtro: { curva: lista(fl.curva), absurdos: lista(fl.absurdos), listas: fl.listas && typeof fl.listas === 'object' ? fl.listas : {} },
    sem_regra: { itens: lista<any>(d.sem_regra?.itens).map((x) => ({ ...x, id: String(x?.id ?? ''), titulo: String(x?.titulo ?? ''), orgao: String(x?.orgao ?? ''), motivo: String(x?.motivo ?? ''), valor: Number.isFinite(Number(x?.valor)) ? Number(x.valor) : 0 })).filter((x) => x.id) }, // eslint-disable-line @typescript-eslint/no-explicit-any
    salvos: d.salvos && typeof d.salvos === 'object' ? d.salvos : {},
    marcas: d.marcas && typeof d.marcas === 'object' ? d.marcas : {},
    portal: leit(d.portal) ?? null,
    diario: leit(d.diario) ?? null,
    tce: leit(d.tce) ?? null,
  } as PenteFinoDados
}

function Nota({ v, nivel, g = false }: { v: number; nivel: Item['nivel']; g?: boolean }) {
  return <span className={'pf-nota ' + nivel + (g ? ' g' : '')} title={`Nota de risco ${v} de 100`}><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.5" className="pf-nota-f" /><circle cx="18" cy="18" r="15.5" className="pf-nota-v" strokeDasharray={`${(v / 100) * 97.4} 97.4`} /></svg><b>{v}</b></span>
}
const Chip = ({ n }: { n: Item['nivel'] }) => <span className={'pf-chip ' + n}>{NIVEL[n]}</span>
const IC_AMB = 'M3 16V8h11v8M14 11h4l3 3v2h-7M6.5 18.5a1.5 1.5 0 1 0 0-.01M17.5 18.5a1.5 1.5 0 1 0 0-.01M8 10v4M6 12h4'
const IC_PROF = 'M12 4l9 4-9 4-9-4 9-4zM6 10v5c2 2 10 2 12 0v-5'
const IC_UBS = 'M4 20V9l8-5 8 5v11zM12 10v6M9 13h6'
const IC_CIRURGIA = 'M4 20l7-7M14 4l6 6-7 7-6-6zM15 9l-3 3'
const IC_EXAME = 'M4 4h16v12H4zM8 20h8M12 16v4M8 12l2-3 2 2 3-4'
const IC_REMEDIO = 'M8.5 3.5a5 5 0 0 1 7 7l-5 5a5 5 0 0 1-7-7zM6 11l7 7'
const IC_ESCOLA = 'M3 10l9-6 9 6M5 10v10h14V10M10 20v-5h4v5'
const ICONE_EQ: Record<string, string> = { ambulancia: IC_AMB, ambulancia_ano: IC_AMB, professor: IC_PROF, professor_ano: IC_PROF, ubs: IC_UBS, reforma_ubs: IC_UBS,
  cirurgia_orto: IC_CIRURGIA, cirurgia_eletiva: IC_CIRURGIA, ressonancia: IC_EXAME, farmacia: IC_REMEDIO, reforma_escola: IC_ESCOLA }
/** Cada comparação mostra a conta por trás (nota) e, no detalhe, a fonte; o "aproximado" vem escrito quando é média. */
const Eqs = ({ l, grande = false, conta = false }: { l: Eq[]; grande?: boolean; conta?: boolean }) => (
  <div className={'pf-eqs' + (grande ? ' g' : '')}>{l.map((e) => <div key={e.id} title={[e.nota, e.fonte].filter(Boolean).join(' · ')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONE_EQ[e.id] ?? 'M12 4v16M4 12h16'} /></svg><b>{num(e.n)}</b><span>{e.n === 1 ? e.um : e.nome}</span>{conta && e.nota && <small>{e.nota}{e.aprox ? ' (aproximado)' : ''}</small>}</div>)}</div>
)

/* ---------- Tela ---------- */
/* Abas (dono 22/12): a Mesa fica só com o portal; o resto do portal vai para "Fora da curva" e "Gastos absurdos";
   PNCP, Diário Oficial, TCE-AL e Tesouro ficam em "Outras fontes". */
type Aba = 'capa' | 'mesa' | 'gastos' | 'absurdos' | 'outras' | 'salvos' | 'fontes'
const ABAS: readonly [Aba, string, string][] = [['capa', 'Capa', 'M4 5h16v14H4zM4 10h16'], ['mesa', 'Mesa de investigação', 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20'],
  ['gastos', 'Fora da curva', 'M3 17l5-5 4 3 8-9M15 6h5v5'], ['absurdos', 'Gastos absurdos', 'M12 3l9.5 17h-19zM12 10v4M12 17.2v.1'],
  ['outras', 'Outras fontes', 'M4 6h16M4 12h16M4 18h10'], ['salvos', 'Salvos', 'M6 3h12v18l-6-4-6 4z'], ['fontes', 'Como funciona', 'M12 3v3M12 18v3M3 12h3M18 12h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z']]
/** Nome curto no trilho e na barra do celular (o nome inteiro fica no título da seção). */
const CURTO: Partial<Record<Aba, string>> = { mesa: 'Mesa', absurdos: 'Absurdos' }
/** No celular a barra de baixo leva as 4 seções principais; as outras 3 ficam em "Mais". */
const NA_BARRA: readonly Aba[] = ['capa', 'mesa', 'gastos', 'absurdos']
const IC_APRESENTAR = 'M3 5h18v11H3zM8 21h8M12 16v5M10 8.5v4l3.5-2z'
const IC_VOLTAR = 'M19 12H5M11 6l-6 6 6 6'
/** Volta ao Nosso Time (o pente-fino abre na tela toda, sem o menu do app). */
const voltarAoApp = () => { location.hash = '#painel' }
/** Dono 23/12: "quando clicar em mesa, abrir a tela toda; na fora da curva, abrir a tela toda". Quem saiu com Esc volta à tela toda no próximo toque. */
const naTelaToda = () => { if (!document.fullscreenElement && dispositivoAgora() !== 'celular') entrarCheia() }
function Volta({ classe = 'pf-volta' }: { classe?: string }) {
  return <button type="button" className={classe} onClick={voltarAoApp} aria-label="Voltar ao Nosso Time" title="Voltar ao Nosso Time"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={IC_VOLTAR} /></svg><span>Nosso Time</span></button>
}
/** "Governo de Alagoas" ou "Prefeitura de Maceió", pelo lugar do cliente (dono 25/12: nada de nome fixo de gabinete ou secretaria). */
const gestaoDe = (d: PenteFinoDados) => nomeGestao(d.lugar) || d.lugar.nome
/** Linha discreta do topo: lugar, hora da conferência e de quanto em quanto tempo o robô revê. */
const linhaBase = (d: PenteFinoDados) => `${gestaoDe(d)} · conferido em ${quando(d.coletado_em)} · ${d.lugar.tipo === 'estado' ? 'revê a cada 2 horas enquanto o computador do robô estiver ligado' : 'revê às 6h, 13h e 20h dos dias úteis'}`
/** Cabeçalho compacto de cada seção: título, uma linha discreta e, à direita, a busca e o período quando a seção tem. */
function Cabecalho({ titulo, linha, children }: { titulo: string; linha?: ReactNode; children?: ReactNode }) {
  return (
    <header className="pf-cab">
      <div className="pf-cab-t"><h1>{titulo}</h1>{linha && <p className="pf-sub">{linha}</p>}</div>
      {children && <div className="pf-cab-ctl">{children}</div>}
    </header>
  )
}
/** Quem abriu a página e se tem a Central (para a opção "Colocar na central" em cada contrato e cada tipo de gasto). */
type QuemCentral = { quem: string } | null
let quemCentral: QuemCentral = null
/** Página aberta: a senha fica só na memória enquanto o pente-fino está aberto, para pedir a explicação sem digitar de novo. */
let aberta: { inst: string; org: string; pin: string } | null = null
/** Dono 24/12 ("12 minutos para tudo"): sair ou ficar parado deixa o pente-fino guardado na memória por 12 minutos (lib/penteLugar.ts). */
let guardada: { d: PenteFinoDados; uid: string; ultimo: number; parar: () => void } | null = null
let aoFechar: () => void = () => undefined
function fecharDeVez() { guardada?.parar(); guardada = null; aberta = null; esquecerLugar(); aoFechar() }
function guardar(d: PenteFinoDados) {
  guardada?.parar(); esquecerLugar()
  const uid = auth.currentUser?.uid ?? ''
  const conferir = () => { if (guardada && venceuPente(guardada.ultimo, Date.now())) fecharDeVez() }
  const relogio = setInterval(conferir, 5e3)
  document.addEventListener('visibilitychange', conferir) // celular ou computador que dormiu: confere assim que acorda
  const semConta = auth.onAuthStateChanged((u) => { if (u?.uid !== uid) fecharDeVez() })
  guardada = { d, uid, ultimo: Date.now(), parar: () => { clearInterval(relogio); document.removeEventListener('visibilitychange', conferir); semConta() } }
}
/** O pente-fino que ainda está no prazo, para a mesma pessoa e o mesmo cliente. */
function aindaAberta(inst: string, org: string): PenteFinoDados | null {
  if (!guardada || !aberta) return null
  if (venceuPente(guardada.ultimo, Date.now()) || guardada.uid !== auth.currentUser?.uid || aberta.inst !== inst || aberta.org !== org) { fecharDeVez(); return null }
  marcarVolta(true)
  return guardada.d
}
/** Dono 27/12: o Timi responde sobre o pente-fino na conversa. É a mesma porta: a senha de 6 dígitos ou os 12 minutos que ainda valem. null = não abriu. */
export async function abrirPenteComSenha(inst: string, org: string): Promise<PenteFinoDados | null> {
  if (guardada && aberta && !venceuPente(guardada.ultimo, Date.now()) && guardada.uid === auth.currentUser?.uid && aberta.inst === inst && aberta.org === org) { guardada.ultimo = Date.now(); return guardada.d }
  let dados: PenteFinoDados | null = null
  const ok = await pedirSenha('O Timi vai abrir o Pente-fino dos contratos e gastos. Página exclusiva.', async (pin) => { dados = await buscar(inst, org, pin); aberta = { inst, org, pin } })
  if (!ok || !dados) return null
  guardar(dados); return dados
}
export function PenteFino({ inst, org, soPasta, eu }: { inst: string; org: string; /** secretário: vê só a pasta dele */ soPasta: boolean; eu?: { nome?: string; dono?: unknown; tipo?: string } }) {
  quemCentral = temCentral(eu) ? { quem: nomeQuem(eu?.nome) } : null
  const [d, setD] = useState<PenteFinoDados | null>(() => aindaAberta(inst, org))
  const [erro, setErro] = useState('')
  const [parado, setParado] = useState(false)
  useEffect(chegouNoPente, [])
  async function abrir() {
    setErro('')
    naTelaToda()
    let dados: PenteFinoDados | null = null
    const ok = await pedirSenha('Abrir o Pente-fino dos contratos e gastos. Página exclusiva.', async (pin) => { dados = await buscar(inst, org, pin); aberta = { inst, org, pin } })
    if (ok && dados) { guardar(dados); setParado(false); setD(dados) }
  }
  // mexendo, não fecha; parado ou fora da página, fecha em 12 minutos. Nada fica guardado no aparelho
  useEffect(() => {
    marcarVolta(false)
    if (!d) return
    const mexeu = () => { if (guardada && !venceuPente(guardada.ultimo, Date.now())) guardada.ultimo = Date.now() }
    const sinais = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll']
    mexeu()
    aoFechar = () => { setD(null); setParado(true) }
    for (const s of sinais) addEventListener(s, mexeu, { passive: true, capture: true })
    return () => { mexeu(); aoFechar = () => undefined; for (const s of sinais) removeEventListener(s, mexeu, { capture: true }) }
  }, [d])
  // dono 22/12: "No time Adm entra sem senha em tudo, sem exceção": pela entrada do Time ADM a página abre direto, sem o portão da senha
  const esp = useEspelho()
  const visita = Boolean(esp.espelho)
  useEffect(() => { if (visita && !d) void abrir().catch((e) => setErro((e as Error).message)) }, [visita]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!d && (visita || esp.carregando)) return <div className="pf pf-tela pf-vazio" role="status"><Volta classe="pf-volta pf-volta-solta" />{erro ? <><h2>Não deu para abrir agora</h2><p className="erro" role="alert">{erro}</p><button className="pf-btn p" onClick={() => void abrir().catch((e) => setErro((e as Error).message))}>Tentar de novo</button></> : <><Icone n="relogio" t={28} /><h2>Abrindo o Pente-fino…</h2></>}</div>
  if (!d) return <Portao abrir={() => void abrir().catch((e) => setErro((e as Error).message))} erro={erro} parado={parado} soPasta={soPasta} />
  if (d.vazio) return <div className="pf pf-tela pf-vazio"><Volta classe="pf-volta pf-volta-solta" /><Icone n="relogio" t={28} /><h2>O primeiro pente-fino ainda está sendo montado</h2><p>O robô roda às 6h, 13h e 20h dos dias úteis e a cada leitura nova do portal. Volte depois da próxima rodada.</p></div>
  return <PaginaPente d={d} />
}

/**
 * Proposta A "Trilho lateral" (dono 22/12: "Aplica a A"; antes: "muito poluído e coisas muito apertadas na tela implorando pra
 * aparecer e botões não cabendo na tela toda" e "Isso tem que abrir a tela toda, não tem que aparecer outras configurações do app
 * nem barras"). A página abre na tela toda, sem o menu e as barras do app (src/App.tsx), com um trilho fino à esquerda: as 7 seções,
 * "← Nosso Time" no alto e "Apresentar" embaixo. No celular o trilho vira a barra de baixo com 4 seções e "Mais". Trava em scripts/travas.mjs.
 */
export function PaginaPente({ d, abaInicial = 'capa', enviar }: { d: PenteFinoDados; abaInicial?: Aba; enviar?: EnviarMarca }) {
  const [aba, setAbaCru] = useLugar<Aba>('aba', abaInicial)
  const [fonte, setFonte] = useLugar<Fonte>('fonte', 'pncp')
  useRolagem()
  const [verMais, setVerMais] = useState(false)
  const setAba = (a: Aba) => { naTelaToda(); setAbaCru(a); setFoco({}); setVerMais(false); rolarTela({ top: 0 }) }
  // pacotão item 13 (dono 22/12): tudo clicável; cada número, pasta, alerta, empresa e fiscal abre a mesa já filtrada
  const [foco, setFoco] = useLugar<Foco>('foco', {})
  const irMesa = (f: Foco) => { setAba('mesa'); setFoco({ ...f, n: (foco.n ?? 0) + 1 }) }
  const irFonte = (f: Fonte) => { setFonte(f); setAba('outras'); setFoco({ n: (foco.n ?? 0) + 1 }) }
  const [show, setShow] = useState(false)
  // dono 24/12: o pente-fino na pegada da Central; o Painel de antes continua inteiro, a um toque
  const layout = useLayoutPente(), noCel = useDispositivo() === 'celular'
  const [inteira, setInteira] = useLugar('inteira', false), [olho, setOlho] = useLugar('olho', false)
  const cenaDe = useRef(aba + layout)
  useEffect(() => { if (cenaDe.current !== aba + layout) { cenaDe.current = aba + layout; setInteira(false) } }, [aba, layout])
  const cena = layout !== 'pagina' && !noCel && !inteira && !foco.n ? aba : null // as sete seções (dono 24/12 9h37: "para todas as telas")
  const marcasV = useMarcasEstado(d, enviar)
  useEffect(() => { if (!verMais) return; const t = (e: KeyboardEvent) => { if (e.key === 'Escape') setVerMais(false) }; addEventListener('keydown', t); return () => removeEventListener('keydown', t) }, [verMais])
  const secao = (id: Aba, nome: string, ic: string, classe: string) => (
    <button key={id} type="button" className={classe + (aba === id ? ' on' : '')} aria-current={aba === id ? 'page' : undefined} onClick={() => setAba(id)} title={nome}>
      <span className="pf-tr-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ic} /></svg>{id === 'mesa' && d.resumo.graves > 0 && <i className="pf-tr-ponto" aria-hidden="true" />}</span>
      <span className="pf-tr-n">{CURTO[id] ?? nome}</span>{id === 'mesa' && d.resumo.graves > 0 && <span className="pf-sr">, {num(d.resumo.graves)} graves</span>}
    </button>
  )
  const apresentar = (classe: string) => <button type="button" className={classe} onClick={() => { setVerMais(false); setShow(true) }} aria-label="Modo apresentação" title="Modo apresentação"><span className="pf-tr-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={IC_APRESENTAR} /></svg></span><span className="pf-tr-n">Apresentar</span></button>
  const naBarra = NA_BARRA.includes(aba)
  return (
    <MarcasCtx.Provider value={marcasV}>
    <div className="pf pf-tela pf-tc">
      <nav className="pf-trilho" aria-label="Seções do pente-fino">
        <Volta classe="pf-volta pf-tr-volta" />
        <div className="pf-tr-secoes">{ABAS.map(([id, nome, ic]) => secao(id, nome, ic, 'pf-tr-b'))}</div>
        {!noCel && <span className="pf-tr-layout"><EscolherLayout tela="pente" atual={layout} opcoes={LAYOUTS_PENTE} mini={MINI_PENTE} antes={() => { setFoco({}); setInteira(false) }} escolher={escolherLayoutPente} /></span>}
        {apresentar('pf-tr-b pf-tr-apres')}
      </nav>
      {cena && <main className="pf-pagina pf-em-cena"><CenaDoPente key={cena} d={d} aba={cena} vista={layout as Exclude<LayoutPente, 'pagina'>} irMesa={irMesa} irAba={(a, o) => { setOlho(Boolean(o)); setAba(a) }} olho={olho} abrirPainel={(f) => { if (f) setFonte(f); setInteira(true) }} /></main>}
      {!cena && <main className="pf-pagina">
        {!noCel && layout !== 'pagina' && (inteira || foco.n) && <button type="button" className="pf-tri-tudo pf-volta-cena" onClick={() => { setInteira(false); setFoco({}) }}><Icone n="voltar" t={16} />Voltar ao resumo</button>}
        {aba === 'capa' && <Capa d={d} ir={setAba} irMesa={irMesa} irFonte={irFonte} irAbsurdos={() => setAba('absurdos')} />}
        {aba === 'mesa' && <Mesa key={foco.n ?? 0} d={d} foco={foco} irMesa={irMesa} irAbsurdos={() => setAba('absurdos')} />}
        {aba === 'gastos' && <ForaDaCurva d={d} />}
        {aba === 'absurdos' && <Absurdos d={d} irMesa={irMesa} />}
        {aba === 'outras' && <OutrasFontes d={d} fonte={fonte} mudar={setFonte} irMesa={irMesa} />}
        {aba === 'salvos' && <Salvos d={d} irMesa={irMesa} />}
        {aba === 'fontes' && <Fontes d={d} />}
        <p className="pf-rodape">{d.portal?.ok && d.portal.leitura && d.portal.leitura.pct < 100 ? `${textoLeitura(d.portal.leitura)} ` : ''}{d.aviso} Fonte: {d.fonte}.</p>
      </main>}
      <nav className="pf-barra-cel" aria-label="Seções do pente-fino">
        {ABAS.filter(([id]) => NA_BARRA.includes(id)).map(([id, nome, ic]) => secao(id, nome, ic, 'pf-cel-b'))}
        <button type="button" className={'pf-cel-b' + (!naBarra || verMais ? ' on' : '')} aria-expanded={verMais} aria-controls="pf-cel-folha" onClick={() => setVerMais(!verMais)}><span className="pf-tr-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" /></svg></span><span className="pf-tr-n">Mais</span></button>
      </nav>
      {verMais && <div className="pf-cel-fundo" onClick={() => setVerMais(false)}>
        <div id="pf-cel-folha" className="pf-cel-folha" role="dialog" aria-label="Mais seções" onClick={(e) => e.stopPropagation()}>
          {ABAS.filter(([id]) => !NA_BARRA.includes(id)).map(([id, nome, ic]) => secao(id, nome, ic, 'pf-cel-l'))}
          {apresentar('pf-cel-l')}
          <Volta classe="pf-volta pf-cel-l" />
        </div>
      </div>}
      {show && <Apresentar d={d} fechar={() => setShow(false)} />}
    </div>
    </MarcasCtx.Provider>
  )
}

/* ---------- O pente em cena (dono 24/12: "o pente fino também nessa mesma pegada") ---------- */
const MINI_PENTE: Record<LayoutPente, ReactNode> = {
  pente: <><path d="M0 28H56C70 28 66 14 78 14M0 34H56C70 34 66 32 78 32M0 41H56C70 41 66 50 78 50" className="z g" /><path d="M46 12H64M47 12V56M52 12V56M57 12V56M62 12V56" className="l" /><rect x="82" y="10" width="20" height="8" rx="3" className="tc" /><rect x="82" y="28" width="20" height="8" rx="3" className="tc" /><rect x="82" y="46" width="20" height="8" rx="3" className="tc" /></>,
  historia: MINI.historia, numeros: MINI.numeros, origem: MINI.origem, mural: MINI.mural, orbita: MINI.orbita, degraus: MINI.degraus, cidade: MINI.cidade, capa: MINI.capa, pagina: MINI.pagina,
}
type Caso = ItemCena & { abre: () => ReactNode }
const tomDoNivel = (n: Item['nivel']): ItemCena['tom'] => (n === 'grave' ? 'ruim' : n === 'atencao' ? 'atencao' : '')
/** O mês a mês do caso (e o normal dele, quando a regra compara), para a História. */
function meses(m: Record<string, number> | undefined, frase: string, normal?: number): ItemCena['lido'] {
  const s = Object.entries(m ?? {}).filter(([k]) => /^\d{4}-\d{2}$/.test(k)).sort(([a], [b]) => a.localeCompare(b)).map(([t, v]) => ({ t, v: n0(v) }))
  return { u: 'R$', prev: {}, frase, ...(s.length > 1 ? { serie: s, ...(normal && normal > 0 ? { meta: normal, meta_mostra: reais(normal) } : {}) } : {}) }
}
function CenaDoPente({ d, aba, vista, irMesa, irAba, olho, abrirPainel }: { d: PenteFinoDados; aba: Aba; vista: Exclude<LayoutPente, 'pagina'>; irMesa: (f: Foco) => void; irAba: (a: Aba, deOlho?: boolean) => void; /** a Mesa abre nos casos de olho */ olho: boolean; abrirPainel: (f?: Fonte) => void }) {
  const [nivel, setNivel] = useLugar<'grave' | 'atencao'>('cena.nivel', () => (!olho && filtroInicial(d.itens, {}) === 'grave' ? 'grave' : 'atencao'))
  const [pasta, setPasta] = useLugar('cena.pasta', ''), [aberto, setAberto] = useLugar('cena.aberto', '')
  const [focoDaVolta, setFocoDaVolta] = useState(() => lembrado<string>('cena.foco')) // o número que estava em destaque
  useEffect(() => setFocoDaVolta(undefined), [])
  const piso = pisoPequeno(d.lugar.tipo)
  // os mesmos casos e a mesma ordem do Painel: Mesa sem os gritantes nem os valores pequenos, Fora da curva com os maiores, Absurdos com os fortes
  const daMesa = useMemo(() => d.itens.filter((i) => (i.origem === 'portal' || i.origem === 'pagamentos') && !i.absurdo && i.flags.length && noPeriodo(i, INICIO_PENTE, hojeIso()) != null).map((i) => ({ i, v: noPeriodo(i, INICIO_PENTE, hojeIso()) ?? i.valor })), [d.itens])
  const curva = useMemo(() => casosCurva(d).filter((c) => grupoDaCurva(c) === 'maiores'), [d])
  const absurdos = useMemo(() => { const t = casosAbs(d), f = t.filter((a) => a.nivel !== 'atencao'); return f.length ? f : t }, [d])
  const listaMesa = useMemo(() => daMesa.filter((x) => x.i.nivel === nivel && x.v >= piso).sort((a, b) => b.v - a.v), [daMesa, nivel, piso])
  const soma = (l: { v: number }[]) => l.reduce((t, x) => t + x.v, 0)
  const casosDe = (n: number) => `${num(n)} ${n === 1 ? 'caso' : 'casos'}`

  const marcas = useContext(MarcasCtx)
  const { itens, casos } = useMemo((): { itens: ItemCena[]; casos: Caso[] } => {
    const total = (nome: string, v: string, frase: string, acao: string): ItemCena => ({ k: 'total', nome, valor: v, detalhe: frase, tom: '', seta: '', acao })
    if (aba === 'capa') {
      const pagos = daMesa.filter((x) => x.i.origem === 'pagamentos'), g = pagos.filter((x) => x.i.nivel === 'grave'), o = pagos.filter((x) => x.i.nivel === 'atencao'), ab = absurdos, pago = d.dinheiro?.pago.valor ?? d.resumo.valor
      const l: ItemCena[] = [
        { k: 'grave', nome: `${casosDe(d.resumo.graves)} ${d.resumo.graves === 1 ? 'grave' : 'graves'}`, valor: reais(d.resumo.valor_graves), detalhe: 'O que parece errado e precisa de resposta.', tom: 'ruim', seta: '', acao: 'Ver os graves', peso: g.length ? soma(g) : d.resumo.valor_graves },
        { k: 'absurdos', nome: `${num(ab.length)} ${ab.length === 1 ? 'gasto absurdo' : 'gastos absurdos'}`, valor: reais(soma(ab)), detalhe: 'O que não devia ter sido feito, ou custou demais.', tom: 'ruim', seta: '', acao: 'Ver os absurdos', peso: soma(ab) },
        { k: 'curva', nome: `${num(curva.length)} fora da curva`, valor: reais(curva.reduce((t, c) => t + c.a_mais, 0)), detalhe: 'Quanto passou do normal de cada órgão ou empresa.', tom: 'atencao', seta: '', acao: 'Ver os fora da curva', peso: curva.reduce((t, c) => t + c.a_mais, 0) },
        { k: 'atencao', nome: `${casosDe(d.resumo.atencao)} para ficar de olho`, valor: reais(soma(daMesa.filter((x) => x.i.nivel === 'atencao'))), detalhe: 'Tem um sinal, mas pode ter explicação.', tom: 'atencao', seta: '', acao: 'Ver os casos', peso: soma(o) },
        { k: 'esperar', nome: 'Dinheiro que pode esperar', valor: reais(d.resumo.pode_esperar.valor), detalhe: `${num(d.resumo.pode_esperar.n)} contratações de shows, festas, patrocínios e publicidade.`, tom: '', seta: '', acao: 'Ver o que daria para fazer', peso: d.resumo.pode_esperar.valor },
      ].filter((x) => x.peso > 0) as ItemCena[]
      return { itens: [total(d.dinheiro ? 'Pago desde dezembro de 2025' : 'Compras, contratos e pagamentos conferidos', reais(pago), d.dinheiro ? `Contratado: ${reais(d.dinheiro.contratado.valor)} em ${num(d.dinheiro.contratado.n)} contratos. Os dois não se somam.` : `${num(d.resumo.compras)} conferidos pelo robô.`, 'Ver o painel inteiro'), ...l], casos: [] }
    }
    if (aba === 'mesa' && !pasta) {
      const m = new Map<string, { n: number; v: number }>()
      for (const x of listaMesa) { const k = nomePasta(x.i.sec_nome), p = m.get(k) ?? { n: 0, v: 0 }; p.n++; p.v += x.v; m.set(k, p) }
      const l = [...m].sort((a, b) => b[1].v - a[1].v).map(([k, p]): ItemCena => ({ k: 'pasta:' + k, nome: k, valor: reais(p.v), detalhe: `${casosDe(p.n)}${nivel === 'grave' ? (p.n === 1 ? ' grave' : ' graves') : ' de olho'}`, tom: tomDoNivel(nivel), seta: '', acao: 'Ver os casos', peso: p.v }))
      if (l.length > 1) return { itens: [total(`${casosDe(listaMesa.length)} ${nivel === 'grave' ? (listaMesa.length === 1 ? 'grave' : 'graves') : 'de olho'} em ${num(l.length)} pastas`, reais(soma(listaMesa)), 'Toque em uma pasta para ver os casos dela.', 'Ver tudo numa lista'), ...l], casos: [] }
    }
    if (aba === 'outras') {
      const doTesouro = (d.gastos?.itens ?? []).filter((g) => g.sinais.length).length
      if (!pasta) {
        const l = FONTES.map(([f, n, sub]) => { const c = casosDaFonte(d, f), n1 = f === 'tesouro' ? doTesouro : c.length, g = c.filter((i) => i.nivel === 'grave').length
          return { k: 'fonte:' + f, nome: n, valor: casosDe(n1), detalhe: g ? `${sub}. ${num(g)} ${g === 1 ? 'grave' : 'graves'}` : sub, tom: (g ? 'ruim' : n1 ? 'atencao' : '') as ItemCena['tom'], seta: '' as const, acao: n1 ? 'Ver os casos' : 'Abrir a fonte', peso: Math.max(1, n1), n: n1 } })
        return { itens: [total('Outras fontes', casosDe(l.reduce((s, x) => s + x.n, 0)), 'O que o robô achou fora do portal da transparência.', 'Ver tudo numa lista'), ...l], casos: [] }
      }
      const l = casosDaFonte(d, pasta as Fonte).map((i): Caso => ({ k: i.id, nome: frase(i.objeto), valor: i.valor > 0 ? reais(i.valor) : 'Sem valor na fonte', detalhe: `${i.flags.map((f) => f.nome).join(', ')} · ${nomeOrgao(i.sec_nome)}`, tom: tomDoNivel(i.nivel), seta: '', acao: 'Abrir o caso', peso: i.valor, lido: meses(i.meses, `${nomePasta(i.sec_nome)}. ${i.flags.map((f) => f.nome).join(', ')}.`), abre: () => <Dossie i={i} d={d} irMesa={irMesa} /> }))
      return { itens: [total(`${nomeFonte(pasta)}: ${casosDe(l.length)}`, reais(l.reduce((s, x) => s + (x.peso ?? 0), 0)), FONTES.find(([f]) => f === pasta)?.[3] ?? '', 'Todas as fontes'), ...l], casos: l }
    }
    if (aba === 'salvos') {
      const agora = casosAtuais(d), l = Object.entries(marcas?.salvos ?? {}).sort(([, a], [, b]) => (b.salvo_em || 0) - (a.salvo_em || 0)).map(([id, s]) => {
        const a = agora.get(id), antes = Number(s.valor) || 0, dif = a ? a.valor - antes : 0
        const mudou = !a ? 'Não aparece mais na última rodada.' : Math.abs(dif) >= 1 ? `${dif > 0 ? 'Subiu' : 'Caiu'} ${reais(Math.abs(dif))} desde que você salvou` : 'Sem mudança desde que você salvou'
        return { k: id, nome: frase(s.titulo), valor: reais(a ? a.valor : antes), detalhe: mudou, tom: (dif >= 1 ? 'ruim' : dif <= -1 ? 'bom' : '') as ItemCena['tom'], seta: '' as const, acao: a ? 'Abrir o caso' : 'Ver na lista', peso: a ? a.valor : antes, lido: meses(undefined, [mudou, s.orgao, s.credor].filter(Boolean).join('. ')), abre: a ? () => a.caso(irMesa) : undefined }
      })
      const casos = l.filter((x): x is typeof x & { abre: () => ReactNode } => Boolean(x.abre))
      return { itens: l.length ? [total(`${num(l.length)} ${l.length === 1 ? 'gasto salvo' : 'gastos salvos'}`, reais(l.reduce((s, x) => s + x.peso, 0)), 'O valor de agora vem da última rodada.', 'Ver tudo numa lista'), ...l] : [{ k: 'vazio', nome: 'O que você guardou para monitorar', valor: 'Nada salvo ainda', detalhe: 'Abra um caso e toque em Salvar para monitorar.', tom: '', seta: '', acao: 'Ir para a Mesa' }], casos }
    }
    if (aba === 'fontes') {
      const l = COMO_FUNCIONA.map(([t, x], k): Caso => ({ k: 'passo' + k, nome: `Passo ${k + 1}`, valor: t, detalhe: x.split('. ')[0].replace(/\.$/, '') + '.', tom: '', seta: '', acao: 'Ler inteiro', peso: 1, lido: meses(undefined, x), abre: () => <article className="pf-caso pf-passo-aberto"><h2>{t}</h2><p>{x}</p></article> }))
      return { itens: [total('Como funciona', `${COMO_FUNCIONA.length} passos`, 'De onde vem cada dado e o que faz um caso ser grave.', 'Ver as fontes e a régua'), ...l], casos: l }
    }
    const casos: Caso[] = aba === 'mesa' ? listaMesa.filter((x) => daPasta(x.i, pasta)).map(({ i, v }) => ({ k: i.id, nome: nomeCaso(i), valor: reais(v), detalhe: i.flags.map((f) => f.nome).join(', '), tom: tomDoNivel(i.nivel), seta: '', acao: 'Abrir o caso', peso: v, lido: meses(i.meses, `${nomePasta(i.sec_nome)}. ${i.flags.map((f) => f.nome).join(', ')}.`), abre: () => <Dossie i={i} d={d} irMesa={irMesa} /> }))
      : aba === 'gastos' ? curva.map((c) => ({ k: c.id, nome: tituloCurvaTela(c), valor: reais(c.valor), detalhe: `${numeroCurva(c)}, ${rodapeCurva(c)}`, tom: tomDoNivel(c.nivel), seta: '', acao: 'Abrir o caso', peso: c.a_mais || c.valor, lido: meses(c.meses, [...c.sinais, c.explica].filter(Boolean).join('. '), c.regra === 'domina' ? undefined : c.media), abre: () => <CasoCurva c={c} d={d} /> }))
      : absurdos.map((a) => ({ k: a.id, nome: frase(a.titulo), valor: a.v ? reais(a.v) : a.palavra ?? 'Sem valor', detalhe: `${REGRA_ABS[a.regra]} · ${nomePasta(a.orgao)}`, tom: 'ruim', seta: '', acao: 'Abrir o caso', peso: a.v, lido: meses(a.pagos_meses ? Object.fromEntries(a.pagos_meses) : a.item?.meses ?? a.curva?.meses, [REGRA_ABS[a.regra], a.palavra, a.detalhe].filter(Boolean).join('. ')), abre: () => <CasoAbsurdo a={a} d={d} irMesa={irMesa} /> }))
    const t = aba === 'mesa' ? total(`${pasta || 'Mesa de investigação'}: ${casosDe(casos.length)} ${nivel === 'grave' ? (casos.length === 1 ? 'grave' : 'graves') : 'de olho'}`, reais(casos.reduce((s, c) => s + (c.peso ?? 0), 0)), 'Do maior valor para o menor. Toque em um caso para abrir.', pasta ? 'Todas as pastas' : 'Ver tudo numa lista')
      : aba === 'gastos' ? total(`${casosDe(casos.length)} fora da curva`, reais(curva.reduce((s, c) => s + c.a_mais, 0)), 'Quanto passou do normal, somando todos os casos.', 'Ver tudo com filtros')
      : total(`${casosDe(casos.length)} para conferir primeiro`, reais(soma(absurdos)), 'Do mais absurdo para o menos. Toque em um caso para abrir.', 'Ver tudo com filtros')
    return { itens: [t, ...casos], casos }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, aba, pasta, nivel, daMesa, listaMesa, curva, absurdos, marcas?.salvos])

  const pos = casos.findIndex((c) => c.k === aberto), atual = casos[pos]
  const agir = (i: ItemCena) => {
    naTelaToda()
    if (i.k === 'total') { if (pasta) setPasta(''); else abrirPainel(); return }
    if (i.k === 'vazio') { irAba('mesa'); return }
    if (i.k === 'fonte:tesouro') { abrirPainel('tesouro'); return } // o balanço tem tela própria, com a comparação
    if (i.k.startsWith('fonte:')) { setPasta(i.k.slice(6)); return }
    if (aba === 'salvos' && !casos.some((c) => c.k === i.k)) { abrirPainel(); return }
    if (i.k.startsWith('pasta:')) { setPasta(i.k.slice(6)); return }
    if (aba === 'capa') { if (i.k === 'absurdos') irAba('absurdos'); else if (i.k === 'curva') irAba('gastos'); else if (i.k === 'esperar') abrirPainel(); else irAba('mesa', i.k === 'atencao'); return }
    setAberto(i.k)
  }
  const outro = nivel === 'grave' ? 'atencao' : 'grave', nOutro = daMesa.filter((x) => x.i.nivel === outro && x.v >= piso).length
  // fora do pente, o total não entra: cada caso ou pasta é um item
  const mostrados = vista === 'pente' || itens.length < 2 ? itens : aba === 'capa' ? itens : itens.slice(1)
  return <>
    <CenaDados vista={vista} itens={mostrados} chave={`${aba}|${pasta}|${nivel}`} regua="normal" agir={agir} coberta={Boolean(atual)} focarEm={aberto || focoDaVolta} aoFocar={(k) => lembrar('cena.foco', k)}
      titulo={{ capa: 'Pente-fino dos contratos e gastos', mesa: pasta || 'Mesa de investigação', gastos: 'Fora da curva', absurdos: 'Gastos absurdos', outras: pasta ? nomeFonte(pasta) : 'Outras fontes', salvos: 'Salvos', fontes: 'Como funciona' }[aba]}
      pe={<nav className="cd-assuntos" aria-label="Mais opções">
        {pasta && <button type="button" onClick={() => setPasta('')}>{aba === 'outras' ? 'Todas as fontes' : 'Todas as pastas'}</button>}
        {aba === 'mesa' && nOutro > 0 && <button type="button" onClick={() => { setNivel(outro); setPasta('') }}>{outro === 'grave' ? 'Graves' : 'De olho'} ({num(nOutro)})</button>}
        <button type="button" onClick={() => abrirPainel(aba === 'outras' && pasta ? pasta as Fonte : undefined)}>{aba === 'capa' ? 'Painel inteiro' : aba === 'fontes' ? 'Ver as fontes e a régua' : aba === 'outras' ? 'Escolher o período e ver em lista' : aba === 'salvos' ? 'Ver em lista' : 'Buscar, filtrar e ver em lista'}</button>
        <span className="pf-sub">Conferido em {quando(d.coletado_em)}{aba === 'capa' && '. Um mesmo gasto pode estar em mais de um grupo'}</span>
      </nav>} />
    {atual && <div className="pf-cena-caso"><Gaveta pos={pos} total={casos.length} nome={aba === 'fontes' ? 'Passo' : 'Caso'} ir={(k) => { const n = casos[pos + k]; if (n) setAberto(n.k) }} fechar={() => setAberto('')}>{atual.abre()}</Gaveta></div>}
  </>
}

function Portao({ abrir, erro, parado, soPasta }: { abrir: () => void; erro: string; /** fechou sozinho por ficar 12 minutos parado */ parado: boolean; soPasta: boolean }) {
  // dono 25/12: o nome vem do lugar do cliente (governo ou prefeitura), nunca do gabinete ou da secretaria aberta
  const gestao = daGestaoDe(useIndicador<{ tipo?: string; nome?: string; uf?: string }>('lugar'))
  return (
    <div className="pf pf-tela pf-portao">
      <MarcaNoAlto />
      <Volta classe="pf-volta pf-volta-solta" />
      <div className="pf-portao-c">
        <svg viewBox="0 0 24 24" className="pf-portao-ic" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14.5v2.5" /></svg>
        <span className="pf-kick">Página exclusiva</span>
        <h1>Pente-fino dos contratos e gastos</h1>
        <p className="pf-portao-lugar">Monitoramento dos gastos {gestao}</p>
        <p>Cada compra, contrato e pagamento passa por uma conferência várias vezes por dia: indícios, se é necessário de fato, o impacto e o que daria para fazer com o dinheiro em outra área.{soPasta && ' Aqui você vê a parte da sua secretaria.'}</p>
        <ul>
          <li><Icone n="olho" t={16} />Abre com a sua senha de 6 dígitos.</li>
          <li><Icone n="relogio" t={16} />{parado ? 'Fechou porque ficou 12 minutos parado. Digite a senha para abrir de novo.' : 'Se você sair, tem 12 minutos para voltar ao mesmo ponto sem digitar a senha de novo.'}</li>
        </ul>
        <button className="pf-btn p g" onClick={abrir}><Icone n="cadeado-aberto" t={18} />Abrir com a senha<Ajuda chave="g7-pf-senha" /></button>
        {erro && <p className="erro" role="alert">{erro}</p>}
      </div>
    </div>
  )
}

/* ---------- Capa (modelo A) ---------- */
type Foco = { filtro?: 'todos' | 'grave' | 'atencao' | 'pagamentos'; sec?: string; alerta?: string; busca?: string; n?: number }

/** Casos da Mesa de um lado (contratos ou pagamentos), com os mesmos números das abas: o período inteiro, e os gritantes em Gastos absurdos. */
export function casosDoLado(d: Pick<PenteFinoDados, 'itens' | 'curva'>, origem: 'portal' | 'pagamentos') {
  const l = d.itens.filter((i) => i.origem === origem && i.flags.length)
  const n = (f: (i: Item) => boolean) => l.filter(f).length
  const naMesa = (i: Item) => !i.absurdo && noPeriodo(i, INICIO_PENTE, hojeIso()) != null
  return { graves: n((i) => i.nivel === 'grave' && naMesa(i)), atencao: n((i) => i.nivel === 'atencao' && naMesa(i)),
    absurdos: n((i) => Boolean(i.absurdo)) + (origem === 'pagamentos' ? (d.curva?.itens ?? []).filter((c) => c.absurdo).length : 0) }
}
function DoisQuadros({ d, v, irMesa, irAbsurdos }: { d: PenteFinoDados; v: Dinheiro; irMesa: (f: Foco) => void; irAbsurdos: () => void }) {
  const { contratado: c, pago: p } = v
  const antes = c.n - c.novos - (c.fora ?? 0)
  const lados = [
    { k: 'Contratado', valor: c.valor, sub: c.n ? `${num(c.n)} ${c.n === 1 ? 'contrato publicado' : 'contratos publicados'}` : 'Nenhum contrato publicado no portal', casos: casosDoLado(d, 'portal'),
      linhas: [[`Assinado desde dez/2025 (${num(c.novos)})`, c.novos_valor], [`Assinado antes ou sem data (${num(antes)})`, c.valor - c.novos_valor]] as [string, number][] },
    { k: 'Pago', valor: p.valor, sub: `${num(p.n)} pagamentos desde dez/2025`, casos: casosDoLado(d, 'pagamentos'),
      linhas: [['Empresas e entidades', p.empresas], ['Folha, previdência, bancos e outros órgãos', p.orgaos]] as [string, number][] },
  ]
  return (
    <>
      <div className="pf-dois">
        {lados.map(({ k, valor, sub, casos, linhas }) => <div key={k} className="pf-cart pf-lado">
          <span className="pf-kick">{k}</span>
          <b className="pf-big">{reais(valor)}</b>
          <p className="pf-sub">{sub}</p>
          <div className="pf-medidor">
            {casos.graves > 0 && <button type="button" className="grave pf-clique" onClick={() => irMesa({ filtro: 'grave' })}><b>{num(casos.graves)}</b><span>{casos.graves === 1 ? 'grave' : 'graves'}</span></button>}
            {casos.absurdos > 0 && <button type="button" className="grave pf-clique" onClick={irAbsurdos}><b>{num(casos.absurdos)}</b><span>{casos.absurdos === 1 ? 'absurdo' : 'absurdos'}</span></button>}
            <button type="button" className="atencao pf-clique" onClick={() => irMesa({ filtro: k === 'Pago' ? 'pagamentos' : 'atencao' })}><b>{num(casos.atencao)}</b><span>de olho</span></button>
          </div>
          {linhas.map(([n, x]) => <div key={n} className="pf-lado-l"><span>{n}</span><b>{reais(x)}</b></div>)}
        </div>)}
      </div>
      <p className="pf-dois-nota">Contratado é o que foi combinado. Pago é o que já saiu do caixa. <b>Os dois não se somam.</b></p>
    </>
  )
}
function Capa({ d, ir, irMesa, irFonte, irAbsurdos }: { irAbsurdos: () => void; d: PenteFinoDados; ir: (a: 'mesa') => void; irMesa: (f: Foco) => void; irFonte: (f: Fonte) => void }) {
  const r = d.resumo
  const total = Math.max(1, r.compras)
  const topSec = r.secretarias.slice(0, 6)
  const maxSec = Math.max(1, ...topSec.map((s) => s.alertas))
  const gastosRuins = (d.gastos?.itens ?? []).filter((g) => g.sinais.length).slice(0, 4)
  return (
    <section className="pf-capa">
      <Cabecalho titulo="Pente-fino dos contratos e gastos" linha={linhaBase(d)} />
      {d.dinheiro && <DoisQuadros d={d} v={d.dinheiro} irMesa={irMesa} irAbsurdos={irAbsurdos} />}
      <div className={'pf-hero pf-cart' + (d.dinheiro ? ' so' : '')}>
        {!d.dinheiro && <div>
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
        </div>}
        <div className="pf-esperar">
          <span className="pf-kick ouro">Dinheiro que pode esperar</span>
          <b className="pf-big ouro">{reais(r.pode_esperar.valor)}</b>
          <p className="pf-sub">{num(r.pode_esperar.n)} contratações de shows, festas, patrocínios e publicidade. Com esse dinheiro, sem criar gasto fixo novo, daria para:</p>
          <Eqs l={r.pode_esperar.daria} grande />
        </div>
      </div>
      <div className="pf-grade">
        <div className="pf-cart pf-lst">
          <h3>Onde mais acende alerta</h3>
          {topSec.map((s) => <button type="button" key={s.sec} className="pf-row pf-clique" onClick={() => irMesa({ sec: s.sec })}><span className="pf-row-n">{nomeOrgao(s.nome)}</span><span className="pf-row-b"><i style={{ width: `${(s.alertas / maxSec) * 100}%` }} className={s.graves ? 'grave' : 'atencao'} /></span><span className="pf-row-v">{s.alertas} alerta{s.alertas === 1 ? '' : 's'}{s.graves ? ` · ${s.graves} grave${s.graves === 1 ? '' : 's'}` : ''}</span></button>)}
          {!topSec.length && <p className="pf-sub">Nenhuma pasta com alerta.</p>}
        </div>
        <div className="pf-cart pf-lst">
          <h3>Os alertas que mais aparecem</h3>
          {r.por_alerta.slice(0, 7).map((a) => <button type="button" key={a.nome} className="pf-row pf-clique" onClick={() => irMesa({ alerta: a.nome })}><span className="pf-row-n">{a.nome}</span><span className="pf-row-v">{a.n}×</span><span className="pf-row-v forte">{reais(a.valor)}</span></button>)}
        </div>
      </div>
      {gastosRuins.length > 0 && <div className="pf-cart pf-lst pf-capa-gastos">
        <h3>Gastos fora da curva ({d.gastos!.ano}, comparado com {d.gastos!.grupo})</h3>
        <div className="pf-gq">{gastosRuins.map((g) => <button key={g.elemento} onClick={() => irFonte('tesouro')} className={'pf-gq-i ' + g.nivel}><b>{g.nome}</b><span>{reais(g.valor)}</span><small>{g.sinais.join(' · ')}</small></button>)}</div>
      </div>}
    </section>
  )
}

/* ---------- Período (dono 22/12): o chefe escolhe o período, do início de dezembro de 2025 em diante ---------- */
export const INICIO_PENTE = '2025-12-01'
const hojeIso = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Maceio' })
/** Contrato assinado antes de dez/2025 e ainda publicado entra quando o período é o inteiro (dono 23/12: "mostrar os antigos").
 * Valor do item dentro do período, ou null se ele fica fora. Despesa soma só os meses do período; compra e contrato vão pela data. */
export function noPeriodo(i: Pick<Item, 'origem' | 'dia' | 'valor' | 'meses'>, de: string, ate: string): number | null {
  if (i.origem === 'pagamentos') {
    const ms = Object.entries(i.meses ?? {})
    if (!ms.length) return i.valor
    const v = ms.filter(([m]) => m >= de.slice(0, 7) && m <= ate.slice(0, 7)).reduce((t, [, x]) => t + (Number(x) || 0), 0)
    return v > 0 ? v : null
  }
  if (!i.dia) return i.valor
  if (i.dia < '2025-12-01') return de <= '2025-12-01' ? i.valor : null
  return i.dia >= de && i.dia <= ate ? i.valor : null
}
const PERIODOS: [string, string, () => [string, string]][] = [
  ['tudo', 'Tudo', () => [INICIO_PENTE, hojeIso()]],
  ['mes', 'Este mês', () => { const h = hojeIso(); return [h.slice(0, 8) + '01', h] }],
  ['tri', 'Últimos 3 meses', () => { const h = new Date(hojeIso() + 'T12:00:00Z'); h.setUTCMonth(h.getUTCMonth() - 2, 1); const de = h.toISOString().slice(0, 10); return [de < INICIO_PENTE ? INICIO_PENTE : de, hojeIso()] }],
  ['ano', 'Este ano', () => { const h = hojeIso(); const de = h.slice(0, 4) + '-01-01'; return [de < INICIO_PENTE ? INICIO_PENTE : de, h] }],
]
/** Os meses que o pente-fino cobre, do mais novo para o mais velho. */
const mesesDoPente = () => { const l: string[] = []; for (let m = INICIO_PENTE.slice(0, 7); m <= hojeIso().slice(0, 7);) { l.unshift(m); const [a, b] = m.split('-').map(Number); m = b === 12 ? `${a + 1}-01` : `${a}-${String(b + 1).padStart(2, '0')}` } return l }
/** Do dia 1º ao último dia do mês (ou até hoje, no mês que ainda corre). */
const diasDoMes = (m: string): [string, string] => { const [a, b] = m.split('-').map(Number), fim = `${m}-${String(new Date(Date.UTC(a, b, 0)).getUTCDate()).padStart(2, '0')}`, h = hojeIso(); return [`${m}-01`, fim > h ? h : fim] }
const mesInteiro = (de: string, ate: string) => { const m = de.slice(0, 7), [a, b] = diasDoMes(m); return a === de && b === ate ? m : '' }
const nomeDoPeriodo = ([de, ate]: [string, string]) => PERIODOS.find(([, , f]) => { const [x, y] = f(); return x === de && y === ate })?.[1] ?? (mesBr(mesInteiro(de, ate)) || `${diaBr(de)} a ${diaBr(ate)}`)
function FiltroPeriodo({ de, ate, mudar }: { de: string; ate: string; mudar: (de: string, ate: string) => void }) {
  const atual = PERIODOS.find(([, , f]) => { const [a, b] = f(); return a === de && b === ate })?.[0] ?? 'datas'
  return (
    <div className="pf-filt pf-periodo" role="group" aria-label="Período">
      {PERIODOS.map(([id, nome, f]) => <button key={id} className={'pf-chip-b' + (atual === id ? ' on' : '')} onClick={() => { const [a, b] = f(); mudar(a, b) }}>{nome}</button>)}
      <label className="pf-um-mes">Um mês só <select value={mesInteiro(de, ate)} onChange={(e) => { if (e.target.value) { const [a, b] = diasDoMes(e.target.value); mudar(a, b) } }}>
        <option value="">Escolher o mês</option>
        {mesesDoPente().map((m) => <option key={m} value={m}>{mesBr(m)}</option>)}
      </select></label>
      <label>De <input type="date" min={INICIO_PENTE} max={ate} value={de} onChange={(e) => e.target.value && mudar(e.target.value < INICIO_PENTE ? INICIO_PENTE : e.target.value, ate)} /></label>
      <label>Até <input type="date" min={de} max={hojeIso()} value={ate} onChange={(e) => e.target.value && mudar(de, e.target.value)} /></label>
    </div>
  )
}
/** O botão do período, igual na Mesa, no Fora da curva, nos Gastos absurdos e em Outras fontes (dono 25/12). */
function BotaoPeriodo({ periodo, mudar, aberto, abrir, classe = '' }: { periodo: [string, string]; mudar: (p: [string, string]) => void; aberto: boolean; abrir: (v: boolean) => void; classe?: string }) {
  return (
    <div className={'pf-per ' + classe}>
      <button type="button" className="pf-per-b" aria-expanded={aberto} aria-haspopup="dialog" onClick={() => abrir(!aberto)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" /></svg><span>{nomeDoPeriodo(periodo)}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d={aberto ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} /></svg></button>
      {aberto && <div className="pf-per-pop" role="dialog" aria-label="Escolher o período"><FiltroPeriodo de={periodo[0]} ate={periodo[1]} mudar={(a, b) => mudar([a, b])} /><button type="button" className="pf-tri-tudo" onClick={() => abrir(false)}>Pronto</button></div>}
    </div>
  )
}
/** Período das outras abas: null é tudo desde dez/2025, com o que não tem data; `mudou` limpa o caso aberto. */
function usePeriodo(chave: string, mudou: () => void) {
  const [periodo, setPeriodo] = useLugar<[string, string] | null>(chave, null)
  const [aberto, abrir] = useState(false)
  const mudar = (p: [string, string] | null) => { setPeriodo(p && p[0] <= INICIO_PENTE && p[1] >= hojeIso() ? null : p); mudou() }
  useEffect(() => {
    if (!aberto) return
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); abrir(false) } } // fecha só o período, não o caso
    addEventListener('keydown', f, true)
    return () => removeEventListener('keydown', f, true)
  }, [aberto])
  return { periodo, mudar, botao: <BotaoPeriodo classe="solto" periodo={periodo ?? [INICIO_PENTE, hojeIso()]} mudar={mudar} aberto={aberto} abrir={abrir} /> }
}
type NoPeriodo = number | null | 'sem_data'
const mesDentro = (m: string, [de, ate]: [string, string]) => m >= de.slice(0, 7) && m <= ate.slice(0, 7)
/** Fora da curva: o caso entra pelo mês em que saiu do normal. "Empresa domina o órgão" é conta do período inteiro, não tem mês. */
export const curvaNoPeriodo = (c: Pick<Curva, 'mes' | 'valor'>, p: [string, string]): NoPeriodo => (!c.mes ? 'sem_data' : mesDentro(c.mes, p) ? c.valor : null)
/** Compra, contrato, extrato ou decisão pela data; pagamento soma só os meses escolhidos. Sem data na fonte não entra num mês. */
export const itemNoPeriodo = (i: Pick<Item, 'origem' | 'dia' | 'valor' | 'meses'>, p: [string, string]): NoPeriodo =>
  ((i.origem === 'pagamentos' ? !Object.keys(i.meses ?? {}).length : !i.dia) ? 'sem_data' : noPeriodo(i, p[0], p[1]))
/** Gasto absurdo: a mesma regra do caso de origem; o do filtro vai pelos meses pagos ou pela data da compra ou do contrato. */
export function absNoPeriodo(a: Pick<CasoAbs, 'v' | 'item' | 'curva' | 'pagos_meses' | 'meses' | 'dia' | 'regra'>, p: [string, string]): NoPeriodo {
  if (a.item) return itemNoPeriodo(a.item, p)
  if (a.curva) return curvaNoPeriodo(a.curva, p)
  const ms = a.regra === 'escala' ? [] : a.meses ? Object.entries(a.meses) : a.pagos_meses ?? []
  if (ms.length) { const v = ms.filter(([m]) => mesDentro(m, p)).reduce((t, [, x]) => t + n0(x), 0); return v > 0 ? v : null }
  return !a.dia ? 'sem_data' : a.dia >= p[0] && a.dia <= p[1] ? a.v : null
}
/** Quando o período esconde casos sem data ou não tem nenhum, a tela diz e dá a saída. */
function AvisoPeriodo({ vazio, semData, porque, ultimo, mudar }: { vazio: boolean; semData: number; porque?: string; ultimo?: string; mudar: (p: [string, string] | null) => void }) {
  if (!vazio && !semData) return null
  return (
    <p className="pf-sub pf-per-aviso">
      {vazio && <>Nenhum caso neste período. {porque} </>}
      {vazio && ultimo && <button type="button" className="pf-tri-tudo" onClick={() => mudar(diasDoMes(ultimo))}>Ver {mesBr(ultimo)}</button>}
      {semData > 0 && <>{semData === 1 ? '1 caso não tem data própria e só aparece' : `${num(semData)} casos não têm data própria e só aparecem`} em Tudo. </>}
      <button type="button" className="pf-tri-tudo" onClick={() => mudar(null)}>Ver tudo</button>
    </p>
  )
}

/* ---------- Mesa de investigação: modelo Triagem (dono 22/12: "Tem muita informação aqui! Tá poluído" → escolheu "Triagem") ----------
 * Coluna fixa à esquerda com a busca, os três números (graves, de olho, pagamentos), as pastas e o período; a lista vira uma
 * tabela limpa (nota, o que foi comprado, pasta, alerta principal, valor); o caso abre numa gaveta lateral com anterior e
 * próximo (setas do teclado também) e só os indícios à vista; o resto abre com um toque. Versão anterior guardada no ramo
 * versao-anterior/mesa-investigacao-2026-12-22. Trava em scripts/travas.mjs.
 */
/** "SECRETARIA DE ESTADO DA CULTURA" → "Cultura": no quadro da pasta só o que diferencia uma da outra. */
export const nomePasta = (t: string) => cap(nomeOrgao(t).replace(/\s+(?:de macei[óo]|(?:do estado )?de alagoas)(?=$|\s*-)/i, '').replace(/\s+-\s+[A-Za-z]{2,8}$/, '').replace(/^fundo\s+(?:municipal|estadual)\s+d[aeo]s?\s+/i, '').replace(/^secretaria\s+(?:(?:de estado|estadual|municipal|executiva|extraordin[áa]ria|especial)\s+)?(?:d[aeo]s?|para)\s+/i, ''))
/** "SCOLTT SEGURANCA DE VALORES LTDA" → "Scoltt Seguranca de Valores". Nome que já vem com minúsculas fica como está. */
export function nomeEmpresa(t: string): string {
  const partes = t.split(/[\s,]+/).filter(Boolean)
  while (partes.length > 1 && /^(?:-|-?(?:ltda|eireli|epp|me|ltd)(?:[-.](?:epp|me))?\.?)$/i.test(partes[partes.length - 1])) partes.pop()
  const s = partes.join(' ')
  if (/[a-zà-ú]{3}/.test(s)) return s
  return s.toLowerCase().split(' ').map((p, k) => (k && /^(d[aeo]s?|e|em|para|com|a|o)$/.test(p) ? p : /^[^aeiouà-ú]{2,4}$|^[a-z]$/.test(p) ? p.toUpperCase() : cap(p))).join(' ')
}
/** O nome do caso: em pagamento, a empresa que recebeu; em contrato, o que foi comprado. */
/** A pasta escolhida: pelo código que vem da Capa ou pelo nome do quadro (o fundo e a secretaria da mesma área são um quadro só). */
const daPasta = (i: Pick<Item, 'sec' | 'sec_nome'>, sec: string) => !sec || i.sec === sec || nomePasta(i.sec_nome) === sec
/** Dono 23/12 ("coisa de R$ 4.000, R$ 2.000, aonde a gente tá deixando os milhões"): abaixo disto o caso vai para "Valores pequenos". Nada some. */
export const pisoPequeno = (tipo?: string) => (tipo === 'estado' ? 100_000 : 50_000)
const nomeCaso = (i: Item) => (i.origem === 'pagamentos' && i.fornecedor ? nomeEmpresa(i.fornecedor) : frase(i.objeto))
/** Dono 23/12: a Mesa abre só com o que parece errado (os graves); "Ver todos os alertas" mostra o resto. Busca ou pasta vindas de fora mostram tudo. */
export function filtroInicial(itens: { nivel: string; origem?: string; absurdo?: string }[], foco: { sec?: string; alerta?: string; busca?: string }): 'grave' | 'todos' {
  return !foco.sec && !foco.alerta && !foco.busca && itens.some((i) => i.nivel === 'grave' && !i.absurdo && (i.origem === 'portal' || i.origem === 'pagamentos')) ? 'grave' : 'todos'
}
function Mesa({ d, foco = {}, irMesa, irAbsurdos }: { d: PenteFinoDados; foco?: Foco; irMesa: (f: Foco) => void; irAbsurdos?: () => void }) {
  const [filtro, setFiltro] = useLugar<'todos' | 'grave' | 'atencao' | 'pagamentos'>('mesa.filtro', () => foco.filtro ?? filtroInicial(d.itens, foco))
  const [sec, setSec] = useLugar('mesa.sec', foco.sec ?? '')
  const [alerta, setAlerta] = useLugar('mesa.alerta', foco.alerta ?? '')
  const [busca, setBusca] = useLugar('mesa.busca', foco.busca ?? '')
  const [sel, setSel] = useLugar<string | null>('mesa.sel', null)
  const [aberto, setAberto] = useLugar('mesa.aberto', false) // o caso só abre quando a pessoa toca nele (dono 23/12: "Isso tá muito poluído")
  // dono 23/12, modelo C "por secretaria": a Mesa abre com as pastas e quantos graves cada uma tem; tocar numa mostra só os casos dela
  const [emPastas, setEmPastas] = useLugar('mesa.emPastas', () => !foco.sec && !foco.alerta && !foco.busca)
  const [todasPastas, setTodasPastas] = useLugar('mesa.todasPastas', false)
  const [pequenos, setPequenos] = useLugar('mesa.pequenos', false)
  const [verPeriodo, setVerPeriodo] = useState(false)
  const [periodo, setPeriodo] = useLugar<[string, string]>('mesa.periodo', () => [INICIO_PENTE, hojeIso()])
  // dono 22/12: "Sem alerta, para você olhar": o que nenhuma regra pegou, numa entrada separada da coluna (o resto da Mesa não muda)
  const [semAlerta, setSemAlerta] = useLugar('mesa.semAlerta', false)
  const [selSem, setSelSem] = useLugar<string | null>('mesa.selSem', null)
  const semRegra = useMemo(() => {
    const b = busca.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    return (d.sem_regra?.itens ?? []).filter((x) => !b || `${x.titulo} ${x.orgao} ${x.credor ?? ''} ${x.motivo}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(b)).sort((a, b2) => b2.valor - a.valor)
  }, [d.sem_regra, busca])
  const nSemRegra = d.sem_regra?.itens.length ?? 0
  const posSem = semRegra.findIndex((x) => x.id === selSem)
  const atualSem = semAlerta && posSem >= 0 ? semRegra[posSem] : null
  const [quantos, setQuantos] = useLugar('mesa.quantos', 300) // a lista abre com 300 e o botão mostra o resto (dono 23/12: nada fica escondido)
  const irSem = (k: number) => { const n = semRegra[Math.max(0, Math.min(semRegra.length - 1, posSem + k))]; if (n) setSelSem(n.id) }
  // dono 22/12: a Mesa fica só com o portal da transparência (contratos e pagamentos); as outras fontes têm aba própria
  const doPortal = useMemo(() => d.itens.filter((i) => i.origem === 'portal' || i.origem === 'pagamentos').filter((i) => !i.absurdo), [d.itens])
  // dono 23/12: os mais gritantes ficam só em Gastos absurdos; aqui um aviso diz quantos (com a pasta e o alerta escolhidos) e leva até lá
  const gritantes = useMemo(() => gritantesAbs(d).filter(({ item: i }) => i && daPasta(i, sec) && (!alerta || i.flags.some((f) => f.nome === alerta))).length, [d, sec, alerta])
  const temPagamentos = doPortal.some((i) => i.origem === 'pagamentos')
  // tudo menos gravidade e pasta: os números da coluna e a lista de pastas contam com a busca, o alerta e o período
  const comPequenos = useMemo(() => {
    const b = busca.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    return doPortal.filter((i) => i.flags.length && noPeriodo(i, periodo[0], periodo[1]) != null && (!alerta || i.flags.some((f) => f.nome === alerta))
      && (!b || `${i.objeto} ${i.sec_nome} ${i.fornecedor ?? ''} ${(i.fornecedores ?? []).map((f) => f.nome).join(' ')} ${i.fiscal ?? ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(b)))
  }, [doPortal, alerta, busca, periodo])
  // quem busca uma empresa ou um alerta vê todos; na lista aberta, os valores pequenos ficam num botão à parte
  const separar = !busca.trim() && !alerta
  const piso = pisoPequeno(d.lugar.tipo), vale = (i: Item) => noPeriodo(i, periodo[0], periodo[1]) ?? i.valor
  const base = useMemo(() => (separar ? comPequenos.filter((i) => (vale(i) < piso) === pequenos) : comPequenos), [comPequenos, separar, pequenos, piso]) // eslint-disable-line react-hooks/exhaustive-deps
  const daGravidade = (i: Item) => filtro === 'todos' || (filtro === 'pagamentos' ? i.origem === 'pagamentos' : i.nivel === filtro)
  const nPequenos = separar ? comPequenos.filter((i) => vale(i) < piso && daGravidade(i) && daPasta(i, sec)).length : 0
  const lista = useMemo(() => base.filter((i) => daGravidade(i) && daPasta(i, sec)).sort((a, b2) => Number(b2.nivel === 'grave') - Number(a.nivel === 'grave') || vale(b2) - vale(a) || b2.risco - a.risco), [base, filtro, sec]) // eslint-disable-line react-hooks/exhaustive-deps
  const naPasta = base.filter((i) => daPasta(i, sec))
  const conta = { grave: naPasta.filter((i) => i.nivel === 'grave').length, atencao: naPasta.filter((i) => i.nivel === 'atencao').length, pagamentos: naPasta.filter((i) => i.origem === 'pagamentos').length }
  const pastas = useMemo(() => {
    const m = new Map<string, { nome: string; n: number; valor: number }>()
    for (const i of base) if (daGravidade(i)) { const k = nomePasta(i.sec_nome), x = m.get(k) ?? { nome: k, n: 0, valor: 0 }; x.n++; x.valor += vale(i); m.set(k, x) }
    return [...m.entries()].sort((a, b2) => b2[1].valor - a[1].valor || a[1].nome.localeCompare(b2[1].nome))
  }, [base, filtro]) // eslint-disable-line react-hooks/exhaustive-deps
  const pastasTodas = useMemo(() => new Set(doPortal.filter((i) => i.flags.length).map((i) => nomePasta(i.sec_nome))).size, [doPortal])
  const atual = lista.find((i) => i.id === sel) ?? lista[0]
  const pos = atual ? lista.indexOf(atual) : -1
  const ir = (k: number) => { const n = lista[Math.max(0, Math.min(lista.length - 1, pos + k))]; if (n) { setSel(n.id); setAberto(true); setTimeout(() => document.getElementById('pf-l-' + n.id)?.scrollIntoView({ block: 'nearest' }), 20) } }
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (semAlerta || verPastas || (e.target as HTMLElement)?.closest?.('input, select, textarea')) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ir(e.key === 'ArrowDown' ? 1 : -1) } else if (e.key === 'Escape') { if (verPeriodo) setVerPeriodo(false); else setAberto(false) }
    }
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  })
  const escolher = (f: typeof filtro) => { setSemAlerta(false); setAberto(false); setPequenos(false); setFiltro(f) }
  const titulo = filtro === 'grave' ? `${num(lista.length)} grave${lista.length === 1 ? '' : 's'}` : filtro === 'atencao' ? `${num(lista.length)} de olho` : filtro === 'pagamentos' ? `${num(lista.length)} ${lista.length === 1 ? 'pagamento' : 'pagamentos'}` : `${num(lista.length)} com alerta`
  const mostrar = todasPastas || pastas.length <= 6 ? pastas : pastas.slice(0, 5)
  const outras = pastas.slice(mostrar.length)
  const verPastas = emPastas && !semAlerta && !alerta && !busca.trim() && (pastas.length > 1 || !pastas.length)
  const palavra = filtro === 'grave' ? ['grave', 'graves'] : filtro === 'atencao' ? ['de olho', 'de olho'] : filtro === 'pagamentos' ? ['pagamento', 'pagamentos'] : ['com alerta', 'com alerta']
  const abrirPasta = (k: string) => { setSec(k); setEmPastas(false); setAberto(false); rolarTela({ top: 0 }) }
  const voltarPastas = () => { setSec(''); setBusca(''); setAlerta(''); setSemAlerta(false); setSelSem(null); setAberto(false); setPequenos(false); setEmPastas(true); rolarTela({ top: 0 }) }
  const periodoBotao = <BotaoPeriodo periodo={periodo} mudar={setPeriodo} aberto={verPeriodo} abrir={setVerPeriodo} />
  const comGaveta = Boolean(semAlerta ? atualSem : !verPastas && aberto && atual)
  return (
    <section className={'pf-mesa pf-tri' + (comGaveta ? ' com-gaveta' : '')}>
      <div className="pf-tri-corpo">
        <Cabecalho titulo="Mesa de investigação" linha={linhaBase(d)}>
          <label className="pf-tri-busca"><Icone n="busca" t={16} /><input type="search" placeholder="Empresa, objeto ou fiscal" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar empresa, objeto ou fiscal" /></label>
          {periodoBotao}
        </Cabecalho>
        {verPastas ? <div className="pf-pst">
          <p className="pf-pst-t"><b className={filtro === 'grave' ? 'grave' : ''}>{num(lista.length)} {lista.length === 1 ? palavra[0] : palavra[1]}</b> em {num(pastas.length)} {pastas.length === 1 ? 'pasta' : 'pastas'}. Escolha uma.</p>
          {!pastas.length && <p className="pf-sub pf-tri-nada">Nada com esse filtro.</p>}
          <div className={'pf-pst-grade' + (filtro === 'grave' ? ' grave' : '')}>
            {mostrar.map(([k, p]) => <button type="button" key={k} className="pf-pst-q" onClick={() => abrirPasta(k)}><span>{p.nome}</span><span className="pf-pst-n"><b>{num(p.n)}</b><small>{p.n === 1 ? palavra[0] : palavra[1]}, {reais(p.valor)}</small></span></button>)}
            {outras.length > 0 && <button type="button" className="pf-pst-q" onClick={() => setTodasPastas(true)}><span>Outras {num(outras.length)} pastas</span><span className="pf-pst-n"><b>{num(outras.reduce((t, [, p]) => t + p.n, 0))}</b><small>{palavra[1]}</small></span></button>}
          </div>
          <div className="pf-pst-pe" aria-label="Outras listas">
            <span className="pf-sub">Ver também</span>
            {filtro !== 'grave' && <button type="button" className="pf-pst-b" onClick={() => escolher('grave')}>Graves <b>{num(conta.grave)}</b></button>}
            {filtro !== 'atencao' && <button type="button" className="pf-pst-b" onClick={() => escolher('atencao')}>De olho <b>{num(conta.atencao)}</b></button>}
            {nSemRegra > 0 && <button type="button" className="pf-pst-b" onClick={() => setSemAlerta(true)}>Sem alerta <b>{num(nSemRegra)}</b></button>}
            {gritantes > 0 && irAbsurdos && <button type="button" className="pf-pst-b" onClick={irAbsurdos}>Gastos absurdos <b>{num(gritantes)}</b></button>}
            {nPequenos > 0 && <button type="button" className="pf-pst-b" onClick={() => { setPequenos(!pequenos); setAberto(false) }}>{pequenos ? 'Voltar aos valores maiores' : <>Valores pequenos, abaixo de {reais(piso)} <b>{num(nPequenos)}</b></>}</button>}
            <button type="button" className="pf-pst-b" onClick={() => setEmPastas(false)}>Tudo numa lista</button>
          </div>
        </div> : <div className="pf-pst-lista">
        {pastasTodas > 1 && <button type="button" className="pf-pst-volta" onClick={voltarPastas}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>Todas as pastas</button>}
        <div className="pf-tri-nums" aria-label="Filtros">
          <button type="button" className={'pf-tri-n grave' + (filtro === 'grave' && !semAlerta ? ' on' : '')} aria-pressed={filtro === 'grave' && !semAlerta} onClick={() => escolher('grave')}><span>Graves</span><b>{num(conta.grave)}</b></button>
          <button type="button" className={'pf-tri-n atencao' + (filtro === 'atencao' && !semAlerta ? ' on' : '')} aria-pressed={filtro === 'atencao' && !semAlerta} onClick={() => escolher('atencao')}><span>De olho</span><b>{num(conta.atencao)}</b></button>
          {temPagamentos && <button type="button" className={'pf-tri-n pagamentos' + (filtro === 'pagamentos' && !semAlerta ? ' on' : '')} aria-pressed={filtro === 'pagamentos' && !semAlerta} onClick={() => escolher('pagamentos')}><span>Pagamentos</span><b>{num(conta.pagamentos)}</b></button>}
          {nSemRegra > 0 && !sec && <button type="button" className={'pf-tri-n pf-tri-sem' + (semAlerta ? ' on' : '')} aria-pressed={semAlerta} onClick={() => { setSemAlerta(!semAlerta); setSelSem(null) }}><span>Sem alerta, para você olhar</span><small>{num(nSemRegra)}</small></button>}
        </div>
      {semAlerta ? <div className="pf-tri-m">
        <div className="pf-tri-cab">
          <h2>{num(semRegra.length)} sem alerta, para você olhar</h2><span className="pf-sub">os maiores que nenhuma regra pegou</span>
          <button type="button" className="pf-tri-tudo" onClick={() => { setSemAlerta(false); setSelSem(null) }}>Voltar aos alertas</button>
        </div>
        <div className="pf-lista pf-tri-lista" role="listbox" aria-label="Pagamentos e contratos sem alerta">
          {semRegra.slice(0, quantos).map((x) => <button key={x.id} id={'pf-sem-' + x.id} type="button" role="option" aria-selected={atualSem?.id === x.id} className={'pf-it pf-tri-it pf-sem-it' + (atualSem?.id === x.id ? ' on' : '')} onClick={() => setSelSem(x.id)}>
            <span className="pf-tri-t"><span className="pf-tri-o" title={x.titulo}>{frase(x.titulo)}</span><span className="pf-tri-s">{nomePasta(x.orgao)}<i> · </i>{x.motivo}</span></span>
            <span className="pf-it-v">{reais(x.valor)}</span>
          </button>)}
          {semRegra.length > quantos && <button type="button" className="pf-tri-tudo" onClick={() => setQuantos(quantos + 300)}>Mostrar mais {num(Math.min(300, semRegra.length - quantos))} de {num(semRegra.length - quantos)}</button>}
          {!semRegra.length && <p className="pf-sub pf-tri-nada">Nada com essa busca.</p>}
        </div>
      </div> : <div className="pf-tri-m">
        <div className="pf-tri-cab">
          <h2>{sec ? `${nomePasta(doPortal.find((i) => daPasta(i, sec))?.sec_nome ?? sec)}: ` : ''}{titulo}</h2>
          {alerta && <button type="button" className="pf-chip-b on" onClick={() => setAlerta('')} aria-label={`Tirar o filtro ${alerta}`}>{alerta} ✕</button>}
          {filtro !== 'todos' && <button type="button" className="pf-tri-tudo" onClick={() => setFiltro('todos')}>Ver todos os alertas</button>}
        </div>
        {gritantes > 0 && irAbsurdos && <button type="button" className="pf-tri-tudo pf-tri-abs" onClick={irAbsurdos}>{gritantes === 1 ? 'Mais 1 caso, o mais gritante, está' : `Mais ${num(gritantes)} casos, os mais gritantes, estão`} em Gastos absurdos<Icone n="seta" t={14} /></button>}
        <div className="pf-lista pf-tri-lista" role="listbox" aria-label="Compras, contratos e pagamentos com alerta">
          {lista.slice(0, quantos).map((i) => <button key={i.id} id={'pf-l-' + i.id} role="option" aria-selected={atual?.id === i.id} className={'pf-it pf-tri-it' + (atual?.id === i.id && aberto ? ' on' : '')} onClick={() => { setSel(i.id); setAberto(true) }}>
            <span className="pf-tri-t"><span className="pf-tri-o" title={i.objeto}>{nomeCaso(i)}</span><span className="pf-tri-s">{filtro !== 'grave' && i.nivel === 'grave' && <b className="grave">Grave</b>}{!sec && <>{nomePasta(i.sec_nome)}<i> · </i></>}<span className="pf-tri-a">{(i.flags.find((f) => f.nivel === i.nivel) ?? i.flags[0])?.nome}</span></span></span>
            <span className="pf-it-v">{reais(noPeriodo(i, periodo[0], periodo[1]) ?? i.valor)}</span>
          </button>)}
          {lista.length > quantos && <button type="button" className="pf-tri-tudo" onClick={() => setQuantos(quantos + 300)}>Mostrar mais {num(Math.min(300, lista.length - quantos))} de {num(lista.length - quantos)}</button>}
          {!lista.length && <p className="pf-sub pf-tri-nada">Nada com esse filtro.</p>}
          {nPequenos > 0 && <button type="button" className="pf-tri-tudo" onClick={() => { setPequenos(!pequenos); setAberto(false) }}>{pequenos ? 'Voltar aos valores maiores' : <>Valores pequenos, abaixo de {reais(piso)} <b>{num(nPequenos)}</b></>}</button>}
        </div>
      </div>}
        </div>}
      </div>
      {atualSem && <Gaveta pos={posSem} total={semRegra.length} ir={irSem} fechar={() => setSelSem(null)}><CasoSemRegra x={atualSem} d={d} /></Gaveta>}
      {!semAlerta && !verPastas && aberto && atual && <aside className="pf-gaveta" aria-label="Caso aberto">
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
<small>Pente-fino dos contratos e gastos · ${esc(gestaoDe(d))} · conferido em ${quando(d.coletado_em)} · documento exclusivo</small>
<h1>${esc(i.objeto)}</h1><p><b>${esc(i.sec_nome)}</b> · ${esc(i.modalidade)} · ${diaBr(i.dia)} · <b>${reaisCheio(i.valor)}</b> · nota de risco ${i.risco}/100</p>
<h2>Indícios</h2><ul>${i.flags.map((f) => `<li><b>${esc(f.nome)}</b>: ${esc(f.texto)}</li>`).join('')}</ul>
<h2>É necessário?</h2><p><b>${esc(i.necessidade.rotulo)}</b>. ${esc(i.necessidade.texto)}</p><h2>Impacto</h2><p>${esc(i.impacto)}</p>
${i.daria.length ? `<h2>Com esse dinheiro daria para</h2><ul>${i.daria.map((e) => `<li><b>${num(e.n)} ${esc(e.n === 1 ? e.um : e.nome)}</b>${e.nota ? `: ${esc(e.nota)}${e.aprox ? ' (aproximado)' : ''}` : ''}${e.fonte ? `<br><small>Fonte: ${esc(e.fonte)}</small>` : ''}</li>`).join('')}</ul>` : ''}
${i.link ? `<h2>Fonte</h2><p>${esc(i.link)}</p>` : ''}${extra ? `<h2>Mais explicação do Nosso Time</h2><pre style="white-space:pre-wrap;font:inherit">${esc(extra)}</pre>` : ''}<p><small>${esc(d.aviso)}</small></p>`)
    w.document.close(); w.focus(); setTimeout(() => w.print(), 300)
  }
  const indicios = [...i.flags].sort((a, b) => Number(b.nivel === 'grave') - Number(a.nivel === 'grave'))
  const forn = i.fornecedor ? [{ nome: i.fornecedor, valor: i.valor, cnpj: '' }] : (i.fornecedores ?? [])
  return (
    <article id="pf-dossie" className="pf-dossie pf-tri-dossie" aria-live="polite">
      <div className="pf-dossie-cab">
        <Nota v={i.risco} nivel={i.nivel} g />
        <div>
          <div className="pf-chips"><Chip n={i.nivel} /><span className="pf-chip n">{i.modalidade}</span>{i.origem === 'portal' && <span className="pf-chip n">Portal da transparência</span>}{i.origem === 'diario' && <span className="pf-chip n">Diário Oficial</span>}{i.origem === 'tce' && <span className="pf-chip n">TCE-AL</span>}</div>
          <h2 title={i.objeto}>{nomeCaso(i)}</h2>
          <p className="pf-sub"><button type="button" className="pf-clique pf-link" onClick={() => irMesa({ sec: i.sec })} title="Tudo desta pasta">{nomeOrgao(i.sec_nome)}</button> · {i.origem === 'pagamentos' ? 'desde dez/2025' : diaBr(i.dia)}</p>
        </div>
      </div>
      <div className="pf-tri-valor"><b className="pf-valor">{reaisCheio(i.valor)}</b>{forn[0] && <p className="pf-sub">{i.origem === 'pagamentos' ? 'pagos a ' : 'para '}<button type="button" className="pf-clique pf-link" onClick={() => irMesa({ busca: forn[0].nome })} title="Tudo desta empresa">{forn[0].nome}</button>{forn.length > 1 ? ` e mais ${forn.length - 1}` : ''}</p>}</div>
      <div className="pf-tri-ind"><h3>O que chamou atenção</h3>
        {/* dono 23/12: menos texto na tela; o primeiro já vem aberto e os outros abrem com um toque */}
        <ul>{indicios.map((f, k) => <li key={k} className={f.nivel}><details open={k === 0}><summary>{f.nome}</summary><span>{f.texto}</span></details></li>)}</ul>
      </div>
      {i.origem === 'pagamentos' && <details className="pf-tri-d"><summary>Em poucas palavras</summary>{i.origem === 'pagamentos' && <PoucasPalavras i={i} />}</details>}
      <details className="pf-tri-d"><summary><span>É necessário?</span><small>{i.necessidade.rotulo}</small></summary><p>{i.necessidade.texto}</p></details>
      <details className="pf-tri-d"><summary><span>Impacto</span><small>{i.impacto.length > 80 ? i.impacto.slice(0, 78).trimEnd() + '…' : i.impacto}</small></summary><p>{i.impacto}</p></details>
      {i.daria.length > 0 && <details className="pf-tri-d ouro"><summary><span>Com esse dinheiro daria para</span><small>{i.daria.slice(0, 2).map((e) => `${num(e.n)} ${e.n === 1 ? e.um : e.nome}`).join(' · ')}</small></summary><Eqs l={i.daria} conta /></details>}
      {(forn.length > 0 || i.fiscal || i.vigencia) && <details className="pf-tri-d"><summary><span>Quem recebe</span><small>{forn[0]?.nome ?? (i.fiscal ? 'Fiscal: ' + i.fiscal : '')}</small></summary>
        {forn.map((f) => <p key={f.nome}><button type="button" className="pf-clique pf-link" onClick={() => irMesa({ busca: f.nome })} title="Tudo desta empresa">{f.nome}</button>{f.cnpj ? ` · CNPJ ${f.cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')}` : ''} · {reais(f.valor)}</p>)}
        {i.vigencia && i.vigencia[0] && <p className="pf-sub">Vale de {diaBr(i.vigencia[0])} a {diaBr(i.vigencia[1])}</p>}
        {i.fiscal && <p className="pf-sub">Fiscal: <button type="button" className="pf-clique pf-link" onClick={() => irMesa({ busca: i.fiscal })} title="Tudo deste fiscal">{i.fiscal}</button></p>}
      </details>}
      <div className="pf-caso-acoes">
        <MaisExplicacao key={i.id} chave={i.id} titulo={i.objeto} link={i.link} dossie={imprimir} nivel={i.nivel} valor={`${reais(i.valor)} · nota ${i.risco}`} base={{ tipo: 'pente', ref: 'c:' + i.id, nome: i.objeto, origem: `Pente-fino · ${cap(i.sec_nome)}` }} />
        <div className="pf-caso-grade">
          <AcoesCaso c={refItem(i)} />
          <button className="pf-btn" onClick={() => imprimir()}><Icone n="baixar" t={16} />Baixar dossiê</button>
          {quemCentral && <BotaoCentral classe="pf-btn pf-btn-central" onde="pente-contrato" quem={quemCentral.quem} ler={() => lerPente(i.nivel, `${reais(i.valor)} · nota ${i.risco}`)}
            base={{ tipo: 'pente', ref: 'c:' + i.id, nome: i.objeto, origem: `Pente-fino · ${cap(i.sec_nome)}` }} />}
          {i.link && <a className="pf-btn" href={i.link} target="_blank" rel="noopener noreferrer"><Icone n="documento" t={16} />Ver na fonte oficial</a>}
        </div>
      </div>
    </article>
  )
}


/* ---------- Mais explicação do Nosso Time (dono 22/12) ----------
 * Em cada contrato, despesa e tipo de gasto: a explicação é montada pelas regras do servidor, sem IA e sem gasto (dono 23/12). Dentro dela: baixar, virar comando,
 * dossiê completo, colocar na central e ver na fonte. Nada de "IA" no texto: quem analisa é o Nosso Time.
 */
type Explicacao = ExplicacaoPente
async function pedirExplicacao(chave: string): Promise<{ explicacao: Explicacao; em: number; link: string }> {
  const u = auth.currentUser
  if (!u || !aberta) throw new Error('Abra o pente-fino de novo com a senha.')
  const tk = await u.getIdToken()
  const r = await fetch(URL_PENTE_FINO, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` }, body: JSON.stringify({ ...aberta, explicar: chave }) })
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
  const [e, setE] = useLugar<{ explicacao: Explicacao; em: number; link: string } | null>('explica.' + chave, null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const de = useRef(chave)
  useEffect(() => { if (de.current !== chave) { de.current = chave; setE(null); setErro('') } }, [chave])
  const pedir = async () => { setOcupado(true); setErro(''); try { setE(await pedirExplicacao(chave)) } catch (x) { setErro((x as Error).message) } finally { setOcupado(false) } }
  if (!e) return (
    <div className="pf-mais">
      <button className="pf-btn p" disabled={ocupado} onClick={() => void pedir()}><Icone n="busca" t={16} />{ocupado ? 'Abrindo…' : 'Mais explicação do Nosso Time'}<Ajuda chave="g7-pf-explicar" /></button>
      {erro && <p className="pf-sub pf-erro" role="alert">{erro}</p>}
    </div>
  )
  const x = e.explicacao
  const fonte = e.link || link
  const baixar = () => {
    void entregarArquivo(new Blob([textoExplicacao(titulo, x)], { type: 'text/plain;charset=utf-8' }), `explicacao-${chave.replace(/[^\w-]/g, '_').slice(0, 40)}.txt`, 'text/plain', { baixar: true })
  }
  const comando = () => {
    // dono 25/12: o chefe pedindo, item por item, tudo o que a explicação sugeriu
    const c = comandoDoPente(frase(titulo), x)
    abrirComandoPreenchido(c.titulo, c.descricao, c.prazo)
    // dono 24/12: do comando (e de qualquer tela depois dele) dá para voltar a este mesmo caso
    guardarVolta({ hash: '#pentefino', quadro: 'pente_fino', escopo: '', aba: 'pente', nome: frase(titulo), analise: '', linha: '' })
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
        <li><b>O que é.</b> Pagamentos feitos a {quem} desde dezembro de 2025.</li>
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
  if (d.quem === 'pasta') return <div className="pf-cart pf-lst"><h3>Gastos por tipo</h3><p className="pf-sub">Os gastos por tipo são {d.lugar.tipo === 'estado' ? 'do governo inteiro' : 'da prefeitura inteira'}, por isso só o chefe vê. Aqui você vê os contratos da sua pasta na mesa de investigação.</p></div>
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

/* ---------- Abas do portal e das outras fontes (dono 22/12) ----------
 * Fora da curva (modelo C "Cartões"): só o portal da transparência; o balanço do Tesouro foi para Outras fontes.
 * Gastos absurdos (modelo A "Mural"): o que não devia ter sido feito, com o número que chama atenção em destaque.
 * Outras fontes (modelo A "Por fonte"): PNCP, Diário Oficial, TCE-AL e Tesouro, uma fonte de cada vez.
 * Cada caso abre na mesma gaveta lateral da Mesa. Trava em scripts/travas.mjs.
 */
const MESES_BR = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const mesBr = (m?: string) => (m && /^\d{4}-\d{2}/.test(m) ? `${MESES_BR[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}` : '')
const vezesBr = (x: number) => x.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const n0 = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0)
/** Dossiê simples para imprimir ou salvar em PDF (o mesmo jeito do dossiê da Mesa). */
function imprimirCaso(d: PenteFinoDados, titulo: string, linhas: [string, string][], textos: [string, string][]) {
  const w = window.open('', '_blank', 'width=900,height=1000')
  if (!w) return
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Dossiê</title><style>body{font-family:system-ui,sans-serif;max-width:780px;margin:30px auto;line-height:1.5;color:#111}h1{font-size:20px}h2{font-size:14px;text-transform:uppercase;letter-spacing:1px;margin-top:22px}small{color:#555}td{padding:3px 14px 3px 0;vertical-align:top}</style>
<small>Pente-fino dos contratos e gastos · ${esc(gestaoDe(d))} · conferido em ${quando(d.coletado_em)} · documento exclusivo</small>
<h1>${esc(titulo)}</h1><table>${linhas.filter(([, v]) => v).map(([k, v]) => `<tr><td><small>${esc(k)}</small></td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>
${textos.filter(([, v]) => v).map(([k, v]) => `<h2>${esc(k)}</h2><p>${esc(v)}</p>`).join('')}<p><small>${esc(d.aviso)}</small></p>`)
  w.document.close(); w.focus(); setTimeout(() => w.print(), 300)
}
/** Gaveta lateral (a mesma da Mesa): anterior, próximo, fechar e as setas do teclado. */
function Gaveta({ pos, total, nome = 'Caso', ir, fechar, children }: { nome?: string; pos: number; total: number; ir: (k: number) => void; fechar: () => void; children: ReactNode }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input, select, textarea')) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); ir(e.key === 'ArrowDown' ? 1 : -1) } else if (e.key === 'Escape') fechar()
    }
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  })
  return (
    <aside className="pf-gaveta" aria-label="Caso aberto">
      <div className="pf-gaveta-topo">
        <span>{nome} {num(pos + 1)} de {num(total)}</span>
        <div>
          <button type="button" className="pf-gaveta-b" onClick={() => ir(-1)} disabled={pos <= 0} aria-label="Caso anterior" title="Caso anterior (seta para cima)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg></button>
          <button type="button" className="pf-gaveta-b" onClick={() => ir(1)} disabled={pos >= total - 1} aria-label="Próximo caso" title="Próximo caso (seta para baixo)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
          <button type="button" className="pf-gaveta-b" onClick={fechar} aria-label="Fechar o caso" title="Fechar (Esc)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
        </div>
      </div>
      {children}
    </aside>
  )
}
/** Fileira de filtros com a contagem; filtro sem caso some (menos o "Todos"). */
function Filtros<K extends string>({ nomes, conta, total, sel, mudar }: { nomes: Record<K, string>; conta: Record<string, number>; total: number; sel: K | ''; mudar: (k: K | '') => void }) {
  return (
    <div className="pf-cc-filt" role="group" aria-label="Filtrar">
      <button type="button" className={'pf-chip-b' + (!sel ? ' on' : '')} aria-pressed={!sel} onClick={() => mudar('')}>Todos <b>{num(total)}</b></button>
      {(Object.keys(nomes) as K[]).filter((k) => conta[k]).map((k) => <button type="button" key={k} className={'pf-chip-b' + (sel === k ? ' on' : '')} aria-pressed={sel === k} onClick={() => mudar(sel === k ? '' : k)}>{nomes[k]} <b>{num(conta[k])}</b></button>)}
    </div>
  )
}
const contar = (l: { regra: string }[]) => l.reduce<Record<string, number>>((m, x) => ({ ...m, [x.regra]: (m[x.regra] ?? 0) + 1 }), {})

/* ---------- Fora da curva (modelo C "Cartões") ---------- */
const REGRA_CURVA = { mes: 'Mês fora do ritmo', empresa: 'Pagamento fora do ritmo', repetido: 'Mesmo valor repetido no dia', domina: 'Empresa domina o órgão', nova: 'Empresa nova grande', tipo: 'Tipo de gasto que disparou', fim_de_ano: 'Corrida de fim de ano', eleicao: 'Perto da eleição' } as const
/** Junta o fora da curva do portal e o "tipo de gasto que disparou" do filtro numa lista só, do maior para o menor. */
function casosCurva(d: PenteFinoDados): Curva[] {
  const a = (d.curva?.itens ?? []).filter((c) => !c.absurdo).map((c) => ({ ...c, regra: (c.regra in REGRA_CURVA ? c.regra : 'mes') as Curva['regra'], valor: n0(c.valor), media: n0(c.media), vezes: n0(c.vezes), a_mais: n0(c.a_mais), nivel: c.nivel === 'grave' ? 'grave' as const : 'atencao' as const }))
  const b = (d.filtro?.curva ?? []).map((f): Curva => {
    const valor = n0(f.valor), media = n0(f.media), vezes = n0(f.vezes)
    return { id: f.id ?? `t-${f.orgao}-${f.mes}-${f.titulo}`, regra: 'tipo', nome: String(f.titulo ?? ''), orgao: String(f.orgao ?? ''), mes: String(f.mes ?? ''), valor, media, vezes, a_mais: Math.max(0, valor - media), grupo: 'orgao', nivel: !f.previsto && vezes >= 10 && valor - media >= 5e6 ? 'grave' : 'atencao', sinais: [], explica: String(f.detalhe ?? ''), previsto: f.previsto }
  })
  return [...a, ...b].sort((x, y) => y.a_mais - x.a_mais || y.valor - x.valor) // dono 23/12: o maior dinheiro primeiro
}
/** Título do cartão para ler: sem repetir o órgão quando o nome já é o do órgão ("Secretaria X em set/2026"). */
const tituloCurvaTela = (c: Curva) => (c.credor ? `${frase(c.credor)} · ${nomeOrgao(c.orgao)}` : c.regra === 'tipo' ? `${frase(c.nome)} · ${nomeOrgao(c.orgao)}` : frase(c.nome))
const tituloCurva = (c: Curva) => (c.regra === 'mes' ? c.nome : c.regra === 'tipo' ? `${c.nome} · ${cap(c.orgao)}` : `${c.credor ?? c.nome} · ${cap(c.orgao)}`)
/** O que o caso do Fora da curva leva para "Salvar para monitorar". */
const refCurva = (c: Curva): CasoRef => ({ id: idCaso(c.id), aba: c.absurdo ? 'absurdos' : 'curva', titulo: tituloCurva(c), orgao: cap(c.orgao), credor: c.credor, valor: c.valor, regra: c.regra })
/** O número grande do cartão: "4,2x" ou, na empresa nova, a posição entre as que mais recebem ("3ª maior"). */
function numeroCurva(c: Curva) {
  if (c.regra === 'domina' || (c.regra === 'fim_de_ano' && !c.criterio)) return `${Math.round(c.vezes * 100)}%`
  if (c.regra === 'repetido') return `${num(c.vezes)} vezes`
  if (c.regra !== 'nova') return `${vezesBr(c.vezes)}x`
  const p = c.sinais.join(' ').match(/(\d+)ª/)
  return p ? `${p[1]}ª maior` : 'Nova'
}
const rodapeCurva = (c: Curva) => (c.regra === 'nova' ? `desde ${mesBr(c.mes)}` : c.regra === 'domina' ? 'do que o órgão paga a empresas' : c.regra === 'fim_de_ano' && !c.criterio ? 'de 22 de dezembro a 15 de janeiro' : c.regra === 'repetido' ? `${reais(c.media)} cada, em ${mesBr(c.mes)}` : `normal ${reais(c.media)}`)
/** Linha do mês a mês, com o ponto no mês do caso; sem os meses, duas barras (o normal e o mês do caso). */
function LinhaMeses({ c }: { c: Curva }) {
  const ms = Object.entries(c.meses ?? {}).map(([m, v]) => [m, n0(v)] as const).filter(([m]) => /^\d{4}-\d{2}$/.test(m)).sort(([x], [y]) => x.localeCompare(y))
  if (ms.length >= 2) {
    const max = Math.max(...ms.map(([, v]) => v), 1)
    const xy = ms.map(([, v], k) => [(k / (ms.length - 1)) * 100, 4 + (1 - v / max) * 44] as const)
    const k = ms.findIndex(([m]) => m === c.mes)
    return (
      <div className="pf-cc-linha" role="img" aria-label={`Mês a mês: ${ms.map(([m, v]) => `${mesBr(m)} ${reais(v)}`).join(', ')}`}>
        <svg viewBox="0 0 100 52" preserveAspectRatio="none" aria-hidden="true"><polyline points={xy.map(([x, y]) => `${x},${y}`).join(' ')} vectorEffect="non-scaling-stroke" /></svg>
        {k >= 0 && <i style={{ left: `${xy[k][0]}%`, top: `${(xy[k][1] / 52) * 100}%` }} />}
      </div>
    )
  }
  if (c.regra === 'nova' || c.media <= 0) return <div className="pf-cc-linha vazia" aria-hidden="true" />
  const max = Math.max(c.valor, c.media, 1)
  return (
    <div className="pf-cc-barras" aria-hidden="true">
      <span>Normal</span><i style={{ width: `${(c.media / max) * 100}%` }} />
      <span>{mesBr(c.mes) || 'No mês'}</span><i className="eu" style={{ width: `${(c.valor / max) * 100}%` }} />
    </div>
  )
}
/** Acima do normal em R$ 1 milhão ou mais: é o que abre a aba. */
const PISO_CURVA = 1e6
const NOME_GRUPO = { maiores: 'Voltar aos maiores', menores: 'Abaixo de R$ 1 milhão', previstos: '13º e precatórios' } as const
const grupoDaCurva = (c: Curva) => (c.previsto ? 'previstos' : c.nivel === 'grave' || Math.max(c.a_mais, c.media > 0 ? 0 : c.valor) >= PISO_CURVA ? 'maiores' : 'menores')
function ForaDaCurva({ d }: { d: PenteFinoDados }) {
  const inteiros = useMemo(() => casosCurva(d), [d])
  const { periodo, mudar, botao } = usePeriodo('curva.periodo', () => { setSel(null); setRegra(''); setQuantos(60) })
  const todos = useMemo(() => (periodo ? inteiros.filter((c) => typeof curvaNoPeriodo(c, periodo) === 'number') : inteiros), [inteiros, periodo])
  const [regra, setRegra] = useLugar<keyof typeof REGRA_CURVA | ''>('curva.regra', '')
  const [sel, setSel] = useLugar<string | null>('curva.sel', null)
  // dono 23/12 ("só tá com 3 e para bilhões do estado isso aí tá errado"): abre com tudo que passou muito do normal, do maior para o
  // menor, e não só com os graves. Valor menor e o que já se espera (13º, precatório) ficam cada um no seu botão, sem sumir
  const [grupo, setGrupo] = useLugar<'maiores' | 'menores' | 'previstos'>('curva.grupo', 'maiores')
  const [quantos, setQuantos] = useLugar('curva.quantos', 60)
  const grupoDe = grupoDaCurva
  const nGrupo = (g: typeof grupo) => todos.filter((c) => grupoDe(c) === g).length
  const visiveis = todos.filter((c) => grupoDe(c) === grupo)
  const mudarGrupo = (g: typeof grupo) => { setGrupo(g); setRegra(''); setSel(null); setQuantos(60) }
  const daRegra = regra ? visiveis.filter((c) => c.regra === regra) : visiveis
  const empresas = daRegra.filter((c) => c.grupo !== 'orgao'), orgaos = daRegra.filter((c) => c.grupo === 'orgao')
  const lista = [...empresas.slice(0, quantos), ...orgaos.slice(0, quantos)]
  const pos = lista.findIndex((c) => c.id === sel)
  const atual = pos >= 0 ? lista[pos] : null
  const ir = (k: number) => { const n = lista[Math.max(0, Math.min(lista.length - 1, pos + k))]; if (n) setSel(n.id) }
  const semMes = periodo ? inteiros.filter((c) => grupoDe(c) === grupo && !c.mes).length : 0
  const ultimo = inteiros.filter((c) => grupoDe(c) === grupo).map((c) => c.mes).sort().pop()
  if (!inteiros.length) return <section className="pf-cc"><Cabecalho titulo="Fora da curva" linha={linhaBase(d)} /><div className="pf-cart pf-cc-vazio"><Icone n="relogio" t={26} /><p>{d.quem === 'pasta' && d.curva ? 'Nenhum pagamento fora da curva na sua pasta. O robô confere de novo na próxima rodada.' : 'O robô ainda não trouxe os pagamentos mês a mês do portal.'}</p></div></section>
  const cartoes = (l: Curva[]) => (
    <div className="pf-cc-grade">
      {l.map((c) => <article key={c.id} className={'pf-cc-c ' + c.nivel + (atual?.id === c.id ? ' on' : '')}>
        <span className="pf-cc-regra">{REGRA_CURVA[c.regra]}{n0(c.n_sinais) > 1 ? ` +${n0(c.n_sinais) - 1}` : ''}{c.tambem ? (c.tambem === 'mesa' ? ' · também na Mesa' : ' · também em Gastos absurdos') : ''}</span>
        <h3 title={tituloCurva(c)}>{tituloCurvaTela(c)}</h3>
        <div className="pf-cc-num"><b>{numeroCurva(c)}</b><span>{reais(c.valor)}</span></div>
        <LinhaMeses c={c} />
        <div className="pf-cc-pe"><span>{rodapeCurva(c)}</span><button type="button" className="pf-cc-ver" onClick={() => setSel(c.id)} aria-label={`Ver o caso ${tituloCurva(c)}`}>Ver<Icone n="seta" t={14} /></button></div>
      </article>)}
    </div>
  )
  return (
    <section className="pf-cc">
      <Cabecalho titulo="Fora da curva" linha={`${num(visiveis.length)} ${visiveis.length === 1 ? 'caso' : 'casos'} para conferir no portal da transparência${periodo ? ` · ${nomeDoPeriodo(periodo)}` : ''}`}>
        {botao}
        {(Object.keys(NOME_GRUPO) as (typeof grupo)[]).filter((g) => g !== grupo && (g === 'maiores' || nGrupo(g) > 0)).map((g) => <button key={g} type="button" className="pf-tri-tudo" onClick={() => mudarGrupo(g)}>{NOME_GRUPO[g]}{g === 'maiores' ? '' : ` (${num(nGrupo(g))})`}</button>)}
      </Cabecalho>
      <Filtros nomes={REGRA_CURVA} conta={contar(visiveis)} total={visiveis.length} sel={regra} mudar={(k) => { setRegra(k); setSel(null) }} />
      {grupo === 'previstos' && <p className="pf-sub">Folha em mês de 13º, abono e precatórios: o aumento tem motivo conhecido. Conferir só a lista de quem recebeu.</p>}
      {periodo ? <AvisoPeriodo vazio={!visiveis.length} semData={semMes} ultimo={ultimo} mudar={mudar}
        porque={periodo[0] >= hojeIso().slice(0, 8) + '01' ? 'O mês fora do ritmo só entra depois que o mês fecha, para comparar o mês inteiro.' : ''} />
        : !visiveis.length && <p className="pf-sub">Nada aqui nesta rodada.</p>}
      {empresas.length > 0 && cartoes(empresas.slice(0, quantos))}
      {orgaos.length > 0 && <><div className="pf-tri-cab"><h2>Folha, previdência e órgãos</h2><span className="pf-sub">repasses, folha e o ritmo de cada órgão, separados das empresas</span></div>{cartoes(orgaos.slice(0, quantos))}</>}
      {Math.max(empresas.length, orgaos.length) > quantos && <button type="button" className="pf-tri-tudo" onClick={() => setQuantos(quantos + 60)}>Mostrar mais</button>}
      {atual && <Gaveta pos={pos} total={lista.length} ir={ir} fechar={() => setSel(null)}><CasoCurva c={atual} d={d} /></Gaveta>}
    </section>
  )
}
function CasoCurva({ c, d }: { c: Curva; d: PenteFinoDados }) {
  const linhas: [string, string][] = [['Órgão', nomeOrgao(c.orgao)], ['Empresa', c.credor ?? ''], ['Mês', c.regra === 'nova' ? `começou em ${mesBr(c.mes)}` : mesBr(c.mes)], ['Valor', reaisCheio(c.valor)],
    ['Regra de base', c.criterio && c.criterio in REGRA_CURVA ? REGRA_CURVA[c.criterio as keyof typeof REGRA_CURVA] : ''], [c.regra === 'repetido' ? 'Valor de cada um' : 'Normal', c.media > 0 ? reaisCheio(c.media) : ''], [c.regra === 'nova' || c.regra === 'repetido' || c.regra === 'domina' || (c.regra === 'fim_de_ano' && !c.criterio) ? 'O que chama atenção' : 'Vezes o normal', numeroCurva(c)], [c.regra === 'empresa' || c.criterio ? 'Acima do normal, já sem o atraso' : 'Valor a conferir', c.a_mais > 0 ? reaisCheio(c.a_mais) : '']]
  const base = { tipo: 'pente' as const, ref: 'cv:' + c.id, nome: tituloCurva(c), origem: 'Pente-fino · fora da curva' }
  return (
    <article className="pf-dossie pf-tri-dossie" aria-live="polite">
      <div className="pf-chips"><span className={'pf-chip ' + c.nivel}>{NIVEL[c.nivel]}</span><span className="pf-chip n">{REGRA_CURVA[c.regra]}</span><span className="pf-chip n">Portal da transparência</span></div>
      <h2>{tituloCurvaTela(c)}</h2>
      <div className="pf-tri-valor"><b className={'pf-valor pf-cc-grande ' + c.nivel}>{numeroCurva(c)}</b><p className="pf-sub">{reaisCheio(c.valor)}{c.media > 0 ? ` · ${rodapeCurva(c)}` : ''}</p></div>
      <LinhaMeses c={c} />
      <dl className="pf-caso-dl">{linhas.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {(c.sinais.length > 0 || c.explica) && <div className="pf-tri-ind"><h3>Por que chamou atenção</h3><ul>{c.sinais.map((t) => <li key={t} className={c.nivel}><b>{t}</b></li>)}{c.explica && <li><span>{c.explica}</span></li>}</ul></div>}
      <div className="pf-caso-grade">
        <AcoesCaso c={refCurva(c)} />
        <button className="pf-btn" onClick={() => imprimirCaso(d, tituloCurva(c), linhas, [['Por que chamou atenção', [...c.sinais, c.explica].filter(Boolean).join('. ')]])}><Icone n="baixar" t={16} />Baixar dossiê</button>
        {quemCentral && <BotaoCentral classe="pf-btn" onde="pente-gasto" quem={quemCentral.quem} ler={() => lerPente(c.nivel, `${reais(c.valor)} · ${numeroCurva(c)}`)} base={base} />}
      </div>
    </article>
  )
}

/* ---------- Gastos absurdos (modelo A "Mural") ---------- */
const REGRA_ABS = { peso: 'Gasto que pesa demais no órgão', escala: 'Fora da escala do órgão', luxo: 'Luxo e supérfluo', funcao: 'Fora da função do órgão', preco: 'Preço por unidade absurdo', quantidade: 'Quantidade absurda', fornecedor: 'Fornecedor que não combina', dobro: 'Recebeu o dobro do contrato ou mais', ritmo: 'Pagamento muito acima do normal', sinais: '3 ou mais sinais juntos' } as const
type CasoAbs = Absurdo & { id: string; v: number; item?: Item; curva?: Curva }
/** Caso da Mesa que é gritante (a marca vem da rodada, functions/pente-fino-sinais.js motivoAbsurdo). */
const ehAbsurdo = (i: Item) => Boolean(i.absurdo) && (i.origem === 'portal' || i.origem === 'pagamentos')
/** Os gritantes dos 13 sinais (dono 23/12): saem da Mesa e do Fora da curva e entram aqui, com o mesmo dossiê e o mesmo id. */
function gritantesAbs(d: PenteFinoDados): CasoAbs[] {
  const tipo = (x?: string) => (x && x in REGRA_ABS ? x : 'sinais') as Gritante
  const daMesa = d.itens.filter(ehAbsurdo).map((i): CasoAbs => ({ id: i.id, regra: tipo(i.absurdo), fonte: 'Portal da transparência', orgao: i.sec_nome, titulo: i.fornecedor || i.objeto, valor: i.valor, v: n0(i.valor), detalhe: i.flags.map((f) => f.nome).join(', '), sinais: i.flags.length, item: i,
    ...(i.absurdo === 'dobro' && n0(i.contratado) > 0 ? { palavra: i.valor / n0(i.contratado) > 100 ? 'Mais de 100x o contrato' : `${vezesBr(i.valor / n0(i.contratado))}x o contrato` } : {}) }))
  const daCurva = (d.curva?.itens ?? []).filter((c) => c.absurdo).map((c): CasoAbs => ({ id: c.id, regra: tipo(c.absurdo), fonte: 'Portal da transparência', orgao: c.orgao, titulo: c.credor || c.nome, valor: c.valor, v: n0(c.valor), detalhe: c.sinais.join('. '), sinais: n0(c.n_sinais) || 1, curva: c }))
  return [...daMesa, ...daCurva]
}
/** Gastos absurdos do filtro, cada um com o id estável que vem da rodada (ou um feito do conteúdo, nunca da posição). */
function casosAbs(d: PenteFinoDados): CasoAbs[] {
  return [...gritantesAbs(d), ...(d.filtro?.absurdos ?? []).map((a): CasoAbs => ({ ...a, regra: (a.regra in REGRA_ABS ? a.regra : 'luxo') as Absurdo['regra'], titulo: String(a.titulo ?? ''), orgao: String(a.orgao ?? ''), detalhe: String(a.detalhe ?? ''), id: String(a.id ?? `a-${a.orgao}-${a.titulo}-${a.valor}`), v: n0(a.valor) }))]
    // dono 22/12: no topo quem junta mais de um sinal; depois o maior valor
    .sort((x, y) => (n0(y.sinais) || 1) - (n0(x.sinais) || 1) || y.v - x.v)
}
const PE_ABS = { previsto: 'Só previsto, sem vencedor ainda', contratado: 'Contratado, sem pagamento desse tamanho ainda', pago: 'Já pago' } as const
const refAbs = (a: CasoAbs): CasoRef => ({ id: idCaso(a.id), aba: 'absurdos', titulo: a.titulo, orgao: cap(a.orgao), valor: a.v, regra: a.regra, palavra: a.item || a.curva ? undefined : a.palavra })
function Absurdos({ d, irMesa }: { d: PenteFinoDados; irMesa: (f: Foco) => void }) {
  const inteiros = useMemo(() => casosAbs(d), [d])
  const { periodo, mudar, botao } = usePeriodo('abs.periodo', () => { setSel(null); setRegra('') })
  // no período, o cartão mostra só o dinheiro dos meses escolhidos; o caso aberto e o "Salvar" continuam com o valor inteiro
  const valores = useMemo(() => new Map(inteiros.map((a) => [a.id, periodo ? absNoPeriodo(a, periodo) : a.v] as const)), [inteiros, periodo])
  const vale = (a: CasoAbs) => n0(valores.get(a.id))
  const todos = useMemo(() => { const l = inteiros.filter((a) => typeof valores.get(a.id) === 'number'); return periodo ? l.sort((x, y) => (n0(y.sinais) || 1) - (n0(x.sinais) || 1) || n0(valores.get(y.id)) - n0(valores.get(x.id))) : l }, [inteiros, valores, periodo])
  const semData = [...valores.values()].filter((v) => v === 'sem_data').length
  const [regra, setRegra] = useLugar<keyof typeof REGRA_ABS | ''>('abs.regra', '')
  const [sel, setSel] = useLugar<string | null>('abs.sel', null)
  // dono 23/12 ("aperte geral"): abre só com o que parece errado de verdade; "Ver todos" mostra o resto
  const [tudo, setTudo] = useLugar('abs.tudo', false)
  const fortes = useMemo(() => todos.filter((a) => a.nivel !== 'atencao'), [todos])
  const visiveis = tudo || !fortes.length ? todos : fortes
  const lista = regra ? visiveis.filter((a) => a.regra === regra) : visiveis
  const pos = lista.findIndex((a) => a.id === sel)
  const atual = pos >= 0 ? lista[pos] : null
  const ir = (k: number) => { const n = lista[Math.max(0, Math.min(lista.length - 1, pos + k))]; if (n) setSel(n.id) }
  if (!inteiros.length) return <section className="pf-cc"><Cabecalho titulo="Gastos absurdos" linha={linhaBase(d)} /><div className="pf-cart pf-cc-vazio"><Icone n="olho" t={26} /><p>Nenhum gasto absurdo achado {d.quem === 'pasta' ? 'na sua pasta ' : ''}até agora. O robô confere de novo na próxima rodada.</p></div></section>
  const total = visiveis.reduce((t, a) => t + vale(a), 0)
  return (
    <section className="pf-cc pf-ab">
      <Cabecalho titulo="Gastos absurdos" linha={`${num(visiveis.length)} ${visiveis.length === 1 ? 'gasto' : 'gastos'} para conferir primeiro · ${reais(total)} no período${periodo ? ` (${nomeDoPeriodo(periodo)})` : ''} · do mais absurdo para o menos`}>
        {botao}
        {fortes.length > 0 && fortes.length < todos.length && <button type="button" className="pf-tri-tudo" onClick={() => { setTudo(!tudo); setRegra(''); setSel(null) }}>{tudo ? 'Só o que parece errado' : `Ver todos (${num(todos.length)})`}</button>}
      </Cabecalho>
      <Filtros nomes={REGRA_ABS} conta={contar(visiveis)} total={visiveis.length} sel={regra} mudar={(k) => { setRegra(k); setSel(null) }} />
      {periodo && <AvisoPeriodo vazio={!todos.length} semData={semData} mudar={mudar} />}
      <div className="pf-cc-grade">
        {lista.map((a) => <article key={a.id} className={'pf-ab-c ' + a.regra + (atual?.id === a.id ? ' on' : '')}>
          <span className="pf-ab-tag">{REGRA_ABS[a.regra]}</span>
          <h3 title={a.titulo}>{frase(a.titulo)}</h3>
          <p className="pf-sub pf-ab-org">{nomeOrgao(a.orgao)}</p>
          <b className="pf-ab-num">{a.palavra || (vale(a) ? reais(vale(a)) : REGRA_ABS[a.regra])}</b>
          <div className="pf-cc-pe"><button type="button" className="pf-cc-ver" onClick={() => setSel(a.id)} aria-label={`Ver o caso ${a.titulo}`}>Ver o caso<Icone n="seta" t={14} /></button>{a.palavra && vale(a) > 0 && <span className="pf-ab-v">{reais(vale(a))}</span>}</div>
        </article>)}
      </div>
      {atual && <Gaveta pos={pos} total={lista.length} ir={ir} fechar={() => setSel(null)}><CasoAbsurdo a={atual} d={d} irMesa={irMesa} /></Gaveta>}
    </section>
  )
}
function CasoAbsurdo({ a, d, irMesa }: { a: CasoAbs; d: PenteFinoDados; irMesa: (f: Foco) => void }) {
  if (a.item) return <Dossie i={a.item} d={d} irMesa={irMesa} />
  if (a.curva) return <CasoCurva c={a.curva} d={d} />
  const n = (v?: number) => (v ? Number(v).toLocaleString('pt-BR') : '')
  const linhas: [string, string][] = [['Órgão', nomeOrgao(a.orgao)], ['O que chama atenção', a.palavra ?? ''], ['Em que pé está', a.pe ? PE_ABS[a.pe] : ''], ['Quantidade', n(a.quantidade)], ['Preço por unidade', a.unitario ? reaisCheio(a.unitario) : ''],
    ['Normal desse item', a.regra === 'escala' ? `${n(a.normal_q)} unidades a ${reaisCheio(a.normal_u ?? 0)}` : ''], [a.regra === 'escala' ? 'Previsto no item' : 'Valor', a.v ? reaisCheio(a.v) : ''], ['Contratado (compra inteira)', a.contratado ? reaisCheio(a.contratado) : ''],
    ['Empresa', a.vencedor ?? (a.empresas ?? []).map(([e, v]) => `${e} (${reais(v)})`).join(', ')], ['Sinais somados', n0(a.sinais) > 1 ? String(a.sinais) : ''], ['Pago até agora', a.regra === 'escala' || a.regra === 'peso' ? reaisCheio(a.pago ?? 0) : ''], ['Processo', a.processo ?? ''], ['Fonte', a.fonte ?? '']]
  const base = { tipo: 'pente' as const, ref: 'ab:' + a.id, nome: a.titulo, origem: 'Pente-fino · gastos absurdos' }
  return (
    <article className={'pf-dossie pf-tri-dossie pf-ab-caso ' + a.regra} aria-live="polite">
      <div className="pf-chips"><span className="pf-ab-tag">{REGRA_ABS[a.regra]}</span></div>
      <h2>{frase(a.titulo)}</h2>
      <div className="pf-tri-valor"><b className="pf-valor pf-ab-num">{a.palavra || (a.v ? reaisCheio(a.v) : REGRA_ABS[a.regra])}</b>{a.palavra && a.v > 0 && <p className="pf-sub">{reaisCheio(a.v)}</p>}</div>
      <dl className="pf-caso-dl">{linhas.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {a.detalhe && <div className="pf-tri-ind"><h3>Por que chamou atenção</h3><ul>{(a.motivos ?? []).length ? (a.motivos ?? []).map((m) => <li key={m} className="grave"><span>{m}</span></li>) : <li className="grave"><span>{a.detalhe}</span></li>}</ul></div>}
      {a.regra === 'peso' && (a.pagos_meses ?? []).length > 0 && <div className="pf-tri-ind"><h3>Pago mês a mês nesse gasto</h3><ul>{(a.pagos_meses ?? []).map(([m, v]) => <li key={m}><span>{mesBr(m)}: {reaisCheio(v)}</span></li>)}</ul></div>}
      {a.regra === 'escala' && <div className="pf-tri-ind"><h3>Pagamentos à empresa desde a compra</h3><ul>{(a.pagos_meses ?? []).length ? (a.pagos_meses ?? []).map(([m, v]) => <li key={m}><span>{mesBr(m)}: {reaisCheio(v)}</span></li>) : <li><span>Nenhum pagamento a essa empresa desde a compra.</span></li>}</ul></div>}
      <div className="pf-caso-grade">
        <AcoesCaso c={refAbs(a)} />
        {a.link?.startsWith('https://pncp.gov.br/') && <a className="pf-btn" href={a.link} target="_blank" rel="noopener noreferrer"><Icone n="documento" t={16} />Ver a compra no PNCP</a>}
        <button className="pf-btn" onClick={() => imprimirCaso(d, a.titulo, [['Tipo', REGRA_ABS[a.regra]], ...linhas], [['Por que chamou atenção', a.detalhe]])}><Icone n="baixar" t={16} />Baixar dossiê</button>
        {quemCentral && <BotaoCentral classe="pf-btn" onde="pente-gasto" quem={quemCentral.quem} ler={() => lerPente('grave', a.v ? reais(a.v) : REGRA_ABS[a.regra])} base={base} />}
      </div>
    </article>
  )
}

/* ---------- Outras fontes (modelo A "Por fonte") ---------- */
type Fonte = 'pncp' | 'diario' | 'tce' | 'tesouro'
const FONTES: [Fonte, string, string, string][] = [
  ['pncp', 'PNCP', 'Compras e contratos publicados', 'Compras e contratos que o próprio órgão publicou no Portal Nacional de Contratações Públicas'],
  ['diario', 'Diário Oficial', 'Extratos de contrato', 'Extratos de contrato publicados no Diário Oficial'],
  ['tce', 'TCE-AL', 'Decisões do Tribunal de Contas', 'Decisões do Tribunal de Contas sobre o cliente: cautelar, irregular, multa e representação'],
  ['tesouro', 'Tesouro', 'Balanço comparado com lugares parecidos', 'Balanço anual entregue ao Tesouro Nacional, comparado por habitante e com o ano anterior'],
]
const nomeFonte = (f: string) => FONTES.find(([x]) => x === f)?.[1] ?? 'Outras fontes'
/** Casos com alerta de uma das outras fontes, do maior risco para o menor (o Tesouro tem tela própria). */
const casosDaFonte = (d: PenteFinoDados, f: Fonte) => (f === 'tesouro' ? [] : d.itens.filter((i) => i.flags.length && (f === 'pncp' ? !i.origem : i.origem === f)).sort((a, b) => b.risco - a.risco || b.valor - a.valor))
function OutrasFontes({ d, fonte, mudar, irMesa }: { d: PenteFinoDados; fonte: Fonte; mudar: (f: Fonte) => void; irMesa: (f: Foco) => void }) {
  const inteiros = useMemo(() => ({ pncp: casosDaFonte(d, 'pncp'), diario: casosDaFonte(d, 'diario'), tce: casosDaFonte(d, 'tce') }), [d])
  const { periodo, mudar: mudarPeriodo, botao } = usePeriodo('outras.periodo', () => { setSel(null); setQuantos(300) })
  const porFonte = useMemo(() => { const f = (l: Item[]) => (periodo ? l.filter((i) => typeof itemNoPeriodo(i, periodo) === 'number') : l); return { pncp: f(inteiros.pncp), diario: f(inteiros.diario), tce: f(inteiros.tce) } }, [inteiros, periodo])
  const nTesouro = d.gastos?.itens.filter((g) => g.sinais.length).length ?? 0
  const conta: Record<Fonte, number> = { pncp: porFonte.pncp.length, diario: porFonte.diario.length, tce: porFonte.tce.length, tesouro: nTesouro }
  const [sel, setSel] = useLugar<string | null>('outras.sel', null)
  const [quantos, setQuantos] = useLugar('outras.quantos', 300)
  const lista = fonte === 'tesouro' ? [] : porFonte[fonte]
  const pos = lista.findIndex((i) => i.id === sel)
  const atual = pos >= 0 ? lista[pos] : null
  const ir = (k: number) => { const n = lista[Math.max(0, Math.min(lista.length - 1, pos + k))]; if (n) { setSel(n.id); setTimeout(() => document.getElementById('pf-of-' + n.id)?.scrollIntoView({ block: 'nearest' }), 20) } }
  const [, nome, , desc] = FONTES.find(([f]) => f === fonte) ?? FONTES[0]
  return (
    <>
    <Cabecalho titulo="Outras fontes" linha="PNCP, Diário Oficial, Tribunal de Contas e Tesouro, uma fonte de cada vez">{botao}</Cabecalho>
    <section className="pf-of">
      <nav className="pf-of-l" aria-label="Fontes">
        {FONTES.map(([f, n, sub]) => <button type="button" key={f} className={'pf-of-f ' + f + (fonte === f ? ' on' : '')} aria-pressed={fonte === f} onClick={() => { mudar(f); setSel(null) }}>
          <span className="pf-of-fn"><i aria-hidden="true" />{n}<b>{num(conta[f])}</b></span><small>{sub}</small>
        </button>)}
      </nav>
      <div className="pf-of-m">
        <div className="pf-cc-cab"><h2>{nome}{fonte !== 'tesouro' && ` · ${num(lista.length)} ${lista.length === 1 ? 'caso' : 'casos'}`}</h2><p className="pf-sub">{desc}</p></div>
        {periodo && (fonte === 'tesouro' ? <p className="pf-sub pf-per-aviso">O balanço do Tesouro é do ano inteiro{d.gastos ? ` de ${d.gastos.ano}` : ''} e não vem separado por mês: o período não muda esta tela.</p>
          : <AvisoPeriodo vazio={!lista.length} semData={inteiros[fonte].filter((i) => !i.dia).length} ultimo={inteiros[fonte].map((i) => i.dia.slice(0, 7)).filter((m) => m >= INICIO_PENTE.slice(0, 7)).sort().pop()} mudar={mudarPeriodo} />)}
        {fonte === 'tesouro' ? <Gastos d={d} /> : <div className="pf-of-lista" role="listbox" aria-label={`Casos de ${nome}`}>
          {lista.slice(0, quantos).map((i) => <button key={i.id} id={'pf-of-' + i.id} type="button" role="option" aria-selected={atual?.id === i.id} className={'pf-of-it' + (atual?.id === i.id ? ' on' : '')} onClick={() => setSel(i.id)}>
            <Nota v={i.risco} nivel={i.nivel} />
            <span className="pf-of-t"><b title={i.objeto}>{frase(i.objeto)}</b><small>{nomeOrgao(i.sec_nome)}</small></span>
            <span className="pf-of-a"><span className={'pf-chip ' + i.nivel}>{i.flags[0]?.nome}</span>{i.flags.length > 1 && <small>+{i.flags.length - 1}</small>}</span>
            {/* dono 23/12 ("Irregular com zero?"): sem valor na fonte não vira R$ 0 */}
            <span className="pf-it-v">{i.valor > 0 ? reais(i.valor) : <small>valor não informado</small>}</span>
          </button>)}
          {lista.length > quantos && <button type="button" className="pf-tri-tudo" onClick={() => setQuantos(quantos + 300)}>Mostrar mais {num(Math.min(300, lista.length - quantos))} de {num(lista.length - quantos)}</button>}
          {!lista.length && !periodo && <p className="pf-sub pf-tri-nada">Nenhum caso com alerta nesta fonte.</p>}
        </div>}
      </div>
      {atual && <Gaveta pos={pos} total={lista.length} ir={ir} fechar={() => setSel(null)}><Dossie i={atual} d={d} irMesa={irMesa} /></Gaveta>}
    </section>
    </>
  )
}

/* ---------- Salvar para monitorar (dono 22/12) ----------
 * "Coloque tbm pro gestor salvar algum gasto que ele considera que deve monitorar! Ter a opção de salvar e guardar na
 * página do pente fino." Em toda gaveta de caso: "Salvar para monitorar" (vira "Salvo · tirar"). Fica no servidor, por
 * cliente, pela mesma função penteFino (crachá, senha e cargo): functions/pente-fino-marcas.js. Os botões de marcar
 * certo ou errado ficaram de fora (dono 22/12: "esqueça esses botões").
 */
type AbaCaso = 'mesa' | 'curva' | 'absurdos' | 'outras' | 'sem_regra'
type Salvo = { aba: AbaCaso; titulo: string; orgao: string; credor?: string; valor: number; salvo_em: number; por: string }
type Marca = { marca: 'certo' | 'errado'; regra: string; aba: AbaCaso; titulo: string; palavra?: string; em: number; por: string }
type SemRegra = { id: string; tipo: 'pagamento' | 'contrato'; orgao: string; titulo: string; credor?: string; valor: number; motivo: string; contrato?: string; processo?: string }
export type CasoRef = { id: string; aba: AbaCaso; titulo: string; orgao: string; credor?: string; valor: number; regra: string; palavra?: string }
const NOME_ABA: Record<AbaCaso, string> = { mesa: 'Mesa de investigação', curva: 'Fora da curva', absurdos: 'Gastos absurdos', outras: 'Outras fontes', sem_regra: 'Sem alerta' }
/** Id do caso no jeito que o servidor aceita (o mesmo idCaso de functions/pente-fino-marcas.js). */
export const idCaso = (x: unknown) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 120).replace(/-+$/, '')
const refItem = (i: Item): CasoRef => ({ id: idCaso(i.id), aba: ehAbsurdo(i) ? 'absurdos' : i.origem === 'portal' || i.origem === 'pagamentos' ? 'mesa' : 'outras', titulo: i.objeto, orgao: cap(i.sec_nome), credor: i.fornecedor ?? i.fornecedores?.[0]?.nome, valor: i.valor, regra: i.flags[0]?.nome ?? 'Sem alerta' })
const refSem = (x: SemRegra): CasoRef => ({ id: idCaso(x.id), aba: 'sem_regra', titulo: x.titulo, orgao: cap(x.orgao), credor: x.credor, valor: x.valor, regra: 'sem_regra' })

type Retorno = { salvos: Record<string, Salvo>; marcas: Record<string, Marca> }
type EnviarMarca = (corpo: Record<string, unknown>) => Promise<Retorno>
async function enviarMarca(corpo: Record<string, unknown>): Promise<Retorno> {
  const u = auth.currentUser
  if (!u || !aberta) throw new Error('Abra o pente-fino de novo com a senha.')
  const tk = await u.getIdToken()
  const r = await fetch(URL_PENTE_FINO, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` }, body: JSON.stringify({ ...aberta, ...corpo }) })
    .catch(() => { throw new Error('Sem conexão. Confira a internet e tente de novo.') })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j as { erro?: string }).erro || 'Não deu para guardar agora. Tente de novo em instantes.')
  const x = j as Partial<Retorno>
  return { salvos: x.salvos ?? {}, marcas: x.marcas ?? {} }
}
type MarcasV = Retorno & { ocupado: string; erro: { id: string; msg: string } | null; salvar: (c: CasoRef) => void; tirar: (id: string) => void; marcar: (c: CasoRef, m: 'certo' | 'errado' | null) => void }
const MarcasCtx = createContext<MarcasV | null>(null)
/** Estado dos salvos e das marcas do cliente aberto; cada toque vai ao servidor e a resposta traz a lista atualizada. */
export function useMarcasEstado(d: PenteFinoDados | null, enviar: EnviarMarca = enviarMarca): MarcasV {
  const [v, setV] = useLugar<Retorno>('marcas', { salvos: d?.salvos ?? {}, marcas: d?.marcas ?? {} })
  const [ocupado, setOcupado] = useState('')
  const [erro, setErro] = useState<MarcasV['erro']>(null)
  const de = useRef(d) // quem volta dentro dos 12 minutos continua com o que salvou; só dado novo troca a lista
  useEffect(() => { if (de.current !== d) { de.current = d; setV({ salvos: d?.salvos ?? {}, marcas: d?.marcas ?? {} }) } }, [d])
  const mandar = (id: string, corpo: Record<string, unknown>) => {
    setOcupado(id); setErro(null)
    void enviar({ ...corpo, id }).then((x) => { lembrar('marcas', x); setV(x) }, (e: Error) => setErro({ id, msg: e.message })).finally(() => setOcupado(''))
  }
  return {
    ...v, ocupado, erro,
    salvar: (c) => mandar(c.id, { acao: 'salvar', aba: c.aba, titulo: c.titulo, orgao: c.orgao, credor: c.credor ?? '', valor: Number.isFinite(c.valor) ? c.valor : 0 }),
    tirar: (id) => mandar(id, { acao: 'tirar' }),
    marcar: (c, m) => mandar(c.id, { acao: 'marcar', marca: m, regra: c.regra, aba: c.aba, titulo: c.titulo, palavra: c.palavra ?? '' }),
  }
}
const IC_SALVO = 'M6 3h12v18l-6-4-6 4z'
/** Na gaveta de cada caso: salvar para monitorar (dono 22/12: marcar certo ou errado ficou de fora, "esqueça esses botões"). */
function AcoesCaso({ c }: { c: CasoRef }) {
  const m = useContext(MarcasCtx)
  if (!m || !c.id) return null
  const salvo = m.salvos[c.id]
  const ocupado = m.ocupado === c.id
  return (
    <div className="pf-marca">
      <button type="button" className={'pf-btn pf-salvar' + (salvo ? ' on' : '')} aria-pressed={Boolean(salvo)} disabled={ocupado} onClick={() => (salvo ? m.tirar(c.id) : m.salvar(c))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={IC_SALVO} /></svg>{salvo ? 'Salvo · tirar' : 'Salvar para monitorar'}
      </button>
      {salvo && <p className="pf-sub pf-marca-quem">Salvo por {salvo.por} em {diaBr(new Date(salvo.salvo_em).toISOString())}</p>}
      {m.erro?.id === c.id && <p className="pf-sub pf-erro" role="alert">{m.erro.msg}</p>}
    </div>
  )
}

/* ---------- Sem alerta, para você olhar (dono 22/12): o que nenhuma regra pegou ---------- */
function CasoSemRegra({ x, d }: { x: SemRegra; d: PenteFinoDados }) {
  const linhas: [string, string][] = [['Órgão', nomeOrgao(x.orgao)], ['Empresa', x.credor ?? ''], ['Contrato', x.contrato ?? ''], ['Processo', x.processo ?? ''], ['Valor', reaisCheio(x.valor)]]
  return (
    <article className="pf-dossie pf-tri-dossie" aria-live="polite">
      <div className="pf-chips"><span className="pf-chip ok">Sem alerta</span><span className="pf-chip n">{x.tipo === 'contrato' ? 'Contrato' : 'Pagamento'}</span><span className="pf-chip n">Portal da transparência</span></div>
      <h2>{frase(x.titulo)}</h2>
      <div className="pf-tri-valor"><b className="pf-valor">{reaisCheio(x.valor)}</b>{x.credor && <p className="pf-sub">para {x.credor}</p>}</div>
      <dl className="pf-caso-dl">{linhas.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {x.motivo && <div className="pf-tri-ind pf-sem-ind"><h3>Por que olhar</h3><ul><li><span>{x.motivo}</span></li></ul></div>}
      <div className="pf-caso-grade">
        <AcoesCaso c={refSem(x)} />
        <button className="pf-btn" onClick={() => imprimirCaso(d, x.titulo, [['Tipo', x.tipo === 'contrato' ? 'Contrato' : 'Pagamento'], ...linhas], [['Por que olhar', x.motivo]])}><Icone n="baixar" t={16} />Baixar dossiê</button>
      </div>
    </article>
  )
}

/* ---------- Salvos (dono 22/12): o que o gestor guardou para monitorar, com o valor de quando salvou e o de agora ---------- */
type Atual = { aba: AbaCaso; valor: number; caso: (irMesa: (f: Foco) => void) => ReactNode }
/** Todos os casos da última rodada, pelo id: para dizer o valor de agora e abrir a mesma gaveta. */
function casosAtuais(d: PenteFinoDados): Map<string, Atual> {
  const m = new Map<string, Atual>()
  for (const i of d.itens) m.set(idCaso(i.id), { aba: refItem(i).aba, valor: i.valor, caso: (irMesa) => <Dossie i={i} d={d} irMesa={irMesa} /> })
  for (const c of casosCurva(d)) m.set(idCaso(c.id), { aba: 'curva', valor: c.valor, caso: () => <CasoCurva c={c} d={d} /> })
  for (const a of casosAbs(d)) m.set(idCaso(a.id), { aba: 'absurdos', valor: a.v, caso: (irMesa) => <CasoAbsurdo a={a} d={d} irMesa={irMesa} /> })
  for (const x of d.sem_regra?.itens ?? []) m.set(idCaso(x.id), { aba: 'sem_regra', valor: x.valor, caso: () => <CasoSemRegra x={x} d={d} /> })
  return m
}
function Salvos({ d, irMesa }: { d: PenteFinoDados; irMesa: (f: Foco) => void }) {
  const m = useContext(MarcasCtx)
  const atuais = useMemo(() => casosAtuais(d), [d])
  const [sel, setSel] = useLugar<string | null>('salvos.sel', null)
  const linhas = Object.entries(m?.salvos ?? {}).map(([id, s]) => ({ id, s, agora: atuais.get(id) })).sort((a, b) => (b.s.salvo_em || 0) - (a.s.salvo_em || 0))
  const abriveis = linhas.filter((l) => l.agora)
  const pos = abriveis.findIndex((l) => l.id === sel)
  const atual = pos >= 0 ? abriveis[pos] : null
  const ir = (k: number) => { const n = abriveis[Math.max(0, Math.min(abriveis.length - 1, pos + k))]; if (n) setSel(n.id) }
  if (!m || !linhas.length) return <section className="pf-cc"><Cabecalho titulo="Salvos" linha="O que você guardou para monitorar, com o valor de quando salvou e o de agora" /><div className="pf-cart pf-cc-vazio"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d={IC_SALVO} /></svg><p>Nada salvo ainda. Abra um caso e toque em Salvar para monitorar.</p></div></section>
  return (
    <section className="pf-cc pf-sv">
      <Cabecalho titulo="Salvos" linha={`${num(linhas.length)} ${linhas.length === 1 ? 'gasto salvo' : 'gastos salvos'} para monitorar · o valor de agora vem da última rodada, conferida em ${quando(d.coletado_em)}`} />
      <div className="pf-sv-th" aria-hidden="true"><span>De onde</span><span>O que é</span><span>Quando salvou</span><span>Agora</span><span>Salvo em</span><span /></div>
      <div className="pf-sv-lista">
        {linhas.map(({ id, s, agora }) => {
          const dif = agora ? agora.valor - (Number(s.valor) || 0) : 0
          const quem = `${s.salvo_em ? diaBr(new Date(s.salvo_em).toISOString()) : ''}${s.por ? ` · ${s.por}` : ''}`
          return <div key={id} className={'pf-sv-it' + (atual?.id === id ? ' on' : '') + (agora ? '' : ' fora')}>
            <span className="pf-sv-aba"><span className="pf-chip n">{NOME_ABA[s.aba] ?? 'Pente-fino'}</span></span>
            <span className="pf-sv-t"><b title={s.titulo}>{frase(s.titulo)}</b><small>{[s.orgao, s.credor].filter(Boolean).join(' · ')}</small><small className="pf-sv-quem">salvo em {quem}</small></span>
            <span className="pf-sv-v">{reais(Number(s.valor) || 0)}</span>
            <span className="pf-sv-agora">{!agora ? <small className="pf-sv-sumiu">não aparece mais na última rodada</small> : <><b>{reais(agora.valor)}</b>{Math.abs(dif) >= 1 ? <small className={dif > 0 ? 'sobe' : 'desce'}>{dif > 0 ? '+' : '−'}{reais(Math.abs(dif))} desde que salvou</small> : <small>sem mudança</small>}</>}</span>
            <span className="pf-sv-em">{quem}</span>
            <span className="pf-sv-ac">
              {agora && <button type="button" className="pf-btn" onClick={() => setSel(id)}>Abrir</button>}
              <button type="button" className="pf-btn" disabled={m.ocupado === id} onClick={() => { if (sel === id) setSel(null); m.tirar(id) }}>Tirar</button>
            </span>
          </div>
        })}
      </div>
      {m.erro && !atual && <p className="pf-sub pf-erro" role="alert">{m.erro.msg}</p>}
      {atual?.agora && <Gaveta pos={pos} total={abriveis.length} ir={ir} fechar={() => setSel(null)}>{atual.agora.caso(irMesa)}</Gaveta>}
    </section>
  )
}

/* ---------- Como funciona (o garimpo) ---------- */
const COMO_FUNCIONA = [
  ['Várias vezes por dia', 'Um robô só do pente-fino lê tudo de novo às 6h, 13h e 20h dos dias úteis e logo depois de cada leitura nova do portal (no Estado, a cada 2 horas com o computador do robô ligado). As compras já lidas ficam guardadas; ele busca só o que é novo. Edição nova do Diário Oficial é procurada uma vez por dia.'],
  ['Compras e contratos', 'Portal Nacional de Contratações Públicas: todas as modalidades desde dezembro de 2025, itens comprados e quem venceu.'],
  ['Portal do próprio cliente', 'Contratos, fiscal de cada contrato e pagamentos por empresa no portal da transparência de cada um (estado do estado, prefeitura da prefeitura). Contrato assinado antes de dezembro de 2025 também entra, quando o período escolhido é "Tudo".'],
  ['Empresas punidas', 'Cadastros da CGU (CEIS e CNEP) do dia, conferidos para cada empresa que recebeu.'],
  ['Gastos por tipo', 'Balanço anual entregue ao Tesouro Nacional, comparado por habitante com lugares parecidos e com o ano anterior.'],
  ['Nota de risco', 'Cada sinal pesa na nota de 0 a 100. Grave vem só dos 13 sinais de dinheiro que parece errado: 1 muito forte ou 2 de tipos diferentes na mesma empresa. Fora deles, só empresa proibida de contratar e decisão do Tribunal de Contas. Todo o resto fica de olho.'],
  ['Gastos absurdos', 'Ficam lá os casos mais gritantes: recebeu o dobro do contrato ou mais, 10 vezes o normal num mês com R$ 5 milhões ou mais de sobra, ou junta 3 tipos de sinal diferentes. Também compra fora da função do órgão (R$ 200 mil ou mais) e preço ou quantidade muito fora do normal (R$ 500 mil ou mais). O que é menor fica em "Ver todos".'],
  ['Sem contrato ou contrato acabado', 'Quem recebeu R$ 200 mil ou mais sem contrato publicado, e quem recebeu R$ 1 milhão ou mais só com contrato que já acabou, entra como de olho. O portal pode não mostrar aditivo ou convênio, por isso esses dois casos sozinhos não viram grave.'],
  ['Pagamento atrasado', 'Quando a empresa fica meses sem receber e recebe tudo junto, o atraso é descontado antes de virar alerta.'],
  ['Cadastro da empresa', 'Data de abertura, capital, situação e sócios em comum, pela base pública do CNPJ.'],
]
function ListaConferir({ c }: { c: { total: number; itens: ParaConferir[] } }) {
  return (
    <details className="pf-conferir">
      <summary>{num(c.total)} {c.total === 1 ? 'publicação do Diário para conferir' : 'publicações do Diário para conferir'}</summary>
      <p className="pf-sub">O robô achou a publicação, mas não entendeu tudo. Ela não entra na Mesa até ser lida.{c.total > c.itens.length ? ` Aqui estão as ${num(c.itens.length)} mais novas.` : ''}</p>
      {c.itens.map((x, k) => <div key={k} className="pf-row"><span className="pf-row-n">{x.dia ? x.dia.split('-').reverse().join('/') : 'Sem data'}{x.motivo ? ` · ${x.motivo}` : ''}</span>{x.link && <a className="pf-row-v" href={x.link} target="_blank" rel="noopener noreferrer">Abrir o Diário</a>}<span className="pf-sub">{x.trecho}</span></div>)}
    </details>
  )
}
function Fontes({ d }: { d: PenteFinoDados }) {
  const v = d.portal
  const dio = d.diario
  return (
    <section className="pf-fontes">
      <Cabecalho titulo="Como funciona" linha={linhaBase(d)} />
      <div className="pf-passos">{COMO_FUNCIONA.map(([t, x], k) => <div key={t} className="pf-cart pf-passo"><i>{k + 1}</i><b>{t}</b><p>{x}</p></div>)}</div>
      <div className="pf-cart pf-lst">
        <h3>Vigia das fontes</h3>
        <div className="pf-vig"><span className="pf-chip ok">Abriu</span><b>Portal Nacional de Contratações Públicas</b><span className="pf-sub">conferido em {quando(d.coletado_em)}{d.parcial ? ' · parte das compras fica para a próxima rodada' : ''}</span></div>
        <div className="pf-vig"><span className={'pf-chip ' + (d.aviso_cgu ? 'atencao' : 'ok')}>{d.aviso_cgu ? 'Não abriu' : 'Abriu'}</span><b>CGU, empresas punidas</b><span className="pf-sub">{d.aviso_cgu ?? 'cadastros do dia'}</span></div>
        <div className="pf-vig"><span className={'pf-chip ' + (d.gastos?.erro ? 'atencao' : 'ok')}>{d.gastos?.erro ? 'Não abriu' : 'Abriu'}</span><b>Tesouro Nacional, balanço anual</b><span className="pf-sub">{d.gastos?.erro ?? d.gastos?.aviso ?? (d.gastos ? `ano ${d.gastos.ano}` : 'só o chefe vê')}</span></div>
        {v && <div className="pf-vig"><span className={'pf-chip ' + (v.ok ? 'ok' : 'grave')}>{v.ok ? 'Abriu' : 'Fechado'}</span><b><a href={v.link} target="_blank" rel="noopener noreferrer">{v.nome}</a></b>
          <span className="pf-sub">{v.ok ? `${num(v.contratos ?? 0)} contratos e ${v.meses_pagos ?? 0} meses de pagamentos lidos em ${quando(v.lido_em)}${v.parcial ? ' · o resto entra na próxima rodada' : ''}${v.aviso ? ` · ${v.aviso}` : ''}` : `${v.erro} Tentando nos dias úteis desde ${quando(v.fechado_desde)}${v.lido_em ? `; última leitura em ${quando(v.lido_em)}` : ''}.`}</span></div>}
        {v?.ok && v.leitura && <LeituraEmPartes l={v.leitura} />}
        {dio && <div className="pf-vig"><span className={'pf-chip ' + (dio.ok ? 'ok' : 'grave')}>{dio.ok ? 'Abriu' : 'Fechado'}</span><b><a href={dio.link} target="_blank" rel="noopener noreferrer">{dio.nome}</a></b>
          <span className="pf-sub">{dio.ok ? `${num(dio.contratos ?? 0)} extratos de contratos lidos em ${quando(dio.lido_em)}${dio.ultima ? ` · edição mais nova: ${dio.ultima.split('-').reverse().join('/')}` : ''}${dio.parcial ? ' · o resto entra na próxima rodada' : ''}${dio.aviso ? ` · ${dio.aviso}` : ''}` : `${dio.erro} Tentando nos dias úteis desde ${quando(dio.fechado_desde)}.`}</span></div>}
        {dio?.ok && dio.leitura && <LeituraEmPartes l={dio.leitura} />}
        {dio?.ok && !!dio.conferir?.total && <ListaConferir c={dio.conferir} />}
        {d.tce && <div className="pf-vig"><span className={'pf-chip ' + (d.tce.ok ? 'ok' : 'grave')}>{d.tce.ok ? 'Abriu' : 'Fechado'}</span><b><a href={d.tce.link} target="_blank" rel="noopener noreferrer">{d.tce.nome}</a></b>
          <span className="pf-sub">{d.tce.ok ? `${num(d.tce.contratos ?? 0)} decisões sobre o cliente lidas em ${quando(d.tce.lido_em)}${d.tce.parcial ? ' · o resto entra na próxima rodada' : ''}` : `${d.tce.erro} Tentando nos dias úteis desde ${quando(d.tce.fechado_desde)}.`}</span></div>}
        {d.tce?.ok && d.tce.leitura && <LeituraEmPartes l={d.tce.leitura} />}
      </div>
      <div className="pf-cart pf-lst">
        <h3>Régua do "daria para"</h3>
        {d.regua.map((r) => <div key={r.id} className="pf-row"><span className="pf-row-n">{r.nome}</span><span className="pf-row-v forte">{reaisCheio(r.valor)}</span><span className="pf-sub">{r.nota ? `${r.nota}. ` : ''}{r.fonte}</span></div>)}
      </div>
    </section>
  )
}

/* ---------- Modo apresentação (modelo C) ---------- */
function casosDaApresentacao(d: PenteFinoDados) {
  // casos para a apresentação: os graves de maior peso (nota × valor); valor de erro de cadastro (≥ R$ 1 bi) não puxa a fila
  const peso = (i: Item) => i.risco * Math.min(i.valor, 5e8)
  return { graves: d.itens.filter((i) => i.nivel === 'grave').sort((a, b) => peso(b) - peso(a)).slice(0, 5), gastos: (d.gastos?.itens ?? []).filter((g) => g.sinais.length).slice(0, 3) }
}
/** Os mesmos assuntos da apresentação de sempre, para os layouts em cena. */
function quadrosDoPente(d: PenteFinoDados): Quadro[] {
  const r = d.resumo, { graves, gastos } = casosDaApresentacao(d), tom = (n: Item['nivel']): Quadro['tom'] => (n === 'grave' ? 'ruim' : n === 'atencao' ? 'atencao' : 'bom')
  return [
    { k: 'capa', olho: 'Pente-fino · ' + gestaoDe(d), curto: 'O resumo', tom: '', ...(d.dinheiro ? { valor: reais(d.dinheiro.pago.valor), titulo: 'pagos', apoio: `Contratado: ${reais(d.dinheiro.contratado.valor)}. Os dois não se somam.` } : { valor: reais(r.valor), titulo: `em ${num(r.compras)} compras conferidas` }),
      itens: [{ nome: 'graves', valor: num(r.graves), tom: 'ruim' }, { nome: 'de olho', valor: num(r.atencao), tom: 'atencao' }, { nome: 'sem alerta', valor: num(r.sem_alerta), tom: 'bom' }] },
    { k: 'esperar', olho: 'Dinheiro que pode esperar', curto: 'O que pode esperar', valor: reais(r.pode_esperar.valor), titulo: 'em shows, festas, patrocínios e publicidade', tom: 'atencao', ...(r.pode_esperar.daria.length ? { apoio: 'Com esse dinheiro, sem criar gasto fixo novo, daria para um destes:', itens: r.pode_esperar.daria.map((x) => ({ nome: x.n === 1 ? x.um : x.nome, valor: num(x.n) })) } : {}) },
    ...graves.map((i, k): Quadro => ({ k: i.id, olho: `Caso grave ${k + 1} de ${graves.length} · ${nomeOrgao(i.sec_nome)}`, titulo: frase(i.objeto).slice(0, 140), valor: reais(i.valor), tom: 'ruim', itens: i.flags.map((f) => ({ nome: f.nome, detalhe: f.texto, tom: tom(f.nivel) })) })),
    ...(gastos.length ? [{ k: 'gastos', olho: `Gastos fora da curva · ${d.gastos!.ano}`, titulo: `Comparado com ${d.gastos!.grupo}`, curto: 'Fora da curva', tom: 'atencao' as const, itens: gastos.map((g) => ({ nome: g.nome, valor: reais(g.valor), detalhe: g.sinais.join(' · '), tom: tom(g.nivel) })) }] : []),
    { k: 'pastas', olho: 'Onde agir primeiro', titulo: 'As pastas com mais alertas', tom: '', itens: r.secretarias.slice(0, 5).map((s) => ({ nome: nomeOrgao(s.nome), valor: reais(s.valor), detalhe: `${s.alertas} alertas, ${s.graves} graves` })) },
  ]
}
function Apresentar({ d, fechar }: { d: PenteFinoDados; fechar: () => void }) {
  const vista = useVistaApres(), [k, setK] = useState(0), quadros = useMemo(() => quadrosDoPente(d), [d])
  return vista ? <ApresViva vista={vista} tipo="pente" titulo={'Pente-fino, ' + gestaoDe(d)} quadros={quadros} k={k} ir={setK} fechar={fechar} /> : <Apresentacao d={d} fechar={fechar} />
}
function Apresentacao({ d, fechar }: { d: PenteFinoDados; fechar: () => void }) {
  const r = d.resumo, { graves, gastos } = casosDaApresentacao(d)
  const slides: { kick: string; tit: string; corpo: ReactNode }[] = [
    { kick: 'Pente-fino · ' + gestaoDe(d), tit: d.dinheiro ? `${reais(d.dinheiro.contratado.valor)} contratados e ${reais(d.dinheiro.pago.valor)} pagos` : `${num(r.compras)} compras conferidas, ${reais(r.valor)}`, corpo: <div className="pf-s-cols"><div className="pf-s-card grave"><b>{num(r.graves)}</b><span>graves</span></div><div className="pf-s-card atencao"><b>{num(r.atencao)}</b><span>de olho</span></div><div className="pf-s-card ok"><b>{num(r.sem_alerta)}</b><span>sem alerta</span></div></div> },
    { kick: 'Dinheiro que pode esperar', tit: `${reais(r.pode_esperar.valor)} em shows, festas, patrocínios e publicidade`, corpo: <><p className="pf-s-sub">Com esse dinheiro, sem criar gasto fixo novo, daria para:</p><Eqs l={r.pode_esperar.daria} grande /></> },
    ...graves.map((i, k) => ({ kick: `Caso grave ${k + 1} de ${graves.length} · ${nomeOrgao(i.sec_nome)}`, tit: frase(i.objeto).slice(0, 140), corpo: <div className="pf-s-caso"><div><Nota v={i.risco} nivel={i.nivel} g /><b className="pf-s-valor">{reais(i.valor)}</b></div><ul>{i.flags.map((f) => <li key={f.nome}><b>{f.nome}.</b> {f.texto}</li>)}</ul></div> })),
    ...(gastos.length ? [{ kick: `Gastos fora da curva · ${d.gastos!.ano}`, tit: `Comparado com ${d.gastos!.grupo}`, corpo: <div className="pf-s-cols">{gastos.map((g) => <div key={g.elemento} className={'pf-s-card ' + g.nivel}><span>{g.nome}</span><b>{reais(g.valor)}</b><small>{g.sinais.join(' · ')}</small></div>)}</div> }] : []),
    { kick: 'Onde agir primeiro', tit: 'As pastas com mais alertas', corpo: <div className="pf-s-lista">{r.secretarias.slice(0, 5).map((s) => <div key={s.sec}><b>{nomeOrgao(s.nome)}</b><span>{s.alertas} alertas · {s.graves} graves · {reais(s.valor)}</span></div>)}</div> },
  ]
  const [k, setK] = useState(0)
  const [visual, setVisual] = useState<Visual | null>(null)
  const [jaCheia] = useState(() => Boolean(document.fullscreenElement)) // a página já estava na tela toda: fechar a apresentação não tira
  useEffect(() => {
    const el = document.documentElement
    if (!document.fullscreenElement) void el.requestFullscreen?.().catch(() => undefined)
    const tecla = (e: KeyboardEvent) => { if (document.querySelector('.ini-veu')) return; if (e.key === 'ArrowRight' || e.key === ' ') setK((x) => Math.min(slides.length - 1, x + 1)); if (e.key === 'ArrowLeft') setK((x) => Math.max(0, x - 1)); if (e.key === 'Escape') fechar() }
    addEventListener('keydown', tecla, true)
    return () => { removeEventListener('keydown', tecla, true); if (!jaCheia && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined) }
  }, [slides.length, fechar, jaCheia])
  const s = slides[k]
  return (
    <div className="pf-show" role="dialog" aria-modal="true" aria-label="Modo apresentação" {...atributos(visual)}>
      <div className="pf-show-sl" key={k + (visual ? chaveVisual(visual) : '')}>
        <span className="pf-kick ouro">{s.kick}</span>
        <h2 className="pf-s-tit">{s.tit}</h2>
        {s.corpo}
      </div>
      <div className="pf-show-nav">
        <button className="pf-btn" onClick={() => setK(Math.max(0, k - 1))} disabled={k === 0} aria-label="Anterior">‹</button>
        <div className="pf-prog"><i style={{ width: `${((k + 1) / slides.length) * 100}%` }} /></div>
        <span className="pf-sub">{k + 1} / {slides.length}</span>
        <button className="pf-btn" onClick={() => setK(Math.min(slides.length - 1, k + 1))} disabled={k === slides.length - 1} aria-label="Próxima">›</button>
        <BotaoLayoutApres /><FazerDiferente tipo="pente" visual={visual} mudar={setVisual} classe="pf-btn" />
        <button className="pf-btn" onClick={fechar}>Sair</button>
      </div>
    </div>
  )
}
