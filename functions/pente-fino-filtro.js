/*
 * Robô de filtro do pente-fino (dono 22/12: "Tem que ter um robô pra filtrar isso melhor, deve ter muita coisa boa que
 * não foi, coisa que estamos passando despercebido!" → "Pode montar" → "Já coloque ele pra trabalhar agora!").
 * Só dados do próprio portal da transparência, só leitura:
 *  - tipos: pagamentos por órgão, elemento e subelemento de despesa, mês a mês (consulta avançada do portal);
 *  - diretas: contratações diretas (dispensa e inexigibilidade) com o objeto;
 *  - atas: utilizações de atas de registro de preço por outros órgãos.
 * Cada achado já sai com o lugar onde aparece (destino), para nada se repetir entre as abas:
 *  - 'absurdos': compra de luxo ou supérfluo (pelo subelemento ou pelo objeto) e compra fora da função do órgão;
 *  - 'curva': tipo de gasto que disparou no órgão (um mês mais de 3 vezes a média dos outros);
 *  - 'mesa': mesma dispensa repetida no mesmo órgão e ata usada por muitos órgãos.
 * Função pura: o robô do computador do dono (robo-portal-al.ps1) e a coleta de São Paulo só trazem as linhas.
 */
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
const MIN_CURVA = { estado: 100e3, municipio: 50e3 }
// palavras de luxo e supérfluo (no subelemento ou no objeto)
const LUXO = /\b(lagosta|camara?o|salmao|picanha|file mignon|caviar|bacalhau|vinhos?|whisk[yi]e?s?|champanhe|espumantes?|cervejas?|bebidas? alcoolicas?|joias?|joalheria|perfumes?|cosmeticos?|maquiagem|flores ornamentais|arranjos? (de )?flores|ornamentacao|decoracao natalina|iluminacao natalina|buffet|coquetel|camarote|fogos de artificio|pirotecni\w*|veiculos? de luxo|blindagem|blindados?|iates?|spa|massagem|estetica|brindes?|lembrancas?|kits? personalizados?|canetas? personalizadas?|agendas? personalizadas?|trofeus?|medalhas?|placas? de homenagem|homenage\w*|souvenir\w*)\b/
// compras que só combinam com certos órgãos (fora deles = fora da função)
const FUNCAO = [
  { re: /\b(brinquedos?|inflaveis?|pula pula|fantasias?)\b/, ok: /educa|escola|crianca|assistencia|social|cultura|esporte|juventude|turismo|mulher|primeira infancia|lazer/ },
  { re: /\b(material esportivo|uniformes? esportivos?|bolas?|redes? de volei)\b/, ok: /esporte|educa|escola|juventude|policia|militar|bombeiro|seguranca|lazer|social/ },
  { re: /\b(instrumentos? musica\w*|equipamentos? de som)\b/, ok: /cultura|educa|escola|turismo|policia|militar|comunica|teatro|fundacao/ },
  { re: /\b(medicamentos?|material hospitalar|insumos hospitalares)\b/, ok: /saude|hospital|uncisal|ciencias da saude|policia|militar|bombeiro|prisional|ressocializa|socioeduca|assistencia|defesa civil|seguranca/ },
]
// tipos de despesa que não são compra (pessoal, dívida, decisões judiciais e repasses): não entram no "disparou"
const NAO_E_COMPRA = /(vencimento|vantagen|provento|aposentadoria|reforma|pensao|pensoes|patronal|encargo|juros|amortizac|precatorio|sentenca|pequeno valor|contribuic|ferias|13 salario|decimo terceiro|indenizac|restituic|distribuic|transferenc|cota parte|repasse|auxilio|salario|subsidio|abono|gratificac|adicional|plano de saude|pasep|inss|fgts|imposto|taxa|emprestimo|financiamento|decisoes judiciais|decisao judicial|professores substitutos|contratacao por tempo|contratacoes por temp|pessoal|servidores|estagiario|bolsa)/
// objeto de contratação direta que só descreve um pagamento ou um credenciamento: não serve para "a mesma dispensa repetida"
const OBJETO_GENERICO = /^(referente|pgt|pagamento|pagto|liquidac|credenciamento|indenizac|ressarcimento)/
const nomeMes = (m) => `${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`

/**
 * @param {{ tipos?: Record<string, [string, string, string, number][]>, diretas?: object[], atas?: object[] }} d
 *   tipos: por mês (AAAA-MM), linhas [órgão, elemento, subelemento, valor pago]
 * @param {{ tipo: string }} lugar
 * @param {{ desde?: string, agora?: number }} op
 */
function filtrar(d, lugar, { desde = '2025-12', agora = Date.now() } = {}) {
  const achados = []
  const atual = new Date(agora - 3 * 3600e3).toISOString().slice(0, 7)
  const meses = Object.keys(d.tipos || {}).filter((m) => m >= desde).sort()
  const fechados = meses.filter((m) => m < atual)
  // 1) por órgão e subelemento: luxo, fora da função e tipo de gasto que disparou
  const grupos = new Map()
  for (const m of meses) for (const [org, el, sub, v] of d.tipos[m] || []) {
    if (!org || !(Number(v) > 0)) continue
    const k = `${org}|${sub || el}`
    const g = grupos.get(k) || { orgao: org, elemento: el, sub: sub || el, meses: {}, total: 0 }
    g.meses[m] = (g.meses[m] || 0) + Number(v); g.total += Number(v); grupos.set(k, g)
  }
  for (const g of grupos.values()) {
    const s = sem(g.sub), o = sem(g.orgao)
    const lux = s.match(LUXO)
    if (lux) achados.push({ destino: 'absurdos', regra: 'luxo', fonte: 'tipo de despesa', orgao: g.orgao, titulo: `${g.sub}`, valor: Math.round(g.total), detalhe: `Pago por ${g.orgao} desde ${nomeMes(meses[0])} no tipo de despesa "${g.sub}".`, palavra: lux[0] })
    for (const f of FUNCAO) if (f.re.test(s) && !f.ok.test(o)) achados.push({ destino: 'absurdos', regra: 'funcao', fonte: 'tipo de despesa', orgao: g.orgao, titulo: `${g.sub}`, valor: Math.round(g.total), detalhe: `${g.orgao} pagou "${g.sub}", que não combina com a função do órgão.` })
    const base = NAO_E_COMPRA.test(s) ? [] : fechados.filter((m) => g.meses[m])
    if (base.length >= 4) {
      for (const m of base) {
        const outros = base.filter((x) => x !== m).map((x) => g.meses[x])
        const media = outros.reduce((t, x) => t + x, 0) / outros.length
        if (media > 0 && g.meses[m] > 3 * media && g.meses[m] - media >= (MIN_CURVA[lugar && lugar.tipo] || MIN_CURVA.municipio)) {
          achados.push({ destino: 'curva', regra: 'tipo_disparou', fonte: 'tipo de despesa', orgao: g.orgao, titulo: `${g.sub} em ${nomeMes(m)}`, valor: Math.round(g.meses[m]), media: Math.round(media), vezes: Math.round((g.meses[m] / media) * 10) / 10, mes: m,
            detalhe: `${g.orgao} pagou ${(g.meses[m] / media).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} vezes a média dos outros meses em "${g.sub}".` })
        }
      }
    }
  }
  // 2) contratações diretas: luxo no objeto e a mesma dispensa repetida no mesmo órgão
  const anoMin = Number(desde.slice(0, 4))
  const diretas = (d.diretas || []).filter((x) => Number(x.ano) >= anoMin)
  const rep = new Map()
  for (const x of diretas) {
    const ob = sem(x.objeto), org = String(x.orgao__descricao_orgao || x.orgao || '').trim()
    const lux = ob.match(LUXO)
    if (lux) achados.push({ destino: 'absurdos', regra: 'luxo', fonte: 'contratação direta', orgao: org, titulo: String(x.objeto || '').trim().slice(0, 160), detalhe: `${String(x.tipo || 'Contratação direta').trim()} ${String(x.numero || '').trim()} de ${org}.`, palavra: lux[0], processo: String(x.numero || '').trim() })
    for (const f of FUNCAO) if (f.re.test(ob) && !f.ok.test(sem(org))) achados.push({ destino: 'absurdos', regra: 'funcao', fonte: 'contratação direta', orgao: org, titulo: String(x.objeto || '').trim().slice(0, 160), detalhe: `${org} comprou sem licitação algo que não combina com a função do órgão.`, processo: String(x.numero || '').trim() })
    if (/dispensa/i.test(x.tipo || '') && ob.length >= 12 && !OBJETO_GENERICO.test(ob)) {
      const k = `${sem(org)}|${ob.split(' ').slice(0, 8).join(' ')}|${x.ano}`
      const l = rep.get(k) || { orgao: org, objeto: String(x.objeto || '').trim(), ano: x.ano, n: 0, numeros: [] }
      l.n++; l.numeros.push(String(x.numero || '').trim()); rep.set(k, l)
    }
  }
  for (const l of rep.values()) if (l.n >= 3) achados.push({ destino: 'mesa', regra: 'dispensa_repetida', fonte: 'contratação direta', orgao: l.orgao, titulo: l.objeto.slice(0, 160), detalhe: `${l.n} dispensas do mesmo objeto em ${l.ano} no mesmo órgão. Dividir para fugir da licitação é proibido (Lei 14.133, art. 75, §1º).`, vezes: l.n })
  // 3) ata usada por muitos órgãos
  const atas = new Map()
  for (const x of (d.atas || []).filter((a) => Number(a.ano) >= anoMin)) {
    const k = sem(x.numero_pregao)
    if (!k) continue
    const a = atas.get(k) || { pregao: String(x.numero_pregao).trim(), objeto: String(x.objeto || '').trim(), orgaos: new Set(), n: 0 }
    a.orgaos.add(String(x.orgao__sigla || x.orgao__descricao_orgao || '').trim()); a.n++; atas.set(k, a)
  }
  for (const a of atas.values()) if (a.orgaos.size >= 5) achados.push({ destino: 'mesa', regra: 'ata_muitos', fonte: 'uso de ata', orgao: [...a.orgaos].slice(0, 6).join(', '), titulo: a.objeto.slice(0, 160), detalhe: `A ata do pregão ${a.pregao} foi usada ${a.n} vezes por ${a.orgaos.size} órgãos. Conferir se a quantidade comprada cabe na ata e se o preço continua bom.`, vezes: a.orgaos.size })
  // nada se repete: o mesmo achado (regra, órgão, título) entra uma vez só
  const vistos = new Set()
  const unicos = achados.filter((a) => { const k = `${a.regra}|${sem(a.orgao)}|${sem(a.titulo)}`; if (vistos.has(k)) return false; vistos.add(k); return true })
  unicos.sort((a, b) => (b.valor || 0) - (a.valor || 0) || (b.vezes || 0) - (a.vezes || 0))
  const por = (dest) => unicos.filter((a) => a.destino === dest)
  return { absurdos: por('absurdos'), curva: por('curva'), mesa: por('mesa'), total: unicos.length, meses: meses.length, diretas: diretas.length, atas: (d.atas || []).length }
}

module.exports = { filtrar, LUXO, FUNCAO }
