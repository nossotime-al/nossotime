/*
 * Sugestão 25 (dono escolheu a opção B, 15/12): gasto com educação e merenda, as regras da lei primeiro.
 *  - Placar no alto: quantas regras da lei foram cumpridas (25% da receita de impostos na educação; 70% do Fundeb nos
 *    salários), cada regra com selo, régua com o mínimo e, quando faltou, quanto faltou em reais.
 *  - O dinheiro: educação por aluno no ano e merenda por aluno por dia; embaixo a merenda do PNAE dos últimos 12 meses.
 *  Tudo é clicável (regra do dono): cada número abre uma folha com os anos, a explicação e o botão do site oficial.
 * Lê o que functions/educacao-gasto.js guarda em instituicoes_extensoes/{inst}/indicadores/educacao_gasto. Só lê.
 * Agricultura familiar não entra: o FNDE não publica o percentual por cidade num formato que o robô leia sozinho.
 */
import { useEffect, useRef, useState } from 'react'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'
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

/** Linha pequena da tendência (anos ou meses). */
function Faisca({ vs }: { vs: number[] }) {
  const min = Math.min(...vs), max = Math.max(...vs)
  const y = (v: number) => 28 - ((v - min) / (max - min || 1)) * 24
  const pts = vs.map((v, k) => `${(k / (vs.length - 1)) * 100},${y(v)}`).join(' ')
  return <svg className="ed-faisca" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polyline points={pts} /><circle cx="100" cy={y(vs[vs.length - 1])} r="3" /></svg>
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
      {m && faltouReais(m) ? <p className="ed-parcial atencao"><Icone n="alerta" t={15} /><span>Em {ult!.ano} faltaram cerca de <b>{reais(faltouReais(m)!, false)}</b> para chegar ao mínimo da lei.</span></p> : null}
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
  if (!d || (!d.educacao && !d.merenda)) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const anos = d.educacao?.anos ?? []
  const m = anos[anos.length - 1]?.mde
  if (m?.aplicado != null) return `${pct(m.aplicado)} na educação${cumpre(m) ? ' · cumpre a lei' : ' · abaixo dos 25%'}`
  const at = d.educacao?.atual?.mde
  if (at?.aplicado != null) return `${pct(at.aplicado)} na educação até agora`
  return d.merenda ? `merenda ${reais(d.merenda.total)} em 12 meses` : 'aguardando coleta'
}

/** Quanto faltou em reais para chegar ao mínimo: a base é o valor aplicado ÷ o percentual aplicado. */
export function faltouReais(m?: Minimo | null) {
  if (!m || m.aplicado == null || !(m.aplicado > 0) || !(Number(m.valor) > 0) || cumpre(m)) return null
  return Math.round((Number(m.valor) / m.aplicado) * ((m.minimo ?? 0) - m.aplicado))
}
type Regra = { k: 'mde' | 'fundeb'; nome: string; m: Minimo; agora?: Minimo | null }

export function PainelEducMerenda({ d, local }: { d: EducacaoGasto | null | undefined; local: string }) {
  const [q, setQ] = useState<Qual | null>(null)
  if (d === undefined) return null
  if (!d || (!d.educacao && !d.merenda)) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Educação e merenda</b><small>as regras da lei e o dinheiro da merenda</small></div>
        <p className="dica">{d && d.erro ? 'A busca no Tesouro e no Portal da Transparência não deu certo desta vez. Tenta de novo na próxima coleta automática (dias úteis às 6h).' : 'Os números aparecem aqui depois da primeira coleta automática (dias úteis às 6h).'}</p>
      </section>
    )
  }
  const ed = d.educacao, mer = d.merenda
  const anos = ed?.anos ?? []
  const ult = anos[anos.length - 1]
  const at = ed?.atual
  // sem ano fechado, as regras usam o ano em curso até o último bimestre (parcial, não é falha)
  const base = ult ?? at
  const parcial = !ult && Boolean(at)
  const regras: Regra[] = ([['mde', 'Receita de impostos aplicada na educação'], ['fundeb', 'Fundeb pago aos profissionais da educação']] as const)
    .filter(([k]) => base?.[k]?.aplicado != null).map(([k, nome]) => ({ k, nome, m: base![k]!, agora: parcial ? null : at?.[k] }))
  const cumpridas = regras.filter((r) => cumpre(r.m)).length
  const gastos = anos.map((l) => Number(l.mde?.valor) || 0)
  const serie = mer?.serie ?? []
  return (
    <section className="bloco dp-card dp-pagina ed-b">
      <div className="dp-tit"><b>Educação e merenda</b><small>as regras da lei e o dinheiro, só {local.startsWith('Governo') ? 'do Governo' : 'da Prefeitura'}</small></div>
      {regras.length ? <>
        <div className={'ed-b-placar' + (cumpridas < regras.length ? (parcial ? ' parcial' : ' nao') : '')} role="status">
          <div className="ed-b-pontos" aria-hidden="true">{regras.map((r) => <i key={r.k} className={cumpre(r.m) ? 'ok' : parcial ? 'parcial' : 'nao'} />)}</div>
          <div><b>{cumpridas} de {regras.length} regra{regras.length === 1 ? '' : 's'} da lei {parcial ? 'em dia até agora' : `cumprida${cumpridas === 1 ? '' : 's'}`}</b><small>Educação em {base!.periodo_rotulo ?? base!.ano}{parcial ? '; a lei cobra no ano inteiro' : ''}</small></div>
        </div>
        <div className="ed-b-regras">
          {regras.map((r) => {
            const ok = cumpre(r.m), falta = faltouReais(r.m)
            const agoraBaixo = r.agora && r.agora.aplicado != null && !cumpre(r.agora)
            return (
              <button key={r.k} className={'ed-b-regra' + (ok ? '' : parcial ? ' parcial' : ' nao')} onClick={() => setQ(r.k)}>
                <span className="ed-b-selo" aria-hidden="true">{ok ? '✓' : '!'}</span>
                <span className="ed-b-t">
                  <b>{r.nome}</b>
                  <small>{ok ? `Cumpriu: ${pct(r.m.aplicado)}, a lei pede ${pct(r.m.minimo)}` : `${parcial ? 'Até agora' : 'Faltou'}: ${pct(r.m.aplicado)} de ${pct(r.m.minimo)}${falta ? `, cerca de ${reais(falta)}` : ''}`}</small>
                  {agoraBaixo && <small className="ed-b-agora">{at!.periodo_rotulo}: {pct(r.agora!.aplicado)}, abaixo do mínimo até agora</small>}
                  <Regua m={r.m} />
                </span>
                <Icone n="seta" t={16} />
              </button>
            )
          })}
        </div>
      </> : <p className="dica">O relatório da educação deste ano ainda não chegou ao Tesouro.</p>}
      <p className="dp-sec">O DINHEIRO</p>
      <div className="ed-b-dinheiro">
        <button onClick={() => setQ('aluno')} aria-label="Gasto com educação por aluno no ano. Abrir detalhes">
          <small>Educação por aluno no ano</small><b>{ed?.por_aluno ? reais(ed.por_aluno.valor) : '—'}</b>
          {gastos.filter(Boolean).length > 1 ? <><Faisca vs={gastos} /><small className="ed-b-leg">linha: aplicado por ano</small></> : <small className="ed-b-leg">{ed?.por_aluno ? `${ed.por_aluno.ano} · ${numBR(ed.por_aluno.matriculas)} matrículas` : 'falta o Censo Escolar'}</small>}
        </button>
        <button onClick={() => setQ('dia')} aria-label="Merenda por aluno por dia letivo. Abrir detalhes">
          <small>Merenda por aluno por dia</small><b>{mer?.por_aluno_dia ? reais(mer.por_aluno_dia) : '—'}</b>
          {serie.length > 1 ? <><Faisca vs={serie.map((x) => x.valor || 0)} /><small className="ed-b-leg">linha: repasses mês a mês</small></> : <small className="ed-b-leg">conta aproximada</small>}
        </button>
      </div>
      {mer ? (
        <button className="ed-b-mer" onClick={() => setQ('merenda')} aria-label={`Merenda: ${reais(mer.total, false)} em ${mer.meses ?? serie.length} meses. Abrir mês a mês`}>
          <span className="ed-b-mer-t"><b>Merenda nos últimos 12 meses</b><small>{reais(mer.total)} da União (PNAE){mer.ultimo ? ` · último repasse em ${mer.ultimo.mes_rotulo ?? ''}` : ''}</small></span>
          <Meses serie={serie} alto={56} />
        </button>
      ) : <p className="dica">Os repasses da merenda aparecem depois da próxima leitura das transferências da União.</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado em {dia(d.coletado_em)} · {d.fonte || 'Tesouro Nacional (SIOPE) e Portal da Transparência (PNAE)'}</span></p>
      <Desatualizado d={d} />
      {q && <Folha q={q} d={d} fechar={() => setQ(null)} local={local} />}
    </section>
  )
}
