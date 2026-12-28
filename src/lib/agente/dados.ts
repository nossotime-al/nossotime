import { doManual } from './manual'
import type { ItemResumo, Leitura, NumeroLido } from '../leituraDado'
import { metasComigo } from './agenda'
import { fraseChegada, fraseMetas, noMes, type LeituraMeta } from '../metaCentral'
import { meuNumero } from '../donoDoAssunto'
import { foraDaGestao, type Gestao } from '../daGestao'
import { tomDoNumero } from '../tomDoNumero'
import { base } from './ler'

/*
 * O Timi responde aos chefes e gabinetes sobre dados públicos, metas e pente-fino (dono 27/12 2h10: "todos os dados públicos, metas e
 * pente fino tem que ser respondidos... ele tem que saber responder tudo atualizado"). Só regras, sem IA: ele repete a frase que a coleta já
 * escreveu, com a fonte e a data, e nunca inventa número. O que não achar, ele diz que não achou e abre a página.
 * Quem lê do banco é src/telas/gestaoTimi.ts; aqui é só conta. Trava em scripts/testar-gestao-timi.mjs.
 */
export type Assunto = 'pente' | 'metas' | 'dados'
export type FonteLida = { id: string; nome: string; assunto: string }
export type DadosLidos = { fontes: FonteLida[]; leituras: Record<string, Leitura>; resumo: ItemResumo[]; /** de quem é a gestão: número de outro lugar não acende */ lugar?: Gestao }
export type LinhaQuadro = { nome: string; valor: string; detalhe: string; tom: Cor }
/** Verde, amarelo, vermelho; 'neutro' = não se mede, fica sem cor. */
export type Cor = 'ruim' | 'atencao' | 'bom' | 'neutro'
/** O desenho da resposta: o número que importa grande, até quatro linhas e a fonte miúda. O `texto` diz o mesmo, para copiar e para o histórico. */
export type QuadroTimi = { grande?: string; /** a cor do número grande */ tom?: Cor; titulo: string; apoio?: string; linhas: LinhaQuadro[]; rodape: string }
export type RespostaGestao = { texto: string; quadro?: QuadroTimi; /** página que o botão abre: ver telaDoTimi em src/lib/timi.ts */ abrir: string
  /** o que não coube: o botão Ver mais traz as próximas linhas (dono 28/12: ele dá todo o dado) */ resto?: Resto; /** palavras da pergunta que os números resumidos não têm: src/lib/agente/detalhes.ts procura no dado inteiro */ faltou?: string[]; /** nenhum número tem exatamente o nome pedido */ parecido?: boolean }
export type Resto = { titulo: string; linhas: LinhaQuadro[]; rodape: string; abrir: string }
/** O pedaço do pente-fino que ele usa (o resto da página é de src/telas/PenteFino.tsx). */
export type PenteLido = {
  vazio?: boolean; coletado_em: number; lugar?: { nome: string; tipo: 'estado' | 'municipio' }; dinheiro?: { contratado: { n: number; valor: number }; pago: { n: number; valor: number; empresas: number } } | null
  resumo: { compras: number; valor: number; graves: number; atencao: number; valor_graves: number; secretarias: { sec: string; nome: string; n: number; valor: number; graves: number }[] }
  itens: { objeto: string; sec: string; sec_nome: string; valor: number; nivel: 'grave' | 'atencao' | 'ok'; risco: number; flags: { nome: string }[]; fornecedor?: string; fornecedores?: { nome: string }[]; origem?: string }[]
  curva?: { itens: { nome: string; orgao: string; valor: number; nivel: string; explica: string }[] } | null; filtro?: { absurdos: { titulo: string; orgao: string; valor?: number; detalhe: string; nivel?: string }[] }
}

const PENTE = /\bpente ?-?fino\b|\bgastos? absurdos?\b|\babsurdos\b|\b(?:maior(?:es)?|pior(?:es)?|principa(?:l|is)) absurdos?\b|\bfora da curva\b|\bindicios?\b|\bsem licitac(?:ao|oes)\b|\b(?:contratos?|compras?|gastos?|pagamentos?|empresas?|fornecedor(?:es)?) (?:mais )?(?:suspeit|grave|estranh|irregular|errad|com alerta|de olho|com problema)/
const METAS = /\bmetas?\b/, DADOS = /\b(?:dados? publicos?|dados d[aoe]s?|indicador(?:es)?|numeros d[aoe]s?|estatisticas?)\b/
const PERGUNTA = /^(?:e |me |timi |entao )*(?:quant[oa]s?|quais|qual|que|quem|onde|quando|cade|como|tem|temos|ha|houve|existe|mostr\w*|list\w*|ver|vejo|diz|diga|dizer|fal[ae]|cont[ae]|o que|oque|sera que|resumo|resuma|a quantas|atualiz\w*|explic\w*|quero (?:ver|saber)|queria (?:ver|saber)|preciso (?:ver|saber)|sabe|analis\w*|(?:me )?(?:da|de) (?:um |o |os |a |as )?(?:resumo|dados|numeros?|situacao|panorama))\b|\?\s*$/
/** "Veja em dados públicos...", "olha no pente-fino...", "consulta a dengue": pedir para ver é perguntar (dono 28/12 15h42, fotos). O verbo só conta no
 *  começo e seguido de "o", "no", "quantos"...: "busca ativa" e "consultas de pré-natal" são dados. */
const VEJA = /^(?:(?:timi|por favor|entao|me|pode|voce pode|oi|ola) )*(?:vej[ao]|ve|olh[ae]r?|consult(?:a|e|ar)|verifi(?:ca|que|car)|pesquis(?:a|e|ar)|procur(?:a|e|ar)|bus(?:ca|que|car)|confer(?:e|ir)|confira|inform(?:a|e|ar)|abr(?:e|ir)|abra|me (?:pass[ae]|tra[gz]a?|traz|mand[ae]|inform[ae])) (?=(?:ai|la|para|pra|o|a|os|as|em|n[oa]s?|se|dados|quant\w+|qual|quais|como|numeros?)\b)/
/** Com prazo ou com alguém no meio é tarefa: "veja o estoque até sexta", "veja com a Ana o relatório". */
const TAREFA = /\b(?:ate (?:o dia|dia|as|segunda|terca|quarta|quinta|sexta|sabado|domingo|amanha|hoje)|amanha|com (?:o|a) \w+)\b/
/** Conversa sobre o próprio trabalho no app: comando, reunião, equipe. Não é dado público. */
const DO_APP = /\b(?:comandos?|tarefas?|demandas?|reunia\w*|reunioes|lembretes?|cobr\w+|prazos?|pendencias?|ciencia|online|ferias|chat|mensagens?|conversas?|avisos?|comigo|equipe|agenda|formulario|configurac\w*|senha|perfil|botao|monitoramentos?|vence[mr]?|vencendo|recebi|mandei|conclui|resolvi|concluid[oa]s?|criar|cria|marcar|mandar|enviar|convid\w+|participantes?|atas?)\b/
const COMO_USA = /^(?:o que (?:e|sao|significa|quer dizer)|para que serve|pra que serve|como (?:funciona|uso|usar|abro|abrir|entro|entrar|vejo|ver|acesso|crio|criar|faco|fazer))\b/
/** "Quantos contratos vencem em 60 dias?" e "quais as pendências do CAUC?" usam palavra de trabalho, mas são dado público (dono 28/12). */
const DADO_CERTO = /\b(?:cauc|contratos?|convenios?|emendas?|licitac\w+|obras? (?:federa\w+|parad\w+|atrasad\w+|paralisad\w+)|conselho tutelar)\b/, MEU = /\b(?:meus?|minhas?|comigo|eu|mim|comandos?|tarefas?|demandas?|reuni\w+|lembretes?)\b/
/** "O que tem atrasado pra mim?" (dono 27/12 12h46: respondeu com o tratamento de câncer que começou atrasado). Sem dizer de que dado fala, atraso,
 *  pendência e urgência são os da pessoa. "Que eu mandei" e "eu devo" também. */
const DO_TRABALHO = /^(?:atras\w*|venc\w*|pendent\w*|urgent\w*|parad\w*|aberto|abertos|aberta|abertas|novo|novos|nova|novas|novidades?|resolv\w*|faz\w*|fez|fiz|fizeram|devo|devendo|falta|faltam|faltando|tras|esperando|espera|chegou|conclu\w*|termin\w*|entreg\w*|mand\w*|receb\w*|obras?|projetos?|importantes?|prioridades?|primeiro|dias?|nao|servico|trabalho|sobrou|restou|estou|minhas|meus|deix\w*|perd\w*|esquec\w*|ficou)$/
const PESSOAL = /\b(?:eu (?:devo|mandei|pedi|fiz|esqueci|perdi)|(?:que|ja) mandei|me (?:mandaram|pediram|enviaram|cobraram|passaram))\b/
const doMeuTrabalho = (b: string) => PESSOAL.test(b) || !uteis(b).filter((w) => !DO_TRABALHO.test(w)).length && palavras(b).some((w) => DO_TRABALHO.test(w))
/** Palavras da pergunta que não dizem qual é o dado. */
const VAZIAS = new Set(('a o as os e de da do das dos em no na nos nas um uma uns umas para pra pro por com sem que qual quais quanto quanta quantos quantas quem onde quando como cade esta ta estao tao foi foram sao ser e era tem temos ha houve existe '
  + 'me mim eu nos nosso nossa nossos nossas meu minha seu sua mostra mostre mostrar mostrai lista liste listar ver vejo diz diga dizer fala fale falar conta conte contar saber quero queria preciso sabe sobre hoje agora atual atuais atualmente atualizado atualizada atualizados '
  + 'dados dado publicos publico publica numeros numero indicador indicadores estatistica estatisticas situacao resumo resuma panorama tudo todos todas toda todo geral valor total cidade municipio estado prefeitura governo maceio alagoas al ai la aqui isso esse essa este ano mes semana dia timi '
  + 'oi ola bom boa tarde noite favor anda andam vai vao andando indo ficou ficaram fica ficam subiu subiram caiu cairam aumentou aumentaram diminuiu diminuiram melhorou melhoraram piorou pioraram mudou mudaram mais menos muito muita bem mal ruim ruins melhor pior piores melhores ja ainda ultimo ultima ultimos ultimas taxa indice casos caso gente pessoas '
  + 'explica explique explicar analisa analise da de dar ate so se ou ao aos pelo pela entao tambem quantas tenho recebemos recebeu gastou gastamos gasta gastando gastos gasto gastar temos pagou pagamos feito feita recebe recebem recebeu chega chegam chegou chegaram veio vieram achou acharam encontrou apontou algo alguma algum coisa nada meta metas esteve mostrou nivel quadro quantidade falo informe tivemos teve tiveram houveram aconteceu aconteceram usam vivem moram passam leva estamos nota ficamos').split(' '))
export const raiz = (w: string) => { const x = w.replace(/(?:oes|aes|ao)$/, 'a').replace(/ais$/, 'al').replace(/eis$/, 'el').replace(/ns$/, 'm').replace(/([rz])es$/, '$1').replace(/s$/, ''); return x.length > 3 ? x : w }
/** "O prefeito quer saber da dengue, o que eu digo?" é a pergunta da dengue. */
const RECADO = /^(?:(?:o|a) )?(?:prefeit|governador|secretari|chefe|vice)\w* (?:quer|pediu|perguntou|precisa|vai perguntar)(?: para| pra)?(?: saber| ver)?(?: sobre| como esta)? | (?:o )?que (?:eu )?(?:digo|falo|respondo)$/g
export const limpa = (t: string) => base(t).replace(/[^a-z0-9%]+/g, ' ').trim().replace(RECADO, ' ').trim().replace(VEJA, '').trim()
export const palavras = (t: string) => limpa(t).split(' ').filter(Boolean)
export const uteis = (t: string) => palavras(t).filter((w) => !VAZIAS.has(w) && w.length > 1 && !/^\d+$/.test(w))
/** O jeito de falar de quem pergunta → as palavras que os dados usam. */
export const IGUAIS: Record<string, string> = {
  violencia: 'violentas homicidios seguranca', assassinato: 'homicidios violentas', assassinatos: 'homicidios violentas', crime: 'violentas seguranca', crimes: 'violentas seguranca', criminalidade: 'violentas seguranca', homicidio: 'homicidios violentas',
  vacina: 'vacinacao vacinal pni', vacinas: 'vacinacao vacinal pni', vacinacao: 'vacinal pni', vacinal: 'vacinacao pni', mortalidade: 'mortes obitos', morreram: 'mortes obitos', obitos: 'mortes', mortos: 'mortes', cobertura: 'vacinacao atencao', imunizacao: 'vacinacao pni', hospital: 'internacoes leitos', hospitais: 'internacoes leitos', postos: 'unidades atencao primaria', posto: 'unidades atencao primaria', ubs: 'unidades atencao primaria',
  escola: 'escolas educacao', escolas: 'educacao', aluno: 'matriculas', alunos: 'matriculas', estudantes: 'matriculas', ensino: 'educacao', evasao: 'abandono', analfabetismo: 'alfabetizacao', professores: 'professores docente', desempregados: 'desemprego', desempregado: 'desemprego', empregos: 'emprego', trabalho: 'emprego', vagas: 'emprego vagas',
  pobreza: 'pobreza cadastro', pobres: 'pobreza', cras: 'cras suas', esgoto: 'esgoto', transito: 'transito', acidente: 'acidentes', onibus: 'frota', carros: 'veiculos', motos: 'motos', chuvas: 'chuva', impostos: 'impostos arrecadacao iptu iss', imposto: 'impostos arrecadacao', iptu: 'arrecadacao iptu', iss: 'arrecadacao iss', icms: 'icms',
  receita: 'receita arrecadacao', receitas: 'receita arrecadacao', arrecadamos: 'arrecadacao', emenda: 'emendas', parlamentar: 'emendas', parlamentares: 'emendas', deputado: 'emendas', deputados: 'emendas', divida: 'divida', dividas: 'divida', turistas: 'turismo', praia: 'praias', remedio: 'remedios estoque', medicamento: 'remedios', medicamentos: 'remedios',
  gravidas: 'natal gestante', gestantes: 'natal gestante', bebes: 'bebes', infantil: 'bebes', fome: 'fome alimentar', moradores: 'populacao', habitantes: 'populacao', casas: 'moradia', habitacao: 'moradia habitacao', presos: 'presos presidios', cadeia: 'presidios', reclamacoes: 'ouvidoria', reclamacao: 'ouvidoria', bolsa: 'bolsa', recursos: 'dinheiro transferencias', verba: 'dinheiro transferencias', verbas: 'dinheiro transferencias', repasse: 'repasses', convenio: 'convenios',
  plantar: 'plantio', planta: 'plantio', impropria: 'improprios', improprias: 'improprios', pendencia: 'pendente', pendencias: 'pendente', arrecadou: 'arrecadacao', arrecada: 'arrecadacao', exportou: 'exportacoes', importou: 'importacoes', aposentou: 'aposentados', contratou: 'contratacoes contratos', repassou: 'repasses', transferiu: 'transferencias', uniao: 'transferencias federais', desmatado: 'desmatamento', desmatou: 'desmatamento', abriram: 'abertas', fecharam: 'fechadas', exportamos: 'exportacoes', importamos: 'importacoes', movimenta: 'pix', produziu: 'producao agropecuaria', agropecuaria: 'producao agro', alfabetizadas: 'alfabetizacao alfabetizada', alfabetizados: 'alfabetizacao alfabetizada', saeb: 'saeb aprendizagem', falta: 'estoque', escolar: 'escolas educacao',
}
/** Nome falado → as áreas (o "assunto" de cada página). */
const AREAS: [RegExp, string][] = [[/^saude(?: publica)?$/, 'Saúde'], [/^(?:educacao|ensino)$/, 'Educação'], [/^(?:assistencia|social|assistencia social)$/, 'Assistência social'], [/^(?:seguranca|violencia|criminalidade|seguranca publica)$/, 'Segurança'], [/^(?:dinheiro|recursos|verbas?|recurso federal|recursos federais)$/, 'Dinheiro que chega'],
  [/^(?:contas|financas|fiscal|orcamento|contas publicas)$/, 'Contas e compras'], [/^(?:obras|infraestrutura|meio ambiente|defesa civil)$/, 'Obras e cidade'], [/^(?:mobilidade|transito|transporte)$/, 'Mobilidade'], [/^(?:habitacao|moradia)$/, 'Habitação'], [/^(?:saneamento|agua esgoto)$/, 'Saneamento'],
  [/^(?:cultura|esporte|cultura esporte)$/, 'Cultura e esporte'], [/^(?:agricultura|agro|campo)$/, 'Agricultura'], [/^economia$/, 'Economia e população']]

const reais = (v: number) => { const f = (x: number, c: number) => x.toLocaleString('pt-BR', { maximumFractionDigits: c }); return v >= 1e9 ? `R$ ${f(v / 1e9, 2)} bi` : v >= 1e6 ? `R$ ${f(v / 1e6, 1)} mi` : v >= 1e3 ? `R$ ${f(v / 1e3, 0)} mil` : `R$ ${f(Math.round(v), 0)}` }
const n = (v: number, um: string, varios: string) => `${v.toLocaleString('pt-BR')} ${v === 1 ? um : varios}`
const data = (t: number, hora = false) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', ...(hora ? { year: 'numeric', hour: '2-digit', minute: '2-digit' } : {}) }).replace(', ', ' às ')
const oDia = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Maceio' })
export const corta = (t: string, k: number) => (t.length > k ? t.slice(0, k - 1).replace(/\s+\S*$/, '') + '…' : t)
export const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
export const ponto = (t: string) => (!t || /[.!?…]$/.test(t) ? t : `${t}.`)
export function mostra(x: QuadroTimi, abrir: string, sobra: LinhaQuadro[] = [], rodapeDoResto = x.rodape): RespostaGestao {
  const q = { ...x, linhas: x.linhas.map((l) => ({ ...l, detalhe: maiuscula(l.detalhe) })) }
  const texto = [(!q.grande ? q.titulo : /^[a-zà-ú]/.test(q.titulo) ? `${q.grande} ${q.titulo}` : `${q.titulo}: ${q.grande}`) + (q.linhas.length && !(q.grande && /^[^a-zà-ú]/.test(q.titulo)) ? ':' : '.'), ponto(q.apoio ?? ''), ...q.linhas.map((l) => `• ${l.nome}: ${ponto(l.valor)}${l.detalhe ? ` ${ponto(l.detalhe)}` : ''}`), q.rodape].filter(Boolean).join('\n')
  return { texto, quadro: q, abrir, ...(sobra.length ? { resto: { titulo: q.titulo, linhas: sobra, rodape: rodapeDoResto, abrir } } : {}) }
}

/**
 * De qual assunto a pessoa fala. `claro` = disse o nome (pente-fino, meta, dados públicos); sem isso, só vale se um dado bater com a frase
 * inteira. `antes` = o assunto da última resposta: "e na saúde?" continua nele.
 */
export function assuntoDe(dito: string, antes?: Assunto): { assunto: Assunto; claro: boolean; /** começou como pergunta: vale até com outra pergunta do Timi no ar */ pergunta: boolean } | null {
  const b = limpa(dito).replace(/^(?:(?:oi|ola|ei|opa|timi|bom dia|boa tarde|boa noite|por favor|entao) )+/, ''), qtd = b.split(' ').length
  if (!b || /^(?:cri|coloc|adicion|cadastr|mud|alter|apag|tir|mand|ped|pec|cobr|marc|agend|lembr|envi|avis)\w* /.test(b)) return null
  const inteira = base(dito).replace(/[^a-z0-9%]+/g, ' ').trim(), veja = VEJA.test(inteira) && !TAREFA.test(inteira)
  if (VEJA.test(inteira) && !veja && !PENTE.test(b) && !/\bdados publicos\b/.test(b)) return null
  const pergunta = PERGUNTA.test(b) || veja || /^falo (?:o |a |os |as )?(?:maior|pior|principa)/.test(b) || /\?\s*$/.test(dito), curta = qtd <= 5
  // disse "pente-fino" ou "dados públicos": é daqui, com qualquer jeito de falar. Pedido para outra pessoa o agente de regras já pegou antes
  const disse = qtd <= 25 && !COMO_USA.test(b)
  if (doManual(dito)) return null
  if (PENTE.test(b) && (pergunta || curta || disse)) return { assunto: 'pente', claro: true, pergunta }
  if (COMO_USA.test(b) || metasComigo(dito)) return null
  if (METAS.test(b) && (pergunta || curta) && !DO_APP.test(b.replace(/ n?o prazo\b| em dia\b/, ''))) return { assunto: 'metas', claro: true, pergunta }
  if (DADOS.test(b) && (pergunta || curta || (disse && /\bdados? publicos?\b/.test(b)))) return { assunto: 'dados', claro: true, pergunta }
  if ((DO_APP.test(b) || doMeuTrabalho(b)) && !(pergunta && DADO_CERTO.test(b) && !MEU.test(b))) return null
  if (antes && qtd <= 7 && /^(?:e |quais|qual|quanto|quem|mais|so )/.test(b)) return { assunto: antes, claro: false, pergunta }
  return (pergunta || curta) && uteis(b).length ? { assunto: 'dados', claro: false, pergunta } : null
}

/* ------------------------------------------------------------------ dados públicos */
const DATASUS2 = ['pni', 'sinan', 'sim', 'sinasc', 'siscan', 'sisvan', 'rx_prenatal', 'rx_bebes', 'rx_adolesc', 'rx_doen', 'rx_cancer']
/** O mesmo endereço de functions/leitura.js (PAGINA): a página onde o quadro mora. */
export const paginaDoQuadro = (q: string) => { const k = q.replace(/^datasus_/, ''); return k === q ? q : DATASUS2.includes(k) ? 'datasus2' : 'datasus' }
/** Emendas, contas e outros somam a cidade inteira: secretário(a) não ouve esse total como se fosse da pasta; a página mostra a parte dele(a). */
export const leiturasDe = (l: Record<string, Leitura>, area: string | null) => (area == null ? l : Object.fromEntries(Object.entries(l).filter(([q]) => meuNumero({ quadro: q }, area))))
const NOME_QUADRO: Record<string, string> = { pni: 'vacinacao vacina cobertura', sinan: 'doencas notificacao dengue', sim: 'mortes obitos mortalidade', sinasc: 'nascimentos nascidos', siscan: 'cancer exames mamografia', sisvan: 'nutricao peso', sih: 'internacoes hospital', sia: 'atendimentos ambulatorio', leitos: 'leitos hospital' }
type Achado = { q: string; pagina: string; assunto: string; n: NumeroLido; l: Leitura; nota: number; cobre: number; tom: Cor }
export const casa = (alvo: string[], p: string) => alvo.some((w) => w === p || raiz(w) === raiz(p) || (p.length >= 5 && w.startsWith(raiz(p))))
function procurar(d: DadosLidos, ps: string[]): Achado[] {
  const de = new Map(d.fontes.map((f) => [f.id, f])), l: Achado[] = []
  for (const [q, lt] of Object.entries(d.leituras)) {
    const pagina = paginaDoQuadro(q), f = de.get(pagina); if (!f || !Array.isArray(lt?.numeros)) continue
    const daPagina = [...palavras(f.nome), ...palavras(q), ...palavras(NOME_QUADRO[q.replace(/^datasus_/, '')] ?? ''), ...palavras(lt.plural ?? '')], doAssunto = palavras(f.assunto)
    for (const x of lt.numeros) {
      if (!x?.frase) continue
      const nome = palavras(x.nome), perto = [...(x.alias ?? []).flatMap(palavras), ...palavras(x.setor ?? '')], soma = (p: string) => (casa(nome, p) ? 5 : casa(perto, p) ? 4 : casa(daPagina, p) ? 3 : casa(doAssunto, p) ? 1 : 0)
      let nota = 0, bateu = 0
      for (const p of ps) { const v = Math.max(soma(p), ...(IGUAIS[p] ?? '').split(' ').filter(Boolean).map((y) => soma(y) * 0.9)); nota += v; if (v) bateu++ }
      if (bateu) l.push({ q, pagina, assunto: f.assunto, n: x, l: lt, nota: nota / ps.length, cobre: bateu / ps.length, tom: corDoLido(x, f.nome, d.lugar) })
    }
  }
  return l.sort((a, b) => b.nota - a.nota || b.n.peso - a.n.peso)
}
/** Toda resposta de dado público fecha assim (dono 28/12): a fonte e a hora da última atualização. */
export const rodapeDe = (fontes: [string, number | null | undefined][]) => {
  const v = [...new Map(fontes.map(([f, t]) => [f, t ?? 0])).entries()], t = Math.max(0, ...v.map(([, x]) => x))
  return `${v.length === 1 ? 'Fonte' : 'Fontes'}: ${v.map(([f]) => f).join('; ')}. ${t ? `Última atualização: ${data(t, true)}.` : 'A fonte não informou a hora da atualização.'}`
}
const fontesDe = (l: Achado[]) => rodapeDe(l.map((a) => [a.l.fonte, a.l.coletado_em ?? a.l.em]))
/**
 * A cor do número (dono 28/12 11h33: "se tiver bom, verde; médio, regular, amarelo; ruim, vermelho; e se não se medir, não tem cor"). É a mesma
 * regra das páginas de dados (src/lib/tomDoNumero.ts). O de outro lugar só compara, não acende.
 */
export function corDoLido(x: NumeroLido, pagina = '', lugar?: Gestao): Cor {
  if (x.de_fora || /\b(?:no|do) Brasil\b/.test(x.nome) || foraDaGestao({ nome: x.nome }, lugar)) return 'neutro'
  // melhorou, mas ainda pede atenção ("dengue caiu, e segue entre as piores"): é o regular
  if (x.situacao === 'atencao' && x.curta?.tom === 'bom') return 'atencao'
  return tomDoNumero({ nome: x.nome, valor: x.mostra, lido: x, assunto: `|${pagina}` }) || 'neutro'
}
/** Nome, número e o que mudou, nas palavras da coleta. */
const linhaDe = ({ n: x, tom }: Achado): LinhaQuadro => {
  const mudou = x.curta ? `${x.curta.forte} ${x.curta.resto}`.replace(/^(Subiu|Caiu): estava em /, '$1, era ').replace(/^Quase igual: estava em /, 'Estável, era ').trim() : x.ref ? `dado de ${x.ref}` : ''
  return { nome: x.nome, valor: x.mostra, tom, detalhe: x.meta_mostra && !/meta|limite/i.test(mudou) ? `${ponto(mudou)} Meta: ${x.meta_mostra}`.trim() : mudou }
}
const semRepetir = (l: Achado[]) => l.filter((a, k) => l.findIndex((b) => b.n.frase === a.n.frase) === k)
function resumoDosDados(d: DadosLidos): RespostaGestao {
  const l = d.resumo.slice(0, 5), quando = Math.max(0, ...Object.values(d.leituras).map((x) => x?.coletado_em ?? x?.em ?? 0))
  if (!Object.keys(d.leituras).length) return { texto: 'Não consegui ler os números agora. Tente de novo em instantes.', abrir: 'dados' }
  if (!l.length) return { texto: `Hoje nenhum dado público pede ação.${quando ? ` Última atualização: ${data(quando, true)}.` : ''} Pergunte por um assunto, por exemplo: "como está a dengue?"`, abrir: 'dados' }
  return mostra({ titulo: 'O que pede você hoje', linhas: l.map((i) => ({ nome: i.nome, valor: i.mostra, detalhe: i.forte.replace(/[.:]$/, ''), tom: i.tom })), rodape: rodapeDe(l.map((i) => { const x = d.leituras[i.quadro]; return [x?.fonte ?? 'Dados públicos', x?.coletado_em ?? x?.em ?? quando] })) }, l.length === 1 ? `dados:${l[0].pagina}` : 'dados')
}
/** A palavra como a pessoa escreveu, com o acento. */
const palavraDita = (dito: string, p: string) => dito.split(/[^\p{L}\d]+/u).find((w) => limpa(w) === p) ?? p
/** O nome falado aparece em várias páginas, mas a pessoa quer esta: "população" não é "população com rede de esgoto". */
const DONA: [RegExp, string][] = [[/^(?:(?:e|qual|quanto|como|esta|a|o|total|tamanho|da|de) )*populacao(?: (?:da|do|de|em|na|no|aqui|hoje|atual|total|cidade|municipio|estado|maceio|alagoas))*$|\bquant[oa]s (?:habitantes|moradores)\b/, 'ibge'], [/^(?!.*\bemendas?\b).*\bpix\b/, 'pix'],
  [/^(?!.*\bpublicos?\b).*\bempregos?\b/, 'emprego'], [/^(?!.*\b(?:propostas?|estado|estaduais)\b).*\bconvenios?\b/, 'convenios'], [/^(?!.*\bbairros?\b).*\bmort\w+ (?:n[oa] )?transito\b/, 'transito']]
/** null = nada bate com a pergunta (e ela não disse "dados públicos"): quem chamou responde de outro jeito. */
export function responderDados(dito: string, d: DadosLidos, claro: boolean): RespostaGestao | null {
  const dona = d.fontes.length > 1 && DONA.find(([re]) => re.test(limpa(dito)))?.[1]
  if (dona && d.leituras[dona]) { const r = responderDados(dito, { ...d, fontes: d.fontes.filter((f) => f.id === dona), leituras: { [dona]: d.leituras[dona] } }, false); if (r) return r }
  // "data sus", "datasus" e "SUS" são a área da Saúde; "mais grave" pede os piores números, mas "casos graves de dengue" é um dado
  const b = limpa(dito).replace(/\b(?:data ?sus|sus)\b/g, 'saude').replace(/\bcad ?unico\b/g, 'cadastro unico').replace(/\b(?:(?:mais|muito|esta|estao|ta|e) )graves?\b/g, 'pior'), ps = [...new Set(uteis(b))]
  const ruins = /\b(?:ruim|ruins|pior|piores|piorou|pioraram|problemas?|preocupa\w*|alertas?|atencao|critic\w+|urgente)\b/.test(b), bons = /\b(?:melhor|melhores|melhorou|melhoraram|bom|bons|positivo)\b/.test(b) && !ruins
  const chave = ps.filter((p) => !/^(?:problemas?|preocupa\w*|alertas?|atencao|critic\w+|urgente|positivo)$/.test(p))
  if (!chave.length) {
    if (!claro) return null
    if (bons) { const l = Object.entries(d.leituras).flatMap(([q, x]) => { const f = d.fontes.find((y) => y.id === paginaDoQuadro(q)); return f ? (x.numeros ?? []).map((y): Achado => ({ q, pagina: f.id, assunto: f.assunto, n: y, l: x, nota: 0, cobre: 0, tom: corDoLido(y, f.nome, d.lugar) })).filter((a) => a.tom === 'bom') : [] }).sort((a, z) => z.n.peso - a.n.peso).slice(0, 4)
      if (l.length) return mostra({ titulo: 'O que vai bem', linhas: l.map(linhaDe), rodape: fontesDe(l) }, 'dados') }
    return resumoDosDados(d)
  }
  const area = AREAS.find(([re]) => re.test(chave.join(' ')))?.[1]
  if (area) {
    const paginas = new Set(d.fontes.filter((f) => f.assunto === area).map((f) => f.id)), l = semRepetir(Object.entries(d.leituras).flatMap(([q, x]) => (paginas.has(paginaDoQuadro(q)) ? (x.numeros ?? []).filter((y) => y.frase).map((y): Achado => ({ q, pagina: paginaDoQuadro(q), assunto: area, n: y, l: x, nota: 0, cobre: 1, tom: corDoLido(y, d.fontes.find((f) => f.id === paginaDoQuadro(q))?.nome, d.lugar) })) : [])))
    if (l.length) {
      const ordem = bons ? ['bom', 'neutro', 'atencao', 'ruim'] : ['ruim', 'atencao', 'neutro', 'bom'], vistos = new Set<string>()
      // um número por quadro primeiro: a resposta mostra a área, não um dado só
      const s = semRepetir(l.sort((a, z) => ordem.indexOf(a.tom) - ordem.indexOf(z.tom) || z.n.peso - a.n.peso)), top = [...s.filter((a) => (vistos.has(a.q) ? false : (vistos.add(a.q), true))), ...s].filter((a, k, t) => t.indexOf(a) === k), mostro = top.slice(0, 4), mal = l.filter((a) => a.tom === 'ruim' || a.tom === 'atencao').length
      return mostra({ titulo: area, apoio: mal ? `${n(mal, 'número pede', 'números pedem')} atenção, de ${l.length}` : `${l.length === 1 ? 'O número está' : `Os ${l.length} números estão`} sem alerta`, linhas: mostro.map(linhaDe), rodape: fontesDe(mostro) }, mostro.every((a) => a.pagina === mostro[0].pagina) ? `dados:${mostro[0].pagina}` : 'dados', top.slice(4).map(linhaDe), fontesDe(top.slice(4)))
    }
    if (!claro && !d.fontes.some((f) => f.assunto === area)) return { texto: `Os dados de ${area} não fazem parte da sua secretaria.`, abrir: 'dados' }
  }
  const l = procurar(d, chave), melhor = l[0], fonte = d.fontes.find((f) => chave.every((p) => casa(palavras(f.nome), p) || (IGUAIS[p] ?? '').split(' ').some((y) => y && casa(palavras(f.nome), y))))
  // sem dizer "dados públicos", só vale quando a frase inteira bate; senão ele falaria de dado no meio de outro assunto
  if (!melhor || (!claro && (melhor.cobre < 0.6 || melhor.nota < 2.4))) {
    if (fonte) return { texto: `A fonte ainda não mandou os números de "${fonte.nome}". Assim que chegarem, eu conto aqui.`, abrir: `dados:${fonte.id}`, faltou: chave }
    if (claro && !Object.keys(d.leituras).length) return { texto: 'Não consegui ler os números agora. Tente de novo em instantes.', abrir: 'dados' }
    return claro ? { texto: 'Não achei esse dado entre os que o Nosso Time lê para você. Me diga com outras palavras.', abrir: 'dados', faltou: chave } : null
  }
  const iguais = semRepetir(l.filter((a) => a.nota >= melhor.nota * 0.85)), daPagina = iguais.filter((a) => a.pagina === melhor.pagina), todos = daPagina.length >= iguais.length / 2 ? daPagina : iguais, top = todos.slice(0, 3)
  const faltou = chave.filter((p) => !top.some((a) => procurar({ ...d, leituras: { [a.q]: a.l } }, [p]).length)), um = top.length === 1 ? top[0].n : null
  const exato = (Boolean(fonte) && chave.length > 1) || top.some((a) => { const t = uteis(a.n.nome); return t.length === chave.length && chave.every((p) => casa(t, p)) })
  const aviso = faltou.length ? `Não achei "${faltou.join(' ')}" nos números. ` : '', abrir = `dados:${top[0].pagina}`
  if (!um) return { ...mostra({ titulo: maiuscula(d.fontes.find((f) => f.id === top[0].pagina && chave.some((p) => casa(palavras(f.nome), p)))?.nome ?? chave.map((p) => palavraDita(dito, p)).join(' ')), linhas: top.map(linhaDe), rodape: aviso + fontesDe(top) }, abrir, todos.slice(3).map(linhaDe), todos.length > 3 ? fontesDe(todos.slice(3)) : ''), ...(faltou.length ? { faltou } : {}), ...(exato ? {} : { parecido: true }) }
  const x = linhaDe(top[0]), prev = um.prev?.mostra && um.prev.quando ? `No ritmo de hoje, ${um.prev.mostra} em ${um.prev.quando.replace(/^em /, '')}` : '', comp = um.compara ? `${um.compara.forte}${um.compara.resto}` : ''
  return { ...mostra({ grande: x.valor, tom: x.tom, titulo: x.nome, apoio: [x.detalhe, comp, prev].filter(Boolean).map((t) => ponto(maiuscula(t))).join(' '), linhas: [], rodape: aviso + fontesDe(top) }, abrir), ...(faltou.length ? { faltou } : {}), ...(exato ? {} : { parecido: true }) }
}

/* ------------------------------------------------------------------ metas */
const corDaMeta = (m: LeituraMeta) => ({ pes: 'ruim', reg: 'atencao', bom: 'bom' } as const)[m.e]
export function responderMetas(dito: string, l: LeituraMeta[]): RespostaGestao | null {
  const b = limpa(dito), chave = uteis(b).filter((p) => !/^(?:metas?|atrasad\w*|alcancad\w*|batid\w*|bateu|bater|batemos|cumprid\w*|prazo|risco|chega\w*|andando|parad\w*|gestao|central|falta|faltam|perto|longe|nenhuma|alguma|problemas?|em)$/.test(p))
  const linha = (m: LeituraMeta): LinhaQuadro => ({ nome: m.titulo, valor: m.hoje, detalhe: m.alcancada ? m.quando : `${m.alvo}, ${m.quando}`, tom: corDaMeta(m) }), ordem = (x: LeituraMeta) => (x.alcancada ? 3 : { pes: 0, reg: 1, bom: 2 }[x.e])
  if (chave.length) {
    const bate = l.map((m) => { const t = palavras(`${m.titulo} ${m.curto}`); return { m, v: chave.filter((p) => casa(t, p) || (IGUAIS[p] ?? '').split(' ').some((y) => y && casa(t, y))).length / chave.length } }).filter((x) => x.v >= 0.5).sort((a, z) => z.v - a.v), top = bate.filter((x) => x.v === bate[0].v)
    if (!top.length) return null // quem chamou procura nos dados públicos
    if (top.length > 1) return mostra({ titulo: `${n(top.length, 'meta', 'metas')} sobre isso`, linhas: top.slice(0, 5).map((x) => linha(x.m)), rodape: '' }, '')
    const m = top[0].m
    return mostra({ grande: m.hoje, tom: corDaMeta(m), titulo: m.titulo, apoio: `${maiuscula(m.alvo)}, prazo ${noMes(m.prazo)}. ${fraseChegada(m)}${m.projetos ? ` ${n(m.projetos, 'projeto cuida', 'projetos cuidam')} dela.` : ''}`, linhas: [], rodape: `Fonte: ${m.fonte}.` }, '')
  }
  if (!l.length) return { texto: 'Ainda não há metas criadas. A primeira nasce na Central, no computador.', abrir: '' }
  const so = /\balcancad|\bbatid|\bbateu|\bbatemos|\bcumprid/.test(b) ? { l: l.filter((m) => m.alcancada), t: 'alcançada', ts: 'alcançadas' } : /\batrasad|\brisco|\bnao cheg|\bfora do prazo|\bruim|\bruins|\bpior|\bproblema|\bparad/.test(b) ? { l: l.filter((m) => !m.alcancada && m.e !== 'bom'), t: 'que pede atenção', ts: 'que pedem atenção' } : null
  if (so) return so.l.length ? mostra({ grande: String(so.l.length), titulo: `${so.l.length === 1 ? `meta ${so.t}` : `metas ${so.ts}`}, de ${l.length}`, linhas: so.l.slice(0, 6).map(linha), rodape: '' }, '') : { texto: `Nenhuma meta ${so.t}, de ${l.length}.`, abrir: '' }
  const s = [...l].sort((a, z) => ordem(a) - ordem(z) || a.prazo - z.prazo)
  return mostra({ titulo: fraseMetas(l).replace(/\.$/, ''), linhas: s.slice(0, 6).map(linha), rodape: s.length > 6 ? `E mais ${s.length - 6} na Central, no computador.` : '' }, '')
}

/* ------------------------------------------------------------------ pente-fino: só depois da senha */
export const EXPLICA_PENTE: RespostaGestao = { texto: 'O pente-fino lê os contratos, as compras e os pagamentos e aponta o que foge do normal. É indício para conferir, não é prova. Só chefes e gabinetes abrem, com a senha de 6 dígitos. Pergunte: "como está o pente-fino de hoje?"', abrir: 'pente' }
export const perguntaOQueEPente = (dito: string) => COMO_USA.test(limpa(dito)) && PENTE.test(limpa(dito))
export function responderPente(dito: string, d: PenteLido, agora = Date.now(), frase: (t: string) => string = (t) => t): RespostaGestao {
  const abrir = 'pente', b = limpa(dito), quando = d.coletado_em ? `Última leitura: ${oDia(d.coletado_em) === oDia(agora) ? 'hoje' : oDia(d.coletado_em) === oDia(agora - 864e5) ? 'ontem' : data(d.coletado_em).slice(0, 5)}, às ${data(d.coletado_em, true).slice(-5)}.` : ''
  if (d.vazio || (!d.itens.length && !d.resumo.compras)) return { texto: `O pente-fino ainda não tem leitura para mostrar.${quando ? ` ${quando}` : ''}`, abrir }
  type I = PenteLido['itens'][number]
  const quem = (i: I) => i.fornecedor || i.fornecedores?.[0]?.nome || '', linha = (i: I): LinhaQuadro => ({ nome: corta(frase(i.origem === 'pagamentos' && i.fornecedor ? i.fornecedor : i.objeto), 70), valor: reais(i.valor), detalhe: `${i.flags.slice(0, 2).map((f) => f.nome).join('; ') || 'Sem alerta'}. ${corta(frase(i.sec_nome), 50)}`, tom: i.nivel === 'grave' ? 'ruim' : i.nivel === 'atencao' ? 'atencao' : 'neutro' })
  const nivel = { grave: 0, atencao: 1, ok: 2 }, pioresDe = (l: I[]) => [...l].sort((a, z) => nivel[a.nivel] - nivel[z.nivel] || z.risco - a.risco || z.valor - a.valor), fim = `É indício para conferir, não é prova. ${quando}`
  const chave = uteis(b).filter((p) => !/^(?:pente|fino|graves?|contratos?|compras?|pagamentos?|pagas?|pagos?|contratad[oa]s?|suspeit\w*|estranh\w*|irregular\w*|errad\w*|alertas?|atencao|olho|indicios?|empresas?|fornecedor(?:es)?|secretarias?|problemas?|fortes?|maior(?:es)?|principa\w+|licitac\w+|orgaos?|dinheiro|novidades?|novos?|nov[ao]|absurdos?|fora|curva)$/.test(p))
  // "o maior absurdo na saúde": só os daquele órgão ou assunto
  const doPedido = <T extends { orgao: string }>(l: T[], nome: (x: T) => string) => l.filter((x) => { const t = palavras(`${x.orgao} ${nome(x)}`); return chave.every((p) => casa(t, p)) }), sobre = chave.length ? ` sobre "${chave.map((p) => palavraDita(dito, p)).join(' ')}"` : ''
  const todosAbsurdos = d.filtro?.absurdos ?? [], absurdos = doPedido(todosAbsurdos, (x) => x.titulo), curva = doPedido(d.curva?.itens ?? [], (x) => x.nome), soUm = /\b(?:maior|pior|principal) (?:gasto )?absurdo\b/.test(b)
  if (soUm && absurdos.length) {
    const a = [...absurdos].sort((x, z) => (z.valor ?? 0) - (x.valor ?? 0))[0]
    return mostra({ ...(a.valor ? { grande: reais(a.valor) } : {}), tom: 'ruim', titulo: corta(frase(a.titulo), 90), apoio: `${ponto(corta(a.detalhe, 160))} ${corta(frase(a.orgao), 60)}`, linhas: [], rodape: fim }, abrir)
  }
  if (/\babsurdos?\b/.test(b)) return absurdos.length ? mostra({ grande: absurdos.length.toLocaleString('pt-BR'), tom: 'ruim', titulo: absurdos.length === 1 ? 'gasto absurdo' : 'gastos absurdos', linhas: [...absurdos].sort((a, z) => (z.valor ?? 0) - (a.valor ?? 0)).slice(0, 4).map((a) => ({ nome: corta(frase(a.titulo), 70), valor: a.valor ? reais(a.valor) : '', detalhe: `${ponto(corta(a.detalhe, 120))} ${corta(frase(a.orgao), 50)}`, tom: 'ruim' })), rodape: fim }, abrir) : { texto: `Nenhum gasto absurdo${sobre} nesta leitura. ${quando}`, abrir }
  if (/\bfora da curva\b/.test(b)) return curva.length ? mostra({ grande: curva.length.toLocaleString('pt-BR'), tom: curva.some((c) => c.nivel === 'grave') ? 'ruim' : 'atencao', titulo: curva.length === 1 ? 'caso fora da curva' : 'casos fora da curva', linhas: [...curva].sort((a, z) => Number(z.nivel === 'grave') - Number(a.nivel === 'grave') || z.valor - a.valor).slice(0, 4).map((c) => ({ nome: corta(frase(c.nome), 70), valor: reais(c.valor), detalhe: `${ponto(corta(c.explica, 120))} ${corta(frase(c.orgao), 50)}`, tom: c.nivel === 'grave' ? 'ruim' : 'atencao' })), rodape: fim }, abrir) : { texto: `Nada fora da curva${sobre} nesta leitura. ${quando}`, abrir }
  if (chave.length) {
    const sec = d.resumo.secretarias.filter((s) => chave.every((p) => casa(palavras(`${s.nome} ${s.sec}`), p)))
    if (sec.length) {
      const s = sec.sort((a, z) => z.n - a.n)[0], l = pioresDe(d.itens.filter((i) => (i.sec === s.sec || i.sec_nome === s.nome) && i.nivel !== 'ok'))
      return mostra({ grande: s.graves ? s.graves.toLocaleString('pt-BR') : undefined, tom: 'ruim', titulo: `${s.graves === 1 ? 'caso grave' : s.graves ? 'casos graves' : 'Nenhum caso grave'}: ${maiuscula(frase(s.nome))}`, apoio: `Em ${n(s.n, 'compra', 'compras')}, ${reais(s.valor)}`, linhas: l.slice(0, 3).map(linha), rodape: fim }, abrir)
    }
    const l = pioresDe(d.itens.filter((i) => { const t = palavras(`${i.objeto} ${i.sec_nome} ${quem(i)} ${(i.fornecedores ?? []).map((f) => f.nome).join(' ')} ${i.flags.map((f) => f.nome).join(' ')}`); return chave.every((p) => casa(t, p)) }))
    if (!l.length) return { texto: `Não achei "${chave.join(' ')}" no pente-fino. ${quando}`, abrir }
    const alerta = l.filter((i) => i.nivel !== 'ok').length
    return mostra({ grande: reais(l.reduce((s, i) => s + (i.valor || 0), 0)), titulo: `em ${n(l.length, 'registro', 'registros')}, ${alerta ? `${alerta} com alerta` : 'nenhum com alerta'}`, linhas: l.slice(0, 3).map(linha), rodape: fim }, abrir)
  }
  if (/\b(?:secretarias?|orgaos?)\b/.test(b)) { const l = d.resumo.secretarias.filter((s) => s.graves).sort((a, z) => z.graves - a.graves || z.valor - a.valor); return l.length ? mostra({ titulo: 'Onde há mais casos graves', linhas: l.slice(0, 5).map((s) => ({ nome: maiuscula(frase(s.nome)), valor: s.graves.toLocaleString('pt-BR'), detalhe: '', tom: 'ruim' })), rodape: fim }, abrir) : { texto: `Nenhuma secretaria com caso grave nesta leitura. ${quando}`, abrir } }
  const r = d.resumo, din = d.dinheiro
  if (din && /\bquanto\b.*\b(?:pag\w+|contratad\w+|gast\w+|dinheiro)\b/.test(b)) return mostra({ grande: reais(din.pago.valor), titulo: `pagos a ${n(din.pago.empresas, 'empresa', 'empresas')}`, apoio: `Contratado: ${reais(din.contratado.valor)}`, linhas: [], rodape: quando }, abrir)
  const piores = pioresDe(d.itens).filter((i) => i.nivel !== 'ok').slice(0, 3)
  return mostra({ grande: r.graves ? r.graves.toLocaleString('pt-BR') : undefined, tom: 'ruim', titulo: r.graves ? `${r.graves === 1 ? 'caso grave' : 'casos graves'}, somando ${reais(r.valor_graves)}` : 'Nenhum caso grave', apoio: `${r.atencao.toLocaleString('pt-BR')} de olho, em ${n(r.compras, 'compra', 'compras')}${todosAbsurdos.length ? `. ${n(todosAbsurdos.length, 'gasto absurdo', 'gastos absurdos')}` : ''}`, linhas: piores.map(linha), rodape: fim }, abrir)
}
