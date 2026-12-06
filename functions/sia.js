/*
 * Robô do TABNET para o SIA, produção ambulatorial do SUS (B1-14). Uma vez por semana. Mesmo robô do SIH (functions/sih.js):
 * abre o formulário "Produção ambulatorial do SUS, por local de atendimento" do estado
 * (http://tabnet.datasus.gov.br/cgi/deftohtm.exe?sia/cnv/qa{UF}.def), acha as opções pelo nome e pede a tabela em texto.
 * Pedido: quantidade aprovada e valor aprovado por grupo de procedimento, mês a mês (13 meses: o último e os 12 antes,
 * que incluem o mesmo mês do ano anterior). O robô separa:
 *   consultas e atendimentos = grupo 03 (procedimentos clínicos); exames = grupo 02 (finalidade diagnóstica);
 *   medicamentos = grupo 06; e os outros grupos para a lista completa.
 * Fora da média = 25% acima ou abaixo da média dos 12 meses anteriores (alerta em functions/alertas.js).
 * Cidade = filtro Município (6 números); governo = estado inteiro. Falhou: fica o último dado bom.
 */
const { lerFormulario, lerTabela, mesDe, corpo, opcao, campo, pegar, TABNET } = require('./sih')

const MES_NOME = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const PRINCIPAIS = { '03': ['consultas', 'Consultas e atendimentos'], '02': ['exames', 'Exames'], '06': ['medicamentos', 'Medicamentos'] }

/** Tabela grupo × mês → { 'codigo': { nome, serie: [{mes, n}] } } */
function porGrupo(t) {
  const meses = t[0].map((h) => mesDe(h))
  const out = {}
  for (const l of t.slice(1)) {
    if (/^total/i.test(l[0])) continue
    const cod = (String(l[0]).match(/^(\d{2})/) || [])[1]
    if (!cod) continue
    const nome = String(l[0]).replace(/^\d{2}\s*/, '').trim()
    out[cod] = { nome: nome.charAt(0).toUpperCase() + nome.slice(1).toLowerCase(), serie: meses.map((m, j) => (m ? { mes: m, n: typeof l[j] === 'number' ? l[j] : 0 } : null)).filter(Boolean).sort((a, b) => a.mes.localeCompare(b.mes)) }
  }
  return out
}

async function coletarSia(lugar) {
  const uf = String(lugar.uf || '').toLowerCase()
  if (!uf) throw new Error('Sem estado para o TABNET')
  const def = `sia/cnv/qa${uf}.def`
  const form = lerFormulario(await pegar(`${TABNET}/cgi/deftohtm.exe?${def}`))
  const c = form.campos
  const acao = form.acao ? (form.acao.startsWith('http') ? form.acao : TABNET + (form.acao.startsWith('/') ? '' : '/cgi/') + form.acao) : `${TABNET}/cgi/tabcgi.exe?${def}`
  const kArq = campo(c, 'Arquivos'), kMun = campo(c, 'SMunicípio'), kLinha = campo(c, 'Linha'), kCol = campo(c, 'Coluna'), kInc = campo(c, 'Incremento')
  if (!kArq || !kLinha || !kInc) throw new Error('O formulário do TABNET mudou (sem Linha, Conteúdo ou Períodos)')
  const arquivos = c[kArq].filter((o) => /\d{4}\.dbf/i.test(o.valor)).sort((a, b) => b.valor.slice(-8).localeCompare(a.valor.slice(-8))).slice(0, 13)
  if (!arquivos.length) throw new Error('TABNET sem períodos disponíveis')
  let filtroMunicipio = null
  if (lugar.tipo === 'municipio') {
    const cod6 = String(lugar.codigo).slice(0, 6)
    filtroMunicipio = (c[kMun] || []).find((o) => o.texto.startsWith(cod6))
    if (!filtroMunicipio) throw new Error(`Município ${cod6} não está na lista do TABNET`)
  }
  const linhaGrupo = opcao(c[kLinha], 'Grupo procedimento', 'Grupo de procedimento')
  const colMes = kCol && opcao(c[kCol], 'Ano/mês processamento', 'Ano/mes processamento')
  const qtd = opcao(c[kInc], 'Qtd.aprovada', 'Qtd aprovada', 'Quantidade aprovada')
  const val = opcao(c[kInc], 'Valor aprovado')
  if (!linhaGrupo || !colMes || !qtd) throw new Error('TABNET sem "Grupo procedimento", "Ano/mês processamento" ou "Qtd.aprovada"')

  const q = porGrupo(lerTabela(await pegar(acao, corpo(form, { linha: linhaGrupo, coluna: colMes, conteudos: [qtd], arquivos, filtroMunicipio }))))
  let v = {}
  if (val) { try { await espera(1500); v = porGrupo(lerTabela(await pegar(acao, corpo(form, { linha: linhaGrupo, coluna: colMes, conteudos: [val], arquivos, filtroMunicipio })))) } catch { v = {} } }
  if (!Object.keys(q).length) throw new Error('TABNET devolveu a tabela sem grupos')

  const todosMeses = [...new Set(Object.values(q).flatMap((g) => g.serie.map((x) => x.mes)))].sort()
  const ult = todosMeses[todosMeses.length - 1]
  const anoPassado = `${Number(ult.slice(0, 4)) - 1}-${ult.slice(5)}`
  const rot = (m) => `${MES_NOME[Number(m.slice(5)) - 1]} de ${m.slice(0, 4)}`
  const grupos = Object.entries(q).map(([cod, g]) => {
    const n = (m) => (g.serie.find((x) => x.mes === m) || {}).n || 0
    const antes = g.serie.filter((x) => x.mes < ult).slice(-12)
    const media = antes.length ? Math.round(antes.reduce((s, x) => s + x.n, 0) / antes.length) : null
    const ultimo = n(ult)
    const fora = media && media >= 100 && Math.abs(ultimo - media) >= media * 0.25 ? (ultimo > media ? 'acima' : 'abaixo') : null
    const valor = v[cod] ? (v[cod].serie.find((x) => x.mes === ult) || {}).n || 0 : null
    return { codigo: cod, id: (PRINCIPAIS[cod] || [])[0] || null, nome: (PRINCIPAIS[cod] || [])[1] || g.nome, nome_tabnet: g.nome, ultimo, ano_passado: n(anoPassado) || null, media, fora, valor, serie: g.serie }
  }).sort((a, b) => b.ultimo - a.ultimo)
  const total = grupos.reduce((s, g) => s + g.ultimo, 0)
  return {
    valor: total, unidade: 'procedimentos', fonte: 'DATASUS · TABNET (SIA, produção ambulatorial)',
    local: lugar.tipo === 'estado' ? 'estado' : 'cidade',
    mes: ult, mes_rotulo: rot(ult), ano_passado_rotulo: rot(anoPassado),
    principais: grupos.filter((g) => g.id),
    grupos,
    total_valor: grupos.some((g) => g.valor != null) ? grupos.reduce((s, g) => s + (g.valor || 0), 0) : null,
    fora_da_media: grupos.filter((g) => g.id && g.fora).map((g) => `${g.nome} ${g.fora} da média`),
    aviso: 'Mês de processamento do SUS: o DATASUS publica com uns 2 meses de atraso.',
  }
}

module.exports = { coletarSia, porGrupo }
