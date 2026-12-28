import { acharNumero, type Leitura } from '../leituraDado'
import { foraDaGestao } from '../daGestao'
import { tomDoNumero } from '../tomDoNumero'
import { casa, corDoLido, corta, IGUAIS, limpa, maiuscula, mostra, paginaDoQuadro, palavras, responderDados, rodapeDe, uteis, type Cor, type DadosLidos, type FonteLida, type LinhaQuadro, type Resto, type RespostaGestao } from './dados'
import { PAGINAS_DO_TIMI, RECORTA } from './fontesDaPagina'
import { FORA, rotuloDe, unidadeDe } from './rotulos'

/*
 * O Timi procura no dado inteiro (dono 28/12: "O timi consulta e responde qualquer dado público sem exceção"). Os números resumidos da
 * coleta (dados.ts) respondem primeiro; quando a pergunta pede um bairro, uma escola, um contrato, um mês ou uma página sem resumo, ele abre
 * a coleta completa daquela página e acha a linha. Só regras: repete o que a coleta gravou e nunca faz conta.
 * Quem lê do banco é src/telas/gestaoTimi.ts. Trava: scripts/testar-dados-timi.mjs pergunta por todas as páginas e todas as fontes.
 */
type Campo = { k: string; nome: string; mostra: string; num?: number; palavras: string[] }
type Registro = {
  pagina: string; fonte: string; nome: string; /** nome próprio da linha, em palavras */ dele: string[]; /** de onde vem: lista, lugar, bloco */ volta: string[]; onde: string; lista: string; campos: Campo[]
  tempo: { ano?: number; mes?: number }; passado: boolean; lugar: 'cidade' | 'estado' | 'brasil' | ''; fundo: number; area: string[]; ordem: number
}
type No = Record<string, unknown>
const ehNo = (v: unknown): v is No => typeof v === 'object' && v !== null && !Array.isArray(v)
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const NOME = ['nome', 'titulo', 'objeto', 'q', 'municipio', 'bairro', 'local', 'produto', 'cultura', 'programa', 'parlamentar', 'autor', 'evento', 'situacao', 'orgao', 'ministerio', 'convenio', 'classe', 'tipo', 'parte', 'rotulo', 'descricao', 'cidade', 'trecho', 'safra', 'sigla', 'uf', 'n', 'numero']
/** Partes que contam o passado: só entram quando a pessoa pede o ano, o mês ou "como foi". */
const PASSADO = /^(?:serie\w*|historico|por_ano|por_mes|anos|meses|semanas|periodos|recente|anterior\w*|\w+_anterior\w*|antes|\w+_antes|mesmo_\w+|dez_anos|doze_antes|pico|ano_passado|totais|taxa|razao|20\d\d(?:-\d\d)?)$/
/** De onde veio, só quando diz alguma coisa. */
const GENERICA = /^(?:Unidades?|Séries?|Alertas|Avisos|Contratos|Secretarias|Obras|Escolas|Bairros|Bairros cidades|Pontos|Cidades|Cidade|Local|Áreas|Programas|Itens|Total|Último|Atual|Exemplo|Lista \w+|Principais|Maiores|Meses|Anos|Tipos|Inmet|Cemaden)$/
/** Nome de lista que não ajuda a dizer de onde veio. */
const MUDAS = /^(?:itens|lista|blocos|kpis|barras|todos|todas|grupos|indicadores|resumo)$/
const LUGAR: Record<string, Registro['lugar']> = { cidade: 'cidade', local: 'cidade', prefeitura: 'cidade', meu: 'cidade', cidade_cadunico: 'cidade', estado: 'estado', governo: 'estado', brasil: 'brasil' }
const numero = (v: number, casas = Math.abs(v) < 1 ? 4 : Math.abs(v) < 10 ? 2 : 1) => v.toLocaleString('pt-BR', { maximumFractionDigits: Number.isInteger(v) ? 0 : casas })
const dinheiro = (v: number, m = 'R$') => { const a = Math.abs(v), f = (x: number, c: number) => numero(x, c), s = v < 0 ? '-' : ''; return a >= 1e9 ? `${s}${m} ${f(a / 1e9, 2)} bi` : a >= 1e6 ? `${s}${m} ${f(a / 1e6, 1)} mi` : a >= 1e5 ? `${s}${m} ${f(a / 1e3, 0)} mil` : `${s}${m} ${a.toLocaleString('pt-BR', Number.isInteger(a) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` }
/** "2026-10" e "202610" viram "outubro de 2026"; "2026-10-05" vira "05/10/2026". */
function quando(v: string | number): string {
  const t = String(v), d = t.match(/^(\d{4})-(\d{2})-(\d{2})/), m = t.match(/^(20\d\d)-?(\d{2})$/)
  return d ? `${d[3]}/${d[2]}/${d[1]}` : m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${MESES[Number(m[2]) - 1]} de ${m[1]}` : t
}
function valorDe(fonte: string, k: string, v: unknown, caminho: string[]): { mostra: string; num?: number } | null {
  if (fonte === 'cvli_bairros' && typeof v === 'number') return { mostra: numero(v), num: v }
  if (/^area$|^ministerio$/.test(k) && typeof v === 'string' && /^[a-z-]+$/.test(v)) return { mostra: rotuloDe(v) }
  if (typeof v === 'boolean') return { mostra: v ? 'sim' : 'não' }
  if (typeof v === 'string') { const t = quando(v.trim()); return t ? { mostra: corta(t, 220) } : null }
  if (typeof v !== 'number' || !Number.isFinite(v)) return null
  if (/^(?:ano|ano_\w+|edicao|ciclo|primeiro_ano|pior_ano|ultimo_mes|mes|mes_base|comp|competencia|base)$/.test(k) && v > 1900) return { mostra: quando(v), num: v }
  if (k === 'mes' && v >= 1 && v <= 12) return { mostra: MESES[v - 1], num: v }
  const u = unidadeDe(fonte, k, caminho)
  return { mostra: u === '%' ? `${numero(v, 1)}%` : u ? dinheiro(v, u) : /^posicao/.test(k) ? `${v}º lugar` : numero(v), num: v }
}
/** O tempo da linha: "ano", "mes", "comp" ou a própria chave ("2026-01"). */
function tempoDe(o: No, k: string, pai: Registro['tempo']): Registro['tempo'] {
  const v = [o.mes, o.comp, o.competencia, o.t].find((x) => /^20\d\d-?\d\d$/.test(String(x ?? ''))) ?? (/^20\d\d-\d\d$/.test(k) ? k : ''), m = String(v).match(/^(20\d\d)-?(\d\d)$/)
  if (m) return { ano: Number(m[1]), mes: Number(m[2]) }
  const ano = typeof o.ano === 'number' ? o.ano : typeof o.edicao === 'number' ? o.edicao : /^20\d\d$/.test(k) ? Number(k) : /^20\d\d$/.test(String(o.t ?? '')) ? Number(o.t) : pai.ano, mes = Number(o.mes)
  return { ano, ...(mes >= 1 && mes <= 12 ? { mes } : {}) }
}

/** Abre a coleta de uma fonte em linhas que dá para procurar. A mesma coleta só é aberta uma vez. */
const abertos = new WeakMap<object, Map<string, Registro[]>>()
export function linhasDaFonte(fonte: string, dado: unknown, pagina: FonteLida): Registro[] {
  if (!ehNo(dado)) return []
  const m = abertos.get(dado) ?? new Map<string, Registro[]>(); abertos.set(dado, m)
  const ja = m.get(pagina.id) ?? abreFonte(fonte, dado, pagina); m.set(pagina.id, ja)
  return ja
}
function abreFonte(fonte: string, dado: unknown, pagina: FonteLida): Registro[] {
  const l: Registro[] = [], blocos = PAGINAS_DO_TIMI[pagina.id]?.blocos
  const por = (r: Omit<Registro, 'pagina' | 'fonte' | 'ordem' | 'dele' | 'volta'> & { volta: string[] }) => { if (r.campos.length) l.push({ ...r, pagina: pagina.id, fonte, dele: r.fundo && r.nome !== pagina.nome ? palavras(r.nome) : [], volta: r.volta.flatMap(palavras), ordem: l.length }) }
  const campo = (k: string, nome: string, v: { mostra: string; num?: number }): Campo => ({ k, nome, ...v, palavras: [...palavras(nome), ...palavras(k)] })
  const anda = (o: No, k: string, caminho: string[], rotulos: string[], tempo: Registro['tempo'], passado: boolean, lugar: Registro['lugar'], area: string[], solta = '') => {
    const raiz = !caminho.length, kNome = raiz ? undefined : NOME.find((x) => (typeof o[x] === 'string' && (o[x] as string).trim() && !(x === 'n' && !/^[IVX]+$/.test(o[x] as string))) || (x === 'numero' && typeof o[x] === 'number' && !('v' in o))), t = fonte === 'cvli_bairros' ? tempo : tempoDe(o, k, tempo)
    const naLinha = /^\d+$/.test(k) || solta, rotulo = naLinha || MUDAS.test(k) ? '' : rotuloDe(k), proprio = kNome ? quando(String(o[kNome]).trim()).replace(/\s+/g, ' ') : /^20\d\d(?:-\d\d)?$/.test(k) ? quando(k) : naLinha ? [t.mes ? MESES[t.mes - 1] : '', t.ano].filter(Boolean).join(' de ') || (o.semana ? `semana ${o.semana}` : '') : rotulo
    const aqui = LUGAR[k] ?? lugar, foi = passado || PASSADO.test(k) || PASSADO.test(solta), dono = [...area, ...['area', 'ministerio', 'area_id'].flatMap((x) => (typeof o[x] === 'string' ? [String(o[x])] : [])), k]
    const onde = raiz ? '' : rotulos.filter((x) => x && x !== proprio && !GENERICA.test(x) && x !== pagina.nome).slice(-2).join(', ')
    if (Array.isArray(o.meses) && ehNo(o.ind) && o.meses.every((m) => typeof m === 'string')) { // uma fileira de números por assunto, no compasso dos meses
      const ms = o.meses as string[]
      for (const [id, s] of Object.entries(o.ind)) {
        if (!Array.isArray(s)) continue
        const nome = rotuloDe(id), ult = s.length - 1, ano = ms[ult]?.slice(0, 4), soma = s.reduce((a: number, v, i) => a + (ms[i]?.startsWith(ano) ? Number(v) || 0 : 0), 0), base = { lista: `${caminho.join('.')}.${id}`, lugar: aqui, fundo: caminho.length + 1, area: dono }
        por({ ...base, nome, volta: rotulos, onde: '', campos: [campo(id, `De janeiro a ${quando(ms[ult] ?? '')}`, { mostra: numero(soma), num: soma }), campo(id, maiuscula(quando(ms[ult] ?? '')), { mostra: numero(Number(s[ult]) || 0), num: Number(s[ult]) || 0 })], tempo: { ano: Number(ano), mes: Number(ms[ult]?.slice(5)) }, passado: false })
        s.forEach((v, i) => { if (ms[i] && typeof v === 'number') por({ ...base, nome: `${nome}, ${quando(ms[i])}`, volta: rotulos, onde: '', campos: [campo(id, nome, { mostra: numero(v), num: v })], tempo: { ano: Number(ms[i].slice(0, 4)), mes: Number(ms[i].slice(5)) }, passado: true }) })
      }
    }
    // pergunta e resposta (estrutura do IBGE), número e legenda (boletins): o valor já vem escrito
    const pronto = typeof o.q === 'string' && 'a' in o ? { nome: o.q, v: o.a } : typeof o.r === 'string' && 'v' in o ? { nome: o.r, v: o.v } : typeof o.nome === 'string' && typeof o.txt === 'string' ? { nome: o.nome, v: o.txt } : null
    const antes = ehNo(o.antes) && 'v' in o.antes ? o.antes : null
    if (pronto) {
      const v = typeof pronto.v === 'number' ? { mostra: numero(pronto.v), num: pronto.v } : typeof pronto.v === 'boolean' ? { mostra: pronto.v ? 'sim' : 'não' } : pronto.v ? { mostra: corta(String(pronto.v), 220), num: Number(String(pronto.v).replace(/[^\d,-]/g, '').replace(',', '.')) || undefined } : null
      if (v) por({ nome: maiuscula(String(pronto.nome)), volta: rotulos, onde, lista: caminho.slice(0, -1).join('.'), tempo: t, passado: foi, lugar: aqui, fundo: caminho.length, area: dono, campos: [campo('v', 'Valor', v), ...(typeof o.sub === 'string' && o.sub ? [campo('sub', 'Detalhe', { mostra: o.sub })] : []), ...(antes ? [campo('antes', `Era em ${antes.ref ?? 'antes'}`, { mostra: typeof antes.v === 'number' ? numero(antes.v) : String(antes.v) })] : [])] })
      return
    }
    const nomes = ehNo(o.campos_saeb) ? o.campos_saeb : null, campos: Campo[] = []
    for (const [c, v] of Object.entries(o)) {
      if (c === kNome || (raiz && (c === 'nome' || c === 'unidade')) || (FORA.test(c) && !(ehNo(v) || Array.isArray(v))) || (c === 'fora' && typeof v !== 'number') || (c === 'acima' && typeof v === 'boolean') || (c === 'local' && /^(?:cidade|estado)$/.test(String(v))) || (c === 'area' && 'area_nome' in o)) continue
      if (Array.isArray(v) && v.length && v.every((x) => typeof x === 'string')) { campos.push(campo(c, rotuloDe(c), { mostra: corta(v.map((x) => quando(String(x))).join(', '), 220) })); continue }
      const x = valorDe(fonte, c, v, caminho); if (!x) continue
      campos.push(campo(c, raiz && c === 'valor' && typeof o.unidade === 'string' ? maiuscula(o.unidade) : rotuloDe(c, fonte), x))
    }
    const lista = naLinha ? caminho.slice(0, -1).join('.') : caminho.join('.')
    // dizer só "ano 2026" não responde nada
    if (campos.some((c) => !/^(?:ano|mes|comp|competencia|semana|de|periodo|quadrimestre)$/.test(c.k))) por({ nome: maiuscula(proprio || pagina.nome), volta: raiz ? [] : [...rotulos, rotulo], onde, lista, tempo: t, passado: foi, lugar: aqui, fundo: caminho.length, area: dono, campos })
    const daqui = raiz ? [] : [...rotulos, ...(proprio ? [corta(proprio, 90)] : [])].filter((x, i, a) => a.indexOf(x) === i)
    for (const [c, v] of Object.entries(o)) {
      if (blocos && caminho.join('.') === 'blocos' && !blocos.includes(c)) continue
      if (c === 'antes' && ehNo(v) && 'v' in v) continue
      if (c === 'ind' && Array.isArray(o.meses)) continue
      if (ehNo(v)) anda(v, c, [...caminho, c], daqui, t, foi, aqui, dono)
      else if (Array.isArray(v)) v.forEach((x, i) => { if (ehNo(x)) anda(x, String(i), [...caminho, c, String(i)], [...daqui, ...(MUDAS.test(c) ? [] : [rotuloDe(c)])], t, foi, aqui, dono, c) })
    }
    if (nomes && ehNo(o.saeb) && ehNo(o.saeb.notas)) for (const [c, v] of Object.entries(o.saeb.notas)) if (typeof v === 'number') por({ nome: `Nota do SAEB: ${nomes[c] ?? c}`, volta: ['saeb nota'], onde: '', lista: 'saeb.notas', tempo: { ano: Number(o.saeb.ano) }, passado: false, lugar: '', fundo: 2, area: dono, campos: [campo('nota', 'Nota', { mostra: numero(v), num: v })] })
  }
  if (ehNo(dado)) anda(dado, '', [], [], {}, false, '', [])
  return l
}

export type Bruto = { fonte: string; pagina: FonteLida; dado: unknown }
const MES = MESES.map((m) => limpa(m)), HISTORIA = /\b(?:evolucao|historico|serie|mes a mes|ano a ano|por ano|por mes|ultimos (?:anos|meses)|ao longo|cada (?:ano|mes))\b/, ANTES = /\b(?:passado|anterior|antes|antigamente)\b/
const VAZIAS_AQUI = /^(?:ano|anos|mes|meses|passado|passada|anterior|anteriores|antes|evolucao|historico|serie|lista|completa|completo|detalhe|detalhes|detalhado|informacao|informacoes|existem|existe|alagoano|alagoana|alagoanos|municipal|nome|nomes|quero|traga|traz|passe|passa|quantidade|posicao|lugar|ranking|colocacao|maior|maiores|menor|menores|primeiros?|acontece\w*|registrad[oa]s?)$/
type Busca = { ps: string[]; ano?: number; mes?: number; historia: boolean; /** "quantos...": quer a quantidade, não o percentual */ conta: boolean; antes: boolean; lugar: Registro['lugar']; ordem: 'maior' | 'menor' | '' }
export function lerPergunta(dito: string): Busca {
  const b = limpa(dito), mes = MES.findIndex((m) => new RegExp(`\\b${m}\\b`).test(b)) + 1, ano = Number(b.match(/\b(20\d\d|19\d\d)\b/)?.[1]) || undefined
  return { ps: [...new Set(uteis(b).filter((p) => !VAZIAS_AQUI.test(p) && !MES.includes(p)))], ano, ...(mes ? { mes } : {}), historia: HISTORIA.test(b), conta: /\bquant[oa]s\b/.test(b), antes: ANTES.test(b), lugar: /\b(?:brasil|pais|nacional)\b/.test(b) ? 'brasil' : /\b(?:estado|alagoas|estadual)\b/.test(b) ? 'estado' : /\b(?:cidade|municipio|maceio|prefeitura)\b/.test(b) ? 'cidade' : '', ordem: /\b(?:maior|maiores|mais|melhor|melhores)\b/.test(b) ? 'maior' : /\b(?:menor|menores|menos)\b/.test(b) ? 'menor' : '' }
}
type Achou = { r: Registro; nota: number; cobre: number; /** campos que a pergunta citou */ citou: Campo[]; proprio: boolean }
const sinonimos = (p: string) => (IGUAIS[p] ?? '').split(' ').filter(Boolean)
function procurar(l: Registro[], q: Busca, paginas: Map<string, FonteLida>, lar: Registro['lugar']): Achou[] {
  const daPagina = new Map([...paginas].map(([id, f]) => [id, [...palavras(f.nome), ...palavras(PAGINAS_DO_TIMI[id]?.diz ?? '')]])), nomeDela = new Map([...paginas].map(([id, f]) => [id, palavras(f.nome)])), s: Achou[] = []
  for (const r of l) {
    let nota = 0, bateu = 0, proprio = false; const citou = new Map<Campo, number>()
    for (const p of q.ps) {
      let v = 0; const desta = new Set<Campo>()
      for (const [w, peso] of [[p, 1], ...sinonimos(p).map((x) => [x, 0.85])] as [string, number][]) {
        if (casa(r.dele, w)) { v = Math.max(v, 5 * peso); if (peso === 1) proprio = true }
        for (const c of r.campos) {
          if (casa(c.palavras, w)) { v = Math.max(v, 4.5 * peso); desta.add(c) }
          else if (c.num === undefined && casa(palavras(c.mostra), w)) { v = Math.max(v, 4 * peso); if (peso === 1) proprio = true }
        }
        if (casa(r.volta, w)) v = Math.max(v, 3.4 * peso)
        if (casa(nomeDela.get(r.pagina) ?? [], w)) v = Math.max(v, 2.6 * peso)
        else if (casa(daPagina.get(r.pagina) ?? [], w)) v = Math.max(v, 1.4 * peso)
      }
      nota += v; if (v > 1.4) bateu++
      for (const c of desta) citou.set(c, (citou.get(c) ?? 0) + 1)
    }
    if (q.ps.length && !bateu) continue
    nota /= Math.max(1, q.ps.length)
    if (q.ano || q.mes) nota += (!q.ano || r.tempo.ano === q.ano ? 1 : -2) + (!q.mes || r.tempo.mes === q.mes ? 1.5 : -2)
    else if (r.passado && !q.historia) nota -= q.antes ? 0 : 1.6
    else if (q.historia && r.passado) nota += 1.5
    if (q.conta && citou.size && [...citou.keys()].every((c) => /%$/.test(c.mostra))) nota -= 0.6
    if (r.lugar && q.lugar) nota += r.lugar === q.lugar ? 0.8 : -0.8
    else if (r.lugar) nota += r.lugar === lar ? 0.5 : -0.6
    s.push({ r, nota: nota - r.fundo * 0.08, cobre: q.ps.length ? bateu / q.ps.length : 1, citou: [...citou].sort((a, b) => b[1] - a[1] || Number(b[0].num !== undefined) - Number(a[0].num !== undefined) || (q.conta ? Number(/%$/.test(a[0].mostra)) - Number(/%$/.test(b[0].mostra)) : 0)).map(([c]) => c), proprio })
  }
  return s.sort((a, b) => b.cobre - a.cobre || b.nota - a.nota || a.r.ordem - b.r.ordem)
}
/** O número que representa a linha: o que a pessoa citou, ou o primeiro que faz sentido. */
const PRINCIPAL = ['janelas20', 'propria', 'v', 'valor', 'total', 'quantidade', 'n', 'taxa', 'nota', 'casos', 'pessoas', 'empenhado', 'indice', 'a']
const principal = (a: Achou): Campo => a.citou[0] ?? PRINCIPAL.map((k) => a.r.campos.find((c) => c.k === k && c.mostra)).find(Boolean) ?? a.r.campos.find((c) => c.num !== undefined && !/^(?:ano|mes|posicao|dias|semana)/.test(c.k)) ?? a.r.campos[0]
const linha = (nome: string, valor: string, detalhe: string, tom: Cor): LinhaQuadro => ({ nome: corta(nome, 90), valor: corta(valor, 90), detalhe: corta(detalhe, 130), tom })

/** Campo que só repete o nome da linha ("Valor", "Quantidade"): quem diz do que se fala é a linha. */
const SO_VALOR = /^(?:v|n|a|valor|total|quantidade|qtd|ultimo|uf|casos)$/
/** Tempo, posição e o número de antes não são o resultado de agora. */
const SEM_COR = /^(?:ano|mes|comp|competencia|semana|dias?|posicao\w*|de|de_uf|brasil|estados)$|(?:^|_)(?:ant|antes|anterior|anteriores|passado|anteriores12)(?:_|$)/
/** Fontes em que toda linha é do mesmo assunto, mesmo quando ela só diz o nome do bairro ou do ano. */
const DO_ASSUNTO: Record<string, string> = { cvli_bairros: 'Mortes violentas', homicidios: 'Homicídios' }
/** O mesmo número um ano antes, na própria linha: "mes_ano_passado", "qtd_ant", "ano_anterior". */
const antesDe = (r: Registro, c: Campo) => r.campos.find((x) => x !== c && x.num !== undefined && x.k !== 'ano' && (new RegExp(`^${c.k}_(?:ano_passado|ant|antes|anterior|ano_anterior)$`).test(x.k) || (SO_VALOR.test(c.k) && /^(?:ano_anterior|anterior|antes|ano_passado)$/.test(x.k) && !(x.num > 1900 && x.num < 2100))))
type Pintor = (r: Registro, c: Campo) => Cor
/** A cor de cada número, pela mesma regra das páginas de dados. O que não se mede, o que já passou e o que é de outro lugar ficam sem cor. */
const pintor = (d: DadosLidos, estado: boolean): Pintor => (r, c) => {
  const cvli = r.fonte === 'cvli_bairros' && /^(?:mes|ano)$/.test(c.k), pagina = d.fontes.find((f) => f.id === r.pagina)?.nome ?? ''
  if (c.num === undefined || (SEM_COR.test(c.k) && !cvli) || r.passado || r.lugar === 'brasil' || (r.lugar && r.lugar !== (estado ? 'estado' : 'cidade'))) return 'neutro'
  if (foraDaGestao({ nome: r.nome, secao: r.onde }, d.lugar) || foraDaGestao({ nome: c.nome }, d.lugar)) return 'neutro'
  const nome = SO_VALOR.test(c.k) || cvli ? r.nome : c.nome, assunto = DO_ASSUNTO[r.fonte]
  for (const [q, l] of Object.entries(d.leituras)) if (paginaDoQuadro(q) === r.pagina && Array.isArray(l?.numeros)) {
    // o resumo da coleta já leu este número (meta, limite, comparação). No alto da página, o valor escrito igual, e só uma vez, também diz que é ele
    const iguais = r.fundo < 2 && (c.num >= 100 || c.mostra.includes(',')) ? l.numeros.filter((x) => x.mostra === c.mostra) : [], x = (r.nome === pagina || nome === r.nome ? acharNumero(l, { nome, valor: c.mostra, detalhe: '', secao: r.onde }) : null) ?? (iguais.length === 1 ? iguais[0] : null)
    if (x) return corDoLido(x, pagina, d.lugar)
  }
  const era = antesDe(r, c)
  return tomDoNumero({ nome: assunto && (cvli || SO_VALOR.test(c.k)) ? assunto : nome, valor: c.mostra, texto: era ? `era ${era.mostra}` : '', assunto: `${r.onde}|${pagina}` }) || 'neutro'
}
/** A página inteira: os números do alto primeiro, depois o resto, um por linha. O que não cabe vem em "mostra o resto". */
function daPaginaToda(l: Registro[], pagina: FonteLida, lar: Registro['lugar'], cor: Pintor, rodape: (l: Achou[]) => string): RespostaGestao | null {
  const s = l.filter((r) => !r.passado && (!r.lugar || r.lugar === lar)).sort((a, b) => a.fundo - b.fundo || a.ordem - b.ordem), vistas = new Set<string>()
  const linhas = s.flatMap((r): { l: LinhaQuadro; r: Registro }[] => {
    const cs = r.campos.filter((c) => semVelho(c) && c.k !== 'antes' && c.k !== 'sub'), por = (nome: string, c: Campo, detalhe = '') => ({ r, l: linha(nome, c.mostra, detalhe, cor(r, c)) })
    return r.fundo === 0 ? cs.map((c) => por(c.nome, c)) : cs.length > 3 && r.fundo === 1 && !/\d$/.test(r.lista) && l.filter((x) => x.lista === r.lista).length === 1 ? cs.map((c) => por(r.lugar === lar ? c.nome : `${r.nome}: ${c.nome}`, c)) : [((c) => por(/^(?:v|n|a|valor|total|quantidade)$/.test(c.k) ? r.nome : `${r.nome}: ${c.nome}`, c, cs.filter((x) => x !== c).slice(0, 2).map((x) => `${x.nome}: ${x.mostra}`).join('. ')))(principal({ r, nota: 0, cobre: 1, citou: [], proprio: false }))]
  }).filter((x) => { const k = `${x.l.nome}|${x.l.valor}`; return !vistas.has(k) && vistas.add(k) }).slice(0, 200)
  const a = (x: typeof linhas) => x.map((y): Achou => ({ r: y.r, nota: 0, cobre: 1, citou: [], proprio: false }))
  return linhas.length ? mostra({ titulo: pagina.nome, linhas: linhas.slice(0, CABE).map((x) => x.l), rodape: rodape(a(linhas.slice(0, CABE))) }, `dados:${pagina.id}`, linhas.slice(CABE).map((x) => x.l), linhas.length > CABE ? rodape(a(linhas.slice(CABE))) : '') : null
}
const semVelho = (c: Campo) => /^No /.test(c.nome) || !/^(?:ano|mes|comp|competencia|semana)$/.test(c.k)
const CABE = 5

/** Monta a resposta com o que achou: uma linha (o número grande e o resto dos campos) ou a lista. */
function responde(l: Achou[], q: Busca, paginas: Map<string, FonteLida>, cor: Pintor, rodape: (l: Achou[]) => string): RespostaGestao {
  const m = l[0], pagina = paginas.get(m.r.pagina)!, abrir = `dados:${m.r.pagina}`, iguais = l.filter((a) => a.cobre === m.cobre && a.nota >= m.nota - 0.3 && a.r.pagina === m.r.pagina), irmaos = iguais.filter((a) => a.r.fonte === m.r.fonte && a.r.lista === m.r.lista)
  const quem = irmaos.length > 1 ? irmaos : iguais.length > 1 && m.r.fundo > 0 ? iguais : [m]
  if (quem.length > 1) {
    const s = q.ordem && !q.historia ? [...quem].sort((a, b) => ((principal(b).num ?? -Infinity) - (principal(a).num ?? -Infinity)) * (q.ordem === 'menor' ? -1 : 1)) : quem.sort((a, b) => a.r.ordem - b.r.ordem), mesma = irmaos.length > 1, nome = (a: Achou) => [a.r.nome, !mesma && a.r.onde ? `(${a.r.onde})` : ''].filter(Boolean).join(' ')
    const ls = s.map((a) => { const c = principal(a); return linha(nome(a), c.mostra, a.r.campos.filter((x) => x !== c && semVelho(x)).slice(0, 2).map((x) => `${x.nome}: ${x.mostra}`).join('. '), cor(a.r, c)) })
    const c = principal(s[0]), titulo = [pagina.nome, mesma ? m.r.onde : '', /^(?:v|n|a|valor|total|quantidade)$/.test(c.k) || !mesma ? '' : c.nome].filter((x, i, t) => x && t.indexOf(x) === i).join(': ')
    return mostra({ titulo: corta(titulo, 120), apoio: `${numero(ls.length)} ${mesma ? 'linhas' : 'números'} sobre isso`, linhas: ls.slice(0, CABE), rodape: rodape(s.slice(0, CABE)) }, abrir, ls.slice(CABE), rodape(s))
  }
  const c = principal(m), outros = m.r.campos.filter((x) => x !== c && semVelho(x)), quandoFoi = m.r.tempo.ano && !m.r.nome.includes(String(m.r.tempo.ano)) ? `Dado de ${m.r.tempo.mes ? `${MESES[m.r.tempo.mes - 1]} de ` : ''}${m.r.tempo.ano}` : ''
  const curto = c.mostra.length <= 24, daRaiz = m.r.nome === pagina.nome, titulo = daRaiz ? c.nome : [m.r.nome, /^(?:v|a|valor|total|n|quantidade|janelas20)$/.test(c.k) ? '' : c.nome].filter((x, i, t) => x && t.indexOf(x) === i).join(': '), ls = outros.map((x) => linha(x.nome, x.mostra, '', cor(m.r, x)))
  return mostra({ ...(curto ? { grande: c.mostra, tom: cor(m.r, c) } : {}), titulo: corta(titulo, 180), apoio: [curto ? '' : c.mostra, [pagina.nome, m.r.onde].filter(Boolean).join(', '), quandoFoi].filter(Boolean).join('. '), linhas: ls.slice(0, CABE), rodape: rodape([m]) }, abrir, ls.slice(CABE), rodape([m]))
}

/** O que a secretaria pode ouvir: nas páginas que somam a cidade, só a linha da área dela. */
const podeOuvir = (r: Registro, area: string | null) => area == null || !RECORTA.includes(r.pagina) || r.area.includes(area)
export type Leitor = (fonte: string) => Promise<unknown>
export type Pedido = { dados: DadosLidos; area: string | null; /** disse "dados públicos", ou o app não entendeu a pergunta de outro jeito */ claro: boolean; /** pode abrir todas as páginas atrás da resposta */ fundo: boolean; estado: boolean; ler: Leitor }

/** Resposta pronta com o número resumido, ou a linha achada na coleta inteira. null = não é sobre dado público. */
export async function responderQualquerDado(dito: string, p: Pedido): Promise<RespostaGestao | null> {
  const r = responderDados(dito, p.dados, p.claro), q = lerPergunta(dito), noTempo = Boolean(q.ano || q.mes || q.historia)
  // o resumo respondeu com um número parecido ("presos em flagrante" para "quantos presos?") ou sem dizer um nome que a pessoa disse: confere antes
  const mostrou = palavras(r?.quadro ? (r.quadro.linhas.length ? r.quadro.linhas.map((x) => `${x.nome} ${x.detalhe}`).join(' ') : `${r.quadro.titulo} ${r.quadro.apoio ?? ''}`) : r?.texto ?? ''), pedeLista = /^(?:e )?(?:quais|lista|liste|listar|me lista|mostra as|mostra os|quem)\b/.test(limpa(dito)) && !r?.quadro?.linhas.length
  const longe = Boolean(r?.parecido) || pedeLista || (q.ps.length > 1 && q.ps.some((w) => !casa(mostrou, w)))
  if (r && !r.faltou?.length && !noTempo && !longe) return r
  if (!q.ps.length) return r
  const certo = Boolean(r && !r.faltou?.length && !noTempo)
  const fontes = p.dados.fontes.filter((f) => PAGINAS_DO_TIMI[f.id]), por = new Map(fontes.map((f) => [f.id, f])), abertas = new Set<string>(), linhas: Registro[] = [], colhido = new Map<string, [string, number | undefined]>()
  const abre = async (ids: string[]) => {
    const novas = ids.filter((id) => por.has(id) && !abertas.has(id)); novas.forEach((id) => abertas.add(id))
    const brutos = await Promise.all(novas.flatMap((id) => PAGINAS_DO_TIMI[id].fontes.map(async (f): Promise<Bruto> => ({ fonte: f, pagina: por.get(id)!, dado: await p.ler(f) }))))
    for (const b of brutos) {
      if (!ehNo(b.dado)) continue
      const x = b.dado, l = fonteDaLeitura(p.dados.leituras, b.pagina.id)
      colhido.set(b.fonte, doRodape(x, l, b.pagina))
      linhas.push(...linhasDaFonte(b.fonte, x, b.pagina).filter((y) => podeOuvir(y, p.area)))
    }
  }
  const cor = pintor(p.dados, p.estado), rodape = (l: Achou[]) => rodapeDe(l.map((a) => colhido.get(a.r.fonte) ?? [por.get(a.r.pagina)!.nome, undefined]))
  const acha = () => procurar(linhas, q, por, p.estado ? 'estado' : 'cidade'), casaTempo = (a: Achou) => (!q.ano || a.r.tempo.ano === q.ano) && (!q.mes || a.r.tempo.mes === q.mes)
  const serve = (a?: Achou) => Boolean(a && a.cobre === 1 && a.nota >= 2)
  // primeiro as páginas que falam daquilo: a da resposta curta e as que têm as palavras da pergunta
  const nota = (f: FonteLida) => { const t = [...palavras(f.nome), ...palavras(PAGINAS_DO_TIMI[f.id].diz)]; return q.ps.filter((w) => casa(t, w) || sinonimos(w).some((y) => casa(t, y))).length }
  const candidatas = fontes.map((f) => ({ f, n: nota(f) + (r?.abrir === `dados:${f.id}` ? 0.5 : 0) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n), melhorNota = candidatas[0]?.n ?? 0
  await abre(candidatas.filter((x) => x.n >= Math.min(1, melhorNota) && x.n >= melhorNota - 1).slice(0, 8).map((x) => x.f.id))
  let l = acha()
  if (!certo && !serve(l[0]) && candidatas.length > 8) { await abre(candidatas.map((x) => x.f.id)); l = acha() }
  if (!certo && !serve(l[0]) && (p.claro || p.fundo)) { await abre(fontes.map((f) => f.id)); l = acha() }
  const m = l[0], cobriu = r ? 1 - (r.faltou?.length ?? 0) / q.ps.length : 0
  if (noTempo && l.length && !l.some((a) => a.cobre === m.cobre && casaTempo(a))) {
    // o ano pedido não está na coleta: diz isso e dá o mais novo
    const t = [q.mes ? MESES[q.mes - 1] : '', q.ano].filter(Boolean).join(' de '), x = r && !r.faltou?.length ? r : serve(m) ? responde(l, q, por, cor, rodape) : null
    return x ? { ...x, texto: t ? `Não tenho o número de ${t}. O que a fonte tem:\n${x.texto}` : x.texto, ...(x.quadro && t ? { quadro: { ...x.quadro, rodape: `Não tenho o número de ${t}; este é o que a fonte tem. ${x.quadro.rodape}` } } : {}) } : r
  }
  // "quais as pendências do CAUC?" pede a lista, e não quantas são
  if (pedeLista && !noTempo) {
    const conta = (a: Achou) => l.filter((x) => x.cobre === 1 && x.r.fonte === a.r.fonte && x.r.lista === a.r.lista), lista = (a: Achou) => q.ps.some((w) => casa(palavras(a.r.lista.split('.').pop() ?? ''), w)), bons = l.filter((a) => a.cobre === 1 && !a.r.passado && a.r.fundo > 0 && !/(?:^|\.)por_/.test(a.r.lista)), g = bons.find(lista) ?? bons.find((a) => conta(a).length > 1)
    if (g) return responde(conta(g), q, por, cor, rodape)
  }
  if (certo) {
    const falou = palavras(dito), citado = (a: Achou) => { const t = a.r.dele.filter((w) => w.length > 2); return t.length > 1 && t.every((w) => falou.includes(w)) }, nomeP = palavras(m ? por.get(m.r.pagina)!.nome : ''), soDele = q.ps.filter((w) => !casa(nomeP, w)), pede = soDele.length ? soDele : q.ps, exato = (a: Achou) => a.citou.some((c) => { const t = uteis(c.nome); return t.length === pede.length && pede.every((w) => t.some((y) => casa([y], w))) })
    const x = l.filter((a) => a.cobre === m.cobre && citado(a)), y = r!.parecido ? l.filter((a) => a.cobre === 1 && !a.r.passado && a.r.fundo < 2 && exato(a) && (!a.r.lugar || a.r.lugar === (q.lugar || (p.estado ? 'estado' : 'cidade')))) : []
    return x.length ? responde(x, q, por, cor, rodape) : y.length ? responde([y[0]], q, por, cor, rodape) : r
  }
  // a pergunta diz só o nome da página ("como está a cultura?"): vem a página, do alto para baixo
  const soNome = q.ps.length > 1 || !m?.citou.length
  if (m && !noTempo && (soNome || p.claro)) {
    const alvo = fontes.map((f) => ({ f, n: q.ps.filter((w) => casa(palavras(f.nome), w)).length })).sort((a, b) => b.n - a.n)[0]
    if (alvo && (alvo.n === q.ps.length || (p.claro && !m.proprio && !m.citou.length && alvo.n >= Math.max(1, q.ps.length / 2)))) { const x = daPaginaToda(linhas.filter((y) => y.pagina === alvo.f.id), alvo.f, p.estado ? 'estado' : 'cidade', cor, rodape); if (x) return x }
  }
  const vale = noTempo ? l.filter((a) => a.cobre === m?.cobre && casaTempo(a)) : l
  if (serve(vale[0]) && (vale[0].proprio || vale[0].citou.length || p.claro || nota(por.get(vale[0].r.pagina)!) > 0)) return responde(vale, q, por, cor, rodape)
  if (m && (p.claro || m.nota >= 2.4) && m.cobre >= 0.5 && m.cobre > cobriu && (p.claro || nota(por.get(m.r.pagina)!) >= 1)) {
    const falta = q.ps.filter((w) => procurar([m.r], { ...q, ps: [w] }, por, 'cidade').length === 0), x = responde(l, q, por, cor, rodape)
    return falta.length ? { ...x, texto: `Não achei "${falta.join(' ')}". O mais perto:\n${x.texto}`, ...(x.quadro ? { quadro: { ...x.quadro, rodape: `Não achei "${falta.join(' ')}"; isto é o mais perto. ${x.quadro.rodape}` } } : {}) } : x
  }
  return r
}
/** "Mostra o resto" depois de uma resposta curta: a página inteira daquele dado. */
export async function paginaInteira(id: string, p: Pedido): Promise<RespostaGestao | null> {
  const pagina = p.dados.fontes.find((f) => f.id === id), t = PAGINAS_DO_TIMI[id]; if (!pagina || !t) return null
  const l = fonteDaLeitura(p.dados.leituras, id), colhido = new Map<string, [string, number | undefined]>(), linhas: Registro[] = []
  for (const [f, x] of await Promise.all(t.fontes.map(async (f) => [f, await p.ler(f)] as const))) if (ehNo(x)) { colhido.set(f, doRodape(x, l, pagina)); linhas.push(...linhasDaFonte(f, x, pagina).filter((y) => podeOuvir(y, p.area))) }
  return daPaginaToda(linhas, pagina, p.estado ? 'estado' : 'cidade', pintor(p.dados, p.estado), (a) => rodapeDe(a.map((y) => colhido.get(y.r.fonte) ?? [pagina.nome, undefined])))
}
const doRodape = (x: No, l: Leitura | undefined, pagina: FonteLida): [string, number | undefined] => [(typeof x.fonte === 'string' && x.fonte ? x.fonte : l?.fonte ?? pagina.nome).replace(/\s*\(planilha lida pelo robô\)|\s*\(boletins em PDF lidos pelo robô\)|, lido pelo computador do dono/g, ''), typeof x.coletado_em === 'number' ? x.coletado_em : l?.coletado_em ?? l?.em]
const fonteDaLeitura = (l: Record<string, Leitura>, pagina: string) => l[pagina] ?? Object.entries(l).find(([k]) => k.startsWith('datasus') && pagina.startsWith('datasus') && k !== pagina)?.[1]

/** "Mostra o resto", "mais", "os outros": as próximas linhas da última lista. */
export const pedeOResto = (dito: string) => /^(?:(?:e|me|timi|pode|quero|agora) )*(?:(?:mostr\w*|ver|vejo|diz|diga|manda|list\w*|cad[eê]|quero) )*(?:mais|o resto|resto|(?:e )?(?:o|os|as)? ?(?:outros|outras|demais|restantes?|proxim[oa]s)|continua|todos|todas|tudo)(?: (?:deles|delas|numeros|linhas|por favor))?$/.test(limpa(dito))
export function mostrarResto(x: Resto): RespostaGestao { return mostra({ titulo: x.titulo, linhas: x.linhas.slice(0, 6), rodape: x.rodape }, x.abrir, x.linhas.slice(6), x.rodape) }
