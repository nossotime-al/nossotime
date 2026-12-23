/*
 * Texto do aviso de dinheiro no WhatsApp (dono 23/12: "tá muito confuso ainda"; "fica a sua tarefa, mas o resto tem que
 * mudar, tem que ser mais explicável").
 * O modelo aprovado na Meta (aviso_trabalho: "Sua tarefa {1} foi atualizada. Status atual: {2}") continua o mesmo; muda só o
 * campo {2}, que vira uma explicação corrida: quem pagou quanto, a quem, quando, para quê, que já foi pago e onde ver.
 * A Meta não aceita quebra de linha nem tab nem 4 espaços seguidos dentro do campo, então tudo sai numa linha.
 * Só dados que a fonte traz (dono 12/12): nada inventado, nada de "Todas as áreas", nada repetido.
 */
/** Lugar do gasto como o Portal escreve ("MACEIÓ - AL", "ALAGOAS (UF)") em português de gente. */
function lugarDoGasto(t) {
  const x = String(t || '').trim()
  if (!x) return ''
  const nome = (n) => n.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/ (De|Da|Do|Das|Dos|E) /g, (m) => m.toLowerCase())
  let m = x.match(/^(.+?)\s*-\s*([A-Z]{2})$/)
  if (m) return `${nome(m[1])} (${m[2]})`
  m = x.match(/^(.+?)\s*\(UF\)$/i)
  if (m) return `Estado de ${nome(m[1])}`
  return nome(x)
}
const reais = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

// palavras que o Portal escreve sem acento
const ACENTO = {
  transferencias: 'transferências', transferencia: 'transferência', penitenciario: 'penitenciário', penitenciaria: 'penitenciária',
  indigena: 'indígena', indigenas: 'indígenas', basica: 'básica', basico: 'básico', saude: 'saúde', municipio: 'município', municipios: 'municípios',
  assistencia: 'assistência', publica: 'pública', publico: 'público', publicas: 'públicas', publicos: 'públicos', servico: 'serviço', servicos: 'serviços',
  seguranca: 'segurança', gestao: 'gestão', maceio: 'Maceió', media: 'média', vigilancia: 'vigilância', sanitaria: 'sanitária',
  farmaceutica: 'farmacêutica', crianca: 'criança', criancas: 'crianças', adolescencia: 'adolescência', agua: 'água', regiao: 'região',
  tecnico: 'técnico', tecnica: 'técnica', medio: 'médio', pedagogico: 'pedagógico', emergencia: 'emergência', urgencia: 'urgência',
  policia: 'polícia', ministerio: 'ministério', orgao: 'órgão', orgaos: 'órgãos', nao: 'não', sao: 'São', joao: 'João', inclusao: 'inclusão',
  economica: 'econômica', economico: 'econômico', politica: 'política', politicas: 'políticas', especifico: 'específico', medico: 'médico',
  hospital: 'hospital', familia: 'família', familias: 'famílias', ambito: 'âmbito', area: 'área', areas: 'áreas', academica: 'acadêmica',
  agencia: 'agência', camara: 'câmara', proprio: 'próprio', propria: 'própria', unico: 'único', unica: 'única', fisica: 'física', historico: 'histórico',
  estrategica: 'estratégica', estrategico: 'estratégico', logistica: 'logística', transito: 'trânsito', esgotamento: 'esgotamento', rodoviario: 'rodoviário',
  educacional: 'educacional', diretorio: 'diretório', patrimonio: 'patrimônio', nucleo: 'núcleo', ensino: 'ensino', alagoas: 'Alagoas',
}
const MINUSCULA = new Set(['a', 'o', 'as', 'os', 'ao', 'aos', 'à', 'às', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no', 'nas', 'nos', 'para', 'por', 'pela', 'pelo', 'com'])
const SIGLA = new Set(['SUS', 'FUNDEB', 'FNDE', 'PDDE', 'PNAE', 'PNATE', 'AL', 'UF', 'MAC', 'CAPS', 'SAMU', 'ICMS', 'IPVA', 'IPI', 'FPM', 'FPE', 'CGU', 'PIX', 'UPA', 'UBS', 'ESF', 'BPC', 'PAC', 'FUNPEN', 'DATASUS', 'SUAS', 'CRAS', 'CREAS', 'IFAL', 'UFAL', 'UNEAL', 'CNPJ', 'II', 'III', 'IV'])

/** Nome como o Portal escreve ("TRANSFERENCIAS AOS ENTES", "Fundo Penitenciario Do Estado") em português de gente. */
function nomeLimpo(t) {
  const x = String(t || '').replace(/\s+/g, ' ').trim()
  if (!x) return ''
  return x.split(' ').map((w, i) => {
    if (SIGLA.has(w.replace(/[^\p{L}]/gu, '').toUpperCase()) && w === w.toUpperCase()) return w
    const m = w.match(/^([^\p{L}]*)([\p{L}]+)([^\p{L}]*)$/u)
    if (!m) return w
    let [, antes, p, depois] = m
    const baixa = p.toLowerCase()
    if (i > 0 && MINUSCULA.has(baixa)) return antes + baixa + depois
    let certa = ACENTO[baixa] || baixa.replace(/cao$/, 'ção').replace(/coes$/, 'ções')
    // palavra que já veio com acento ou caixa misturada (ex.: "McDonald") fica como veio, só com a primeira maiúscula
    if (/[^\x00-\x7F]/.test(p) && !ACENTO[baixa]) certa = p.toLowerCase()
    return antes + certa.charAt(0).toUpperCase() + certa.slice(1) + depois
  }).join(' ')
}

const MASC = /^(ministério|governo|fundo|conselho|município|estado|instituto|departamento|hospital|consórcio|tesouro|banco|programa|centro|comando|tribunal|gabinete|núcleo|serviço|sistema)\b/i
const FEM = /^(secretaria|prefeitura|escola|fundação|associação|universidade|câmara|assembleia|caixa|união|superintendência|agência|empresa|companhia|cooperativa|diretoria|coordenadoria|unidade|casa|creche|federação|polícia)\b/i
/** "o Ministério da Educação", "a Prefeitura", "Maceió" (sem artigo). */
const comArtigo = (n) => (MASC.test(n) ? `o ${n}` : FEM.test(n) ? `a ${n}` : n)
/** "ao Fundo ...", "à Escola ...", "para Maceió". */
const paraQuem = (n) => (MASC.test(n) ? `ao ${n}` : FEM.test(n) ? `à ${n}` : `para ${n}`)
const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const juntar = (l) => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`)
const diaBr = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso || '') ? iso.slice(0, 10).split('-').reverse().join('/') : '')
const areaDe = (a) => (a.area_nome && !/^todas/i.test(a.area_nome) ? a.area_nome : '')

/** Programa sem o começo burocrático ("Transferências aos Entes Federativos para ..."). */
const programa = (n) => nomeLimpo(n).replace(/^Transferências? (aos|a|às) (Entes|Estados|Municípios)( Federativos)? (para|p\/) /i, '').replace(/^./, (c) => c.toUpperCase())

/** Recebedores: "ao Fundo X" / "ao A, ao B e ao C, R$ 29.892,00 para cada um" / "ao A (R$ 1), ao B (R$ 2) e mais 3". */
function recebedores(quem, para) {
  const l = (quem || []).filter((x) => x && x.nome).map((x) => ({ nome: nomeLimpo(x.nome), valor: x.valor || 0 }))
  if (!l.length) return para ? paraQuem(nomeLimpo(para)) : ''
  if (l.length === 1) return paraQuem(l[0].nome)
  const iguais = l.every((x) => Math.abs(x.valor - l[0].valor) < 0.01)
  const mostra = l.slice(0, 4)
  const resto = l.length - mostra.length
  const nomes = mostra.map((x) => paraQuem(x.nome) + (iguais ? '' : ` (${reais(x.valor)})`))
  if (resto) nomes.push(`a mais ${resto} recebedores`)
  return juntar(nomes) + (iguais ? `, ${reais(l[0].valor)} para cada um` : '')
}

const limpar = (s) => String(s).replace(/[\n\t\r]+/g, ' ').replace(/ {2,}/g, ' ').replace(/ ([.,])/g, '$1').trim().slice(0, 1000)
const PAGO = 'O dinheiro já foi pago, não é promessa.'

/** Campo {2} do aviso_trabalho para os avisos de dinheiro. Devolve '' quando o tipo não é desses (fica o texto antigo). */
function fraseWhats(a) {
  if (!a || !a.tipo) return ''
  if (a.tipo === 'transferencia') {
    const origem = nomeLimpo(a.origem) || 'Governo Federal'
    const quem = recebedores(a.quem, a.para)
    const acoes = (a.acoes || []).filter((x) => x && x.nome)
    const para = acoes.length ? `É do programa ${juntar(acoes.map((x) => programa(x.nome) + (acoes.length > 1 ? ` (${reais(x.valor)})` : '')))}.` : areaDe(a) ? `É da área de ${areaDe(a)}.` : ''
    const total = a.total_mes && a.total_mes - a.valor > 0.5
      ? `${a.mes_rotulo ? `Em ${a.mes_rotulo}` : 'No mês'}, ${comArtigo(origem)} já pagou ${reais(a.total_mes)}${a.para ? ` para ${nomeLimpo(a.para)}` : ''}, contando este.` : ''
    return limpar(`${maiuscula(comArtigo(origem))} pagou ${reais(a.valor)}${a.mes_rotulo ? ` em ${a.mes_rotulo}` : ''} ${quem}. ${para} ${PAGO} ${total} Veja no Painel, página Transferências da União.`)
  }
  if (a.tipo === 'repasse_estado') {
    const imp = a.imposto || 'imposto'
    const fundeb = /fundeb/i.test(imp)
    const uso = fundeb ? 'Só pode ser usado na educação básica.' : 'A Prefeitura decide onde usar (a lei manda pôr pelo menos 15% na Saúde e 25% na Educação).'
    const total = a.total_ano && a.total_ano - a.valor > 0.5 ? `${a.ano ? `Em ${a.ano}` : 'No ano'}, o Estado já repassou ${reais(a.total_ano)} de ${imp}, contando este.` : ''
    return limpar(`O Governo do Estado de Alagoas repassou ${reais(a.valor)} de ${imp}${a.para ? ` para ${nomeLimpo(a.para)}` : ''}${a.ano ? ` em ${a.ano}` : ''}. É a parte do ${imp} que o Estado arrecada e, por lei, repassa às cidades. ${uso} ${PAGO} ${total} Veja no Painel, página Repasses do Estado.`)
  }
  if (a.tipo === 'emenda') {
    const quem = [nomeLimpo(a.origem), a.cargo && !/bancada/i.test(a.origem || '') ? a.cargo.toLowerCase() : ''].filter(Boolean).join(', ')
    const lugar = lugarDoGasto(a.destino)
    const area = areaDe(a)
    return limpar(`O Governo Federal pagou ${reais(a.valor)} da ${a.titulo}${a.tipo_emenda ? ` (${String(a.tipo_emenda).toLowerCase()})` : ''}${quem ? `, indicada por ${quem}` : ''}. ${lugar ? `O dinheiro vai para ${lugar}${area ? `, na área de ${area}` : ''}.` : area ? `É da área de ${area}.` : ''} ${PAGO} No total, a emenda já teve ${reais(a.pago_total)} pagos de ${reais(a.empenhado)} reservados no orçamento. Veja no Painel, página Emendas.`)
  }
  if (a.tipo === 'emenda_pix') {
    return limpar(`O Governo Federal pagou ${reais(a.valor)} da emenda PIX ${a.codigo || ''}${a.ano ? ` de ${a.ano}` : ''}${a.origem ? `, indicada por ${nomeLimpo(a.origem)}` : ''}${a.para ? `, ${paraQuem(nomeLimpo(a.para))}` : ''}. ${a.objeto ? `É para: ${nomeLimpo(a.objeto)}.` : ''} ${PAGO} No total, o plano já teve ${reais(a.pago_total)} pagos de ${reais(a.valor_plano)}. Veja no Painel, página Emendas PIX.`)
  }
  if (a.tipo === 'convenio' || a.tipo === 'prazo_convenio') {
    const origem = nomeLimpo(a.origem) || 'Governo Federal'
    const quem = nomeLimpo(a.convenente)
    const onde = a.onde ? `, em ${a.onde}` : ''
    const objeto = a.objeto ? `É para: ${nomeLimpo(a.objeto)}.` : ''
    const fim = diaBr(a.fim)
    if (a.tipo === 'prazo_convenio') {
      return limpar(`O convênio ${a.numero || ''} d${comArtigo(origem).startsWith('a ') ? 'a' : 'o'} ${origem}${quem ? ` com ${comArtigo(quem)}` : ''}${onde ? `${onde},` : ''} termina${fim ? ` em ${fim}` : ' em breve'}. ${objeto} Depois do fim vem a prestação de contas ao ministério. Já foram liberados ${reais(a.liberado)} de ${reais(a.valor_total)}. Veja no Painel, página Convênios federais.`)
    }
    return limpar(`${maiuscula(comArtigo(origem))} liberou ${reais(a.valor)} do convênio ${a.numero || ''}${quem ? ` ${paraQuem(quem)}` : ''}${onde}. ${objeto} ${PAGO} No total, foram liberados ${reais(a.liberado)} de ${reais(a.valor_total)} do convênio${fim ? `, que vale até ${fim}` : ''}. Veja no Painel, página Convênios federais.`)
  }
  return ''
}

module.exports = { fraseWhats, nomeLimpo, lugarDoGasto }
