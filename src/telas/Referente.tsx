/*
 * Dono 16/12: "mais detalhe, mais transparência em todos os dados ... referente a qual mês do ano".
 * Linha que vai junto da data da coleta em todo quadro de dados públicos (páginas 4 a 18): diz a que período os
 * números se referem e de que lugar são. Lê os campos que cada robô já grava (periodo_rotulo, mes_rotulo, competencia,
 * mes_mais_novo, ano...). Se um robô novo não gravar nenhum deles, a trava (functions/testar-dados-publicos.js) avisa.
 */
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const CURTOS: Record<string, number> = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 }

/** "2026-09", "202609", "Set/26" → "setembro de 2026". Texto que já é rótulo volta igual. */
export function mesTexto(v: unknown): string | null {
  if (v == null || v === '') return null
  const s = String(v).trim()
  let m = s.match(/^(\d{4})-?(\d{2})$/)
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return `${MESES[Number(m[2]) - 1]} de ${m[1]}`
  m = s.match(/^([a-zç]{3})\/(\d{2})$/i)
  if (m && CURTOS[m[1].toLowerCase()]) return `${MESES[CURTOS[m[1].toLowerCase()] - 1]} de 20${m[2]}`
  if (/^\d{4}$/.test(s)) return `ano de ${s}`
  return s
}
const entre = (de: unknown, ate: unknown) => {
  const a = mesTexto(de), b = mesTexto(ate)
  if (!a || !b || a === b) return b || a
  // "outubro de 2025 a setembro de 2026"; anos sozinhos: "2025 a 2026"
  return `${a.replace(/^ano de /, '')} a ${b.replace(/^ano de /, '')}`
}

type Qualquer = Record<string, unknown> | null | undefined
const obj = (v: unknown): Qualquer => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)

/** A que período os números se referem, em português simples. null quando o robô não disse. */
export function referenciaDe(d: Qualquer): string | null {
  if (!d) return null
  const u = obj(d.ultimo), p = obj(d.periodo)
  // educação e merenda: relatório do Tesouro e meses da merenda
  const ed = obj(d.educacao), me = obj(d.merenda)
  if (ed || me) {
    const at = obj(ed?.atual) || (Array.isArray(ed?.anos) ? obj((ed!.anos as unknown[])[(ed!.anos as unknown[]).length - 1]) : null)
    const serie = Array.isArray(me?.serie) ? (me!.serie as Record<string, unknown>[]) : []
    const partes = [at?.periodo_rotulo ? `educação: ${at.periodo_rotulo}` : null,
      serie.length ? `merenda: ${entre(serie[0].mes, serie[serie.length - 1].mes)}` : null].filter(Boolean)
    if (partes.length) return partes.join('; ')
  }
  // vacinação: meses lidos do ano
  if (typeof d.ate_mes === 'number' && typeof d.ano === 'number') return d.ate_mes > 1 ? `janeiro a ${MESES[d.ate_mes - 1]} de ${d.ano}` : `janeiro de ${d.ano}`
  if (d.de_mes && d.ate_mes) return entre(d.de_mes, d.ate_mes)
  if (typeof d.periodo_rotulo === 'string') return d.periodo_rotulo
  if (typeof d.ate_mes_rotulo === 'string') return `até ${d.ate_mes_rotulo}`
  if (p && (p.de || p.ate)) return entre(p.de, p.ate)
  if (typeof d.periodo === 'string') return d.periodo
  if (u && (u.cad_mes_rotulo || u.mes_rotulo)) return u.cad_mes_rotulo && u.cad_mes_rotulo !== u.mes_rotulo ? `${u.mes_rotulo} (CadÚnico de ${u.cad_mes_rotulo})` : String(u.mes_rotulo)
  if (typeof d.mes_rotulo === 'string') return d.mes_rotulo
  if (u && u.mes) return mesTexto(u.mes)
  if (d.competencia) return mesTexto(d.competencia)
  if (d.mes_mais_novo) return `até ${mesTexto(d.mes_mais_novo)}`
  if (d.mes) return mesTexto(d.mes)
  const anos = obj(d.anos)
  if (anos) {
    const NOME: Record<string, string> = { matriculas: 'matrículas', ideb: 'Ideb', rendimento: 'aprovação', distorcao: 'idade-série' }
    return Object.entries(anos).filter(([, a]) => a).map(([k, a]) => `${NOME[k] ?? k} de ${a}`).join(', ')
  }
  if (Array.isArray(d.anos) && d.anos.length) { const l = [...(d.anos as number[])].sort(); return l.length > 1 ? `${l[0]} a ${l[l.length - 1]}` : `ano de ${l[0]}` }
  if (u && u.ano) return `ano de ${u.ano}`
  if (d.ano_pib) return `população de ${(obj(d.local)?.ano_populacao as number) ?? ''}, PIB de ${d.ano_pib}`.replace('população de , ', '')
  if (d.ano) return `ano de ${d.ano}`
  // benefícios: o mês de cada programa
  const progs = obj(d.programas)
  if (progs) { const m = Object.values(progs).map((x) => obj(x)?.mes_rotulo).find(Boolean); if (m) return String(m) }
  // exames por ano (rastreamento de câncer)
  const ex = obj(d.exames)
  if (ex) { const a = Object.values(ex).map((x) => obj(x)?.ano).filter(Boolean) as number[]; if (a.length) return `até ${Math.max(...a)}` }
  // CAUC: a situação é a do dia da pesquisa do Tesouro
  if (typeof d.data_pesquisa === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.data_pesquisa)) return `situação do CAUC em ${d.data_pesquisa.slice(8, 10)}/${d.data_pesquisa.slice(5, 7)}/${d.data_pesquisa.slice(0, 4)}`
  // obras: situação mais nova que os responsáveis informaram
  if (Array.isArray(d.obras)) {
    const a = (d.obras as unknown[]).map((o) => obj(o)?.atualizado).filter((x): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x)).sort()
    if (a.length) { const u = a[a.length - 1]; return `situação informada até ${u.slice(8, 10)}/${u.slice(5, 7)}/${u.slice(0, 4)}` }
  }
  if (typeof d.dia === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.dia)) return `${d.unidades ? 'cadastro do CNES de' : 'situação em'} ${d.dia.slice(8, 10)}/${d.dia.slice(5, 7)}/${d.dia.slice(0, 4)}`
  // blocos de dentro (raio-x da saúde, educação e merenda): o primeiro que disser o período
  for (const v of Object.values(d)) {
    const filho = obj(Array.isArray(v) ? v[0] : v)
    if (!filho) continue
    if (typeof filho.periodo_rotulo === 'string') return filho.periodo_rotulo
    const fp = obj(filho.periodo)
    if (fp && (fp.de || fp.ate)) return entre(fp.de, fp.ate)
    if (typeof filho.periodo === 'string' && /[a-z]/i.test(filho.periodo)) return filho.periodo
    if (typeof filho.mes_rotulo === 'string') return filho.mes_rotulo
    if (filho.competencia) return mesTexto(filho.competencia)
  }
  return null
}

/** "Referente a setembro de 2026 · Maceió (AL)" */
export function Referente({ d }: { d: Qualquer }) {
  const r = referenciaDe(d)
  const onde = d && typeof d.local_nome === 'string' ? d.local_nome : null
  if (!r && !onde) return null
  return <p className="dp-data dp-ref"><span>{r ? `Referente a ${r}` : ''}{r && onde ? ' · ' : ''}{onde ?? ''}</span></p>
}
