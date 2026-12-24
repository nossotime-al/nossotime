/*
 * Central, "Caminho" (dono 23/12 18h49: "eu quero que essa tela exista"): do projeto até o resultado na vida das pessoas.
 * E o contrário também (dono 18h50: "qualquer resultado na saúde em si, a gente também consegue medir por alguma coisa que está
 * acontecendo"): do número que piorou até as obras e os projetos que podem pesar nele.
 * Contas puras, conferidas pela trava em scripts/travas.mjs. PISTA NÃO É PROVA: aqui só se acha o que é do mesmo assunto ou do
 * mesmo lugar; quem confirma a ligação é a pessoa.
 */
import { SEM_OBJETIVO, situacaoProjeto, situacaoGrupo, type Objetivo } from './arvore'
import type { ProjetoG } from './gestao'
import type { ItemResumo } from './leituraDado'

const norma = (t: string) => ` ${t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `

/* ------------------------------------------------------------------ assuntos */
/** Palavras que dizem de que assunto é um projeto (e um número de nome livre). */
const ASSUNTO: Record<string, RegExp> = {
  atencao: / (ubs|usf|postos? de saude|unidades? basicas?|unidades? de (saude|referencia)|saude da familia|agentes? comunitarios?|atencao (primaria|basica)|clinicas? da familia|centros? de saude) /,
  vacina: / (vacin\w*|imuniz\w*|multivacina\w*) /,
  materno: / (pre natal|prenatal|gestant\w*|maternidades?|bebes?|maes?|materna|partos?|puerperi\w*|nascid\w*) /,
  hospital: / (hospita\w*|upas?|pronto (socorro|atendimento)|leitos?|uti|enfermarias?|cirurg\w*|internac\w*|ambulatori\w*) /,
  exames: / (exames?|mamograf\w*|preventivos?|papanicolau|tomograf\w*|ultrass\w*|regulacao|fila d\w+ (exames?|consultas?|cirurgias?)|laboratori\w*) /,
  cancer: / (cancer|oncolog\w*|quimio\w*|radioterap\w*) /,
  doencas: / (dengue|chikungunya|zika|arbovir\w*|mosquitos?|aedes|sifilis|tubercul\w*|hansen\w*|hiv|aids|endemias?|vigilancia (em saude|epidemiolog\w*)) /,
  nutricao: / (nutric\w*|obesidade|desnutric\w*|peso das criancas|alimentac\w*) /,
  escola: / (escol\w*|creches?|cmeis?|emef|emei|salas? de aula|professor\w*|alunos?|estudant\w*|ensino|educac\w*|letivo|aprendiz\w*|ideb|alfabet\w*) /,
  alfabet: / (alfabet\w*|leitura|letrament\w*|reforco) /,
  merenda: / (merenda\w*|cozinhas?|refeit\w*|refeic\w*) /,
  frequencia: / (busca ativa|transporte escolar|evasao|abandono|faltas?|onibus) /,
}
export const assuntosDe = (t: string) => { const n = norma(t); return new Set(Object.keys(ASSUNTO).filter((k) => ASSUNTO[k].test(n))) }

/** De que assunto é cada leitura pronta: o primeiro grupo é o próprio assunto, o segundo é o que costuma pesar nele. */
const DO_QUADRO: Record<string, [string[], string[]]> = {
  datasus_pni: [['vacina'], ['atencao']], datasus_sisvan: [['nutricao'], ['atencao']], datasus_rx_aps: [['atencao'], []],
  datasus_rx_prenatal: [['materno'], ['atencao']], datasus_rx_bebes: [['materno'], ['atencao', 'hospital']], datasus_rx_adolesc: [['materno'], ['atencao', 'escola']],
  datasus_sinasc: [['materno'], ['atencao', 'hospital']], datasus_siscan: [['exames', 'cancer'], ['atencao']], datasus_rx_cancer: [['cancer'], ['exames', 'hospital']],
  datasus_sih: [['hospital'], ['atencao']], datasus_sia: [['exames'], ['atencao', 'hospital']], datasus_rx_evit: [['atencao'], ['hospital']], datasus_rx_cir: [['hospital'], ['exames']],
  datasus_leitos: [['hospital'], []], datasus_rx_leitos: [['hospital'], []], datasus_cnes: [['atencao', 'hospital'], []], datasus_rx_prof: [['atencao', 'hospital'], []],
  datasus_sinan: [['doencas'], ['atencao']], datasus_rx_doen: [['doencas'], ['atencao']], datasus_sim: [['hospital'], ['atencao']],
  educacao: [['escola'], ['frequencia', 'merenda', 'alfabet']], aprendizagem: [['alfabet', 'escola'], ['frequencia']], educmerenda: [['merenda'], ['escola']], enem: [['escola'], ['frequencia']],
}

/* ------------------------------------------------------------------ resultados que pedem atenção */
export type Resultado = {
  k: string; nome: string; mostra: string; forte: string; ruim: boolean; seta?: 'sobe' | 'cai' | 'igual'
  /** página do dado */ pagina: string; quadro?: string; id?: string
  proprios: Set<string>; apoio: Set<string>
}
const EDUCACAO = ['educacao', 'aprendizagem', 'educmerenda', 'enem', 'gastoaluno', 'vaar', 'cargadocente']
export const ehDaSaude = (pagina: string) => pagina.startsWith('datasus')
/** Números públicos que pioraram ou estão longe da meta, já na ordem do mais grave; só os da área de quem vê. */
export function resultadosDe(resumo: ItemResumo[], area: string | null): Resultado[] {
  return resumo.filter((r) => (area == null || (r.para ? r.para === area : ehDaSaude(r.pagina) ? area === 'saude' : area === 'educacao' && EDUCACAO.includes(r.pagina))) && r.tom !== 'bom' && r.tom !== 'neutro').map((r) => {
    const q = DO_QUADRO[r.quadro], livre = assuntosDe(r.nome)
    return { k: `${r.pagina}__${r.quadro}_${r.id}`.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60), nome: r.nome, mostra: r.mostra, forte: r.forte, ruim: r.tom === 'ruim', seta: r.seta, pagina: r.pagina, quadro: r.quadro, id: r.id,
      proprios: new Set([...(q?.[0] ?? []), ...livre]), apoio: new Set(q?.[1] ?? []) }
  })
}

/* ------------------------------------------------------------------ o que está acontecendo x o resultado */
type NoPlano = { dados?: Record<string, unknown>; sem_ligacao?: Record<string, number> }
/** A tela do dado e a Central escrevem a mesma chave de dois jeitos (com e sem "datasus_"): aqui valem as duas. */
const limpa = (k: string) => k.replace('__datasus_', '__').toLowerCase()
export const chaveLigada = (dados: Record<string, unknown> | undefined, k: string) => Object.keys(dados ?? {}).find((x) => limpa(x) === limpa(k))
export type Acontece = { x: ProjetoG; por: 'confirmada' | 'assunto' | 'apoio'; diz: string }
const comeco = (t: number) => new Date(t).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
const textoDe = (x: ProjetoG) => `${x.i.titulo} ${x.i.local ?? ''} ${x.programa}`
/** Obras e projetos que podem pesar num resultado: os confirmados primeiro, depois o mesmo assunto, o que está atrasado e a obra. */
export function oQueAcontece(r: Resultado, projs: ProjetoG[], agora = Date.now()): Acontece[] {
  const PESO = { confirmada: 0, assunto: 1, apoio: 2 }, SIT = { pes: 0, reg: 1, bom: 2 }
  return projs.flatMap((x): Acontece[] => {
    const p = x.plano as unknown as NoPlano
    if (situacaoProjeto(x, agora).t === 'Entregue' && !chaveLigada(p.dados, r.k)) return []
    if (p.sem_ligacao?.[r.k]) return []
    // o título do projeto diz mais que o objetivo; o objetivo só vale quando o projeto não diz assunto nenhum
    const doTitulo = assuntosDe(textoDe(x)), a = doTitulo.size ? doTitulo : assuntosDe(x.plano.objetivo)
    const por = chaveLigada(p.dados, r.k) ? 'confirmada' as const : [...a].some((t) => r.proprios.has(t)) ? 'assunto' as const : [...a].some((t) => r.apoio.has(t)) ? 'apoio' as const : null
    return por ? [{ x, por, diz: `Em andamento desde ${comeco(x.ini)}` }] : []
  }).sort((a, b) => PESO[a.por] - PESO[b.por] || SIT[situacaoProjeto(a.x, agora).e] - SIT[situacaoProjeto(b.x, agora).e] || Number(b.x.i.formato === 'obra') - Number(a.x.i.formato === 'obra') || (b.x.l.previsto - b.x.l.feito) - (a.x.l.previsto - a.x.l.feito))
}
/** Resultados que podem sentir os projetos de um objetivo: os confirmados e, como pista, os do mesmo assunto (os de apoio só quando há obra ou projeto fora do ritmo). */
export function resultadosDoObjetivo(o: Objetivo, rs: Resultado[], agora = Date.now()): { r: Resultado; por: Acontece['por']; ids: string[] }[] {
  if (o.p.id === SEM_OBJETIVO) return []
  const ORD = { confirmada: 0, assunto: 1, apoio: 2 }
  return rs.flatMap((r) => {
    const l = oQueAcontece(r, o.ps, agora).filter((a) => a.por !== 'apoio' || a.x.i.formato === 'obra' || situacaoProjeto(a.x, agora).e !== 'bom')
    return l.length ? [{ r, por: l[0].por, ids: l.map((a) => a.x.i.id) }] : []
  }).sort((a, b) => ORD[a.por] - ORD[b.por] || Number(b.r.ruim) - Number(a.r.ruim))
}

/* ------------------------------------------------------------------ resultado de uma unidade (escola ou hospital) */
export type Unidade = { nome: string; tipo: 'escola' | 'hospital'; num: string; valor: string; compara: string; ruim: boolean }
const GENERICAS = new Set(['escola', 'municipal', 'estadual', 'hospital', 'unidade', 'centro', 'educacao', 'ensino', 'fundamental', 'infantil', 'basica', 'professor', 'professora', 'prof', 'profa', 'doutor', 'doutora', 'dr', 'dra', 'governador', 'prefeito', 'presidente', 'senador', 'dom', 'padre', 'sao', 'santa', 'santo', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'emef', 'emei', 'cmei', 'geral', 'regional', 'maternidade', 'saude', 'dona', 'jose', 'maria', 'joao', 'maceio', 'alagoas'])
const TIPO = { escola: / (escol\w*|em|emef|emei|cmeis?|creches?) /, hospital: / (hospita\w*|maternidades?|upas?|pronto socorro) / }
/** A unidade citada no título ou no local do projeto. Só quando o nome próprio inteiro aparece: nunca troca uma escola por outra. */
export function acharUnidade<U extends Pick<Unidade, 'nome' | 'tipo'>>(x: Pick<ProjetoG, 'i'>, unidades: U[]): U | undefined {
  const t = norma(`${x.i.titulo} ${x.i.local ?? ''}`)
  const l = unidades.flatMap((u) => {
    if (!TIPO[u.tipo].test(t)) return []
    const proprio = norma(u.nome).trim().split(' ').filter((p) => p.length > 1 && !GENERICAS.has(p))
    if (!proprio.length || (proprio.length === 1 && proprio[0].length < 5) || !proprio.every((p) => t.includes(` ${p} `))) return []
    return [{ u, n: proprio.length }]
  }).sort((a, b) => b.n - a.n)
  // duas unidades com o mesmo nome próprio: não dá para saber qual é
  return l.length > 1 && l[0].n === l[1].n ? undefined : l[0]?.u
}

/* ------------------------------------------------------------------ a frase do alto */
const EXTENSO = ['', 'um projeto', 'dois projetos', 'três projetos', 'quatro projetos', 'cinco projetos']
export function fraseCaminho(o: Objetivo): { titulo: string; apoio: string } {
  const fora = o.ps.filter((x) => situacaoProjeto(x).e !== 'bom').length, sem = o.p.id === SEM_OBJETIVO
  if (!o.ps.length) return { titulo: 'Esta meta ainda não tem projetos.', apoio: 'Crie o primeiro projeto para o caminho aparecer.' }
  if (sem) return { titulo: `${o.ps.length === 1 ? 'Um projeto anda' : `${o.ps.length} projetos andam`} sem meta.`, apoio: 'Toque em um deles para dizer que meta ele ajuda.' }
  if (!fora) return { titulo: 'Todos os projetos seguem no ritmo.', apoio: 'Eles andam como o prazo pede.' }
  return { titulo: situacaoGrupo(o.ps).e === 'bom' ? `Atenção a ${EXTENSO[fora] ?? `${fora} projetos`}.` : `O atraso nasce em ${EXTENSO[fora] ?? `${fora} projetos`}.`, apoio: 'Siga a linha vermelha, do projeto até a vida das pessoas.' }
}
