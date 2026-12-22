/**
 * Dono 22/12: "quando não se tem nada na central, é bom criar um modelo para deixar como exemplo de como funciona com dados
 * fictícios, até pra ensinar a fazer certo". Só em memória: nada disto é gravado, entra em conta ou se mistura com dado real.
 * Aparece só enquanto a pasta não tem nenhum objetivo no Plano (exemploAtivo) e some quando entra o primeiro.
 */
import type { Item } from './modelo'
import type { Plano } from './plano'

const DIA = 864e5

/** O exemplo só vale quando os objetivos já foram lidos e a pasta não tem nenhum (arquivado não conta). */
export const exemploAtivo = (planos: Plano[] | null) => planos !== null && !planos.some((p) => p.estado !== 'arquivado')

type Proj = { titulo: string; ini: number; prazo: number; feito: number; orc: number; resp: string; parado?: number; base?: number; lugar?: [number, number] }

export function dadosExemplo(agora = Date.now()): { planos: Plano[]; itens: Item[] } {
  const itens: Item[] = []
  let n = 0
  const proj = (pid: string, prog: string, x: Proj) => {
    const id = `exemplo-${++n}`
    const ini = agora - x.ini * DIA, prazo = agora + x.prazo * DIA
    itens.push({
      id, tipo: 'comando', nivel: 'normal', formato: 'monitoramento', titulo: x.titulo, criador: 'exemplo', criador_nome: 'Exemplo',
      prazo, criado_em: ini, atualizado_em: agora - (x.parado ?? 2) * DIA, status: x.feito >= 100 ? 'resolvido' : 'andamento',
      medida: 'pct', progresso: x.feito, responsavel_nome: x.resp, participantes: {},
      plano: { pid, programa: prog, inicio: ini, orcamento: x.orc, fim_base: x.base != null ? agora + x.base * DIA : prazo },
      registros: x.lugar ? { r0: { uid: 'exemplo', nome: x.resp, em: agora - 3 * DIA, tipo: 'progresso', texto: 'Atualização de exemplo', inc: 5, local: { lat: x.lugar[0], lng: x.lugar[1], prec: 12, em: agora - 3 * DIA } } } : {},
      exemplo: true,
    } as unknown as Item)
    return id
  }
  const plano = (pid: string, objetivo: string, dias: number, nome: string, l: Proj[]): Plano => {
    const its: Record<string, true> = {}
    for (const x of l) its[proj(pid, 'p1', x)] = true
    return { id: pid, objetivo, prazo: agora + dias * DIA, por: 'exemplo', em: agora - 90 * DIA, estado: 'valendo', programas: { p1: { nome, ordem: 1, itens: its } }, aprovado_em: agora - 90 * DIA, aprovado_por: 'exemplo' }
  }
  const planos = [
    plano('exemplo-p1', 'Exemplo: zerar a fila de exames até julho', 200, 'Atendimento', [
      { titulo: 'Exemplo: mutirão aos sábados', ini: 45, prazo: 30, feito: 85, orc: 120e3, resp: 'Ana (exemplo)', lugar: [-9.6658, -35.7353] },
      { titulo: 'Exemplo: regulação por prioridade', ini: 40, prazo: 25, feito: 22, orc: 300e3, resp: 'Marcos (exemplo)', parado: 12 },
      { titulo: 'Exemplo: aviso de consulta por mensagem', ini: 20, prazo: 60, feito: 30, orc: 80e3, resp: 'Lia (exemplo)' },
    ]),
    plano('exemplo-p2', 'Exemplo: escolas prontas para o ano letivo', 120, 'Reformas', [
      { titulo: 'Exemplo: reforma de 10 escolas', ini: 80, prazo: 45, base: 24, feito: 38, orc: 1.4e6, resp: 'Carla (exemplo)', lugar: [-9.7525, -36.6611] },
      { titulo: 'Exemplo: climatização das salas', ini: 60, prazo: 70, feito: 52, orc: 2.0e6, resp: 'Rui (exemplo)', lugar: [-10.2903, -36.5856] },
    ]),
  ]
  return { planos, itens }
}
