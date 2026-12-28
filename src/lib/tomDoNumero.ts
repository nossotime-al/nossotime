/*
 * A cor de um número (dono 24/12 9h20: "todos os números que tiver ruim, seja nos dados públicos, na central, no pente fino... tem que
 * aparecer ruim, com a cor, não com cor branca"). Uma regra só para o app inteiro, na ordem:
 *  1. o que a leitura do dado já concluiu (abaixo da meta, acima do limite);
 *  2. o parâmetro oficial, para os números mais conhecidos;
 *  3. a comparação com os outros estados ou capitais;
 *  4. palavras que já dizem que é problema (pendências, atrasados, vencidos, paralisadas), quando não é zero;
 *  5. o rumo: piorou desde a última vez.
 * Dono 24/12 11h34: "o que tá bom, verde, o que tá ruim, vermelho... ainda tá tudo branco". Por isso a regra também lê o que a página já
 * escreve em volta do número: o selo de melhor ou pior, a lei ("a lei manda 25%"), a posição ("30ª de 102"), quanto mudou ("+26%",
 * "eram 200") e o assunto (morte, roubo e fome são ruins; cura, cobertura e emprego são bons).
 * Dono 25/12 11h12: "o que tiver bom, verde. O que tiver regular, amarelo. O que tiver ruim, vermelho. E o que não se medir, fica branco mesmo".
 * Número que só informa (142 escolas, 957 mil habitantes) não é bom nem ruim e fica na cor do texto. Sem imports de execução: a trava roda direto.
 */
import type { Curta, NumeroLido } from './leituraDado'

export type Tom = '' | 'ruim' | 'atencao' | 'bom'
const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const primeiro = (t: string) => { const m = t.match(/-?\d[\d.]*(?:,\d+)?/); return m ? Number(m[0].replace(/\./g, '').replace(',', '.')) : null }
const cor = (t?: Curta['tom'] | NumeroLido['situacao']): Tom => (t && t !== 'neutro' ? t : '')

/** [nome, bom a partir de, ruim abaixo de]; com "cai", o contrário: [nome, bom até, ruim acima de]. */
const OFICIAIS: { nome: RegExp; pct?: boolean; bom: number; ruim: number; cai?: true }[] = [
  // metas do IDEB (PNE)
  { nome: /ideb.*(iniciais|1.? ao 5)/, bom: 6, ruim: 5.5 }, { nome: /ideb.*(finais|6.? ao 9)/, bom: 5.5, ruim: 5 }, { nome: /ideb.*medio/, bom: 5.2, ruim: 4.7 },
  // Programa Nacional de Imunizações: 90% nas duas primeiras, 95% nas outras
  { nome: /^(bcg|rotavirus)\b/, pct: true, bom: 90, ruim: 80 }, { nome: /^(penta(valente)?|poliomielite|polio|pneumococica|meningococica|triplice viral|hepatite [ab]|febre amarela|varicela)\b/, pct: true, bom: 95, ruim: 80 },
  // Constituição e Fundeb: 25% em ensino, 70% para os profissionais da educação
  { nome: /(aplicad|minimo|gasto).*(ensino|educacao)/, pct: true, bom: 25, ruim: 25 }, { nome: /fundeb.*(profissionais|salario|remuneracao)/, pct: true, bom: 70, ruim: 70 },
  // Marco Legal do Saneamento: 99% com água, 90% com esgoto, perda de água até 25%
  { nome: /perda.*agua|agua.*perd/, pct: true, bom: 25, ruim: 40, cai: true }, { nome: /(populacao|atendid|cobertura|com ).*esgoto|esgoto.*(coletad|tratad|atendid)/, pct: true, bom: 90, ruim: 60 }, { nome: /(populacao|atendid|cobertura|com ).*agua (encanada|tratada)|agua.*(atendid|cobertura)/, pct: true, bom: 99, ruim: 85 },
  // faixas das próprias fontes: vulnerabilidade social (Ipea) e desenvolvimento humano (PNUD)
  { nome: /^ivs\b(?! \/)/, bom: 0.3, ruim: 0.4, cai: true }, { nome: /^idhm\b/, bom: 0.7, ruim: 0.55 },
  { nome: /(vagas|lotacao|ocupacao).*(presidi|prisiona)|ocupadas nos presidios|^vagas ocupadas|^das vagas ocupadas|^(presidio|penitenciaria|cadeia)\b/, pct: true, bom: 100, ruim: 100, cai: true },
]
const PROBLEMA = /\b(pendencias?|pendentes?|atrasad[oa]s?|vencid[oa]s?|paralisad[oa]s?|parad[oa]s?|impedid[oa]s?|irregular(es|idades?)?|inadimplentes?|inadimplencia|nao cumprid[oa]s?|reprovad[oa]s? nas contas)\b/

/** Assunto em que mais é pior. A primeira lista vence as outras ("fora da cobertura", "sem coleta de lixo"). */
const PIOR_JA = /\bfora d[aoe]s?\b|\babaixo d[aeo]\b|\bacima d[ao] (numero|limite|teto|capacidade)\b|\bsem (agua|esgoto|coleta|concurso|condenacao|banheiro|luz|energia|internet|vagas?|medico|atendimento|vacina|prenatal|pre-natal|creche|estudar|registro|saneamento|rede)\b|\bnao (receb|atend|alcan|cumpr|estuda|tem|tiveram)|\b(dava|dariam?|davam|podiam?|poderiam?) para evitar\b/
const MELHOR_JA = /\bcurad[oa]s?\b|\bcumprid[oa]s\b|\bresolvid[oa]s\b|\besclarecid[oa]s\b|\bapreendid[oa]s\b|\bcom seguranca alimentar\b|\bsem seca\b|\bcobert(ura|as?|os?)\b|\bevitad[oa]s\b|\b(erradicacao|reducao)\b|\brecuperad[oa]s\b/
const PIOR = /\b(mortes?|obitos?|mortalidade|homicidios?|feminicidios?|assassinatos?|latrocinios?|estupros?|tentativas? de|roub(os?|adas?)|furt(os?|adas?)|suicidios?|desaparecid[oa]s|letalidade|violencias?|agress(ao|oes)|casos?|surtos?|epidemia|dengue|chikungunya|zika|covid|sifilis|tuberculose|hanseniase|fome|inseguranca (leve|moderada|grave|alimentar)|(extrema )?pobreza|miseria|desemprego|desocupacao|desocupad[oa]s|subutilizacao|informalidade|demiss(ao|oes)|desligamentos|analfabet\w*|abandono|reprovacao|evasao|distorcao|desnutricao|baixo peso|magreza|obesidade|fumantes|sedentari\w*|prematur[oa]s|precari[oa]s?|improvisad[oa]s?|cortico|adensamento|improprios?|coliformes|turbidez|lixao|queimadas?|focos|desmatamento|desmata\w*|nativa perdida|acidentes?|feridos|flagrados|sancoes|sancionad[oa]s|punid[oa]s|deficit|divida|descontad[oa]s?|cortad[oa]s?|estiagem|seca|derrubad[oa]s?|perdid[oa]s|vencem|denuncias?|violac(ao|oes)|reclamacoes|por quarto|trabalho infantil|evitaveis|vulneraveis|em risco|area de risco|perdas?)\b/
const MELHOR = /\b(saldo|empregos?|admiss(ao|oes)|exporta\w*|producao|lavouras?|passageiros|aeroporto|turismo|voos|carga|royalties|receitas?|arrecada\w*|impostos|repasses?|recebid[oa]s?|transferencias|investimentos?|renda|salario|pib|matriculas|tempo integral|aprovacao|alfabetiza\w*|ideb|nota|coleta|recicla\w*|agua (encanada|tratada)|esgoto (coletado|tratado)|fibra|acessos|vacinad[oa]s|doses|leitos|medicos|equipes|transparencia|consultas|abertas|turistas|cisternas|creches?|aplicad[oa]s?)\b/
/** Histórico (um ano, um mês, uma semana por linha) é a régua do tempo: não acende linha por linha. */
const TEMPO = /^((19|20)\d\d\b.{0,3}$|(19|20)\d\d-\d\d|\d{1,2}\/\d{4}|\d{1,2}\/\d{1,2}\/|\d{1,2}$|\d.? ?tri\b|(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\b.{0,8}$)/
const HISTORICO = /\b(ano a ano|mes a mes|semana a semana|trimestre a trimestre|ultimas semanas|por ano|ao longo d|evolucao)/

export const rumoDoAssunto = (t: string): 'sobe' | 'cai' | '' => { const x = semAcento(t).replace(/\([^)]*\)/g, ' '); return /\bdiagnosticad[oa]s\b/.test(x) ? '' : PIOR_JA.test(x) ? 'cai' : MELHOR_JA.test(x) ? 'sobe' : PIOR.test(x) ? 'cai' : MELHOR.test(x) ? 'sobe' : '' }
/** Quanto mudou, pelo que está escrito em volta: maior que zero subiu, menor que zero caiu, null não diz. */
export function mudancaEscrita(texto: string, v: number | null): number | null {
  const t = semAcento(texto).replace(/[−–]/g, '-')
  const p = t.match(/(\d[\d.,]*)\s?%\s+(?:a|de) (mais|menos)\b/); if (p) return (p[2] === 'mais' ? 1 : -1) * (primeiro(p[1]) ?? 0)
  const s = t.match(/(?:^|[\s(])([+-])\s?(\d[\d.]*(?:,\d+)?)\s?(?:%|p\.p\.|pontos?)/); if (s) return (s[1] === '+' ? 1 : -1) * (primeiro(s[2]) ?? 0)
  const f = t.match(/\b(subiu|cresceu|aumentou|caiu|diminuiu|reduziu)\b/); if (f) return /subiu|cresceu|aumentou/.test(f[1]) ? 1 : -1
  const a = t.match(/\b(?:era|eram|antes)\s+(?:r\$\s?)?(\d[\d.]*(?:,\d+)?)(?!\S*[ªº])/) ?? t.match(/(\d[\d.]*(?:,\d+)?)%? em (?:19|20)\d\d\b/), n = a && primeiro(a[1])
  return v != null && n != null && a && !/\s(mil|mi|bi)\b/.test(t.slice(a.index, (a.index ?? 0) + a[0].length + 5)) && n !== v ? v - n : null
}

export type NumeroParaCor = { nome: string; valor: string; escrito?: Tom; lido?: Pick<NumeroLido, 'situacao' | 'compara' | 'curta'> & { bom?: NumeroLido['bom'] } | null; /** tudo o que está escrito na linha */ texto?: string; /** título da parte e da página: diz o assunto de "contra 2024: -11%" */ assunto?: string }
export function tomDoNumero(n: NumeroParaCor): Tom {
  const { lido } = n, v = primeiro(n.valor), nome = semAcento(n.nome), pct = n.valor.includes('%')
  // sem lado bom nem ruim ("moradores em 50 bairros"), ficar parado não é problema: só informa
  // de coisa ruim (extrema pobreza, mortes) não há meio-termo: o dono pediu verde, vermelho ou branco
  const doLido = (t?: Curta['tom']): Tom => (t !== 'atencao' ? cor(t) : !lido?.bom ? '' : v && lido.bom === 'cai' && rumoDoAssunto(n.nome) === 'cai' ? 'ruim' : 'atencao')
  // o número do Brasil inteiro e a legenda do gráfico não são da gestão
  if (/^traco\b/.test(nome) || (/\b(no|do) brasil\b/.test(nome.replace(/\([^)]*\)/g, ' ')) && !/[ªº]/.test(n.nome + n.valor) && !lido)) return ''
  const jaLido = doLido(lido?.situacao) || n.escrito
  if (jaLido) return jaLido
  if (v != null) {
    const o = OFICIAIS.find((x) => x.nome.test(nome) && (!x.pct || pct) && (x.pct || v <= 10))
    if (o) return o.cai ? (v <= o.bom ? 'bom' : v > o.ruim ? 'ruim' : 'atencao') : v >= o.bom ? 'bom' : v < o.ruim ? 'ruim' : 'atencao'
    // a lei escrita ao lado: "(a lei manda 25%)", "(mínimo 15%)", "(máximo 10%)"
    const lei = pct ? nome.match(/\b(?:a lei manda|minimo(?: de)?|meta(?: de)?|maximo(?: de)?|limite(?: de)?)\s+(\d[\d.]*(?:,\d+)?)\s?%/) : null, alvo = lei && primeiro(lei[1])
    if (lei && alvo != null) return (/^(maximo|limite)/.test(lei[0]) ? v <= alvo : v >= alvo) ? 'bom' : 'ruim'
  }
  const comparado = doLido(lido?.compara?.tom)
  if (comparado) return comparado
  if (v != null && v > 0 && PROBLEMA.test(nome)) return 'ruim'
  const curta = doLido(lido?.curta?.tom)
  if (curta) return curta
  // a faixa que a própria fonte escreve
  if (/\b(excelencia|boa gestao)\b/.test(nome)) return 'bom'
  if (/\b(critic[oa]|pessim[oa]|em dificuldade|muito baix[oa])\b/.test(nome)) return 'ruim'
  if (v == null || TEMPO.test(nome) || HISTORICO.test(semAcento(n.assunto ?? '').split('|')[0])) return ''
  // posição: "30ª de 102 cidades". Nas melhores é bom, nas piores é ruim; no meio é regular (dono 25/12 11h12: "o que tiver regular, amarelo"). Lista de "mais casos" vale ao contrário
  const lugar = `${semAcento(n.valor)} ${nome}`.match(/^\D{0,3}(\d[\d.]*)\s?[ªºa°]?\s+(?:lugar )?(?:entre |de |das |dos )+(\d[\d.]*)\s+(cidades|capitais|estados|municipios|governos|prefeituras)/)
  if (/[ªº]/.test(n.valor)) {
    const p = lugar && primeiro(lugar[1]), de = lugar && primeiro(lugar[2])
    if (!p || !de || de < 4 || /\b(mais|maior(es)?)\b/.test(nome) && rumoDoAssunto(nome) !== 'cai') return ''
    const bem = p <= de / 3, mal = p > (de * 2) / 3
    return rumoDoAssunto(nome) === 'cai' && /\b(mais|maior(es)?|pior(es)?)\b/.test(nome) ? (bem ? 'ruim' : mal ? 'bom' : 'atencao') : bem ? 'bom' : mal ? 'ruim' : 'atencao'
  }
  // nota de cada objetivo do IDSC, de 0 a 100: a fonte chama de alto a partir de 60 e de baixo antes de 50
  if (/desenvolvimento sustentavel|\bidsc\b/.test(semAcento(n.assunto ?? '')) && /^\d{1,2}\. /.test(nome)) return v >= 60 ? 'bom' : v < 50 ? 'ruim' : 'atencao'
  // "102 de 102 cidades com nota boa": a parte que tem nota boa
  const parte = /\bnota boa\b/.test(nome) ? n.valor.match(/^([\d.]+) de ([\d.]+)$/) : null, todas = parte && primeiro(parte[2])
  if (parte && todas) return tomDoPrazo((v / todas) * 100)
  // "8,8% de todas as 180.929": o nome não diz do que se fala; quem diz é o título da página
  const proprio = lido?.bom ?? (rumoDoAssunto(n.nome) || (/^d[aeo]s? (todas?|todos?|total|internacoes)\b/.test(nome) ? rumoDoAssunto((n.assunto ?? '').split('|').find(Boolean) ?? '') : ''))
  // o próprio número já é a mudança: "contra 2024: -11,4%", "+660 empregos"
  const sinal = n.valor.trim().match(/^(?:R\$|US\$)?\s?([+\-−])/)
  if (sinal) { const r = proprio || rumoDoAssunto(n.assunto ?? ''); return !r || v === 0 ? '' : (sinal[1] === '+') === (r === 'sobe') ? 'bom' : 'ruim' }
  // cobertura, cura e prazo da lei têm a régua de sempre: 90% ou mais é bom, menos de 70% é ruim
  if (pct && !PIOR_JA.test(nome) && /\bcobert|\bcom coleta de lixo|\bcurad[oa]s|^aprovacao\b|\bem ate 60 dias|\bcomecaram nos 3 primeiros meses/.test(nome)) return tomDoPrazo(v)
  if (!proprio) return ''
  const mudou = mudancaEscrita((n.texto ?? '').replace(n.valor, ' '), v)
  if (mudou) return mudou > 0 === (proprio === 'sobe') ? 'bom' : 'ruim'
  // sem comparação: do que é ruim, zero é bom e qualquer outro número é ruim
  return proprio === 'cai' ? (v === 0 ? 'bom' : 'ruim') : ''
}
/** Comandos no prazo: 90% ou mais é bom; menos de 70% é ruim. */
export const tomDoPrazo = (pct: number): Exclude<Tom, ''> => (pct >= 90 ? 'bom' : pct >= 70 ? 'atencao' : 'ruim')

/** O número escrito na frase curta do cartão: "8,8% das internações", "+660 vagas", "102 de 102 cidades com nota boa". */
export const numeroDoStatus = (st: string) => st.match(/(?:[+\-−]\s?)?(?:R\$\s?|US\$\s?)?-?\d[\d.]*(?:,\d+)?(?: de \d[\d.]*)?(?:%|\s(?:mil|mi|bi)\b)?/)?.[0] ?? ''
/** a leitura concluiu olhando o próprio número (meta, limite, piora), e não a posição entre os outros */
const doProprio = (l?: LidoDoCartao | null) => Boolean(l && ((l.situacao && l.situacao !== 'neutro') || (l.curta && l.curta.tom !== 'neutro')))
type LidoDoCartao = NonNullable<NumeroParaCor['lido']> & Partial<Pick<NumeroLido, 'nome'>>
/**
 * A cor do cartão ANTES do toque (dono 25/12 11h05: "só tá aparecendo vermelho depois que clica. Antes, o que tiver ruim tem que aparecer
 * também"). O cartão mostra só um número e uma frase curta; a regra é a mesma de dentro da página, com a mesma leitura do dado.
 */
export function tomDoCartao(c: { nome: string; status: string; lido?: LidoDoCartao | null }): Tom {
  const st = semAcento(c.status), valor = numeroDoStatus(c.status), { lido } = c
  if (/^(aguardando|carregando|a busca falhou|em breve)/.test(st)) return ''
  if (/(acima|fora) da media|\bem queda\b|\bsubiu\b|\babaixo\b|\bnota (regular|suficiente|ruim)\b|^fora d|^seca (grave|extrema|excepcional)/.test(st)) return 'ruim'
  if (/^(sem alerta|dentro da media|liberado|sem seca|nenhum aviso|todas na meta)\b|\bcumpre a lei\b|\bnota (bom|boa|otim[oa]) ·/.test(st)) return 'bom'
  // prazo chegando e aviso em vigor pedem atenção, ainda não são problema
  if (/^seca (fraca|moderada)|\bem ate 90 dias\b|\bavisos? em vigor\b|\bvence logo\b/.test(st)) return 'atencao'
  // o ano sozinho ("SAEB 2023") não é número de gestão
  if (!valor || /^(19|20)\d\d$/.test(valor.trim())) return ''
  const base = { valor, texto: c.status, assunto: `|${c.nome}` }, escrito = `${c.nome}: ${c.status.replace(valor, ' ')}`
  // a leitura que não conclui ("Famílias no Cadastro Único") deixa a frase do cartão dizer ("em pobreza", "excelência")
  const tom = tomDoNumero({ ...base, nome: lido?.nome ?? escrito, lido }) || (lido ? tomDoNumero({ ...base, nome: escrito }) : '')
  // "nota 61,96, 25ª de 27 capitais": quem diz se é bom ou ruim é a posição
  const p = c.status.match(/(\d[\d.]*[ªº]) (de \d[\d.]*)/), lugar = p && lido?.bom !== 'cai' ? tomDoNumero({ nome: `${p[2]} cidades`, valor: p[1] }) : ''
  return tom && doProprio(lido) ? tom : lugar || tom
}
