import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db } from '../../lib/firebase'
import { numBR } from '../../lib/numero'
import { mesBanco } from '../../lib/banco'
import { formulariosDaArea, indicesDe, respostaRuim, type ModeloFormulario, type Resposta } from '../../lib/formulariosCatalogo'
import { areaDoOrgao } from '../DadosTela'
import { corNota, indice, notaDe } from '../../lib/notaVistoria'
import { abrirFilme, filmeDoFormulario } from '../../lib/filmeVistoria'
import { Aguarda, Barras, Lista, Nums, useVistorias, type Saida, type Vis, type VisOrg } from './cartoes'
import { useBanco, useDosOrgaos } from './dados'
import { Ajuda } from '../Ajuda'

/*
 * Banco do painel, parte "Time em Campo" (dono 21/12): cartões só do Time em Campo, para o Governador, o Prefeito e o
 * Secretário porem e tirarem quando quiserem. Mostram o que cada chefe já tem no Time em Campo:
 *  - o que o antigo Painel da rede do Time em Campo mostrava (ranking, problemas, ambientes péssimos, por região, faltam,
 *    visitadas, relatórios), que saiu de lá em 08/12 (Time em Campo só coleta);
 *  - os formulários configurados para cada secretaria no Time ADM (um cartão por formulário);
 *  - o "Meu painel" que a pessoa montou dentro do Time em Campo.
 * Regra dos 4 chefes: Governador/Prefeito e o Gabinete veem todas as secretarias; o Secretário só a dele (useBanco().orgs).
 * As vistorias abrem aqui mesmo, com as fotos em tela cheia (dono 24/12: "é o time em campo dentro dos cartões daquilo que você quer ver").
 * Sem chamados aqui: chamados são do Time Resolve (dono 08/12).
 */
const SITE = 'https://timeemcampo.site'
const abrirCampo = (h = '') => window.open(SITE + h, '_blank', 'noopener')
const dataBR = (d?: string) => (d ?? '').split('-').reverse().join('/')
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
const curto = (t: string, n = 34) => (t.length > n ? t.slice(0, n - 1) + '…' : t)
const mesIso = () => { const m = mesBanco(); const f = (t: number) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Maceio' }); return { ...m, de: f(m.ini), ate: f(m.fim - 1) } }

/** Última vistoria concluída de cada unidade (o que o ranking do Time em Campo usava). */
function useUltimas() {
  const v = useVistorias()
  const ult = [...v.porUnidade.values()].map((l) => l[0])
  return { ...v, ult }
}

function Ranking(): Saida {
  const { ult, nome, pronto, ver } = useUltimas()
  const { orgs } = useBanco()
  if (!pronto) return { corpo: <Aguarda t="Carregando as vistorias…" /> }
  const l = [...ult].sort((a, b) => indice(b) - indice(a))
  const conta = (n: string) => l.filter((v) => notaDe(indice(v)) === n).length
  const abrir = (nota: string) => (conta(nota) ? () => ver('Ranking das unidades', l, { nota }) : undefined)
  return {
    corpo: <><Nums l={[{ v: conta('Péssima'), r: 'péssimas', c: 'verm', q: 'Pela última vistoria de cada unidade.', l: [], vazio: 'Nenhuma unidade nesta situação.', f: abrir('Péssima') }, { v: conta('Regular'), r: 'regulares', c: 'ouro', q: 'Pela última vistoria de cada unidade.', l: [], vazio: 'Nenhuma unidade nesta situação.', f: abrir('Regular') }, { v: conta('Boa'), r: 'boas', c: 'verde', q: 'Pela última vistoria de cada unidade.', l: [], vazio: 'Nenhuma unidade nesta situação.', f: abrir('Boa') }]} />
      <Lista vazio="Nenhuma vistoria concluída ainda." l={l.map((v) => ({ t: nome(v), s: [orgs.length > 1 ? v.org_nome : '', dataBR(v.inspected_on)].filter(Boolean).join(' · '), d: notaDe(indice(v)), c: corNota(indice(v)), f: () => ver('Ranking das unidades', l, { v }) }))} /></>,
    valor: conta('Péssima'), alerta: conta('Péssima') > 0,
  }
}

/** Categorias de problema (ambientes regulares ou péssimos) na última vistoria de cada unidade. */
function Problemas(): Saida {
  const { ult, pronto, ver } = useUltimas()
  if (!pronto) return { corpo: <Aguarda t="Carregando as vistorias…" /> }
  const c = new Map<string, number>()
  for (const v of ult) for (const a of v.rooms ?? []) if (a.situacao === 'Péssimo' || a.situacao === 'Regular') { const k = a.categoria_problema || 'Sem categoria'; c.set(k, (c.get(k) ?? 0) + 1) }
  const l = [...c].sort((a, b) => b[1] - a[1])
  const abrir = (k: string) => () => ver(k, ult.filter((v) => v.rooms?.some((a) => (a.situacao === 'Péssimo' || a.situacao === 'Regular') && (a.categoria_problema || 'Sem categoria') === k)), { cena: (x) => (x.situacao === 'Péssimo' || x.situacao === 'Regular') && (x.problema || 'Sem categoria') === k })
  return {
    corpo: l.length ? <Barras cor="ouro" l={l.slice(0, 6).map(([r, v]) => ({ r: curto(r, 12), v, f: abrir(r) }))} /> : <p className="bk-vazio">Nenhum problema na última vistoria das unidades.</p>,
    verso: <Lista vazio="Nenhum problema." l={l.map(([t, n]) => ({ t, d: `${n} ambiente${n > 1 ? 's' : ''}`, c: 'ouro', f: abrir(t) }))} />,
  }
}

/** Ambientes péssimos na última vistoria: o que resolver primeiro. */
function Resolver(): Saida {
  const { ult, nome, pronto, ver } = useUltimas()
  const { orgs } = useBanco()
  if (!pronto) return { corpo: <Aguarda t="Carregando as vistorias…" /> }
  const l = ult.flatMap((v) => (v.rooms ?? []).filter((a) => a.situacao === 'Péssimo').map((a) => ({ v, a })))
  const comPessimo = [...new Set(l.map((x) => x.v))]
  const abrir = (v?: VisOrg, amb?: string) => () => ver('O que resolver primeiro', comPessimo, { v, cena: (c) => c.situacao === 'Péssimo' && (!amb || c.ambiente === amb) })
  return {
    corpo: <><Nums l={[{ v: l.length, r: 'ambientes péssimos', c: 'verm', q: 'Ambientes péssimos na última vistoria de cada unidade.', f: l.length ? abrir() : undefined }, { v: comPessimo.length, r: 'unidades', c: 'ouro', q: 'Unidades com algum ambiente péssimo.', f: l.length ? abrir() : undefined }]} />
      <Lista vazio="Nenhum ambiente péssimo. Bom sinal." l={l.map(({ v, a }) => ({ t: `${nome(v)} · ${a.name}`, s: [a.categoria_problema, orgs.length > 1 ? v.org_nome : ''].filter(Boolean).join(' · '), d: dataBR(v.inspected_on), c: 'verm', f: abrir(v, a.name) }))} /></>,
    alerta: l.length > 0,
  }
}

/** Situação por região (bairro, RA ou distrito da unidade): média do índice, pior primeiro. */
function Regioes(): Saida {
  const { ult, us, pronto, ver } = useUltimas()
  if (!pronto || !us) return { corpo: <Aguarda t="Carregando as unidades…" /> }
  const reg = (v: Vis & { org: string }) => us.find((u) => u.org === v.org && u._id === String(v.unit_id))?.district || 'Sem região'
  const g = new Map<string, number[]>()
  for (const v of ult) g.set(reg(v), [...(g.get(reg(v)) ?? []), indice(v)])
  const l = [...g].map(([r, ps]) => ({ r, m: ps.reduce((a, b) => a + b, 0) / ps.length, n: ps.length })).sort((a, b) => b.m - a.m)
  return { corpo: <Lista vazio="Nenhuma vistoria concluída ainda." l={l.map((x) => ({ t: x.r, s: `${x.n} unidade${x.n > 1 ? 's' : ''} vistoriada${x.n > 1 ? 's' : ''}`, d: notaDe(x.m), c: corNota(x.m), f: () => ver(x.r, ult.filter((v) => reg(v) === x.r).sort((a, b) => indice(b) - indice(a))) }))} />, alerta: l.some((x) => x.m > 50) }
}

/** Visitas do mês (todas as vistorias concluídas, a mesma unidade pode ter várias). */
function Visitadas(): Saida {
  const { feitas, nome, pronto, ver } = useVistorias()
  if (!pronto) return { corpo: <Aguarda t="Carregando as vistorias…" /> }
  const m = mesIso()
  const l = feitas.filter((v) => v.inspected_on >= m.de && v.inspected_on <= m.ate)
  const grupos = (de: (v: VisOrg) => string, nomeDe: (v: VisOrg) => string) => [...new Map(l.map((v) => [de(v), v])).values()].map((v) => { const dela = l.filter((x) => de(x) === de(v)); return { t: nomeDe(v), d: `${dela.length} visita${dela.length > 1 ? 's' : ''}`, c: 'azul', f: () => ver(nomeDe(v), dela) } }).sort((a, b) => a.t.localeCompare(b.t))
  return {
    corpo: <><Nums l={[{ v: l.length, r: `visitas em ${m.nome}`, c: 'azul', f: l.length ? () => ver(`Visitas em ${m.nome}`, l) : undefined }, { v: new Set(l.map((v) => v.org + v.unit_id)).size, r: 'unidades', c: 'verde', q: `Unidades visitadas em ${m.nome}.`, l: grupos((v) => v.org + v.unit_id, nome) }, { v: new Set(l.map((v) => v.inspector ?? '')).size, r: 'vistoriadores', c: 'ouro', q: `Quem fez vistoria em ${m.nome}.`, l: grupos((v) => v.inspector ?? '', (v) => v.inspector || 'Vistoriador') }]} />
      <Lista vazio={`Nenhuma visita em ${m.nome} ainda.`} l={l.map((v) => ({ t: nome(v), s: v.inspector, d: dataBR(v.inspected_on), c: corNota(indice(v)), f: () => ver(`Visitas em ${m.nome}`, l, { v }) }))} /></>,
    valor: l.length,
  }
}

/** Unidades que nunca tiveram vistoria. */
function Faltam(): Saida {
  const { us, porUnidade, pronto, ver } = useVistorias()
  const { orgs } = useBanco()
  if (!pronto || !us) return { corpo: <Aguarda t="Carregando as unidades…" /> }
  const ativas = us.filter((u) => !u.arquivada)
  const l = ativas.filter((u) => !porUnidade.has(u.org + '|' + u._id))
  const linha = (u: (typeof ativas)[number]) => ({ t: u.name ?? 'Unidade', s: [u.district, orgs.length > 1 ? u.org_nome : ''].filter(Boolean).join(' · ') })
  const semVisita = l.map((u) => ({ ...linha(u), c: 'verm', q: 'Esta unidade está cadastrada e nunca teve uma vistoria concluída.' }))
  const visitadas = ativas.flatMap((u) => { const vs = porUnidade.get(u.org + '|' + u._id); return vs ? [{ ...linha(u), d: dataBR(vs[0].inspected_on), c: 'verde', f: () => ver(u.name ?? 'Unidade', vs) }] : [] })
  return {
    corpo: <><Nums l={[{ v: l.length, r: 'nunca vistoriadas', c: l.length ? 'verm' : 'verde', q: 'Unidades que nunca tiveram uma vistoria concluída.', l: semVisita, vazio: 'Todas as unidades já tiveram vistoria.' }, { v: `${pct(ativas.length - l.length, ativas.length)}%`, r: 'da rede já visitada', c: 'azul', q: `${ativas.length - l.length} de ${ativas.length} unidades já tiveram vistoria.`, l: visitadas }]} />
      <Lista vazio="Todas as unidades já tiveram vistoria." l={semVisita} /></>,
    alerta: l.length > 0,
  }
}

/** Relatórios das últimas vistorias concluídas: cada um abre aqui mesmo, com as fotos e o que foi escrito de cada ambiente. */
function Relatorios(): Saida {
  const { feitas, nome, pronto, ver } = useVistorias()
  if (!pronto) return { corpo: <Aguarda t="Carregando os relatórios…" /> }
  return { corpo: <>
    <Lista acesa vazio="Nenhuma vistoria concluída ainda." l={feitas.slice(0, 10).map((v) => ({ t: nome(v), s: `${v.inspector ?? ''} · ${notaDe(indice(v))}`, d: dataBR(v.inspected_on), c: corNota(indice(v)), f: () => ver('Relatórios das vistorias', feitas, { v }) }))} />
    <button type="button" className="bk-mais" disabled={!feitas.length} onClick={() => ver('Relatórios das vistorias', feitas)}>Abrir os relatórios no Time em Campo<Ajuda chave="g6-campo-relatorios" /></button>
  </> }
}

/* ---------------------------------------------------------------- formulários configurados (Time ADM) */
type Rsp = Resposta & { org: string; org_nome: string }
/** Formulários de cada secretaria visível, como o Time ADM configurou (prontos da área + próprios do cliente, sem os tirados). */
export function useFormsCampo() {
  const { orgs } = useBanco()
  const proprios = useDosOrgaos<ModeloFormulario>('formularios_modelos')
  const respostas = useDosOrgaos<Record<string, Resposta>>('formularios_respostas')
  const [areas, setAreas] = useState<Record<string, string>>({})
  const chave = orgs.map((o) => o.org).join(',')
  useEffect(() => {
    const fins = orgs.map((o) => onValue(ref(db, `orgaos/${o.org}/config/area`), (s) => setAreas((x) => ({ ...x, [o.org]: (s.val() as string) || '' })), () => undefined))
    return () => fins.forEach((f) => f())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])
  const porOrg = orgs.map((o) => {
    const area = areas[o.org] || areaDoOrgao(o.nome) || ''
    // Gabinete e órgãos sem área de campo não têm formulários prontos: só os próprios, se houver
    const meus = (proprios ?? []).filter((f) => f.org === o.org).map((f) => ({ ...f, id: f._id }))
    const forms = area || meus.length ? formulariosDaArea(area, meus) : []
    return { ...o, area, forms }
  })
  const todos = new Map<string, { f: ModeloFormulario; orgs: string[] }>()
  for (const o of porOrg) for (const f of o.forms) { const x = todos.get(f.id) ?? { f, orgs: [] }; x.orgs.push(o.nome); todos.set(f.id, x) }
  const doForm = (id: string): Rsp[] => (respostas ?? []).filter((p) => p._id === id).flatMap((p) => Object.entries(p).filter(([k, r]) => !['org', 'org_nome', '_id'].includes(k) && r && typeof r === 'object').map(([k, r]) => ({ ...(r as Resposta), id: k, org: p.org, org_nome: p.org_nome })))
  return { pronto: proprios !== null && respostas !== null, porOrg, todos: [...todos.values()], doForm }
}
const verRespostas = (titulo: string, l: { f: ModeloFormulario; r: Rsp }[], r?: Rsp) => abrirFilme({ titulo, filmes: l.map((x) => filmeDoFormulario(x.f, x.r, { org: x.r.org, sub: x.r.org_nome })), chave: r && `${r.org}|${l.find((x) => x.r === r)?.f.id}|${r.id}` })
const temProblema = (f: ModeloFormulario, r: Resposta) => f.perguntas.some((p) => respostaRuim(p, r.r?.[p.id])) || Boolean(r.entrada?.fora)

/** Os formulários que cada secretaria tem no Time em Campo, com as visitas do mês. */
function FormsConfigurados(): Saida {
  const { pronto, porOrg, doForm } = useFormsCampo()
  if (!pronto) return { corpo: <Aguarda t="Carregando os formulários…" /> }
  const m = mesBanco()
  const l = porOrg.flatMap((o) => o.forms.map((f) => { const rs = doForm(f.id).filter((r) => r.org === o.org && r.em >= m.ini && r.em < m.fim); return { o, f, rs, n: rs.length } }))
  const usados = l.filter((x) => x.n > 0).length
  const linhas = (y: typeof l) => y.map((x) => ({ t: x.f.nome, s: porOrg.length > 1 ? x.o.nome : undefined, d: `${x.n} visita${x.n === 1 ? '' : 's'}`, c: x.n ? 'azul' : 'ouro', q: x.n ? undefined : `Nenhuma visita com este formulário em ${m.nome}.`, f: x.n ? () => verRespostas(x.f.nome, x.rs.map((r) => ({ f: x.f, r }))) : undefined }))
  return {
    corpo: <><Nums l={[{ v: l.length, r: 'formulários configurados', c: 'azul', q: 'Formulários liberados no Time ADM para as equipes.', l: linhas(l) }, { v: usados, r: `usados em ${m.nome}`, c: 'verde', q: 'Formulários com pelo menos uma visita no mês.', l: linhas(l.filter((x) => x.n)) }, { v: l.length - usados, r: 'parados no mês', c: l.length - usados ? 'ouro' : 'verde', q: 'Formulários sem nenhuma visita no mês.', l: linhas(l.filter((x) => !x.n)) }]} />
      <Lista vazio="Nenhum formulário configurado. O Time ADM libera os formulários de cada secretaria." l={linhas([...l].sort((a, b) => b.n - a.n))} /></>,
  }
}

/** Um cartão por formulário (posto pelo banco com o id "tcf-{formulário}"). */
export function CartaoFormulario({ form }: { form: string }): Saida {
  const { pronto, todos, doForm } = useFormsCampo()
  const m = mesBanco()
  if (!pronto) return { corpo: <Aguarda t="Carregando o formulário…" /> }
  const x = todos.find((t) => t.f.id === form)
  if (!x) return { corpo: <p className="bk-vazio">Este formulário não está mais configurado para você no Time em Campo.</p> }
  const rs = doForm(form).filter((r) => r.em >= m.ini && r.em < m.fim).sort((a, b) => b.em - a.em)
  const ruins = rs.filter((r) => temProblema(x.f, r)).length
  const ind = indicesDe(x.f, rs), todas = rs.map((r) => ({ f: x.f, r }))
  const comProblema = todas.filter((y) => temProblema(x.f, y.r))
  return {
    corpo: <><Nums l={[{ v: rs.length, r: `visitas em ${m.nome}`, c: 'azul', f: rs.length ? () => verRespostas(x.f.nome, todas) : undefined }, { v: ruins, r: `com problema (${pct(ruins, rs.length)}%)`, c: ruins ? 'verm' : 'verde', f: ruins ? () => verRespostas(x.f.nome, comProblema) : undefined }, { v: new Set(rs.map((r) => r.por)).size, r: 'técnicos', c: 'ouro', q: `Quem usou este formulário em ${m.nome}.`, l: [...new Map(rs.map((r) => [r.por, r.por_nome ?? 'Técnico']))].map(([id, t]) => { const dele = todas.filter((y) => y.r.por === id); return { t, d: `${dele.length} visita${dele.length > 1 ? 's' : ''}`, c: 'azul', f: () => verRespostas(t, dele) } }) }]} />
      {rs.length ? <Lista vazio="" l={ind.map((i) => ({ t: i.pergunta.texto, d: i.texto, c: i.ruim ? 'verm' : 'azul', q: `Resposta das equipes em ${rs.length} visita${rs.length > 1 ? 's' : ''} de ${m.nome}.` }))} /> : <p className="bk-vazio">Nenhuma visita deste formulário em {m.nome}.</p>}</>,
    verso: <Lista vazio="Nenhuma visita no mês." l={rs.map((r) => ({ t: r.unidade_nome ?? r.entrada?.endereco ?? r.endereco ?? 'Visita', s: `${r.por_nome ?? 'técnico'}${x.orgs.length > 1 ? ' · ' + r.org_nome : ''}`, d: new Date(r.em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Maceio' }), c: temProblema(x.f, r) ? 'verm' : 'verde', f: () => verRespostas(x.f.nome, todas, r) }))} />,
    valor: rs.length, alerta: ruins > 0,
  }
}

/* ---------------------------------------------------------------- "Meu painel" montado dentro do Time em Campo */
type FixCampo = { id: string; titulo: string; tela: string; secao?: string; em: string; ordem?: number }
function MeuPainelCampo(): Saida {
  const { orgs, eu } = useBanco()
  const [v, setV] = useState<Record<string, FixCampo[]>>({})
  const [pronto, setPronto] = useState(false)
  const chave = orgs.map((o) => o.org).join(',')
  useEffect(() => {
    const fins = orgs.map((o) => onValue(ref(db, `orgaos/${o.org}/painel_fixados/${eu.id}`), (s) => { setV((x) => ({ ...x, [o.org]: Object.values((s.val() ?? {}) as Record<string, FixCampo>) })); setPronto(true) }, () => setPronto(true)))
    return () => fins.forEach((f) => f())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, eu.id])
  if (!pronto) return { corpo: <Aguarda t="Carregando o seu painel do Time em Campo…" /> }
  const l = Object.entries(v).flatMap(([org, fs]) => fs.map((f) => ({ ...f, org }))).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
  return { corpo: <>
    <Lista vazio="Você ainda não fixou nada no Time em Campo." abrir={() => abrirCampo()} l={l.map((f) => ({ t: f.titulo, s: orgs.length > 1 ? orgs.find((o) => o.org === f.org)?.nome : undefined, d: 'Fixado', c: 'azul', id: f.id }))} />
    <button type="button" className="bk-mais" onClick={() => abrirCampo()}>Abrir o Time em Campo<Ajuda chave="ir-campo" /></button>
  </> }
}

/** Prefeito e Governador: cada secretaria no Time em Campo, lado a lado. */
function SecretariasCampo(): Saida {
  const { ult, feitas, us, pronto, ver } = useUltimas()
  const { orgs } = useBanco()
  const fs = useFormsCampo()
  if (!pronto || !fs.pronto) return { corpo: <Aguarda t="Carregando as secretarias…" /> }
  const m = mesIso(), mb = mesBanco()
  const l = orgs.map((o) => {
    const vis = feitas.filter((v) => v.org === o.org && v.inspected_on >= m.de && v.inspected_on <= m.ate).length
    const pess = ult.filter((v) => v.org === o.org && indice(v) > 50).length
    const unid = (us ?? []).filter((u) => u.org === o.org && !u.arquivada).length
    const forms = (fs.porOrg.find((p) => p.org === o.org)?.forms ?? []).reduce((s, f) => s + fs.doForm(f.id).filter((r) => r.org === o.org && r.em >= mb.ini && r.em < mb.fim).length, 0)
    return { o, vis, pess, unid, forms }
  }).filter((x) => x.unid || x.vis || x.forms)
  return { corpo: <Lista vazio="Nenhuma secretaria com unidades ou formulários no Time em Campo." l={l.sort((a, b) => b.pess - a.pess || b.vis - a.vis).map((x) => ({ t: x.o.nome, s: `${x.vis} vistoria${x.vis === 1 ? '' : 's'} e ${x.forms} formulário${x.forms === 1 ? '' : 's'} em ${m.nome} · ${x.unid} unidades`, d: x.pess ? `${x.pess} péssima${x.pess > 1 ? 's' : ''}` : 'sem péssimas', c: x.pess ? 'verm' : 'verde', f: ult.some((v) => v.org === x.o.org) ? () => ver(x.o.nome, ult.filter((v) => v.org === x.o.org).sort((a, b) => indice(b) - indice(a))) : undefined }))} />, alerta: l.some((x) => x.pess > 0) }
}

/** Quem foi a campo no mês: vistorias + formulários por pessoa. */
function Vistoriadores(): Saida {
  const { feitas, filme, pronto } = useVistorias()
  const fs = useFormsCampo()
  if (!pronto || !fs.pronto) return { corpo: <Aguarda t="Carregando…" /> }
  const m = mesIso(), mb = mesBanco()
  const c = new Map<string, { v: number; f: number; vs: VisOrg[]; rs: { f: ModeloFormulario; r: Rsp }[] }>()
  for (const v of feitas) if (v.inspected_on >= m.de && v.inspected_on <= m.ate) { const k = v.inspector || 'Vistoriador'; const x = c.get(k) ?? { v: 0, f: 0, vs: [], rs: [] }; x.v++; x.vs.push(v); c.set(k, x) }
  for (const { f } of fs.todos) for (const r of fs.doForm(f.id)) if (r.em >= mb.ini && r.em < mb.fim) { const k = r.por_nome || 'Técnico'; const x = c.get(k) ?? { v: 0, f: 0, vs: [], rs: [] }; x.f++; x.rs.push({ f, r }); c.set(k, x) }
  const l = [...c].sort((a, b) => b[1].v + b[1].f - a[1].v - a[1].f)
  return { corpo: <Lista vazio={`Ninguém foi a campo em ${m.nome} ainda.`} l={l.map(([p, x]) => ({ t: p, s: [x.v ? `${x.v} vistoria${x.v > 1 ? 's' : ''}` : '', x.f ? `${x.f} formulário${x.f > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · '), d: numBR(x.v + x.f), c: 'azul', f: () => abrirFilme({ titulo: p, filmes: [...x.vs.map(filme), ...x.rs.map((y) => filmeDoFormulario(y.f, y.r, { org: y.r.org, sub: y.r.org_nome }))] }) }))} /> }
}

/** Cartões fixos da parte Time em Campo do banco. Os de formulário ("tcf-…") são montados por CartaoFormulario. */
export const CARTAO_CAMPO: Record<string, () => Saida> = {
  'tc-ranking': Ranking, 'tc-problemas': Problemas, 'tc-resolver': Resolver, 'tc-regioes': Regioes, 'tc-visitadas': Visitadas,
  'tc-faltam': Faltam, 'tc-relatorios': Relatorios, 'tc-formularios': FormsConfigurados, 'tc-meu-painel': MeuPainelCampo,
  'tc-secretarias': SecretariasCampo, 'tc-vistoriadores': Vistoriadores,
}
