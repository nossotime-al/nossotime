/**
 * Dono 22/12: "quando não se tem nada na central, é bom criar um modelo para deixar como exemplo de como funciona com dados
 * fictícios, até pra ensinar a fazer certo". Só em memória: nada disto é gravado, entra em conta ou se mistura com dado real.
 * Aparece só enquanto a pasta não tem nenhum objetivo no Plano (exemploAtivo) e some quando entra o primeiro.
 */
import type { Item } from './modelo'
import type { Plano } from './plano'
import type { MetaDoPlano } from './metaCentral'

const DIA = 864e5

/** O exemplo só vale quando os objetivos já foram lidos e a pasta não tem nenhum (arquivado não conta). */
export const exemploAtivo = (planos: Plano[] | null) => planos !== null && !planos.some((p) => p.estado !== 'arquivado')

/** Número fictício de cada meta do exemplo, para o caminho aparecer inteiro (nunca é gravado). */
const META_EXEMPLO: Record<string, Pick<MetaDoPlano, 'nome' | 'u' | 'sentido' | 'base' | 'meta' | 'atual'>> = {
  'exemplo-p1': { nome: 'Exemplo: pessoas na fila de exames', u: '', sentido: 'descer', base: 5200, meta: 0, atual: 4200 },
  'exemplo-p2': { nome: 'Exemplo: escolas prontas', u: '', sentido: 'subir', base: 0, meta: 10, atual: 4 },
  'exemplo-p3': { nome: 'Exemplo: crianças vacinadas', u: '%', sentido: 'subir', base: 74, meta: 95, atual: 81 },
}

type Proj = { titulo: string; prog: string; ini: number; prazo: number; feito: number; orc: number; resp: string; fases: string[]; parado?: number; base?: number; lugar?: [number, number] }

export function dadosExemplo(agora = Date.now()): { planos: Plano[]; itens: Item[] } {
  const itens: Item[] = []
  let n = 0
  const proj = (pid: string, prog: string, x: Proj) => {
    const id = `exemplo-${++n}`
    const ini = agora - x.ini * DIA, prazo = agora + x.prazo * DIA, ultimo = agora - (x.parado ?? 2) * DIA
    // cada fase com 5 etapas; as primeiras ficam prontas, uma por vez, até a última novidade
    const total = x.fases.length * 5, prontas = Math.round((total * x.feito) / 100)
    const cartoes = Object.fromEntries(x.fases.map((titulo, f) => [`c${f}`, { titulo, ordem: f, etapas: Object.fromEntries(Array.from({ length: 5 }, (_, e) => {
      const k = f * 5 + e
      return [`e${e}`, { texto: `${titulo}: etapa ${e + 1}`, ordem: e, ...(k < prontas ? { feito: { uid: 'exemplo', nome: x.resp, em: ini + ((ultimo - ini) * (k + 1)) / prontas, prova: { texto: 'Exemplo de prova' } } } : {}) }]
    })) }]))
    itens.push({
      id, tipo: 'comando', nivel: 'normal', formato: 'monitoramento', titulo: x.titulo, criador: 'exemplo', criador_nome: 'Exemplo',
      prazo, criado_em: ini, atualizado_em: ultimo, status: x.feito >= 100 ? 'resolvido' : 'andamento',
      medida: 'pct', progresso: x.feito, responsavel_nome: x.resp, participantes: {}, etapas: { cartoes },
      plano: { pid, programa: prog, inicio: ini, orcamento: x.orc, fim_base: x.base != null ? agora + x.base * DIA : prazo },
      registros: { r0: { uid: 'exemplo', nome: x.resp, em: ultimo, tipo: 'etapa', texto: 'Atualização de exemplo', ...(x.lugar ? { local: { lat: x.lugar[0], lng: x.lugar[1], prec: 12, em: ultimo } } : {}) } },
      exemplo: true,
    } as unknown as Item)
    return id
  }
  const plano = (pid: string, objetivo: string, dias: number, l: Proj[]): Plano => {
    const programas: NonNullable<Plano['programas']> = {}
    for (const x of l) {
      const k = Object.keys(programas).find((y) => programas[y].nome === x.prog) ?? `p${Object.keys(programas).length + 1}`
      programas[k] ??= { nome: x.prog, ordem: Object.keys(programas).length + 1, itens: {} }
      programas[k].itens![proj(pid, k, x)] = true
    }
    return { id: pid, objetivo, prazo: agora + dias * DIA, por: 'exemplo', em: agora - 90 * DIA, estado: 'valendo', programas, meta: { de: 'mao', casas: 0, desde: agora - 90 * DIA, ...META_EXEMPLO[pid] }, aprovado_em: agora - 90 * DIA, aprovado_por: 'exemplo' }
  }
  const obra = ['Demolição', 'Alvenaria', 'Parte elétrica', 'Pintura']
  const planos = [
    plano('exemplo-p1', 'Exemplo: zerar a fila de exames até julho', 200, [
      { titulo: 'Exemplo: mutirão aos sábados', prog: 'Mais atendimento', ini: 45, prazo: 15, feito: 85, orc: 120e3, resp: 'Ana (exemplo)', fases: ['Equipe', 'Agenda', 'Mutirões', 'Balanço'] },
      { titulo: 'Exemplo: reforma da UBS', prog: 'Mais atendimento', ini: 90, prazo: 25, feito: 65, orc: 1.2e6, resp: 'Carlos (exemplo)', fases: obra, parado: 12, lugar: [-9.5600, -35.7370] },
      { titulo: 'Exemplo: regulação por prioridade', prog: 'Fila organizada', ini: 40, prazo: 60, feito: 25, orc: 300e3, resp: 'Marcos (exemplo)', fases: ['Regras', 'Sistema', 'Treinamento', 'Início'], parado: 9 },
      { titulo: 'Exemplo: aviso de consulta por mensagem', prog: 'Fila organizada', ini: 20, prazo: 60, feito: 25, orc: 80e3, resp: 'Lia (exemplo)', fases: ['Cadastro', 'Mensagem', 'Teste', 'Início'] },
    ]),
    plano('exemplo-p2', 'Exemplo: escolas prontas para o ano letivo', 120, [
      { titulo: 'Exemplo: reforma de 10 escolas', prog: 'Obras', ini: 80, prazo: 45, base: 24, feito: 65, orc: 1.4e6, resp: 'Carla (exemplo)', fases: obra, lugar: [-9.7525, -36.6611] },
      { titulo: 'Exemplo: climatização das salas', prog: 'Conforto', ini: 60, prazo: 70, feito: 45, orc: 2.0e6, resp: 'Rui (exemplo)', fases: ['Projeto', 'Compra', 'Instalação', 'Teste'], lugar: [-10.2903, -36.5856] },
    ]),
    plano('exemplo-p3', 'Exemplo: vacinação em 95% até junho', 170, [
      { titulo: 'Exemplo: vacina nas escolas', prog: 'Busca ativa', ini: 50, prazo: 90, feito: 35, orc: 150e3, resp: 'Bia (exemplo)', fases: ['Lista', 'Autorização', 'Visitas', 'Balanço'] },
      { titulo: 'Exemplo: salas abertas à noite', prog: 'Mais horário', ini: 60, prazo: 60, feito: 45, orc: 210e3, resp: 'João (exemplo)', fases: ['Equipe', 'Horário', 'Abertura', 'Balanço'] },
    ]),
  ]
  return { planos, itens }
}
