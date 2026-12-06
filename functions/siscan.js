/*
 * Robô do TABNET para o SISCAN, rastreamento de câncer (B1-17). Uma vez por semana. Mesmo robô do SIH (functions/sih.js).
 * Telas públicas do TABNET (o sistema do operador, com senha, NÃO se usa):
 *   mamografia por paciente:      http://tabnet.datasus.gov.br/cgi/dhdat.exe?siscan/mamografia_pacbr.def
 *   citologia do colo do útero:   http://tabnet.datasus.gov.br/cgi/dhdat.exe?siscan/cito_colo_pacbr.def
 * O robô pede os exames por mês, filtrando pelo MUNICÍPIO DE RESIDÊNCIA da paciente (governo: UF de residência).
 * Grava a quantidade e o período. Comparação: últimos 12 meses × os 12 anteriores, e o último mês × o mesmo mês do ano anterior.
 * Caiu fora da média = últimos 3 meses 20% abaixo dos mesmos 3 meses do ano anterior (alerta em functions/alertas.js).
 * Se uma tela recusar, o exame fica com o último número. Se nunca veio nada, o quadro fica sem série, com o link.
 */
const { lerFormulario, lerTabela, mesDe, corpo, opcao, campo, pegar, TABNET, decod, sem } = require('./sih')

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const MES_NOME = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const UFS = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }
const EXAMES = [
  { id: 'mamografia', nome: 'Mamografias', defs: ['siscan/mamografia_pacbr.def'], link: `${TABNET}/cgi/dhdat.exe?siscan/mamografia_pacbr.def` },
  { id: 'citologia', nome: 'Citologias do colo do útero', defs: ['siscan/cito_colo_pacbr.def', 'siscan/citologia_colo_pacbr.def'], link: `${TABNET}/cgi/dhdat.exe?siscan/cito_colo_pacbr.def` },
]
const sufixo = (v) => { const m = String(v).match(/(\d{4})\.dbf$/i); return m ? m[1] : '' }

async function abrir(def) {
  for (const tela of ['dhdat.exe', 'deftohtm.exe']) {
    try {
      const f = lerFormulario(await pegar(`${TABNET}/cgi/${tela}?${def}`))
      if (campo(f.campos, 'Linha') && campo(f.campos, 'Arquivos')) return f
    } catch { /* tenta a outra tela */ }
  }
  return null
}

async function umExame(ex, lugar) {
  let form = null, def = null
  for (const d of ex.defs) { form = await abrir(d); if (form) { def = d; break } }
  if (!form) throw new Error('a tela do TABNET não abriu')
  const c = form.campos
  const acao = form.acao ? (form.acao.startsWith('http') ? form.acao : TABNET + (form.acao.startsWith('/') ? '' : '/cgi/') + form.acao) : `${TABNET}/cgi/tabcgi.exe?${def}`
  const kLinha = campo(c, 'Linha'), kInc = campo(c, 'Incremento'), kArq = campo(c, 'Arquivos')
  const linha = opcao(c[kLinha], 'Mês/Ano do resultado', 'Ano/Mês do resultado', 'Mês/Ano resultado', 'Competência', 'Mês/Ano')
    || (c[kLinha] || []).find((o) => /mes/.test(sem(o.texto)) && /ano/.test(sem(o.texto)))
  if (!linha) throw new Error('a tela não tem a linha por mês')
  const conteudo = (c[kInc] || [])[0]
  if (!conteudo) throw new Error('a tela não tem o conteúdo')
  const arquivos = (c[kArq] || []).filter((o) => sufixo(o.valor)).sort((a, b) => sufixo(b.valor).localeCompare(sufixo(a.valor))).slice(0, 25)
  const usar = arquivos.length ? arquivos : (c[kArq] || []).slice(0, 3)
  // filtro de residência: município (cidade) ou UF (governo)
  const filtros = {}
  const chaves = Object.keys(c).filter((k) => /^S/.test(k))
  if (lugar.tipo === 'municipio') {
    const k = chaves.find((x) => /municipio/.test(sem(decod(x))) && /resid/.test(sem(decod(x)))) || chaves.find((x) => /municipio/.test(sem(decod(x))))
    const cod6 = String(lugar.codigo).slice(0, 6)
    const o = k && c[k].find((x) => x.texto.startsWith(cod6) || sem(x.texto).includes(sem(lugar.nome || '-')))
    if (!o) throw new Error(`a cidade ${cod6} não está na lista de residência`)
    filtros[k] = o
  } else {
    const k = chaves.find((x) => /\buf\b|unidade da federacao/.test(sem(decod(x)).replace(/^s/, ' ')) && /resid/.test(sem(decod(x)))) || chaves.find((x) => /\buf\b|unidade da federacao/.test(sem(decod(x)).replace(/^s/, ' ')))
    const nomeUf = UFS[String(lugar.uf).toUpperCase()] || lugar.nome
    const o = k && c[k].find((x) => sem(x.texto).includes(sem(nomeUf)) || x.texto.startsWith(String(lugar.codigo).slice(0, 2) + ' '))
    if (!o) throw new Error(`o estado ${lugar.uf} não está na lista de residência`)
    filtros[k] = o
  }
  const t = lerTabela(await pegar(acao, corpo(form, { linha, conteudos: [conteudo], arquivos: usar, filtros })))
  const serie = t.slice(1).map((l) => ({ mes: mesDe(l[0]), n: typeof l[1] === 'number' ? l[1] : 0 })).filter((x) => x.mes)
  const porMes = new Map()
  for (const x of serie) porMes.set(x.mes, (porMes.get(x.mes) || 0) + x.n)
  const lista = [...porMes.entries()].map(([mes, n]) => ({ mes, n })).sort((a, b) => a.mes.localeCompare(b.mes)).slice(-24)
  if (!lista.length) throw new Error('a tela não devolveu meses')
  const ult = lista[lista.length - 1]
  const n = (m) => (lista.find((x) => x.mes === m) || {}).n || 0
  const menosAno = (m) => `${Number(m.slice(0, 4)) - 1}-${m.slice(5)}`
  const ult12 = lista.slice(-12).reduce((s, x) => s + x.n, 0)
  const ant12 = lista.length >= 24 ? lista.slice(-24, -12).reduce((s, x) => s + x.n, 0) : null
  const tres = lista.slice(-3)
  const tresAgora = tres.reduce((s, x) => s + x.n, 0)
  const tresAntes = tres.reduce((s, x) => s + n(menosAno(x.mes)), 0)
  const caiu = tresAntes >= 50 && tresAgora <= tresAntes * 0.8
  return {
    id: ex.id, nome: ex.nome, link: ex.link, mes: ult.mes, mes_rotulo: `${MES_NOME[Number(ult.mes.slice(5)) - 1]} de ${ult.mes.slice(0, 4)}`,
    ultimo: ult.n, mesmo_mes_ano_passado: n(menosAno(ult.mes)) || null, ultimos12: ult12, anteriores12: ant12,
    tres_meses: tresAgora, tres_meses_ano_passado: tresAntes || null, caiu, serie: lista,
  }
}

async function coletarSiscan(lugar, { antigo } = {}) {
  const exames = {}, erros = []
  for (const ex of EXAMES) {
    try { exames[ex.id] = await umExame(ex, lugar); await espera(1500) } catch (x) {
      erros.push(`${ex.nome}: ${x.message}`)
      // fica o último número bom desse exame
      const velho = antigo && antigo.exames && antigo.exames[ex.id]
      exames[ex.id] = velho ? { ...velho, desatualizado: true } : { id: ex.id, nome: ex.nome, link: ex.link, sem_serie: true }
    }
  }
  if (Object.values(exames).every((e) => e.sem_serie)) throw new Error(`TABNET do SISCAN: ${erros.join('; ')}`)
  const caiu = Object.values(exames).filter((e) => e.caiu && !e.desatualizado).map((e) => e.nome)
  return {
    valor: Object.values(exames).reduce((s, e) => s + (e.ultimos12 || 0), 0), unidade: 'exames em 12 meses',
    fonte: 'DATASUS · TABNET (SISCAN, por residência da paciente)', local: lugar.tipo === 'estado' ? 'estado' : 'cidade',
    exames, caiu, ...(erros.length ? { aviso: `Não atualizou agora: ${erros.join('; ')}. Fica o último número.` } : {}),
  }
}

module.exports = { coletarSiscan, EXAMES }
