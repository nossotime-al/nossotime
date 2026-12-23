/*
 * "Descobrir o porquê" e "A cobrança deu resultado?" (dono 23/12, modelos A + C). É conta em cima da leitura pronta
 * (functions/leitura.js), no fim da coleta. Nada aqui é texto inventado nem gasta a análise.
 *
 *   indicadores_leitura/{quadro}/porque/{numero}    → a piora do número e o que mudou junto (só o servidor grava)
 *   cobrancas_dados/{uid}/{item}                    → a cobrança que a pessoa fez a partir de um número (o app grava)
 *   cobrancas_resultado/{uid}/{item}                → o resultado dela (só o servidor grava)
 *
 * Regras:
 *  - PISTA NÃO É PROVA: a frase diz "no mesmo período", nunca "por causa de";
 *  - só entram pares que fazem sentido (PARES), sempre da mesma área; comparar tudo com tudo acharia coincidência;
 *  - o que não mudou junto também aparece ("não explica"): evita cobrar pela razão errada;
 *  - número que varia com a época do ano é comparado com o mesmo mês do ano passado;
 *  - resultado de cobrança só vale com dado de um período DEPOIS dela. Dado novo de antes da cobrança não conta.
 */
const admin = { database: () => require('firebase-admin').database() } // carrega só quando usa (as travas testam sem o banco)
const { fmt, fmtDif, mesRef } = require('./leitura')

const ehNum = (v) => typeof v === 'number' && Number.isFinite(v)
const lista = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []).filter(Boolean)
const r1 = (v) => Math.round(v * 10) / 10

/* o que pode explicar o quê. lado 1 = anda para o mesmo lado (menos equipe, menos vacina); -1 = lado contrário */
const APS = [['datasus_rx_aps', 'esf', 1], ['datasus_rx_aps', 'acs', 1], ['datasus_rx_aps', 'cobertura', 1]]
const APS_CONTRA = APS.map(([q, n]) => [q, n, -1])
const PARES = {
  datasus_pni: { '*': APS },
  datasus_siscan: { '*': APS },
  datasus_rx_bebes: {
    infantil: [['datasus_rx_prenatal', 'sete', -1], ['datasus_sinasc', 'prematuros_pct', 1], ['datasus_sinasc', 'baixo_peso_pct', 1], ['datasus_rx_adolesc', 'pct', 1]],
    razao: [['datasus_rx_prenatal', 'sete', -1], ['datasus_sinasc', 'cesarea_pct', 1], ['datasus_rx_adolesc', 'pct', 1]],
  },
  datasus_sinasc: {
    baixo_peso_pct: [['datasus_rx_prenatal', 'sete', -1], ['datasus_sinasc', 'prematuros_pct', 1], ['datasus_rx_adolesc', 'pct', 1]],
    prematuros_pct: [['datasus_rx_prenatal', 'sete', -1], ['datasus_sinasc', 'cesarea_pct', 1], ['datasus_rx_adolesc', 'pct', 1]],
    prenatal7_pct: [['datasus_rx_adolesc', 'pct', -1], ['datasus_sinasc', 'nascidos', 1]],
  },
  datasus_rx_prenatal: { sete: [['datasus_rx_adolesc', 'pct', -1], ['datasus_sinasc', 'nascidos', 1]] },
  datasus_rx_doen: { sifilis_congenita: [['datasus_rx_doen', 'sifilis_gestante', 1], ['datasus_rx_prenatal', 'sete', -1]] },
  datasus_sih: { mortes: [['datasus_sih', 'dias', 1], ['datasus_sih', 'internacoes', 1], ...APS_CONTRA], dias: [['datasus_sih', 'internacoes', 1], ['datasus_sih', 'mortes', 1]] },
}
const causasDe = (quadro, id) => { const p = PARES[quadro]; return p ? p[id] || p['*'] || [] : [] }

/** "10/26", "2026-10", "202610" → "2026-10" · "2025" → "2025" · o resto (semana, dia da coleta) não entra na comparação */
function periodo(t) {
  const x = String(t || '')
  let m = x.match(/^(\d{4})-?(\d\d)$/)
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return `${m[1]}-${m[2]}`
  m = x.match(/^(\d\d)\/(\d\d)$/)
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12 && Number(m[2]) >= 13) return `20${m[2]}-${m[1]}`
  return /^\d{4}$/.test(x) ? x : null
}
const voltaAno = (p) => `${Number(p.slice(0, 4)) - 1}${p.slice(4)}`
const rotulo = (p) => (p.length === 4 ? p : mesRef(p))
/** Série de um número só com período conhecido e de um tipo só (mês ou ano): Map período → valor */
function serieDe(n) {
  const s = lista(n && n.serie).map((y) => [periodo(y.t), y.v]).filter(([p, v]) => p && ehNum(v))
  if (!s.length) return new Map()
  const tam = s[s.length - 1][0].length
  return new Map(s.filter(([p]) => p.length === tam).sort(([a], [b]) => (a < b ? -1 : 1)))
}
/** Varia com a época: troca pelo "quanto é do mesmo mês do ano passado" (100 = igual). Sem o ano passado, o mês sai. */
function semEpoca(s) {
  const o = new Map()
  for (const [p, v] of s) { const a = s.get(voltaAno(p)); if (a) o.set(p, r1((v / a) * 100)) }
  return o
}
/** Mudança que a pessoa sente: 2 pontos em porcentagem, 0,1 em nota, 5% no resto */
const relevante = (de, para, u, minimo = 1) => (u === '%' ? Math.abs(para - de) >= 2 * minimo : u === 'nota' ? Math.abs(para - de) >= 0.1 : de ? Math.abs(para / de - 1) * 100 >= 5 * minimo : false)
function correlacao(a, b) {
  const n = a.length, ma = a.reduce((t, v) => t + v, 0) / n, mb = b.reduce((t, v) => t + v, 0) / n
  let ab = 0, aa = 0, bb = 0
  a.forEach((v, i) => { ab += (v - ma) * (b[i] - mb); aa += (v - ma) ** 2; bb += (b[i] - mb) ** 2 })
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0
}

/** A maior piora da janela: do melhor ponto ao pior que veio depois dele. null = não houve piora que se sinta. */
function piora(s, bom, u) {
  const ps = [...s.keys()].slice(-12), lado = bom === 'cai' ? -1 : 1
  let melhor = null
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const t = lado * (s.get(ps[i]) - s.get(ps[j]))
    // empate: fica o trecho mais curto, que é onde a mudança aconteceu de verdade
    if (t > 0 && (!melhor || t > melhor.t + 1e-9 || (Math.abs(t - melhor.t) < 1e-9 && j - i < melhor.j - melhor.i))) melhor = { t, i, j }
  }
  if (!melhor || !relevante(s.get(ps[melhor.i]), s.get(ps[melhor.j]), u)) return null
  return { de: ps[melhor.i], ate: ps[melhor.j] }
}

/** O porquê de um número: a piora, e o que mudou (ou não) no mesmo período. leituras = { quadro: leitura pronta } */
function porque(quadro, n, leituras) {
  const causas = causasDe(quadro, n.id)
  if (!causas.length || !n.bom) return null
  const crua = serieDe(n), s = n.sazonal ? semEpoca(crua) : crua
  if (s.size < 4) return null
  const q = piora(s, n.bom, n.sazonal ? '' : n.u)
  if (!q) return null
  const ps = [...s.keys()].slice(-12), pistas = []
  let curtas = 0
  for (const [cq, cid, lado] of causas) {
    if (cq === quadro && cid === n.id) continue
    const c = lista(leituras[cq] && leituras[cq].numeros).find((x) => x.id === cid)
    if (!c) continue
    const cc = serieDe(c), cs = c.sazonal ? semEpoca(cc) : cc
    const comuns = ps.filter((p) => cs.has(p))
    // sem os dois lados da piora, ou com poucos pontos, qualquer semelhança seria sorte
    if (comuns.length < 5 || !cs.has(q.de) || !cs.has(q.ate)) { curtas++; continue }
    const de = cs.get(q.de), ate = cs.get(q.ate), mudou = relevante(de, ate, c.sazonal ? '' : c.u)
    // no meio do trecho ele mudou e voltou: não acompanhou, mas dizer "quase não mudou" seria errado
    const meio = comuns.filter((p) => p >= q.de && p <= q.ate).map((p) => cs.get(p)), oscilou = !mudou && relevante(Math.max(...meio), Math.min(...meio), c.sazonal ? '' : c.u)
    const sentido = Math.sign(s.get(q.ate) - s.get(q.de)) * lado, r = correlacao(comuns.map((p) => s.get(p)), comuns.map((p) => cs.get(p))) * lado
    let forca = null
    if (!mudou || Math.sign(ate - de) !== sentido) forca = 'nao'
    else if (comuns.length >= 6 && r >= 0.8) forca = 'forte'
    else if (r >= 0.6) forca = 'media'
    if (!forca) continue // mudou para o lado certo, mas sem acompanhar: nem pista nem descarte
    const rot = (v) => fmt(v, c.u, c.casas), cde = cc.get(q.de), cate = cc.get(q.ate)
    pistas.push({ quadro: cq, id: cid, nome: c.nome, forca, r: r1(r), v: ps.map((p) => (cc.has(p) ? cc.get(p) : null)), ...(c.u ? { u: c.u } : {}), ...(ehNum(c.casas) ? { casas: c.casas } : {}), de: rot(cde), ate: rot(cate), fonte: leituras[cq].fonte,
      ...(c.sazonal ? { epoca: true } : {}), diz: oscilou ? 'mudou em outro momento' : !mudou ? (c.sazonal ? 'igual ao ano passado' : 'quase não mudou') : forca === 'nao' ? 'foi para o lado contrário' : `foi de ${rot(cde)} para ${rot(cate)}` })
  }
  const ordem = { forte: 0, media: 1, nao: 2 }
  pistas.sort((a, b) => ordem[a.forca] - ordem[b.forca] || b.r - a.r)
  const vde = crua.get(q.de), vate = crua.get(q.ate), nome = n.como || n.nome, primeira = pistas.find((p) => p.forca !== 'nao')
  const entre = `entre ${q.de.length === 7 && q.de.slice(0, 4) === q.ate.slice(0, 4) ? rotulo(q.de).split(' de ')[0] : rotulo(q.de)} e ${rotulo(q.ate)}`
  return {
    de: q.de, ate: q.ate, ps, v: ps.map((p) => (crua.has(p) ? crua.get(p) : null)),
    frase: n.sazonal ? `${nome} piorou ${entre}, comparando com os mesmos meses do ano anterior.` : `${nome} ${vate < vde ? 'caiu' : 'subiu'} ${fmtDif(vde, vate, n.u)} ${entre}.`,
    // "no mesmo período", nunca "por causa de"
    junto: primeira ? `No mesmo período, ${primeira.nome.charAt(0).toLowerCase()}${primeira.nome.slice(1)}: de ${primeira.de} para ${primeira.ate}.` : pistas.length ? 'O que comparamos não mudou junto. Pergunte a causa à equipe.' : curtas ? 'Ainda faltam meses guardados nos outros dados para comparar.' : '',
    pistas: [...pistas.filter((p) => p.forca !== 'nao').slice(0, 3), ...pistas.filter((p) => p.forca === 'nao').slice(0, 2)].slice(0, 4),
  }
}

/** Período do dado de um número: o do último ponto da série; senão o que está escrito na referência. */
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
function periodoDe(n) {
  const ref = String(n.ref || '').toLowerCase()
  let m = ref.match(/(\d)[ºo]? bimestre de (\d{4})/)
  if (m) return `${m[2]}-${String(Number(m[1]) * 2).padStart(2, '0')}`
  m = ref.match(/semana (\d+) de (\d{4})/)
  if (m) return `${m[2]}-${String(Math.min(12, Math.max(1, Math.ceil((Number(m[1]) * 7) / 30.5)))).padStart(2, '0')}`
  m = [...ref.matchAll(/([a-zç]+) de (\d{4})/g)].filter((x) => MESES.includes(x[1])).pop()
  if (m) return `${m[2]}-${String(MESES.indexOf(m[1]) + 1).padStart(2, '0')}`
  return periodo(ref) || [...serieDe(n).keys()].pop() || null
}

/** A cobrança deu resultado? c = { dia: '2026-08-18', v0 } · n = o número na leitura de agora (ou nada) */
function resultado(c, n, agora = Date.now()) {
  const espera = (frase) => ({ estado: 'esperando', frase })
  if (!n || !ehNum(n.valor)) return espera('O número não veio na última coleta. O resultado aparece quando ele voltar.')
  const mesC = String(c.dia).slice(0, 7), anoC = Number(mesC.slice(0, 4)), per = periodoDe(n)
  // ano cheio: cobrança feita no 2º semestre só aparece no ano seguinte
  const anoVale = anoC + (Number(mesC.slice(5)) > 6 ? 1 : 0)
  const depois = !per ? n.valor !== c.v0 : per.length === 4 ? Number(per) >= anoVale : per > mesC
  if (!depois) {
    if (per) return espera(`O dado mais novo é de ${rotulo(per)}, de antes da cobrança. O resultado aparece quando sair o próximo.`)
    if (agora - Date.parse(`${c.dia}T12:00:00-03:00`) < 45 * 864e5) return espera('O número ainda não mudou desde a cobrança.')
  }
  const s = serieDe(n)
  // de onde partiu: o valor do período da cobrança, que muitas vezes só saiu depois dela
  const base = per ? [...s.keys()].filter((p) => (p.length === 4 ? Number(p) < anoVale : p <= mesC)).pop() : null
  const de = base ? s.get(base) : c.v0, para = n.valor
  let melhorou, sentiu
  if (n.sazonal) {
    const a = base && s.get(voltaAno(base)), b = per && s.get(voltaAno(per))
    if (!a || !b) return espera('Este número varia com a época do ano. Falta o mesmo mês do ano passado para comparar certo.')
    const x = (para / b) / (de / a) - 1
    sentiu = Math.abs(x) >= 0.05; melhorou = x > 0 === (n.bom === 'sobe')
  } else { sentiu = relevante(de, para, n.u, 0.5); melhorou = para > de === (n.bom === 'sobe') }
  const estado = !sentiu ? 'igual' : !n.bom ? 'mudou' : melhorou ? 'melhorou' : 'piorou'
  const m = (v) => fmt(v, n.u, n.casas), verbo = para > de ? 'Subiu' : 'Caiu'
  const o = { estado, de: m(de), para: m(para), ...(per ? { per } : {}),
    frase: estado === 'igual' ? 'Não mudou depois da cobrança.' : n.sazonal ? `${estado === 'melhorou' ? 'Melhorou' : estado === 'piorou' ? 'Piorou' : 'Mudou'} em relação ao mesmo mês do ano passado.` : `${verbo} ${fmtDif(de, para, n.u)} depois da cobrança.` }
  if (ehNum(n.meta)) o.meta = (n.bom === 'cai' ? para <= n.meta : para >= n.meta) ? `Chegou à meta de ${m(n.meta)}.` : `Ainda faltam ${fmtDif(para, n.meta, n.u)} para a meta de ${m(n.meta)}.`
  // ritmo antes e depois: só com meses de verdade dos dois lados
  if (!n.sazonal && per && per.length === 7 && base) {
    const ks = [...s.keys()], k = ks.indexOf(base), a = ks.slice(Math.max(0, k - 3), k + 1), d = ks.slice(k)
    if (a.length >= 3 && d.length >= 3) {
      const passo = (l) => (s.get(l[l.length - 1]) - s.get(l[0])) / (l.length - 1), txt = (v) => (Math.abs(v) < 0.05 ? 'estava parado' : `${v > 0 ? 'subia' : 'caía'} ${n.u === '%' ? fmtDif(0, v, '%') : fmt(Math.abs(v), n.u, n.casas ?? (Math.abs(v) < 10 ? 1 : 0))} por mês`)
      const x = passo(a), y = passo(d)
      o.ritmo = `Antes ${txt(x)}. Depois ${txt(y).replace('estava parado', 'ficou parado').replace('subia', x > 0.05 ? 'seguiu subindo' : 'passou a subir').replace('caía', x < -0.05 ? 'seguiu caindo' : 'passou a cair')}.`
    }
  }
  return o
}

const limpo = (v) => JSON.parse(JSON.stringify(v))
/** Fim da coleta, depois das leituras: refaz os porquês e confere as cobranças. prontas = leituras desta rodada. */
async function gravarPorques(inst, { prontas = {}, agora = Date.now(), db = admin.database(), avisar } = {}) {
  const base = db.ref(`instituicoes_extensoes/${inst}`), guardado = { ...prontas }, falhou = [], feitas = []
  const ler = async (q) => (q in guardado ? guardado[q] : (guardado[q] = (await base.child(`indicadores_leitura/${q}`).get()).val()))
  for (const [quadro, p] of Object.entries(PARES)) {
    try {
      const fontes = [...new Set(Object.values(p).flat().map(([q]) => q))]
      if (![quadro, ...fontes].some((q) => prontas[q])) continue
      const l = await ler(quadro)
      if (!l) continue
      const leituras = { [quadro]: l }
      for (const q of fontes) leituras[q] = await ler(q)
      const o = {}
      for (const n of lista(l.numeros)) { const x = porque(quadro, n, leituras); if (x) o[n.id] = x }
      await base.child(`indicadores_leitura/${quadro}/porque`).set(Object.keys(o).length ? limpo(o) : null)
      feitas.push(quadro)
    } catch (x) { falhou.push(`porquê ${quadro}: ${String(x.message || x).slice(0, 200)}`) }
  }
  try {
    const [cob, res] = (await Promise.all([base.child('cobrancas_dados').get(), base.child('cobrancas_resultado').get()])).map((s) => s.val() || {})
    for (const [uid, itens] of Object.entries(cob)) {
      const novos = []
      for (const [item, c] of Object.entries(itens || {})) {
        if (!c || c.encerrada_em || !c.quadro || !ehNum(c.v0)) continue
        const l = await ler(c.quadro), velho = (res[uid] || {})[item]
        const r = resultado(c, lista(l && l.numeros).find((n) => n.id === c.numero), agora)
        // a coleta falhou ou o número sumiu: o último resultado bom fica
        if (velho && velho.estado !== 'esperando' && r.estado === 'esperando') continue
        if (velho && ['estado', 'para', 'frase'].every((k) => velho[k] === r[k])) continue
        await base.child(`cobrancas_resultado/${uid}/${item}`).set(limpo({ ...r, em: agora }))
        if (r.estado !== 'esperando' && (!velho || velho.estado !== r.estado)) novos.push(`${c.nome}: ${r.frase}`)
      }
      if (novos.length && avisar) await avisar(uid, novos.length === 1 ? 'Sua cobrança tem resultado' : `${novos.length} cobranças têm resultado`, novos.slice(0, 3).join(' ')).catch((x) => falhou.push(`aviso: ${String(x.message || x).slice(0, 120)}`))
    }
  } catch (x) { falhou.push(`cobranças: ${String(x.message || x).slice(0, 200)}`) }
  return { feitas, falhou }
}

module.exports = { PARES, periodo, periodoDe, serieDe, piora, porque, resultado, gravarPorques }
