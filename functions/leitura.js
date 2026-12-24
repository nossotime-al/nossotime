/*
 * Leitura dos dados públicos (dono 23/12, Modelo A "Frase primeiro"): o que está acontecendo, o que mudou e, se nada mudar,
 * aonde o número chega. É CONTA, não é texto inventado: tudo sai dos números que a coleta já guardou.
 *
 * Roda no fim da coleta (functions/coleta.js) e grava, por quadro da tela:
 *   instituicoes_extensoes/{inst}/indicadores_leitura/{quadro}            → a leitura pronta (a tela só mostra)
 *   instituicoes_extensoes/{inst}/indicadores_historico/{quadro}/{dia}    → os valores do dia, só quando algum mudou
 * O quadro é o mesmo nome da análise (functions/ia.js): 'datasus_pni', 'datasus_rx_cancer', 'educacao'...
 *
 * Regras:
 *  - só compara igual com igual (mês com o mesmo mês do ano passado, ano com ano, cobertura acumulada com a mesma conta);
 *  - previsão só sai com histórico suficiente e com ritmo claro; senão diz por que não dá para prever;
 *  - último ano que ainda recebe registro (parcial) não vira "caiu";
 *  - fonte nova entra em LEITURAS. A que não estiver aqui segue com a página de sempre.
 */
const { numeroDeFora, paraQuem } = require('./dono-do-assunto')
const admin = { database: () => require('firebase-admin').database() } // carrega só quando usa (as travas testam sem o banco)

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const ehNum = (v) => typeof v === 'number' && Number.isFinite(v)
const r1 = (v) => Math.round(v * 10) / 10
const semAc = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const chave = (t) => semAc(t).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60) || 'x'
const lista = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []).filter(Boolean)
/** "2026-10" ou "202610" → "outubro de 2026" */
const mesRef = (m) => { const x = String(m || '').match(/^(\d{4})-?(\d\d)$/); return x && MESES[Number(x[2]) - 1] ? `${MESES[Number(x[2]) - 1]} de ${x[1]}` : String(m || '') }

/** Número como a pessoa lê: 78,4% · R$ 1,2 mi · 5,6 · 12.345 */
function fmt(v, u = '', casas) {
  if (!ehNum(v)) return '-'
  if (u === 'R$' || u === 'US$') {
    const a = Math.abs(v)
    if (a >= 1e9) return `${u} ${(v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} bi`
    if (a >= 1e6) return `${u} ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
    return `${u} ${v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`
  }
  const c = casas ?? (u === '%' || u === 'nota' ? 1 : 0)
  const n = v.toLocaleString('pt-BR', { maximumFractionDigits: c })
  return u === '%' ? `${n}%` : n
}
/** Diferença como a pessoa lê: porcentagem muda em pontos; quantidade muda em % */
function fmtDif(de, para, u) {
  const d = para - de
  if (u === '%') { const p = r1(Math.abs(d)); return `${p.toLocaleString('pt-BR')} ${p < 2 ? 'ponto' : 'pontos'}` }
  if (u === 'nota') return r1(Math.abs(d)).toLocaleString('pt-BR')
  if (!de) return fmt(Math.abs(d), u)
  const p = Math.abs(d / de) * 100
  return `${p.toLocaleString('pt-BR', { maximumFractionDigits: p < 10 ? 1 : 0 })}%`
}

/** "em outubro de 2026", "na semana 40", "no mesmo mês do ano passado" */
const em = (ref) => { const t = String(ref); return /^(semana|média)/.test(t) ? `na ${t}` : /^mesmo|^fim de|^fim do|^\d+º (bi|tri|quadri)/.test(t) ? `no ${t}` : /^12 meses/.test(t) ? `nos ${t}` : t === 'agora' ? 'agora' : `em ${t}` }

/** Reta que melhor passa pelos pontos: { passo por período, r2 (0 a 1: quanto o ritmo é claro) } */
function ritmo(vs) {
  const n = vs.length, mx = (n - 1) / 2, my = vs.reduce((t, v) => t + v, 0) / n
  let sxy = 0, sxx = 0, syy = 0
  vs.forEach((v, i) => { sxy += (i - mx) * (v - my); sxx += (i - mx) ** 2; syy += (v - my) ** 2 })
  return { passo: sxx ? sxy / sxx : 0, r2: syy ? (sxy * sxy) / (sxx * syy) : 0 }
}
const PASSOS = { ano: { min: 4, usa: 6, frente: 1, nome: 'anos' }, mes: { min: 6, usa: 6, frente: 3, nome: 'meses' }, semana: { min: 6, usa: 6, frente: 4, nome: 'semanas' } }
function prever(x) {
  if (x.prev) return x.prev
  if (x.parcial) return { motivo: 'O último período ainda recebe registros, então a conta sairia errada.' }
  if (x.sazonal) return { motivo: 'Este número sobe e desce com a época do ano. Prever pelos últimos meses enganaria.' }
  const p = PASSOS[x.passo]
  const s = (x.serie || []).filter((y) => ehNum(y.v))
  if (!p || s.length < p.min) return { motivo: 'Ainda não há histórico suficiente para prever. Ele cresce a cada coleta.' }
  const vs = s.slice(-p.usa).map((y) => y.v)
  const { passo, r2 } = ritmo(vs)
  if (r2 < 0.6) return { motivo: `Nos últimos ${vs.length} ${p.nome} o número subiu e desceu, sem ritmo claro para prever.` }
  let v = vs[vs.length - 1] + passo * p.frente
  if (v < 0) v = 0
  if (x.u === '%' && v > 100) v = 100
  const quando = x.passo === 'ano' ? `em ${Number(s[s.length - 1].t) + 1}` : `daqui a ${p.frente} ${p.nome}`
  return { v: r1(v), quando, base: `Ritmo dos últimos ${vs.length} ${p.nome}: ${passo < 0 ? 'cai' : 'sobe'} ${fmtRitmo(Math.abs(passo), x.u, x.casas)} por ${x.passo === 'mes' ? 'mês' : x.passo}.` }
}
const fmtRitmo = (v, u, casas) => (u === '%' ? `${v < 1 ? v.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : r1(v).toLocaleString('pt-BR')} ${v < 2 ? 'ponto' : 'pontos'}` : fmt(v, u, casas ?? (v < 10 ? 1 : 0)))

/**
 * Desde quando o número está parado: o trecho final da história em que ele quase não saiu do valor de hoje (meio ponto na
 * porcentagem, 0,1 na nota, 1% na quantidade). Só fala em parado com pelo menos 6 meses ou 4 anos; semana e época do ano ficam fora.
 */
const PARADO = { mes: 6, ano: 4 }
function paradoDesde(x, s) {
  if (!PARADO[x.passo] || x.sazonal || x.parcial || s.length < PARADO[x.passo]) return null
  const v = s[s.length - 1].v, folga = x.u === '%' ? 0.5 : x.u === 'nota' ? 0.1 : Math.abs(v) * 0.01
  let i = s.length - 1
  while (i > 0 && Math.abs(s[i - 1].v - v) <= folga) i--
  return s.length - i >= PARADO[x.passo] ? { ref: String(s[i].ref || s[i].t), inicio: i === 0 } : null
}
/** A explicação que abre no toque (dono 23/12, Modelo B): uma palavra que diz o rumo e uma frase curta. Sem nada a dizer, não existe. */
function curtaDe({ x, antes, mudou, incerta, piorou, melhorou, fura, parado, prev }) {
  const meta = temMetaTexto(x, fura)
  if (mudou && !incerta) {
    const rumo = ehNum(prev.v) && prev.v !== x.valor && (prev.v > x.valor) === (mudou === 'subiu') ? ` Nesse ritmo, chega a ${fmt(prev.v, x.u, x.casas)} ${prev.quando}.` : ''
    return { tom: piorou ? 'ruim' : melhorou ? 'bom' : 'neutro', seta: mudou === 'subiu' ? 'sobe' : 'cai', forte: mudou === 'subiu' ? 'Subiu:' : 'Caiu:', resto: `estava em ${fmt(antes.v, x.u, x.casas)} ${em(antes.ref)}.${rumo}${meta}` }
  }
  // parado com a meta batida é boa notícia: sem alarme
  if (parado) return { tom: fura || (x.bom && !ehNum(x.meta)) ? 'atencao' : 'neutro', seta: 'igual', forte: 'Parado', resto: `em ${fmt(x.valor, x.u, x.casas)} desde ${parado.inicio ? 'pelo menos ' : ''}${parado.ref}.${meta}` }
  if (fura && x.diz) return { tom: 'ruim', ...x.diz }
  if (fura) return { tom: 'ruim', forte: x.bom === 'cai' ? 'Acima do limite' : 'Abaixo da meta', resto: x.bom === 'cai' ? `de ${fmt(x.meta, x.u, x.casas)}.` : `de ${fmt(x.meta, x.u, x.casas)}: faltam ${fmtDif(x.valor, x.meta, x.u === '%' || x.u === 'nota' ? x.u : '')}.` }
  if (antes && !incerta) return { tom: 'neutro', seta: 'igual', forte: 'Quase igual:', resto: `estava em ${fmt(antes.v, x.u, x.casas)} ${em(antes.ref)}.` }
  return null
}
const temMetaTexto = (x, fura) => (fura && x.bom !== 'cai' ? ` A meta é ${fmt(x.meta, x.u, x.casas)}.` : '')
/** A posição entre os outros, em frase curta (a conta é de functions/comparar.js). */
function comparaDe(p, grupo, u, casas) {
  if (!p) return null
  const cap = grupo === 'capitais'
  const onde = cap ? `entre as capitais do ${p.regiao}` : `no ${p.regiao}`
  const lider = p.lider ? ` ${cap ? 'A melhor da região' : 'O melhor da região'}: ${p.lider}, com ${fmt(u === '%' ? Math.min(100, p.lider_v) : p.lider_v, u, casas)}.` : ''
  const br = p.piores === 0 && p.br > 1 ? 'último' : `${p.br}º`
  return { tom: p.ultimo ? 'ruim' : p.reg === 1 ? 'bom' : 'neutro', forte: p.ultimo ? `Último lugar ${onde}` : `${p.reg}º lugar ${onde}`, resto: ` e ${br} ${cap ? 'entre as do Brasil' : 'no Brasil'}.${lider}` }
}
/** Comparação que a própria fonte já traz: a posição (1º é o melhor) e a média do Brasil, do estado ou da região. Só informa: não vira alarme. */
function comparaDaFonte({ posicao: p, contra: c, valor, bom, u, casas }) {
  const lugar = p && ehNum(p.p) && p.de > 1 && p.p >= 1 && p.p <= p.de ? p : null
  const m = c && ehNum(c.v) ? c : null
  if (!lugar && !m) return null
  const mv = m && fmt(m.v, u, casas), igual = m && mv === fmt(valor, u, casas)
  const lado = !m || igual || !bom ? null : (valor > m.v) === (bom === 'sobe') ? 'melhor' : 'pior'
  const frase = !m ? '' : igual ? `Igual a ${m.nome.replace(/^a /, 'à ')}` : lado ? `${lado === 'melhor' ? 'Melhor' : 'Pior'} que ${m.nome}` : `${m.nome.charAt(0).toUpperCase()}${m.nome.slice(1)}`
  if (!lugar) return { tom: lado === 'melhor' ? 'bom' : lado === 'pior' ? 'atencao' : 'neutro', forte: frase, resto: igual ? '.' : lado ? `, que é ${mv}.` : ` é ${mv}.` }
  return { tom: lugar.p === lugar.de ? 'ruim' : lugar.p === 1 ? 'bom' : lado === 'pior' ? 'atencao' : 'neutro', forte: lugar.p === lugar.de ? `Último lugar ${lugar.onde}` : `${lugar.p}º lugar ${lugar.onde}`, resto: `${lugar.p === lugar.de ? '' : `, de ${lugar.de}`}.${m && !igual && lado ? ` ${frase}, que é ${mv}.` : ''}` }
}
/** Põe a comparação nos números da leitura. Ser o último da região pede atenção, mesmo com o número parado. */
function comComparacao(l, quadro, comp, lugar) {
  const ns = comp && comp.numeros && comp.numeros[quadro]
  if (!ns || !lugar || String(comp.local_codigo || lugar.codigo) !== String(lugar.codigo)) return l
  const { posicao } = require('./comparar')
  const numeros = l.numeros.map((n) => {
    const c = ns[n.id]
    if (!c || mesRef(c.ref) !== String(n.ref || '')) return n
    const p = posicao(c, comp.grupo, String(lugar.codigo), n), compara = comparaDe(p, comp.grupo, n.u, n.casas)
    if (!compara) return n
    return { ...n, compara, ...(p.ultimo ? { peso: n.peso + 40, situacao: n.situacao === 'ruim' ? 'ruim' : 'atencao' } : {}) }
  }).sort((a, b) => b.peso - a.peso)
  return { ...l, numeros }
}

/**
 * Fecha um número: antes, frase, situação, previsão e o peso (o maior peso vira a frase do topo).
 * x = { id, nome, valor, u, casas, bom: 'sobe'|'cai'|null, meta, ref, serie:[{t,v}], passo, antes:{v,ref}, fora, sazonal, parcial, a }
 * a: artigo para a frase ("A vacina BCG", "O IDEB..."); sem ele usa só o nome.
 */
function fechar(x) {
  if (!ehNum(x.valor)) return null
  const s = (x.serie || []).filter((y) => y && ehNum(y.v))
  let antes = x.antes && ehNum(x.antes.v) ? x.antes : null
  if (!antes && !x.sazonal && s.length > 1) antes = { v: s[s.length - 2].v, ref: String(s[s.length - 2].ref || s[s.length - 2].t) }
  const nome = x.a || `${x.u === '%' ? 'A taxa de' : 'O número de'} ${x.nome.charAt(0).toLowerCase()}${x.nome.slice(1)}`
  const v = fmt(x.valor, x.u, x.casas)
  const temMeta = ehNum(x.meta)
  const bom = x.bom || null
  const fura = temMeta && (bom === 'cai' ? x.valor > x.meta : x.valor < x.meta)
  const dif = antes ? x.valor - antes.v : 0
  const rel = antes ? (x.u === '%' ? Math.abs(dif) * 4 : x.u === 'nota' ? Math.abs(dif) * 25 : antes.v ? Math.abs(dif / antes.v) * 100 : 0) : 0
  const mudou = antes && rel >= 3 ? (dif > 0 ? 'subiu' : 'caiu') : null
  // ano que ainda recebe registro: queda não quer dizer nada
  const incerta = x.parcial && mudou === 'caiu'
  const piorou = Boolean(mudou && bom && !incerta && (mudou === 'subiu') !== (bom === 'sobe'))
  const melhorou = Boolean(mudou && bom && !incerta && !piorou)
  let frase
  if (fura) {
    const falta = fmtDif(x.valor, x.meta, x.u === '%' || x.u === 'nota' ? x.u : '')
    frase = bom === 'cai' ? `${nome} está em ${v}, acima do limite de ${fmt(x.meta, x.u, x.casas)}` : `${nome} está em ${v} e a meta é ${fmt(x.meta, x.u, x.casas)}: faltam ${falta}`
    if (piorou) frase += `, e ${mudou} ${fmtDif(antes.v, x.valor, x.u)} desde ${antes.ref}`
  } else if (mudou && !incerta) {
    frase = `${nome} ${mudou} ${fmtDif(antes.v, x.valor, x.u)}: de ${fmt(antes.v, x.u, x.casas)} ${em(antes.ref)} para ${v}${x.ref ? ` ${em(x.ref)}` : ''}`
  } else if (temMeta) frase = `${nome} está em ${v}, ${bom === 'cai' ? `dentro do limite de ${fmt(x.meta, x.u, x.casas)}` : `com a meta de ${fmt(x.meta, x.u, x.casas)} alcançada`}`
  else if (antes && !incerta) frase = `${nome} ficou estável em ${v}${x.ref ? ` ${em(x.ref)}` : ''}`
  else frase = `${nome} está em ${v}${x.ref ? ` (dado de ${x.ref})` : ''}`
  const situacao = fura || (piorou && (x.fora || rel >= 10)) ? 'ruim' : piorou || x.fora ? 'atencao' : melhorou || temMeta ? 'bom' : 'neutro'
  const peso = Math.round((fura ? 100 + Math.min(100, (Math.abs(x.valor - x.meta) / (Math.abs(x.meta) || 1)) * 100) : 0) + (piorou ? Math.min(60, rel) : 0) + (x.fora ? 25 : 0) + (melhorou ? -5 : 0))
  const prev = prever({ ...x, serie: s })
  const daFonte = comparaDaFonte(x)
  const curta = curtaDe({ x, antes, mudou, incerta, piorou, melhorou, fura, parado: mudou ? null : paradoDesde(x, s), prev })
  return {
    id: chave(x.id), nome: x.nome, valor: x.valor, mostra: v, ...(x.u ? { u: x.u } : {}), ...(ehNum(x.casas) ? { casas: x.casas } : {}), ...(bom ? { bom } : {}),
    ...(temMeta ? { meta: x.meta, meta_mostra: fmt(x.meta, x.u, x.casas), falta: fura } : {}), ...(x.ref ? { ref: String(x.ref) } : {}),
    ...(antes ? { antes: { v: antes.v, mostra: fmt(antes.v, x.u, x.casas), ref: String(antes.ref) } } : {}),
    ...(mudou && !incerta ? { mudou, dif: fmtDif(antes.v, x.valor, x.u) } : {}),
    ...(s.length > 1 ? { serie: s.slice(-24).map((y) => ({ t: String(y.t), v: y.v })) } : {}),
    prev: ehNum(prev.v) ? { ...prev, mostra: fmt(prev.v, x.u, x.casas) } : prev,
    ...(x.nota ? { nota: x.nota } : {}), ...(x.parcial ? { parcial: true } : {}), ...(x.alias ? { alias: x.alias } : {}), ...(x.setor ? { setor: x.setor } : {}),
    frase: frase + '.', ...(curta ? { curta } : {}), ...(daFonte ? { compara: daFonte } : {}), situacao, peso, como: nome, ...(x.sazonal ? { sazonal: true } : {}),
  }
}

/* ------------------------------------------------------------------ Saúde */
/** Mesmo mês do ano passado numa série mensal [{mes:'2026-10', n}] */
const anoAntes = (serie, mes) => { const m = String(mes || '').match(/^(\d{4})(-?)(\d\d)$/); const a = m && serie.find((y) => String(y.mes) === `${m[1] - 1}${m[2]}${m[3]}`); return a && ehNum(a.n) ? { v: a.n, ref: mesRef(a.mes) } : null }
/** Série por ano [{ano, n}] que ainda recebe registro no último ano */
const porAno = (serie, campo = 'n') => lista(serie).filter((y) => y.ano && ehNum(y[campo])).map((y) => ({ t: String(y.ano), v: y[campo] }))
const ultimo = (s) => s[s.length - 1]
const fimDe = (p) => (p && p.ate ? (/^\d{4}-\d\d$/.test(String(p.ate)) ? mesRef(p.ate) : String(p.ate)) : '')

function lerPni({ pni: d }, extra = {}) {
  if (!d || !d.cobertura) return []
  const { VACINAS } = require('./pni')
  const pop = d.populacao_alvo || {}
  const lidos = lista(d.meses_lidos).map(Number)
  const meses = Object.entries(extra.pni_meses || {}).filter(([k, m]) => k.startsWith(String(d.ano)) && m && m.alvo && lidos.includes(Number(k.slice(5)))).sort()
  const completo = lidos.length > 0 && meses.length === lidos.length
  const ref = d.ate_mes ? `${MESES[d.ate_mes - 1]} de ${d.ano}` : String(d.ano || '')
  return Object.entries(d.cobertura).filter(([, c]) => c && ehNum(c.cobertura)).map(([id, c]) => {
    const vac = VACINAS.find((k) => k.id === id)
    const base = vac && Number(Array.isArray(pop) ? pop[vac.idade] : pop[String(vac.idade)])
    let serie = [], prev = { motivo: 'Ainda não há histórico suficiente para prever. Ele cresce a cada coleta.' }, nota
    if (base > 0 && completo) {
      let soma = 0
      const porMes = meses.map(([k, m]) => ({ k, n: Number(m.alvo[id]) || 0 }))
      serie = porMes.map(({ k, n }, i) => { soma += n; return { t: `${k.slice(5)}/${k.slice(2, 4)}`, ref: mesRef(k), v: r1((soma / (base * ((i + 1) / 12))) * 100) } })
      // a conta tem de bater com a do robô; se não bater, não mostra história errada
      if (Math.abs(ultimo(serie).v - c.cobertura) > 0.3) serie = []
      // o primeiro mês sozinho oscila demais para contar como história
      else if (serie.length > 2) serie = serie.slice(1)
      const faltam = 12 - meses.length
      if (serie.length && porMes.length >= 3 && faltam > 0 && d.ate_mes === lidos.length) {
        const media = porMes.slice(-3).reduce((t, y) => t + y.n, 0) / 3
        const fim = r1(((soma + media * faltam) / base) * 100)
        const precisa = Math.ceil(((c.meta / 100) * base - soma) / faltam)
        prev = { v: fim, quando: `em dezembro de ${d.ano}`, base: `Média dos últimos 3 meses: ${fmt(Math.round(media))} doses por mês.` }
        if (precisa > media && fim < c.meta) nota = `Para chegar à meta de ${c.meta}%: ${fmt(precisa)} doses por mês até dezembro.`
      } else if (serie.length && !faltam) prev = { motivo: 'O ano fechou. A previsão volta com os primeiros meses do ano novo.' }
    }
    return { id, nome: c.nome, a: `A vacina ${c.nome}`, valor: c.cobertura, u: '%', bom: 'sobe', meta: c.meta, ref, serie, passo: 'mes', prev, nota, setor: 'imuniz|vacin|epidemi|vigil' }
  })
}

const LEITURAS = {
  datasus_pni: { fontes: ['pni'], extra: ['pni_meses'], fonte: 'SI-PNI, Ministério da Saúde', plural: 'vacinas', ler: lerPni },
  datasus_sinan: { fontes: ['sinan'], fonte: 'InfoDengue e SINAN', plural: 'doenças', ler: ({ sinan: d }) => Object.entries((d && d.doencas) || {}).filter(([, x]) => x && x.serie && x.ultima).map(([id, x]) => {
    const sem = lista(x.semanas).map((y) => ({ t: `${Number(String(y.se).slice(4))}/${String(y.se).slice(2, 4)}`, ref: `semana ${Number(String(y.se).slice(4))}`, v: Math.max(y.casos || 0, y.est || 0) }))
    const media = x.media_ano_anterior
    return { id, nome: x.nome, a: `O número de casos de ${x.nome.toLowerCase()}`, valor: x.ultima.valor, bom: 'cai', ref: `semana ${x.ultima.semana} de ${x.ultima.ano}`, serie: sem, passo: 'semana', fora: Boolean(x.acima),
      antes: ehNum(media) && media > 0 ? { v: r1(media), ref: `média por semana de ${x.ultima.ano - 1}` } : null, casas: 0, setor: 'epidemi|vigil|endemi|zoono' }
  }) },
  datasus_sih: { fontes: ['sih'], fonte: 'SIH/SUS, DATASUS', plural: 'causas', ler: ({ sih: d }) => {
    const u = d && d.ultimo, p = d && d.mesmo_mes_ano_passado
    if (!u) return []
    const ref = u.mes_rotulo || mesRef(u.mes), rp = p ? p.mes_rotulo || mesRef(p.mes) : ''
    const s = (k) => lista(d.serie).filter((m) => ehNum(m[k])).map((m) => ({ t: m.mes, v: m[k] }))
    const setor = 'hospital|regula|urg|media e alta'
    return [
      { id: 'internacoes', nome: 'Internações', a: 'O número de internações', alias: ['internacoes no mes'], valor: u.internacoes, ref, sazonal: true, serie: s('internacoes'), antes: p && { v: p.internacoes, ref: rp }, setor },
      { id: 'mortes', nome: 'Mortes nas internações', a: 'A taxa de mortes nas internações', alias: ['taxa de mortalidade', 'mortalidade', 'morreram'], valor: u.taxa_mortalidade, u: '%', bom: 'cai', ref, sazonal: true, fora: Boolean(d.mortalidade_acima), serie: s('taxa_mortalidade'), antes: p && { v: p.taxa_mortalidade, ref: rp }, setor },
      { id: 'dias', nome: 'Dias de internação', a: 'A média de dias de internação', alias: ['dias em media', 'media de dias'], valor: u.media_dias, casas: 1, bom: 'cai', ref, sazonal: true, serie: s('media_dias'), antes: p && { v: p.media_dias, ref: rp }, setor },
      { id: 'valor', nome: 'Valor pago pelo SUS', a: 'O valor pago pelo SUS nas internações', valor: u.valor_total, u: 'R$', ref, sazonal: true, serie: s('valor_total'), antes: p && { v: p.valor_total, ref: rp }, setor },
      ...lista(d.causas).map((c) => ({ id: `causa_${chave(c.nome)}`, nome: c.nome, a: `O número de internações por ${c.nome.toLowerCase()}`, valor: c.ultimo, bom: 'cai', ref, fora: Boolean(c.acima), sazonal: true, antes: ehNum(c.media) && c.media > 0 ? { v: c.media, ref: 'média dos meses anteriores' } : null, casas: 0, setor })),
    ]
  } },
  datasus_sia: { fontes: ['sia'], fonte: 'SIA/SUS, DATASUS', plural: 'grupos de atendimento', ler: ({ sia: d }) => {
    const vistos = new Set()
    return [...lista(d && d.principais), ...lista(d && d.grupos)].filter((g) => g.codigo && !vistos.has(g.codigo) && vistos.add(g.codigo)).map((g) => ({
      id: `g_${g.codigo}`, nome: g.nome, a: `A quantidade de ${g.nome.charAt(0).toLowerCase()}${g.nome.slice(1)}`, valor: g.ultimo, bom: 'sobe', ref: d.mes_rotulo || mesRef(d.mes), sazonal: true, fora: g.fora === 'abaixo',
      serie: lista(g.serie).map((y) => ({ t: y.mes, v: y.n })), antes: ehNum(g.ano_passado) ? { v: g.ano_passado, ref: d.ano_passado_rotulo || 'mesmo mês do ano passado' } : null, setor: 'media e alta|ambulat|atencao|regula' }))
  } },
  datasus_sim: { fontes: ['sim'], fonte: 'SIM, DATASUS', plural: 'causas', ler: ({ sim: d }) => (!d || !d.ano ? [] : [
    { id: 'total', nome: 'Óbitos', a: 'O número de óbitos', alias: ['obitos no ano', 'total de obitos'], valor: d.total, bom: 'cai', ref: String(d.ano), parcial: true, passo: 'ano', serie: porAno(d.totais), antes: ehNum(d.total_ano_anterior) ? { v: d.total_ano_anterior, ref: String(d.ano - 1) } : null, setor: 'epidemi|vigil' },
    ...lista(d.causas).map((c) => ({ id: `causa_${chave(c.nome)}`, nome: c.nome, a: `O número de mortes por ${c.nome.toLowerCase()}`, valor: c.ultimo, bom: 'cai', ref: String(d.ano), parcial: true, fora: Boolean(c.acima), antes: ehNum(c.ano_anterior) ? { v: c.ano_anterior, ref: String(d.ano - 1) } : null, setor: 'epidemi|vigil' })),
  ]) },
  datasus_sinasc: { fontes: ['sinasc'], fonte: 'SINASC, DATASUS', plural: 'números do nascimento', ler: ({ sinasc: d }) => {
    if (!d || !d.ultimo) return []
    const s = (k) => porAno(d.serie, k).filter((y) => Number(y.t) <= d.ultimo.ano)
    return [
      { id: 'nascidos', nome: 'Nascidos vivos', a: 'O número de nascidos vivos', alias: ['nascimentos', 'nascidos'], valor: d.ultimo.nascidos, ref: String(d.ultimo.ano), parcial: true, passo: 'ano', serie: s('nascidos'), setor: 'mulher|crian|materno|atencao' },
      ...lista(d.indicadores).map((i) => ({ id: i.id, nome: i.nome, valor: i.valor, u: '%', bom: i.pior_quando === 'sobe' ? 'cai' : 'sobe', fora: Boolean(i.fora), ref: String(d.ultimo.ano), passo: 'ano', serie: s(i.id),
        antes: d.ano_anterior && ehNum(d.ano_anterior[i.id]) ? { v: d.ano_anterior[i.id], ref: String(d.ano_anterior.ano) } : null, setor: 'mulher|crian|materno|atencao' })),
    ]
  } },
  datasus_siscan: { fontes: ['siscan'], fonte: 'SISCAN, DATASUS', plural: 'exames', ler: ({ siscan: d }) => Object.values((d && d.exames) || {}).filter((e) => e && lista(e.serie).length).map((e) => {
    const s = lista(e.serie)
    return { id: e.id, nome: e.nome, a: `O número de ${e.nome.toLowerCase()}`, valor: e.ultimo ?? ultimo(s).n, bom: 'sobe', ref: e.mes_rotulo || mesRef(e.mes || ultimo(s).mes), sazonal: true, fora: Boolean(e.caiu),
      serie: s.map((y) => ({ t: y.mes, v: y.n })), antes: ehNum(e.mesmo_mes_ano_passado) ? { v: e.mesmo_mes_ano_passado, ref: 'mesmo mês do ano passado' } : anoAntes(s, e.mes || ultimo(s).mes), setor: 'mulher|cancer|onco|atencao' }
  }) },
  datasus_sisvan: { fontes: ['sisvan'], fonte: 'SISVAN, Ministério da Saúde', plural: 'números', ler: ({ sisvan: d }) => lista(d && d.ultimo && d.ultimo.faixas).flatMap((f) => {
    const a = d.anterior && lista(d.anterior.faixas).find((y) => y.id === f.id)
    return [['desnutricao', 'desnutrição ou baixo peso'], ['obesidade', 'obesidade']].map(([k, n]) => ({ id: `${f.id}_${k}`, nome: `${f.nome}: ${n}`, a: `${k === 'obesidade' ? 'A obesidade' : 'A desnutrição ou baixo peso'} em ${f.nome.toLowerCase()}`, valor: f[`${k}_pct`], u: '%', bom: 'cai', ref: String(d.ultimo.ano), passo: 'ano',
      antes: a && ehNum(a[`${k}_pct`]) ? { v: a[`${k}_pct`], ref: String(d.anterior.ano) } : null, setor: 'nutri|aliment|atencao' }))
  }) },
  datasus_cnes: { fontes: ['cnes'], fonte: 'CNES, Ministério da Saúde', plural: 'tipos de unidade', ler: ({ cnes: d }) => (!d || !ehNum(d.valor) ? [] : [
    { id: 'total', nome: 'Unidades de saúde da rede', a: 'O número de unidades de saúde da rede', alias: ['unidades da rede', 'unidades'], valor: d.valor, bom: 'sobe', setor: 'atencao|planej|administ' },
    ...Object.entries(d.por_tipo_rede || {}).filter(([, t]) => t && t.tipo).map(([k, t]) => ({ id: `tipo_${k}`, nome: t.tipo, valor: t.quantidade, bom: 'sobe', setor: 'atencao|planej|administ' })),
  ]) },
  datasus_leitos: { fontes: ['leitos'], fonte: 'CNES, Ministério da Saúde', plural: 'tipos de leito', ler: ({ leitos: d }) => (!d || !d.leitos ? [] : [
    ['existentes', 'Leitos', 'leitos existentes'], ['sus', 'Leitos do SUS', 'leitos sus'], ['uti', 'Leitos de UTI', 'leitos uti'], ['uti_sus', 'Leitos de UTI do SUS', 'uti sus'], ['uti_adulto', 'UTI adulto'], ['uti_pediatrica', 'UTI pediátrica'], ['uti_neonatal', 'UTI neonatal'],
  ].map(([k, nome, al]) => ({ id: k, nome, a: `O número de ${nome.replace(/^Leitos/, 'leitos').replace(/^UTI/, 'leitos de UTI')}`, ...(al ? { alias: [al] } : {}), valor: d.leitos[k], bom: 'sobe', ref: mesRef(d.periodo) === String(d.periodo || '') ? d.periodo : mesRef(d.periodo), setor: 'hospital|regula|media e alta' }))) },
  datasus_rx_evit: { fontes: ['rx_evitaveis'], fonte: 'SIH/SUS, DATASUS', plural: 'causas', ler: ({ rx_evitaveis: d }) => (!d ? [] : [
    { id: 'percentual', nome: 'Internações que dava para evitar', a: 'A parte das internações que dava para evitar', alias: ['das internacoes'], valor: d.percentual, u: '%', bom: 'cai', ref: fimDe(d.periodo), setor: 'atencao|basica|primaria' },
    { id: 'quantas', nome: 'Internações evitáveis', a: 'O número de internações evitáveis', alias: ['internacoes evitaveis'], valor: d.valor, bom: 'cai', ref: fimDe(d.periodo), setor: 'atencao|basica|primaria' },
    { id: 'gasto', nome: 'Valor gasto com internações evitáveis', a: 'O valor gasto com internações evitáveis', alias: ['gasto', 'valor gasto'], valor: d.valor_gasto, u: 'R$', bom: 'cai', ref: fimDe(d.periodo), setor: 'atencao|basica|primaria' },
    ...lista(d.causas).map((c) => ({ id: `causa_${chave(c.nome)}`, nome: c.nome, a: `O número de internações por ${c.nome.toLowerCase()}`, valor: c.internacoes, bom: 'cai', ref: fimDe(d.periodo), setor: 'atencao|basica|primaria' })),
  ]) },
  datasus_rx_cir: { fontes: ['rx_hospitais'], fonte: 'SIH/SUS, DATASUS', plural: 'tipos de cirurgia', ler: ({ rx_hospitais: d }) => { const c = d && d.cirurgias; return !c ? [] : [
    { id: 'eletivas', nome: 'Cirurgias marcadas', a: 'O número de cirurgias marcadas', alias: ['marcadas', 'eletivas', 'marcadas (eletivas)'], valor: c.eletivas, bom: 'sobe', ref: fimDe(c.periodo), setor: 'hospital|regula|media e alta' },
    { id: 'urgencia', nome: 'Cirurgias de urgência', a: 'O número de cirurgias de urgência', alias: ['de urgencia', 'urgencia'], valor: c.urgencia, ref: fimDe(c.periodo), setor: 'hospital|regula|media e alta' },
    { id: 'total', nome: 'Total de cirurgias', a: 'O total de cirurgias', alias: ['cirurgias'], valor: c.total, bom: 'sobe', ref: fimDe(c.periodo), setor: 'hospital|regula|media e alta' }] } },
  datasus_rx_aps: { fontes: ['rx_aps'], fonte: 'APS, Ministério da Saúde', plural: 'números', ler: ({ rx_aps: d }) => { const s = (k) => ({ passo: 'mes', serie: lista(d && d.serie).filter((y) => ehNum(y[k])).map((y) => ({ t: y.mes, ref: mesRef(y.mes), v: y[k] })) }); return !d ? [] : [
    { id: 'cobertura', nome: 'População coberta pela atenção primária', a: 'A população coberta pela atenção primária', alias: ['da populacao coberta', 'cobertura'], valor: d.valor, u: '%', bom: 'sobe', ref: mesRef(d.competencia), ...s('cobertura'), setor: 'atencao|basica|primaria|familia' },
    { id: 'esf', nome: 'Equipes de saúde da família', a: 'O número de equipes de saúde da família', alias: ['equipes de saude da familia'], valor: d.equipes && d.equipes.esf, bom: 'sobe', ref: mesRef(d.competencia), ...s('esf'), setor: 'atencao|basica|primaria|familia' },
    { id: 'acs', nome: 'Agentes comunitários de saúde', a: 'O número de agentes comunitários de saúde', alias: ['agentes comunitarios'], valor: d.acs && d.acs.ativos, bom: 'sobe', ref: mesRef(d.competencia), ...s('acs'), setor: 'atencao|basica|primaria|familia' },
    { id: 'acs_cobertura', nome: 'População com agente comunitário', a: 'A população com agente comunitário', valor: d.acs && d.acs.cobertura, u: '%', bom: 'sobe', ref: mesRef(d.competencia), setor: 'atencao|basica|primaria|familia' },
  ] } },
  // lei 12.732: o tratamento do câncer começa em até 60 dias. A parte no prazo tem de ser de todos
  datasus_rx_cancer: { fontes: ['rx_cancer'], fonte: 'Painel de Oncologia, DATASUS', plural: 'números', ler: ({ rx_cancer: d }) => (!d ? [] : [
    { id: 'no_prazo', nome: 'Tratamento começou em até 60 dias', a: 'A parte dos tratamentos de câncer que começou em até 60 dias', alias: ['comecaram em ate 60 dias', 'no prazo'], valor: d.valor, u: '%', bom: 'sobe', meta: 100, ref: fimDe(d.periodo), nota: 'A lei 12.732 manda começar em até 60 dias para todos os casos.', setor: 'onco|cancer|regula|media e alta' },
    { id: 'atrasado', nome: 'Começaram depois de 60 dias', a: 'O número de pacientes que começaram o tratamento depois de 60 dias', alias: ['fora do prazo', 'atrasados', 'depois de 60 dias'], valor: d.atrasado, bom: 'cai', ref: fimDe(d.periodo), setor: 'onco|cancer|regula|media e alta' },
    { id: 'casos', nome: 'Casos de câncer', a: 'O número de casos de câncer', alias: ['casos'], valor: d.casos, ref: fimDe(d.periodo), setor: 'onco|cancer|regula|media e alta' },
  ]) },
  datasus_rx_planos: { fontes: ['rx_planos'], fonte: 'ANS', plural: 'números', ler: ({ rx_planos: d }) => (!d ? [] : [{ id: 'planos', nome: 'Pessoas com plano de saúde', a: 'O número de pessoas com plano de saúde', alias: ['com plano de saude', 'pessoas com plano'], valor: d.valor, bom: null, ref: mesRef(d.competencia), passo: 'mes', serie: lista(d.serie).filter((y) => ehNum(y.beneficiarios)).map((y) => ({ t: y.competencia, ref: mesRef(y.competencia), v: y.beneficiarios })) }]) },
  datasus_rx_prenatal: { fontes: ['rx_vida'], fonte: 'SINASC, DATASUS', plural: 'números', ler: ({ rx_vida: d }) => {
    const s = porAno(d && d.prenatal && d.prenatal.serie, 'pct_sete'), z = porAno(d && d.prenatal && d.prenatal.serie, 'nenhuma')
    return [
      s.length && { id: 'sete', nome: 'Pré-natal com 7 consultas ou mais', a: 'O pré-natal com 7 consultas ou mais', alias: ['com 7 consultas ou mais', '7 consultas ou mais'], valor: ultimo(s).v, u: '%', bom: 'sobe', ref: ultimo(s).t, passo: 'ano', serie: s, setor: 'mulher|materno|atencao' },
      z.length && { id: 'nenhuma', nome: 'Mães sem nenhuma consulta', a: 'O número de mães sem nenhuma consulta', alias: ['nenhuma consulta', 'sem nenhuma consulta'], valor: ultimo(z).v, bom: 'cai', parcial: true, ref: ultimo(z).t, passo: 'ano', serie: z, setor: 'mulher|materno|atencao' },
      d && d.inicio_prenatal && { id: 'inicio', nome: 'Pré-natal começou até o 3º mês', a: 'O pré-natal que começou até o 3º mês', alias: ['comecaram ate o 3º mes'], valor: d.inicio_prenatal.pct_ate_3_meses, u: '%', bom: 'sobe', setor: 'mulher|materno|atencao' },
    ].filter(Boolean)
  } },
  datasus_rx_bebes: { fontes: ['rx_vida'], fonte: 'SIM e SINASC, DATASUS', plural: 'números', ler: ({ rx_vida: d }) => {
    const t = porAno(d && d.infantil && d.infantil.taxa, 'por_mil'), m = porAno(d && d.maternas && d.maternas.serie), z = porAno(d && d.maternas && d.maternas.razao, 'por_100mil')
    const setor = 'mulher|crian|materno|epidemi|vigil'
    return [
      t.length && { id: 'infantil', nome: 'Mortes de bebês por mil nascidos', a: 'A morte de bebês por mil nascidos', alias: ['mortes por mil nascidos', 'por mil nascidos'], valor: ultimo(t).v, casas: 1, bom: 'cai', ref: ultimo(t).t, passo: 'ano', serie: t, setor },
      m.length && { id: 'maternas', nome: 'Mortes de mães', a: 'O número de mortes de mães', alias: ['mortes maternas', 'maes que morreram'], valor: ultimo(m).v, bom: 'cai', parcial: true, ref: ultimo(m).t, passo: 'ano', serie: m, setor },
      z.length && { id: 'razao', nome: 'Mortes de mães por 100 mil nascidos', a: 'A morte de mães por 100 mil nascidos', alias: ['por 100 mil nascidos'], valor: ultimo(z).v, casas: 1, bom: 'cai', ref: ultimo(z).t, passo: 'ano', serie: z, setor },
      d && d.evitaveis && ehNum(d.evitaveis.evitaveis) && { id: 'evitaveis', nome: 'Mortes de bebês que dava para evitar', a: 'O número de mortes de bebês que dava para evitar', alias: ['dava para evitar'], valor: d.evitaveis.evitaveis, bom: 'cai', ref: fimDe(d.evitaveis.periodo), setor },
    ].filter(Boolean)
  } },
  datasus_rx_adolesc: { fontes: ['rx_vida'], fonte: 'SINASC, DATASUS', plural: 'números', ler: ({ rx_vida: d }) => {
    const l = d && d.adolescentes && d.adolescentes.serie, p = porAno(l, 'pct'), m = porAno(l, 'ate14')
    return [
      p.length && { id: 'pct', nome: 'Bebês de mães até 19 anos', a: 'A parte dos bebês de mães até 19 anos', alias: ['dos bebes de maes ate 19 anos'], valor: ultimo(p).v, u: '%', bom: 'cai', ref: ultimo(p).t, passo: 'ano', serie: p, setor: 'mulher|adolesc|atencao' },
      m.length && { id: 'ate14', nome: 'Bebês de mães até 14 anos', a: 'O número de bebês de mães até 14 anos', alias: ['maes ate 14 anos', 'ate 14 anos'], valor: ultimo(m).v, bom: 'cai', parcial: true, ref: ultimo(m).t, passo: 'ano', serie: m, setor: 'mulher|adolesc|atencao' },
    ].filter(Boolean)
  } },
  datasus_rx_doen: { fontes: ['rx_doencas'], fonte: 'SINAN e SIM, DATASUS', plural: 'doenças', ler: ({ rx_doencas: d }) => lista(d && d.doencas).map((x) => {
    const s = porAno(x.serie)
    return s.length ? { id: x.id, nome: x.nome, a: x.medida ? `O número de ${x.nome.toLowerCase().replace('(hiv)', '(HIV)')}` : `O número de casos de ${x.nome.toLowerCase()}`, valor: ultimo(s).v, bom: 'cai', parcial: true, ref: ultimo(s).t, passo: 'ano', serie: s, setor: 'epidemi|vigil' } : null
  }).filter(Boolean) },
  datasus_rx_leitos: { fontes: ['rx_estrutura'], fonte: 'CNES, Ministério da Saúde', plural: 'tipos de leito', ler: ({ rx_estrutura: d }) => [['leitos', 'Leitos'], ['uti', 'Leitos de UTI']].flatMap(([k, nome]) => { const x = d && d[k]; return !x ? [] : [
    { id: k, nome, a: `O número de ${nome.replace('Leitos', 'leitos')}`, valor: x.existentes, bom: 'sobe', ref: fimDe(x.periodo), setor: 'hospital|regula|media e alta' }, { id: `${k}_sus`, nome: `${nome} do SUS`, a: `O número de ${nome.replace('Leitos', 'leitos')} do SUS`, valor: x.sus, bom: 'sobe', ref: fimDe(x.periodo), setor: 'hospital|regula|media e alta' },
    ...lista(x.tipos).map((t) => ({ id: `${k}_${chave(t.nome)}`, nome: t.nome, valor: t.existentes, bom: 'sobe', ref: fimDe(x.periodo), setor: 'hospital|regula|media e alta' }))] }) },
  datasus_rx_prof: { fontes: ['rx_estrutura'], fonte: 'CNES, Ministério da Saúde', plural: 'categorias', ler: ({ rx_estrutura: d }) => { const p = d && d.profissionais; return !p ? [] : [
    { id: 'total', nome: 'Profissionais de saúde', a: 'O número de profissionais de saúde', alias: ['profissionais'], valor: p.total, bom: 'sobe', ref: fimDe(p.periodo), setor: 'pessoas|recursos humanos|rh' },
    ...lista(p.categorias).map((c) => ({ id: `cat_${c.id || chave(c.nome)}`, nome: c.nome, a: `O número de ${c.nome.toLowerCase()}`, valor: c.total, bom: 'sobe', ref: fimDe(p.periodo), setor: 'pessoas|recursos humanos|rh' }))] } },

  /* ------------------------------------------------------------------ Educação */
  educacao: { fontes: ['educacao_inep'], fonte: 'INEP', plural: 'números', ler: ({ educacao_inep: d }) => {
    const c = d && d.cidade, a = (d && d.anos) || {}
    if (!c) return []
    const i = c.ideb || {}, r = c.rendimento || {}, ds = c.distorcao || {}, f = c.turma && c.turma.formacao_adequada, setor = 'ensino|pedag|fundamental'
    return [
      { id: 'ideb_iniciais', nome: 'IDEB anos iniciais', a: 'O IDEB dos anos iniciais', valor: i.iniciais, u: 'nota', bom: 'sobe', ref: a.ideb, setor },
      { id: 'ideb_finais', nome: 'IDEB anos finais', a: 'O IDEB dos anos finais', valor: i.finais, u: 'nota', bom: 'sobe', ref: a.ideb, setor },
      { id: 'ideb_medio', nome: 'IDEB ensino médio', a: 'O IDEB do ensino médio', valor: i.medio, u: 'nota', bom: 'sobe', ref: a.ideb, setor },
      { id: 'aprovacao', nome: 'Aprovação', a: 'A aprovação no fundamental', valor: r.aprovacao, u: '%', bom: 'sobe', ref: a.rendimento, setor },
      { id: 'reprovacao', nome: 'Reprovação', a: 'A reprovação no fundamental', valor: r.reprovacao, u: '%', bom: 'cai', ref: a.rendimento, setor },
      { id: 'abandono', nome: 'Abandono', a: 'O abandono no fundamental', valor: r.abandono, u: '%', bom: 'cai', ref: a.rendimento, setor },
      { id: 'distorcao', nome: 'Distorção idade-série', a: 'A distorção idade-série', valor: ds.fundamental, u: '%', bom: 'cai', ref: a.distorcao, setor },
      { id: 'matriculas', nome: 'Matrículas', a: 'O número de matrículas', valor: c.matriculas, ref: a.matriculas, setor: 'matric|planej|ensino' },
      { id: 'integral', nome: 'Matrículas em tempo integral', a: 'O número de matrículas em tempo integral', alias: ['matriculas em tempo integral'], valor: c.modalidades && c.modalidades.integral, bom: 'sobe', ref: c.modalidades_ano, setor },
      ...(f && f.rede ? [['iniciais', 'Fundamental, anos iniciais'], ['finais', 'Fundamental, anos finais']].map(([k, n]) => ({ id: `formacao_${k}`, nome: `Professores com formação adequada: ${n}`, a: `A parte dos professores com formação adequada (${n.toLowerCase()})`, valor: f.rede[k], u: '%', bom: 'sobe', ref: f.ano, setor: 'formacao|pessoas|recursos humanos' })) : []),
    ].filter((x) => ehNum(x.valor) && x.valor > 0 || (x.id === 'abandono' && x.valor === 0))
  } },
  aprendizagem: { fontes: ['educacao_aprendizagem'], fonte: 'INEP', plural: 'números', ler: ({ educacao_aprendizagem: d }) => {
    const a = d && d.alfabetizacao, s = d && d.saeb
    return [
      a && ehNum(a.alfabetizados) && { id: 'alfabetizados', nome: 'Crianças alfabetizadas no 2º ano', a: 'A alfabetização no 2º ano', alias: ['alfabetizados', 'criancas alfabetizadas', 'alfabetizadas'], valor: a.alfabetizados, u: '%', bom: 'sobe', meta: ehNum(a.meta) ? a.meta : undefined, ref: a.ano, passo: 'ano',
        antes: ehNum(a.anterior) ? { v: a.anterior, ref: String(a.ano_anterior || a.ano - 1) } : null, setor: 'alfabet|ensino|pedag' },
      ...(s && s.notas ? Object.entries(s.notas).filter(([, v]) => ehNum(v)).map(([k, v]) => ({ id: `saeb_${k}`, nome: (d.campos_saeb && d.campos_saeb[k]) || k, a: `A nota do SAEB em ${(d.campos_saeb && d.campos_saeb[k]) || k}`, valor: v, casas: 1, bom: 'sobe', ref: s.ano, setor: 'ensino|pedag|avalia' })) : []),
    ].filter(Boolean)
  } },
  educmerenda: { fontes: ['educacao_gasto'], fonte: 'SIOPE no Siconfi e Portal da Transparência (PNAE)', plural: 'números', ler: ({ educacao_gasto: d }) => {
    const e = (d && d.educacao) || {}, at = e.atual, m = d && d.merenda, setor = 'finan|planej|administ|orcament'
    const ano = (k) => lista(e.anos).filter((y) => y[k] && ehNum(y[k].aplicado)).sort((x, y) => x.ano - y.ano)
    // conta do ano ainda aberta: comparar com o ano fechado enganaria. Só compara com o mesmo período
    const igual = (k) => { const p = at && ano(k).find((y) => y.ano === at.ano - 1 && y.periodo === at.periodo); return p ? { v: p[k].aplicado, ref: p.periodo_rotulo || String(p.ano) } : null }
    return [
      at && at.mde && { id: 'mde', nome: 'Gasto mínimo com educação', a: 'O gasto com educação', alias: ['aplicado em educacao', 'educacao'], valor: at.mde.aplicado, u: '%', bom: 'sobe', meta: ehNum(at.mde.minimo) ? at.mde.minimo : 25, ref: at.periodo_rotulo || at.ano, antes: igual('mde'), setor,
        nota: at.periodo && at.periodo < 6 ? 'A lei confere o ano inteiro. O ano ainda não fechou.' : undefined },
      at && at.fundeb && { id: 'fundeb', nome: 'Fundeb com profissionais', a: 'O Fundeb gasto com profissionais', alias: ['fundeb'], valor: at.fundeb.aplicado, u: '%', bom: 'sobe', meta: ehNum(at.fundeb.minimo) ? at.fundeb.minimo : 70, ref: at.periodo_rotulo || at.ano, antes: igual('fundeb'), setor },
      e.por_aluno && { id: 'por_aluno', nome: 'Gasto por aluno', a: 'O gasto por aluno', alias: ['por aluno'], valor: e.por_aluno.valor, u: 'R$', ref: e.por_aluno.ano, setor },
      m && ehNum(m.total) && { id: 'merenda', nome: 'Dinheiro da merenda', a: 'O dinheiro federal da merenda', alias: ['merenda'], valor: m.total, u: 'R$', ref: m.ultimo && (m.ultimo.mes_rotulo || mesRef(m.ultimo.mes)), setor: 'aliment|merenda|nutri' },
    ].filter(Boolean)
  } },
  enem: { fontes: ['enem_escolas'], fonte: 'INEP, microdados do ENEM', plural: 'números', ler: ({ enem_escolas: d }) => {
    if (!d) return []
    const k = d.cidade ? 'cidade' : 'estado', s = lista(d.serie).filter((y) => ehNum(y[k])).map((y) => ({ t: String(y.ano), v: y[k] }))
    const x = d[k]
    return !x || !ehNum(x.media) ? [] : [
      { id: 'media', nome: 'Média do ENEM', a: 'A média do ENEM', alias: ['media geral', 'media'], valor: x.media, casas: 1, bom: 'sobe', ref: d.ano, passo: 'ano', serie: s, setor: 'medio|ensino|pedag' },
      ...[['cn', 'Ciências da natureza'], ['ch', 'Ciências humanas'], ['lc', 'Linguagens'], ['mt', 'Matemática'], ['red', 'Redação']].filter(([c]) => ehNum(x[c])).map(([c, n]) => ({ id: c, nome: n, a: `A nota de ${n.toLowerCase()} no ENEM`, valor: x[c], casas: 1, bom: 'sobe', ref: d.ano, setor: 'medio|ensino|pedag' })),
    ]
  } },
}

// os outros dados públicos (dono 23/12: "colocar também nos outros")
Object.assign(LEITURAS, require('./leitura-outros').LEITURAS_OUTROS)

/** Página da Saúde: junta os piores números dos cartões; cada um abre o próprio cartão. */
const JUNTAS = {
  datasus: ['sih', 'sia', 'cnes', 'leitos', 'rx_evit', 'rx_cir', 'rx_aps', 'rx_planos', 'rx_leitos', 'rx_prof'],
  datasus2: ['pni', 'sinan', 'sim', 'sinasc', 'siscan', 'sisvan', 'rx_prenatal', 'rx_bebes', 'rx_adolesc', 'rx_doen', 'rx_cancer'],
}

const dataBr = (dia) => dia.split('-').reverse().slice(0, 2).join('/')
/** Número sem série própria usa a história que a coleta foi guardando. */
function comHistoria(x, hist) {
  // o que soma desde janeiro sempre cresce de uma coleta para a outra: isso não é notícia
  if ((x.serie && x.serie.length > 1) || x.antes || x.acumula) return x
  const pts = []
  for (const [dia, h] of Object.entries(hist || {}).sort()) {
    const v = h && h.v ? h.v[chave(x.id)] : null
    if (ehNum(v) && (!pts.length || pts[pts.length - 1].v !== v)) pts.push({ t: dataBr(dia), ref: dia.split('-').reverse().join('/'), v })
  }
  if (!pts.length || pts[pts.length - 1].v !== x.valor) pts.push({ t: 'agora', ref: 'agora', v: x.valor })
  return pts.length > 1 ? { ...x, serie: pts } : x
}

/** Dono 24/12: o número de outro governo continua na página, com a história dele, mas sem cor de alarme e fora de "Precisa de você hoje". */
const semAlarme = (x) => ({ ...x, de_fora: true, situacao: 'neutro', peso: 0, ...(x.curta ? { curta: { ...x.curta, tom: 'neutro' } } : {}), ...(x.compara ? { compara: { ...x.compara, tom: 'neutro' } } : {}) })
/** Monta a leitura de um quadro. dados = { fonte: nó }, hist = história guardada deste quadro. */
function montar(quadro, dados, { hist, extra, comp, lugar, agora = Date.now() } = {}) {
  const q = LEITURAS[quadro]
  if (!q) return null
  const boas = Object.fromEntries(q.fontes.map((f) => [f, dados[f]]))
  const vistos = new Set()
  const numeros = lista(q.ler(boas, extra)).filter((x) => ehNum(x.valor)).map((x) => fechar(comHistoria(x, hist))).filter((x) => x && !vistos.has(x.id) && vistos.add(x.id))
    .map((x) => (lugar && numeroDeFora(quadro, x.id, lugar.tipo) ? semAlarme(x) : x))
    .sort((a, b) => b.peso - a.peso).slice(0, 80)
  if (!numeros.length) return null
  return comComparacao({ em: agora, fonte: q.fonte, plural: q.plural, coletado_em: Math.max(0, ...q.fontes.map((f) => (dados[f] && dados[f].coletado_em) || 0)) || null, numeros }, quadro, comp, lugar)
}
/** Quadros com números que functions/comparar.js busca nos outros lugares. */
const COMPARADOS = ['datasus_rx_aps', 'educacao']
/**
 * "O que preciso ver hoje?" (dono 23/12): os números que pedem ação em todos os quadros, o pior de cada dado, do mais grave
 * para o menos. A tela mostra só os da área de quem vê.
 */
const PAGINA = (quadro) => { const k = quadro.replace(/^datasus_/, ''); return k === quadro ? { pagina: quadro } : { pagina: JUNTAS.datasus2.includes(k) ? 'datasus2' : 'datasus', abre: k } }
function resumoDe(leituras) {
  const pior = (quadro, numeros, para) => {
    const n = numeros.filter((x) => !x.de_fora && (x.situacao === 'ruim' || x.situacao === 'atencao') && (x.curta || x.compara)).sort((a, b) => b.peso - a.peso)[0]
    if (!n) return null
    // o último da região diz mais que "parado"
    const c = n.compara && n.compara.tom === 'ruim' && (!n.curta || n.curta.tom !== 'ruim') ? n.compara : n.curta || n.compara
    // melhorou, mas segue longe da meta: o que pede ação é a meta
    const meta = c.tom === 'bom' && n.falta, forte = meta ? 'Abaixo da meta' : c === n.curta && n.mudou && n.dif ? `${c.forte.replace(/:$/, '')} ${n.dif}` : c.forte.replace(/:$/, '')
    return { quadro, ...PAGINA(quadro), id: n.id, nome: n.nome, mostra: n.mostra, tom: meta ? 'ruim' : c.tom, seta: n.curta && n.curta.seta, forte, situacao: n.situacao, peso: n.peso, ...(para ? { para } : {}) }
  }
  const ordem = (l) => l.filter(Boolean).sort((a, b) => Number(b.situacao === 'ruim') - Number(a.situacao === 'ruim') || b.peso - a.peso)
  const geral = [], pastas = []
  for (const [quadro, l] of Object.entries(leituras)) {
    if (!LEITURAS[quadro] || !l || !l.numeros) continue
    const ns = lista(l.numeros), de = (n) => paraQuem(quadro, n.id)
    if (!ns.length || de(ns[0]) === undefined) { geral.push(pior(quadro, ns)); continue }
    // página que toda secretaria abre: os chefes veem o pior de tudo que é do governo; cada secretaria, só o pior da pasta dela
    const porPasta = quadro === 'obras' || quadro === 'cauc' ? ns.filter((n) => de(n) === 'topo') : ns
    geral.push(pior(quadro, porPasta, 'topo'))
    for (const a of new Set(ns.map(de).filter((x) => x !== 'topo'))) pastas.push(pior(quadro, ns.filter((n) => de(n) === a), a))
  }
  return [...ordem(geral).slice(0, 20), ...ordem(pastas)]
}
/** Firebase não aceita undefined. */
const limpo = (v) => JSON.parse(JSON.stringify(v))

/** Fim da coleta: refaz as leituras da instituição (todas, ou só as que usam as fontes que acabaram de rodar). */
async function gravarLeituras(inst, { fontes, agora = Date.now(), db = admin.database() } = {}) {
  const base = db.ref(`instituicoes_extensoes/${inst}`)
  const alvo = Object.entries(LEITURAS).filter(([quadro, q]) => !fontes || q.fontes.some((f) => fontes.includes(f)) || (fontes.includes('comparacao') && COMPARADOS.includes(quadro)))
  if (!alvo.length) return { feitas: [], falhou: [] }
  const guardado = {}
  const pegar = async (f) => (f in guardado ? guardado[f] : (guardado[f] = (await base.child(`indicadores/${f}`).get()).val()))
  const dia = new Date(agora).toLocaleDateString('en-CA', { timeZone: 'America/Maceio' })
  const feitas = [], falhou = [], prontas = {}
  for (const [quadro, q] of alvo) {
    try {
      const dados = {}, extra = {}
      for (const f of q.fontes) dados[f] = await pegar(f)
      if (!Object.values(dados).some((d) => d && d.coletado_em)) continue
      for (const f of q.extra || []) extra[f] = await pegar(f)
      const refH = base.child(`indicadores_historico/${quadro}`)
      const hist = (await refH.orderByKey().limitToLast(60).get()).val() || {}
      const lugar = await pegar('lugar'), comp = COMPARADOS.includes(quadro) ? await pegar('comparacao') : undefined
      const l = montar(quadro, dados, { hist, extra, comp, lugar, agora })
      if (!l) continue // sem número agora: a última leitura boa fica
      const v = Object.fromEntries(l.numeros.map((n) => [n.id, n.valor]))
      const ultimoDia = Object.keys(hist).sort().pop()
      if (!ultimoDia || JSON.stringify(ordenar(hist[ultimoDia].v)) !== JSON.stringify(ordenar(v))) await refH.child(dia).set({ v, em: agora })
      await base.child(`indicadores_leitura/${quadro}`).set(limpo(l))
      prontas[quadro] = l
      feitas.push(quadro)
    } catch (x) { falhou.push(`${quadro}: ${String(x.message || x).slice(0, 200)}`) }
  }
  for (const [pagina, itens] of Object.entries(JUNTAS)) {
    if (!itens.some((k) => prontas['datasus_' + k])) continue
    try {
      const numeros = []
      for (const k of itens) {
        const l = prontas['datasus_' + k] || (await base.child(`indicadores_leitura/datasus_${k}`).get()).val()
        if (l) for (const n of lista(l.numeros)) numeros.push({ ...n, id: `${k}__${n.id}`, abre: k, fonte: l.fonte })
      }
      if (!numeros.length) continue
      numeros.sort((a, b) => b.peso - a.peso)
      await base.child(`indicadores_leitura/${pagina}`).set(limpo({ em: agora, fonte: 'DATASUS, Ministério da Saúde', plural: 'números da Saúde', total: numeros.length, ruins: numeros.filter((n) => n.situacao === 'ruim').length, numeros: numeros.slice(0, 12) }))
      feitas.push(pagina)
    } catch (x) { falhou.push(`${pagina}: ${String(x.message || x).slice(0, 200)}`) }
  }
  if (feitas.length) try {
    const todas = {}
    for (const q of Object.keys(LEITURAS)) todas[q] = prontas[q] || (await base.child(`indicadores_leitura/${q}`).get()).val()
    await base.child('indicadores_leitura/resumo').set(limpo({ em: agora, itens: resumoDe(todas) }))
  } catch (x) { falhou.push(`resumo: ${String(x.message || x).slice(0, 200)}`) }
  return { feitas, falhou, prontas }
}
const ordenar = (o) => Object.entries(o || {}).sort(([a], [b]) => (a < b ? -1 : 1))

module.exports = { COMPARADOS, resumoDe, comComparacao, comparaDe, paradoDesde, LEITURAS, JUNTAS, montar, fechar, prever, ritmo, fmt, fmtDif, mesRef, gravarLeituras, chave }
