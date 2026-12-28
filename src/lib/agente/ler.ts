import { semAcento } from '../achaPessoa'

/*
 * Como o agente de regras lê uma frase (dono 27/12): datas, horas, pessoas e urgência, sem IA e sem internet.
 * Regra de ouro: na dúvida ele avisa que não entendeu ("confuso"), e aí o Muse entra. Nunca chuta.
 */
export type Trecho = [number, number]
/** Sem acento e minúsculo, com o MESMO tamanho do original: a posição de uma vale na outra. */
export const base = (t: string) => t.replace(/[^\x00-\x7f]/g, (c) => { const b = semAcento(c); return b.length === 1 ? b : ' ' }).toLowerCase()
/** Tira os trechos do texto original e arruma a sobra. */
export function semTrechos(t: string, l: Trecho[]): string {
  const fora = new Array<boolean>(t.length).fill(false)
  for (const [a, b] of l) for (let k = a; k < b; k++) fora[k] = true
  return arruma([...t.split('')].map((c, k) => (fora[k] ? (fora[k - 1] ? '' : ' ') : c)).join(''))
}
export const arruma = (t: string) => t.replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/([,;:])(?:\s*[,;:])+/g, '$1').replace(/^[\s,.;:!-]+|[\s,;:-]+$/g, '').trim()
export const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

const NUM: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, quinze: 15, vinte: 20, trinta: 30 }
const N = `\\d{1,3}|${Object.keys(NUM).join('|')}`
const num = (x: string) => NUM[x] ?? Number(x)
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'], MES = MESES.join('|')
const SEMANA = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado']
const DIA = 864e5, FUSO = 3 * 3600e3
/** Dia (número de dias desde 1970) em Maceió. */
export const diaDe = (ms: number) => Math.floor((ms - FUSO) / DIA)
/** Domingo de Páscoa (conta de Meeus); o carnaval é 47 dias antes. */
const pascoa = (a: number) => { const g = a % 19, s = Math.floor(a / 100), r = a % 100, h = (19 * g + s - Math.floor(s / 4) - Math.floor((s - Math.floor((s + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (s % 4) + 2 * Math.floor(r / 4) - h - (r % 4)) % 7, k = h + l - 7 * Math.floor((g + 11 * h + 22 * l) / 451) + 114; return Date.UTC(a, Math.floor(k / 31) - 1, (k % 31) + 1) / DIA }
const FESTA: Record<string, (a: number) => number> = { 'sao joao': (a) => Date.UTC(a, 5, 24) / DIA, natal: (a) => Date.UTC(a, 11, 25) / DIA, 'ano novo': (a) => Date.UTC(a, 0, 1) / DIA }
const doDia = (d: number, h: number, m = 0) => d * DIA + FUSO + h * 3600e3 + m * 60e3
const dataValida = (a: number, m: number, d: number) => { const x = new Date(Date.UTC(a, m - 1, d)); return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.getTime() / DIA : null }

export type Data = { /** 0 = não disse */ quando: number; dia?: number; temDia: boolean; temHora: boolean; /** "semana que vem": serve de prazo, não de dia de reunião */ vaga: boolean; trechos: Trecho[]; confuso: boolean }
const ANTES = '(?:\\b(?:com )?(?:prazo|vencimento|vence|vencendo)\\s*(?:e|:)?\\s*)?(?:\\b(?:ate|para|pra|pro|no|na|em|nesta|nessa|neste|nesse|esta|essa|este|esse|proximo|proxima|de|da|do|o|a|ao)\\s+){0,3}'
const DEPOIS = '(?=\\s*(?:$|[,.;:!?)]|\\d|(?:as|a|ao|de|pela|pelo|no|na|com|e|para|pra|pro|sobre|ate|em|que|ou|cedo|sem|meio|por|urgente|eu|tem|ta|esta)\\b))'

/** comDe: "a reunião de sexta" conta como dia (perguntas e reuniões); sem isso, "o relatório de sexta" é o nome do relatório. */
export function lerData(texto: string, agora: number, horaPadrao = 18, comDe = false): Data {
  let b = base(texto)
  const hoje = diaDe(agora), h0 = new Date(agora - FUSO), ano = h0.getUTCFullYear(), mes = h0.getUTCMonth() + 1, trechos: Trecho[] = [], dias: number[] = [], comAte: [dia: number, trecho: number][] = []
  let exato = 0, vaga = false, confuso = false
  const acha = (re: string, faz: (m: RegExpExecArray) => number | null | 'exato') => {
    for (const m of [...b.matchAll(new RegExp(`(${ANTES})(?:${re})`, 'g'))]) {
      // "às 8h de segunda": o dia é da hora; "o relatório de sexta" não é
      if (!comDe && /\b(?:de|da|do)\s+$/.test(m[1]) && !/\d\s?h(?:oras?)?(?:\d\d)?\s*$/.test(b.slice(0, m.index))) continue
      const d = faz(m as RegExpExecArray); if (d === null) continue
      if (d !== 'exato') { dias.push(d); if (/\bate\b/.test(m[0])) comAte.push([d, trechos.length]) }
      // "da rua A em 48 horas": o A maiúsculo é o nome da rua
      const letra = /^.*\b[A-Z]\s+/.exec(m.index ? texto.slice(m.index, m.index! + m[1].length) : '')?.[0].length ?? 0
      trechos.push([m.index! + letra, m.index! + m[0].length]); b = b.slice(0, m.index) + '\u0001'.repeat(m[0].length) + b.slice(m.index! + m[0].length)
    }
  }
  if (/\btod[oa]s?(?: os| as)? (?:dias?|semanas?|mes(?:es)?|segundas?|tercas?|quartas?|quintas?|sextas?|sabados?|domingos?)\b|\b(?:semanalmente|mensalmente|diariamente|quinzenalmente|cada (?:dia|semana|mes))\b/.test(b)) confuso = true
  const mesQueVem = /\b(?:mes que vem|proximo mes)\b/.test(b)
  acha('depois de amanha\\b', () => hoje + 2)
  acha('(?:fim|final) do (?:dia|expediente)\\b', () => hoje)
  acha(`antes de (${SEMANA.join('|')})(?:-feira| feira)?\\b`, (m) => hoje + ((SEMANA.indexOf(m[2]) - ((hoje + 4) % 7) + 7) % 7 || 7) - 1)
  acha(`primeiro dia util (?:de|do mes de) (${MES})\\b`, (m) => { const mm = MESES.indexOf(m[2]) + 1; let d = dataValida(ano + (mm < mes ? 1 : 0), mm, 1)!; while ([0, 6].includes((d + 4) % 7) || mm === 1 && new Date(d * DIA).getUTCDate() === 1) d++; return d })
  acha('amanha\\b', () => hoje + 1)
  acha('(?:ainda )?hoje(?: mesmo| ainda)?\\b', () => hoje)
  acha(`\\b(?:daqui a|dentro de|em|prazo de)\\s+(${N})\\s*(dias? uteis|dias?|semanas?|horas?|h)\\b`, (m) => {
    const n = num(m[2]), u = m[3]
    if (/^h/.test(u)) { exato = agora + n * 3600e3; return 'exato' }
    if (/uteis/.test(u)) { let d = hoje, k = n; while (k > 0) { d++; if (![0, 6].includes((d + 4) % 7)) k-- } return d }
    return hoje + n * (u.startsWith('s') ? 7 : 1)
  })
  acha('\\b(?:dia )?(\\d{1,2})[/-](\\d{1,2})(?:[/-](\\d{4}|\\d{2}))?(?![\\d/])', (m) => {
    const a = m[4] ? Number(m[4]) + (m[4].length === 2 ? 2000 : 0) : ano, d = dataValida(a, Number(m[3]), Number(m[2]))
    return d === null ? null : !m[4] && d < hoje ? dataValida(ano + 1, Number(m[3]), Number(m[2])) : d
  })
  acha(`\\b(?:dia )?(\\d{1,2}|primeiro)[ºo°]? de (${MES})(?: de (\\d{4}))?\\b`, (m) => {
    const dd = m[2] === 'primeiro' ? 1 : Number(m[2]), mm = MESES.indexOf(m[3]) + 1, d = dataValida(m[4] ? Number(m[4]) : ano, mm, dd)
    return d === null ? null : !m[4] && d < hoje ? dataValida(ano + 1, mm, dd) : d
  })
  acha('\\bdia (\\d{1,2}|primeiro)\\b(?! dias?)', (m) => {
    const dd = m[2] === 'primeiro' ? 1 : Number(m[2]); if (dd < 1 || dd > 31) return null
    for (let k = 0; k < 3; k++) { const d = dataValida(ano + Math.floor((mes - 1 + k) / 12), ((mes - 1 + k) % 12) + 1, dd); if (d !== null && d >= hoje) return d }
    return null
  })
  acha(`(${SEMANA.join('|')})(-feira| feira)?( que vem| agora)?\\b${DEPOIS}`, (m) => { const d = (SEMANA.indexOf(m[2]) - ((hoje + 4) % 7) + 7) % 7; return hoje + (d || 7) })
  acha('(?:fim|final) do mes\\b', () => dataValida(ano + (mes === 12 ? 1 : 0), (mes % 12) + 1, 1)! - 1)
  acha('(?:fim|final) do ano\\b', () => dataValida(ano, 12, 31))
  acha(`\\bate (?:o (?:fim|final) de )?(${MES})\\b`, (m) => { const mm = MESES.indexOf(m[2]) + 1, a = ano + (mm < mes ? 1 : 0); return dataValida(a + (mm === 12 ? 1 : 0), (mm % 12) + 1, 1)! - 1 })
  // "depois do carnaval", "até o Natal": só com essas palavras na frente; "a decoração de Natal" é assunto
  acha('\\b(antes|depois|ate)(?: d?[oea])? (carnaval|pascoa|sao joao|natal|ano novo)\\b', (m) => {
    const passo = m[2] === 'antes' ? -1 : m[2] === 'depois' ? 1 : 0, em = (a: number) => (FESTA[m[3]]?.(a) ?? pascoa(a) - (m[3] === 'carnaval' ? 47 : 0)) + passo
    return em(ano) >= hoje ? em(ano) : em(ano + 1)
  })
  acha('(?:semana que vem|proxima semana)\\b', () => { vaga = true; return hoje - ((hoje + 3) % 7) + 11 })
  acha('(?:fim|final) da semana\\b', () => { vaga = true; const s = (hoje + 3) % 7; return hoje + (s <= 4 ? 4 - s : 11 - s) })

  // "reservar para o dia 20 até segunda": o prazo é o do "até"; o outro dia é do assunto
  if (!comDe && !exato && new Set(dias).size > 1 && comAte.length === 1) { const [q, k] = comAte[0], x = trechos[k]; dias.splice(0, dias.length, q); trechos.splice(0, trechos.length, x) }

  const horas: [number, number][] = []
  const achaH = (re: string, faz: (m: RegExpMatchArray) => [number, number] | null) => {
    for (const m of [...b.matchAll(new RegExp(re, 'g'))]) {
      const h = faz(m); if (!h || h[0] > 23 || h[1] > 59) continue
      horas.push(h); trechos.push([m.index!, m.index! + m[0].length]); b = b.slice(0, m.index) + '\u0001'.repeat(m[0].length) + b.slice(m.index! + m[0].length)
    }
  }
  // "as 14 geladeiras" não é hora; "às 14" é
  const asCoisas = (m: RegExpMatchArray) => !/^\s*(?:até\s+|ate\s+)?à/i.test(texto.slice(m.index!)) && !new RegExp(`^${DEPOIS}`).test(b.slice(m.index! + m[0].length))
  const PERIODO = '(?:\\s*(?:da|de|pela|a)\\s+(manha|tarde|noite)\\b)?', certa = (h: number, p?: string): number => (p === 'manha' ? h : p ? (h < 12 ? h + 12 : h) : h >= 1 && h < 7 ? h + 12 : h)
  achaH('(?:\\b(?:ate|as|ao|a|pelo|pro)\\s+){0,2}\\bmeio[- ]dia(?: e meia)?\\b', (m) => [12, /meia/.test(m[0]) ? 30 : 0])
  achaH(`(?:\\b(?:ate|as|pelas|a partir das|la pelas)\\s+){0,2}\\b(\\d{1,2})\\s?(?:horas?|hs|hrs|h|:)\\s?(\\d{2})?(?:min)?\\b${PERIODO}`, (m) => [Number(m[1]) === 6 && !m[3] ? 6 : certa(Number(m[1]), m[3]), Number(m[2] ?? 0)])
  achaH(`(?:\\bate\\s+)?\\b(?:as|pelas)\\s+(${N})(?:\\s+horas?)?(?:\\s+e\\s+(meia|quinze|trinta))?\\b(?![/%])${PERIODO}`, (m) => (num(m[1]) > 23 || asCoisas(m) ? null : [certa(num(m[1]), m[3]), m[2] === 'quinze' ? 15 : m[2] ? 30 : 0]))
  if (!horas.length) achaH(`\\b(\\d{1,2}|${N}) e (meia|quinze)\\b${PERIODO}`, (m) => (num(m[1]) > 23 || !num(m[1]) ? null : [certa(num(m[1]), m[3] ?? m[4]), m[0].includes('quinze') ? 15 : 30]))
  if (!horas.length) achaH('\\b(?:bem )?cedo\\b', () => [8, 0])
  if (!horas.length) achaH('\\b(?:logo )?depois do almoco\\b', () => [14, 0])
  if (!horas.length) achaH('\\b(?:de|pela|a|na|no periodo da|durante a)\\s+(manha|tarde|noite)\\b', (m) => [m[1] === 'manha' ? 9 : m[1] === 'tarde' ? 15 : 19, 0])

  if (mesQueVem && !(dias.length === 1 && comAte.length === 1)) confuso = true
  if (new Set(dias).size > 1 || horas.length > 1 || (exato && (dias.length || horas.length))) confuso = true
  const h = horas[0], temDia = dias.length > 0 || exato > 0
  let em = exato
  if (!em && dias.length) em = doDia(dias[0], h ? h[0] : horaPadrao, h ? h[1] : 0)
  else if (!em && h) { em = doDia(hoje, h[0], h[1]); if (em <= agora) em += DIA }
  // "hoje" depois da hora padrão: vale até o fim do dia
  if (em && em <= agora && dias[0] === hoje && !h) em = doDia(hoje, 23, 59)
  return { quando: em > agora ? em : 0, dia: exato ? diaDe(exato) : dias[0], temDia, temHora: Boolean(h) || exato > 0, vaga, trechos, confuso: confuso || (em > 0 && em <= agora) }
}

/* ------------------------------------------------------------------ Pessoas */
export type Gente = { id: string; nome: string; tipo?: string; setor_nome?: string; org_nome?: string; usuario?: string }
export type Achada = { m: Gente; trecho: Trecho; /** a palavra que vem antes: "para", "com", "do"... */ antes: string }
export type Pessoas = { achadas: Achada[]; /** duas pessoas servem */ duvida?: { nome: string; opcoes: Gente[]; trecho: Trecho; antes: string } }
const som = (t: string) => base(t).replace(/ph/g, 'f').replace(/th/g, 't').replace(/y/g, 'i').replace(/w/g, 'v').replace(/z/g, 's').replace(/k/g, 'c').replace(/([a-z])\1+/g, '$1')
const LIGA = new Set(['de', 'da', 'do', 'dos', 'das'])
/** Só depois destas palavras um nome é gente: "creche Ana Maria" não é a Ana. */
const MARCA = new Set(['', ',', 'para', 'pra', 'pro', 'ao', 'aos', 'a', 'o', 'os', 'as', 'do', 'da', 'de', 'com', 'e', 'que', 'pelo', 'pela', 'no', 'na', 'cobra', 'cobrar', 'cobre', 'pede', 'peca', 'pedir', 'manda', 'mande', 'mandar', 'avisa', 'avise', 'avisar', 'fala', 'diz', 'chama', 'chame', 'convida', 'convide', 'convidar', 'dona', 'seu', 'sr', 'sra', 'senhor', 'senhora', 'dr', 'dra', 'doutor', 'doutora', 'secretario', 'secretaria', 'mais', 'tambem', 'tarefa', 'comando', 'esta', 'estao', 'quero', 'por', 'responsavel', 'timi'])
const TRATO = /^(?:o|a|os|as|ao|dona|seu|sr|sra|senhor|senhora|dr|dra|doutor|doutora)$/

export function lerPessoas(texto: string, lista: Gente[], fora: Trecho[] = []): Pessoas {
  const b = base(texto), ws = [...b.matchAll(/@?[a-z0-9][a-z0-9._]*[a-z0-9]|[a-z0-9]|,/g)].map((m) => ({ t: m[0], a: m.index!, b: m.index! + m[0].length })).filter((w) => !fora.some(([x, y]) => w.a < y && w.b > x))
  const gente = lista.map((m) => ({ m, n: som(m.nome).split(/[^a-z0-9]+/).filter((x) => x && !LIGA.has(x)) })), r: Pessoas = { achadas: [] }
  const marca = (m: Gente[], nome: string, i: number, fim: number) => {
    // o começo do trecho pega o tratamento e a preposição: "para o seu Carlos"
    let k = i; while (k > 0 && TRATO.test(ws[k - 1].t)) k--
    const antes = ws[k - 1]?.t ?? '', trecho: Trecho = [ws[k].a, ws[fim].b]
    if (m.length === 1) { if (!r.achadas.some((x) => x.m.id === m[0].id)) r.achadas.push({ m: m[0], trecho, antes }) } else if (!r.duvida) r.duvida = { nome, opcoes: m.slice(0, 6), trecho, antes }
  }
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i], ant = ws[i - 1]?.t ?? ''
    if (w.t.startsWith('@')) { const u = lista.filter((m) => m.usuario && base(m.usuario) === w.t.slice(1)); if (u.length) marca(u, w.t, i, i); continue }
    if (!MARCA.has(ant) && i > 0) continue
    // cargo: "o secretário de Saúde", "a chefe do almoxarifado", "o setor de Obras"
    const cargo = /^(secretari[oa]|prefeit[oa]|governador[a]?|vice|chefe|diretora?|responsavel|coordenadora?|setor|equipe|pessoal)$/.exec(w.t)?.[1]
    if (cargo) {
      let j = i + 1; while (j < ws.length && (LIGA.has(ws[j].t) || /^(?:setor|municipal|estadual|departamento|diretoria)$/.test(ws[j].t))) j++
      const area = j > i + 1 && ws[j] && ws[j].t.length > 3 ? ws[j].t.replace(/s$/, '') : ''
      const topo = /^secretari/.test(cargo) ? 'secretario' : /^(?:prefeit|governador)/.test(cargo) ? 'prefeito' : cargo === 'vice' ? 'vice_prefeito' : ''
      const l = lista.filter((m) => (topo ? m.tipo === topo && (!area || topo !== 'secretario' || base(m.org_nome ?? '').includes(area)) : Boolean(area) && base(m.setor_nome ?? '').includes(area)))
      if (l.length) { marca(l, texto.slice(w.a, ws[area ? j : i].b), i, area ? j : i); i = area ? j : i }
      continue
    }
    if (w.t.length < 3) continue
    let l = gente.filter((g) => g.n[0] === som(w.t)); if (!l.length) continue
    let fim = i
    for (let j = i + 1; j < ws.length; j++) {
      if (LIGA.has(ws[j].t) && ws[j + 1]) continue
      const s = som(ws[j].t), mais = l.filter((g) => g.n.slice(1).includes(s))
      if (!mais.length) break
      l = mais; fim = j
    }
    // nome inteiro igual vence quem tem mais sobrenomes
    marca(l.map((g) => g.m), texto.slice(w.a, ws[fim].b), i, fim); i = fim
  }
  return r
}

export type Urgencia = { nivel: 'normal' | 'media' | 'urgente'; trechos: Trecho[] }
export function lerUrgencia(texto: string): Urgencia {
  const b = base(texto), t: Trecho[] = []
  if (/\b(?:nao|sem) (?:e |eh |tem |ha )?(?:muita )?(?:urgente|urgencia|pressa)\b/.test(b)) { const m = /[,.]?\s*\b(?:nao|sem) (?:e |eh |tem |ha )?(?:muita )?(?:urgente|urgencia|pressa)\b/.exec(b)!; return { nivel: 'normal', trechos: [[m.index, m.index + m[0].length]] } }
  const pega = (re: RegExp) => { for (const m of b.matchAll(re)) t.push([m.index!, m.index! + m[0].length]); return t.length > 0 }
  if (pega(/[,.]?\s*\b(?:e |eh |isso e |com |em |de |em carater de )?(?:muito |super |maxima )?(?:urgente|urgentissimo|urgencia|imediatamente|agora mesmo|o quanto antes|o mais rapido possivel)\b/g)) return { nivel: 'urgente', trechos: t }
  if (pega(/[,.]\s*(?:e |eh |isso e |com )?(?:muito |alta )?(?:importante|prioridade|prioritario)\b|\b(?:com|e) (?:alta )?prioridade\b|\be (?:muito )?importante\s*$/g)) return { nivel: 'media', trechos: t }
  return { nivel: 'normal', trechos: [] }
}

/* ------------------------------------------------------------------ Assunto */
const RUIDO = new Set(('a o as os um uma uns umas de da do das dos em no na nos nas para pra pro por pelo pela pelos pelas com sem e ou que se me te mim eu ele ela eles elas voce meu minha quem meus minhas seu sua seus suas dele dela esse essa este esta isso isto aquele aquela aquilo ao aos ja la ai aqui hoje agora ainda la tudo todo toda todos todas algum alguma alguns algumas qualquer mais muito favor por timi oi ola'
  + ' comando comandos tarefa tarefas demanda demandas cartao cartoes pedido pedidos monitoramento monitoramentos obra obras projeto projetos lembrete lembretes reuniao reunioes coisa coisas item itens assunto trabalho sobre sera foi esta estao ta tao sao ser estar tem ter ver andamento situacao pessoa pessoas equipe chefe atrasado atrasados atrasada atrasadas urgente urgentes aberto abertos aberta abertas pendente pendentes').split(' '))
export const palavras = (t: string) => base(t).split(/[^a-z0-9]+/).filter((w) => (w.length > 2 || /^\d+$/.test(w)) && !RUIDO.has(w))
const raiz = (w: string) => (w.length <= 4 ? w.replace(/s$/, '') : w.replace(/(?:oes|aes|ao)$/, 'a').replace(/(?:s|es)$/, '').replace(/[aeo]$/, ''))
/** Os cartões em que TODAS as palavras ditas aparecem no título. Um título igual ao dito vence os outros. */
export function peloAssunto<T>(l: T[], dito: string, titulo: (x: T) => string): T[] {
  const ps = palavras(dito).map((w) => raiz(w).replace(/(?<=[a-z]{4})[ai]mento?$/, '')); if (!ps.length) return []
  const bate = l.filter((x) => { const ts = base(titulo(x)).split(/[^a-z0-9]+/).filter(Boolean); return ps.every((p) => ts.some((w) => w === p || raiz(w) === p || (p.length >= 4 && w.startsWith(p)))) })
  const igual = bate.filter((x) => palavras(titulo(x)).length === ps.length)
  return igual.length ? igual : bate
}
