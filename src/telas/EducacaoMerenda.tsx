/*
 * Sugestão 25 (dono escolheu a opção A, 15/12): gasto com educação e merenda escolar, em dois cartões.
 *  - Educação: anel com o percentual da receita de impostos aplicado na educação e o tracinho dos 25% da lei; abaixo,
 *    a régua do Fundeb nos salários (mínimo 70%) e o gasto por aluno no ano.
 *  - Merenda: o dinheiro da União do PNAE nos últimos 12 meses, mês a mês, por aluno por dia letivo e o último repasse.
 *  Tudo é clicável (regra do dono): cada número abre uma folha com os anos, a explicação e o botão do site oficial.
 * Lê o que functions/educacao-gasto.js guarda em instituicoes_extensoes/{inst}/indicadores/educacao_gasto. Só lê.
 * Agricultura familiar não entra: o FNDE não publica o percentual por cidade num formato que o robô leia sozinho.
 */
import { useEffect, useRef, useState } from 'react'
import { Icone } from '../icones'
import { numBR } from '../lib/numero'

type Minimo = { aplicado?: number; minimo?: number; valor?: number | null }
type LinhaEd = { ano: number; periodo: number; periodo_rotulo?: string; mde?: Minimo | null; fundeb?: Minimo | null }
type MesMerenda = { mes: string; mes_rotulo?: string; valor: number }
export type EducacaoGasto = {
  educacao?: { atual?: LinhaEd | null; anos?: LinhaEd[]; por_aluno?: { valor: number; ano: number; gasto: number; matriculas: number; ano_matriculas: number; rede?: string } | null } | null
  merenda?: { serie?: MesMerenda[]; total?: number; meses?: number; ultimo?: MesMerenda | null; fonte?: string; por_aluno_dia?: number | null; matriculas?: number | null } | null
  coletado_em?: number; erro?: string; fonte?: string
}
type Qual = 'mde' | 'fundeb' | 'aluno' | 'merenda' | 'dia'

/** Só estes dois endereços oficiais viram botão (o site do FNDE com o SIOPE e o do PNAE). */
export const LINKS_EDUC = {
  siope: 'https://www.gov.br/fnde/pt-br/assuntos/sistemas/siope',
  pnae: 'https://www.gov.br/fnde/pt-br/programas/pnae',
} as const

const reais = (v = 0, curto = true) => numBR(v || 0, { style: 'currency', currency: 'BRL', notation: curto && Math.abs(v) >= 1e5 ? 'compact' : 'standard', maximumFractionDigits: curto && Math.abs(v) >= 1e5 ? 1 : Math.abs(v) < 10 ? 2 : 0 })
const pct = (v?: number) => `${numBR(v ?? 0, { maximumFractionDigits: 1 })}%`
const dia = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const LETRA = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
const letraMes = (m: string) => LETRA[Number(String(m).slice(4)) - 1] ?? ''
const cumpre = (m?: Minimo | null) => Boolean(m && m.aplicado != null && m.aplicado >= (m.minimo ?? 0))

/** Anel do percentual com o tracinho no mínimo da lei. */
function Anel({ m, t = 112, parcial }: { m: Minimo; t?: number; parcial?: boolean }) {
  const v = m.aplicado ?? 0, min = m.minimo ?? 0, escala = Math.max(min * 1.6, v * 1.15, 1)
  const r = 44, C = 2 * Math.PI * r, f = Math.min(1, v / escala), ang = (min / escala) * 2 * Math.PI - Math.PI / 2
  return (
    <svg className={'ed-anel' + (cumpre(m) ? '' : parcial ? ' parcial' : ' abaixo')} width={t} height={t} viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r={r} className="ed-anel-fundo" />
      <circle cx="50" cy="50" r={r} className="ed-anel-v" strokeDasharray={`${f * C} ${C}`} transform="rotate(-90 50 50)" />
      {min > 0 && <line x1={50 + (r - 8) * Math.cos(ang)} y1={50 + (r - 8) * Math.sin(ang)} x2={50 + (r + 8) * Math.cos(ang)} y2={50 + (r + 8) * Math.sin(ang)} className="ed-anel-min" />}
      <text x="50" y="50" className="ed-anel-n">{pct(v)}</text>
      <text x="50" y="66" className="ed-anel-s">mín. {pct(min)}</text>
    </svg>
  )
}
/** Régua com o mínimo marcado. */
function Regua({ m }: { m: Minimo }) {
  const v = m.aplicado ?? 0, min = m.minimo ?? 0, escala = Math.max(min * 1.25, v * 1.1, 1)
  return <span className={'ed-regua' + (cumpre(m) ? '' : ' abaixo')} aria-hidden="true"><i style={{ width: `${(v / escala) * 100}%` }} /><em style={{ left: `${(min / escala) * 100}%` }} /></span>
}
/** Colunas por ano, com o mínimo de cada ano. */
function Anos({ linhas, k }: { linhas: LinhaEd[]; k: 'mde' | 'fundeb' }) {
  const com = linhas.filter((l) => l[k]?.aplicado != null)
  const max = Math.max(1, ...com.map((l) => Math.max(l[k]!.aplicado!, l[k]!.minimo ?? 0)))
  return (
    <div className="ed-anos" style={{ ['--n' as string]: com.length }} role="list">
      {com.map((l, i) => {
        const m = l[k]!
        return (
          <span key={l.ano} role="listitem" aria-label={`${l.ano}: ${pct(m.aplicado)}, mínimo ${pct(m.minimo)}${cumpre(m) ? '' : ', abaixo do mínimo'}`}
            className={'ed-ano' + (i === com.length - 1 ? ' ult' : '') + (cumpre(m) ? '' : ' abaixo')} style={{ ['--hf' as string]: m.aplicado! / max, ['--d' as string]: `${i * 70}ms` }}>
            <b>{pct(m.aplicado)}</b><i /><em style={{ bottom: `calc(22px + (100% - 44px) * ${(m.minimo ?? 0) / max})` }} /><small>{l.ano}</small>
          </span>
        )
      })}
    </div>
  )
}
function Meses({ serie, alto = 70 }: { serie: MesMerenda[]; alto?: number }) {
  const max = Math.max(1, ...serie.map((x) => x.valor || 0))
  return (
    <div className="ed-meses" style={{ height: alto, ['--n' as string]: serie.length }} aria-hidden="true">
      {serie.map((x, i) => <span key={x.mes} className={x.valor ? '' : 'zero'}><i style={{ height: `${(x.valor / max) * 100}%`, animationDelay: `${i * 40}ms` }} /><small>{letraMes(x.mes)}</small></span>)}
    </div>
  )
}

/** Folha com o número aberto; Esc e o fundo fecham, o foco volta para quem abriu. */
function Folha({ q, d, fechar, local }: { q: Qual; d: EducacaoGasto; fechar: () => void; local: string }) {
  const caixa = useRef<HTMLDivElement>(null)
  const fecharRef = useRef(fechar)
  fecharRef.current = fechar
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    caixa.current?.focus()
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') fecharRef.current() }
    addEventListener('keydown', k)
    return () => { removeEventListener('keydown', k); antes?.focus?.() }
  }, [])
  const ed = d.educacao, mer = d.merenda
  const anos = ed?.anos ?? []
  const ult = anos[anos.length - 1]
  const merenda = q === 'merenda' || q === 'dia'
  const titulo = { mde: 'Receita de impostos aplicada na educação', fundeb: 'Fundeb nos salários dos profissionais da educação', aluno: 'Gasto com educação por aluno no ano', merenda: 'Dinheiro da merenda escolar (PNAE)', dia: 'Merenda por aluno por dia letivo' }[q]
  let corpo
  if (q === 'mde' || q === 'fundeb') {
    const m = ult?.[q], at = ed?.atual?.[q]
    corpo = <>
      <div className="cc-dois">
        <span><small>{ult ? `${ult.ano}, ano fechado` : 'Último ano fechado'}</small><b className={m && !cumpre(m) ? 'urg' : ''}>{m ? pct(m.aplicado) : 'sem relatório'}</b></span>
        <span><small>Mínimo da lei</small><b>{pct(m?.minimo ?? at?.minimo ?? (q === 'mde' ? 25 : 70))}</b></span>
      </div>
      {at && <p className={'ed-parcial' + (cumpre(at) ? '' : ' atencao')}><Icone n="relogio" t={15} /><span>{ed?.atual?.periodo_rotulo}: <b>{pct(at.aplicado)}</b>. A lei cobra o mínimo no ano inteiro; o percentual muda até o 6º bimestre.</span></p>}
      {anos.length > 1 && <>
        <p className="cc-rot">Últimos anos fechados</p>
        <Anos linhas={anos} k={q} />
        <p className="ed-leg"><em />tracinho = mínimo da lei naquele ano</p>
      </>}
      {m?.valor ? <p className="ed-frase">Em {ult!.ano} foram {reais(m.valor, false)} {q === 'mde' ? 'aplicados na manutenção e desenvolvimento do ensino' : 'do Fundeb pagos aos profissionais da educação'}.</p> : null}
      <p className="ed-frase">{q === 'mde'
        ? `A Constituição manda ${local.startsWith('Governo') ? 'o Estado' : 'o município'} aplicar pelo menos 25% da receita de impostos na educação. O número vem do relatório que a própria ${local.startsWith('Governo') ? 'Secretaria' : 'Prefeitura'} declara no SIOPE.`
        : 'A lei do Fundeb manda usar pelo menos 70% do dinheiro do fundo no pagamento dos profissionais da educação em exercício.'}</p>
    </>
  } else if (q === 'aluno') {
    const a = ed?.por_aluno
    corpo = a ? <>
      <div className="cc-dois">
        <span><small>Aplicado em {a.ano}</small><b>{reais(a.gasto)}</b></span>
        <span><small>Matrículas da rede {a.rede ?? ''} ({a.ano_matriculas})</small><b>{numBR(a.matriculas)}</b></span>
      </div>
      <p className="ed-frase">O valor aplicado na educação em {a.ano} dividido pelas matrículas da rede no Censo Escolar dá <b>{reais(a.valor, false)}</b> por aluno no ano. É uma conta aproximada: o gasto também paga creche, transporte e administração.</p>
    </> : <p className="dica">Falta o relatório do ano fechado ou o número de matrículas do Censo Escolar para fazer a conta.</p>
  } else {
    const s = mer?.serie ?? []
    corpo = mer ? <>
      <div className="cc-dois">
        <span><small>Últimos {mer.meses ?? s.length} meses</small><b>{reais(mer.total, false)}</b></span>
        <span><small>Último repasse</small><b>{mer.ultimo ? `${reais(mer.ultimo.valor)} · ${mer.ultimo.mes_rotulo ?? ''}` : 'nenhum'}</b></span>
      </div>
      <p className="cc-rot">Mês a mês</p>
      <Meses serie={s} alto={110} />
      <p className="ed-frase">{q === 'dia'
        ? (mer.por_aluno_dia ? `${reais(mer.total, false)} em 12 meses, divididos por ${numBR(mer.matriculas ?? 0)} alunos da rede e 200 dias letivos, dão cerca de ${reais(mer.por_aluno_dia, false)} por aluno por dia. É aproximado: o FNDE paga por etapa de ensino e a ${local.startsWith('Governo') ? 'Secretaria' : 'Prefeitura'} completa com dinheiro próprio.` : 'A conta por aluno por dia aparece quando houver 12 meses de repasses e o número de matrículas do Censo Escolar.')
        : 'É o dinheiro que a União manda para a merenda (PNAE), em parcelas ao longo do ano letivo. A Prefeitura ou o Governo completa com dinheiro próprio.'}</p>
    </> : <p className="dica">Os repasses da merenda aparecem depois da próxima leitura das transferências da União.</p>
  }
  return (
    <div className="cc-fundo" onClick={fechar}>
      <div className="cc-folha" role="dialog" aria-modal="true" aria-labelledby="ed-folha-t" tabIndex={-1} ref={caixa} onClick={(e) => e.stopPropagation()}>
        <span className="cc-pega" aria-hidden="true" />
        <div className="cc-folha-cab"><span className="ed-tag">{merenda ? 'Merenda' : 'Educação'}</span><small>{merenda ? 'Portal da Transparência · PNAE' : 'SIOPE (FNDE) no Siconfi do Tesouro'}</small><button className="dp-bt" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></div>
        <h2 id="ed-folha-t">{titulo}</h2>
        {corpo}
        <p className="cc-quem">{local}</p>
        <a className="primario cc-pncp" href={merenda ? LINKS_EDUC.pnae : LINKS_EDUC.siope} target="_blank" rel="noopener noreferrer"><span>{merenda ? 'Ver o PNAE no site do FNDE' : 'Ver o SIOPE no site do FNDE'}</span><Icone n="seta" t={16} /></a>
      </div>
    </div>
  )
}

export function statusEducMerenda(d: EducacaoGasto | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || (!d.educacao && !d.merenda)) return d && d.erro ? 'a busca falhou; tenta de novo às 6h' : 'aguardando coleta'
  const anos = d.educacao?.anos ?? []
  const m = anos[anos.length - 1]?.mde
  if (m?.aplicado != null) return `${pct(m.aplicado)} na educação${cumpre(m) ? '' : ' · abaixo dos 25%'}`
  const at = d.educacao?.atual?.mde
  if (at?.aplicado != null) return `${pct(at.aplicado)} na educação até agora`
  return d.merenda ? `merenda ${reais(d.merenda.total)} em 12 meses` : 'aguardando coleta'
}

export function PainelEducMerenda({ d, local }: { d: EducacaoGasto | null | undefined; local: string }) {
  const [q, setQ] = useState<Qual | null>(null)
  if (d === undefined) return null
  if (!d || (!d.educacao && !d.merenda)) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Educação e merenda</b><small>o mínimo da lei e o dinheiro da merenda</small></div>
        <p className="dica">{d && d.erro ? 'A busca no Tesouro e no Portal da Transparência não deu certo desta vez. Tenta de novo na próxima coleta automática (todo dia às 6h).' : 'Os números aparecem aqui depois da primeira coleta automática (todo dia às 6h).'}</p>
      </section>
    )
  }
  const ed = d.educacao, mer = d.merenda
  const anos = ed?.anos ?? []
  const ult = anos[anos.length - 1]
  const mde = ult?.mde, fundeb = ult?.fundeb, at = ed?.atual
  // sem ano fechado, o anel mostra o ano em curso até o último bimestre (parcial, não é falha)
  const anel = mde ?? at?.mde
  const parcial = !mde && Boolean(at?.mde)
  const regua = fundeb ?? at?.fundeb
  const serie = mer?.serie ?? []
  return (
    <section className="dp-pagina ed-a">
      <div className="ed-a-grid">
        <section className="bloco dp-card">
          <div className="dp-tit"><b>Gasto com educação</b><small>{ult ? `${ult.ano}, ano fechado` : at?.periodo_rotulo ?? ''} · SIOPE</small></div>
          {anel ? (
            <button className="ed-a-heroi" onClick={() => setQ('mde')} aria-label={`Receita de impostos na educação: ${pct(anel.aplicado)}, mínimo ${pct(anel.minimo)}. Abrir detalhes`}>
              <Anel m={anel} parcial={parcial} />
              <span>
                <b className={cumpre(anel) ? '' : parcial ? 'parcial' : 'abaixo'}>{cumpre(anel) ? (parcial ? 'Acima do mínimo até agora' : 'Cumpriu o mínimo') : parcial ? 'Abaixo do mínimo até agora' : 'Abaixo do mínimo'}</b>
                <small>{pct(anel.aplicado)} da receita de impostos foi para a educação{parcial ? ` em ${at?.periodo_rotulo}` : ''}. A lei pede 25% no ano.</small>
                {!parcial && at?.mde && <small className={'ed-agora' + (cumpre(at.mde) ? '' : ' atencao')}>{at.periodo_rotulo}: {pct(at.mde.aplicado)}</small>}
              </span>
            </button>
          ) : <p className="dica">O relatório da educação deste ano ainda não chegou ao Tesouro.</p>}
          {regua && (
            <button className={'ed-a-linha' + (cumpre(regua) ? '' : ' alerta')} onClick={() => setQ('fundeb')} aria-label={`Fundeb nos salários: ${pct(regua.aplicado)}, mínimo ${pct(regua.minimo)}. Abrir detalhes`}>
              <span><b>Fundeb nos salários</b><small>mínimo {pct(regua.minimo)}</small></span><Regua m={regua} /><strong>{pct(regua.aplicado)}</strong>
            </button>
          )}
          <button className="ed-a-linha" onClick={() => setQ('aluno')} aria-label="Gasto por aluno no ano. Abrir detalhes">
            <span><b>Por aluno no ano</b><small>{ed?.por_aluno ? `${numBR(ed.por_aluno.matriculas)} matrículas · ${ed.por_aluno.ano}` : 'falta o Censo Escolar'}</small></span>
            <span />
            <strong>{ed?.por_aluno ? reais(ed.por_aluno.valor) : '—'}</strong>
          </button>
        </section>
        <section className="bloco dp-card">
          <div className="dp-tit"><b>Merenda escolar</b><small>dinheiro da União (PNAE) nos últimos 12 meses</small></div>
          {mer ? <>
            <button className="ed-a-total" onClick={() => setQ('merenda')} aria-label={`Merenda: ${reais(mer.total, false)} em ${mer.meses ?? serie.length} meses. Abrir mês a mês`}>
              <b>{reais(mer.total)}</b><small>em {serie.filter((x) => x.valor > 0).length} repasse{serie.filter((x) => x.valor > 0).length === 1 ? '' : 's'}</small>
              <Meses serie={serie} />
            </button>
            <button className="ed-a-linha" onClick={() => setQ('dia')} aria-label="Merenda por aluno por dia letivo. Abrir detalhes">
              <span><b>Por aluno por dia letivo</b><small>{mer.matriculas ? `${numBR(mer.matriculas)} alunos · conta aproximada` : 'falta o Censo Escolar'}</small></span><span /><strong>{mer.por_aluno_dia ? reais(mer.por_aluno_dia) : '—'}</strong>
            </button>
            <button className="ed-a-linha" onClick={() => setQ('merenda')} aria-label="Último repasse da merenda. Abrir mês a mês">
              <span><b>Último repasse</b><small>{mer.ultimo?.mes_rotulo ?? 'nenhum nos últimos meses'}</small></span><span /><strong>{mer.ultimo ? reais(mer.ultimo.valor) : '—'}</strong>
            </button>
          </> : <p className="dica">Os repasses da merenda aparecem depois da próxima leitura das transferências da União.</p>}
        </section>
      </div>
      {d.erro && <p className="dica">A última busca não deu certo; estes são os dados da busca anterior.</p>}
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado em {dia(d.coletado_em)} · {d.fonte || 'Tesouro Nacional (SIOPE) e Portal da Transparência (PNAE)'}</span></p>
      {q && <Folha q={q} d={d} fechar={() => setQ(null)} local={local} />}
    </section>
  )
}
