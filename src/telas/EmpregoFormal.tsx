/*
 * Sugestão 26 (dono escolheu a opção A, 15/12): emprego com carteira assinada (Novo Caged), o mês primeiro.
 *  - No alto, o saldo do mês mais novo em número grande, com contratados e desligados.
 *  - Embaixo, os últimos 12 meses em colunas que sobem (contratou mais) ou descem (desligou mais) e o saldo do ano.
 *  - Ao lado (tablet) ou embaixo (celular), os setores do mês, com a barra que parte do zero no meio.
 *  Tudo é clicável (regra do dono): cada mês e cada setor abrem uma folha com os detalhes e o botão do site oficial.
 * Lê o que functions/caged.js guarda em instituicoes_extensoes/{inst}/indicadores/emprego_caged. Só lê.
 * Só a cidade (ou o estado) do cliente: nada de comparação com outras cidades (regra do dono).
 */
import { useEffect, useRef, useState } from 'react'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'
import { numBR } from '../lib/numero'

type Mov = { adm: number; des: number; saldo: number }
export type MesEmprego = Mov & { comp: string; salario?: number | null; setores?: Partial<Record<SetorId, Mov>> }
export type EmpregoCaged = {
  meses?: MesEmprego[]; mes_mais_novo?: string; ano?: { ano: number; meses: number } & Mov
  faltam_ler?: number; aviso?: string; coletado_em?: number; erro?: string; fonte?: string
}
export const SETORES_EMPREGO = [
  { id: 'servicos', nome: 'Serviços' }, { id: 'comercio', nome: 'Comércio' }, { id: 'construcao', nome: 'Construção' },
  { id: 'industria', nome: 'Indústria' }, { id: 'agro', nome: 'Agropecuária' },
] as const
type SetorId = (typeof SETORES_EMPREGO)[number]['id']

/** Só este endereço oficial vira botão: a página do Novo Caged no site do Ministério do Trabalho. */
export const LINK_CAGED = 'https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/acoes-e-programas/programas-projetos-acoes-obras-e-atividades/estatisticas-trabalho/novo-caged'

const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
/** "2026-10" → "outubro de 2026" (curto: "out"). */
export function nomeMes(comp: string, curto = false) {
  const k = Number(String(comp).slice(5, 7)) - 1
  if (!(k >= 0 && k < 12)) return String(comp)
  return curto ? NOMES_MES[k].slice(0, 3) : `${NOMES_MES[k]} de ${String(comp).slice(0, 4)}`
}
const n = (v: number) => numBR(Math.abs(v || 0))
/** +1.284, −567 ou 0 (sinal de menos de verdade, não hífen). */
export function sinal(v: number) { return (v > 0 ? '+' : v < 0 ? '−' : '') + n(v) }
const vagas = (v: number) => `${sinal(v)} ${Math.abs(v) === 1 ? 'vaga' : 'vagas'}`
const qtd = (v: number) => `${n(v)} ${Math.abs(v) === 1 ? 'vaga' : 'vagas'}`
const reais = (v: number) => numBR(v, { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const dia = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const setorDe = (m: MesEmprego, id: SetorId): Mov => m.setores?.[id] ?? { adm: 0, des: 0, saldo: 0 }

export function statusEmprego(d: EmpregoCaged | null | undefined) {
  if (d === undefined) return 'carregando'
  const ult = d?.meses?.[d.meses.length - 1]
  if (!ult) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${vagas(ult.saldo)} em ${nomeMes(ult.comp, true)}`
}

/** Colunas do saldo de cada mês: sobem quando contratou mais, descem quando desligou mais. Cada coluna abre o mês. */
function Saldos({ meses, vs, abrir, marcar, alto = 132 }: { meses: MesEmprego[]; vs: number[]; abrir: (m: MesEmprego) => void; marcar?: string; alto?: number }) {
  const max = Math.max(1, ...vs.map(Math.abs))
  return (
    <div className="em-saldos" style={{ height: alto, ['--n' as string]: meses.length }} role="list" aria-label="Saldo de cada mês">
      {meses.map((m, k) => {
        const v = vs[k], h = (Math.abs(v) / max) * 50
        return (
          <button key={m.comp} type="button" role="listitem" className={'em-col' + (v < 0 ? ' neg' : '') + (m.comp === marcar ? ' on' : '')} onClick={() => abrir(m)}
            aria-label={`${nomeMes(m.comp)}: ${vagas(v)}`} style={{ ['--d' as string]: `${k * 45}ms` }}>
            <i style={v >= 0 ? { bottom: '50%', height: `${h}%` } : { top: '50%', height: `${h}%` }} />
            <small>{nomeMes(m.comp, true)[0]}</small>
          </button>
        )
      })}
    </div>
  )
}
/** Barra de um setor com o zero no meio. */
function Meio({ v, max }: { v: number; max: number }) {
  const w = (Math.abs(v) / Math.max(1, max)) * 50
  return <span className={'em-meio' + (v < 0 ? ' neg' : '')} aria-hidden="true"><i style={v >= 0 ? { left: '50%', width: `${w}%` } : { right: '50%', width: `${w}%` }} /></span>
}
function Setores({ m, abrir }: { m: MesEmprego; abrir: (id: SetorId) => void }) {
  const max = Math.max(1, ...SETORES_EMPREGO.map((x) => Math.abs(setorDe(m, x.id).saldo)))
  return (
    <div className="em-lista">
      {SETORES_EMPREGO.map((x) => {
        const s = setorDe(m, x.id)
        return (
          <button key={x.id} type="button" className="em-linha" onClick={() => abrir(x.id)} aria-label={`${x.nome} em ${nomeMes(m.comp)}: ${vagas(s.saldo)}, ${n(s.adm)} contratados`}>
            <span><b>{x.nome}</b><small>{n(s.adm)} contratados</small></span><Meio v={s.saldo} max={max} /><strong className={s.saldo < 0 ? 'urg' : ''}>{sinal(s.saldo)}</strong><Icone n="seta" t={14} />
          </button>
        )
      })}
    </div>
  )
}

type Alvo = { tipo: 'mes'; comp: string } | { tipo: 'setor'; id: SetorId } | { tipo: 'ano' }
/** Folha com o mês ou o setor aberto; Esc e o fundo fecham, o foco volta para quem abriu. */
function Folha({ alvo, d, local, fechar, trocar }: { alvo: Alvo; d: EmpregoCaged; local: string; fechar: () => void; trocar: (a: Alvo) => void }) {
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
  useEffect(() => { caixa.current?.focus() }, [alvo])
  const meses = d.meses ?? []
  const lugar = local.replace(/^Prefeitura de /, '').replace(/^Governo do Estado$/, 'o estado')
  let tag = 'Mês', sub = '', titulo = '', corpo
  if (alvo.tipo === 'mes') {
    const m = meses.find((x) => x.comp === alvo.comp) ?? meses[meses.length - 1]
    sub = nomeMes(m.comp)
    titulo = m.saldo > 0 ? `Em ${nomeMes(m.comp)}, ${lugar} ganhou ${qtd(m.saldo)} com carteira`
      : m.saldo < 0 ? `Em ${nomeMes(m.comp)}, ${lugar} perdeu ${qtd(m.saldo)} com carteira` : `Em ${nomeMes(m.comp)}, ${lugar} contratou tanto quanto desligou`
    corpo = <>
      <div className="em-tres">
        <span><small>Contratados</small><b>{n(m.adm)}</b></span>
        <span><small>Desligados</small><b>{n(m.des)}</b></span>
        <span><small>Saldo</small><b className={m.saldo < 0 ? 'urg' : 'em-pos'}>{sinal(m.saldo)}</b></span>
      </div>
      <p className="cc-rot">Setores no mês</p>
      <Setores m={m} abrir={(id) => trocar({ tipo: 'setor', id })} />
      {m.salario ? <p className="ed-frase">Salário médio de quem foi contratado no mês: <b>{reais(m.salario)}</b>.</p> : null}
      {m.comp.endsWith('-12') && m.saldo < 0 ? <p className="em-alerta"><Icone n="alerta" t={16} /><span>Dezembro costuma fechar negativo em todo o país: acabam os contratos de fim de ano.</span></p> : null}
    </>
  } else if (alvo.tipo === 'ano') {
    const ultimo = meses[meses.length - 1].comp, y = Number(ultimo.slice(0, 4)), doAno = meses.filter((m) => m.comp.startsWith(String(d.ano?.ano ?? y)))
    const a = d.ano ?? doAno.reduce((t, m) => ({ ...t, meses: t.meses + 1, adm: t.adm + m.adm, des: t.des + m.des, saldo: t.saldo + m.saldo }), { ano: y, meses: 0, adm: 0, des: 0, saldo: 0 })
    tag = 'Ano'; sub = `${a.ano}, janeiro a ${nomeMes(ultimo, true)}`
    titulo = a.saldo > 0 ? `Em ${a.ano}, ${lugar} ganhou ${qtd(a.saldo)} com carteira` : a.saldo < 0 ? `Em ${a.ano}, ${lugar} perdeu ${qtd(a.saldo)} com carteira` : `Em ${a.ano}, ${lugar} contratou tanto quanto desligou`
    corpo = <>
      <div className="em-tres">
        <span><small>Contratados</small><b>{n(a.adm)}</b></span>
        <span><small>Desligados</small><b>{n(a.des)}</b></span>
        <span><small>Saldo</small><b className={a.saldo < 0 ? 'urg' : 'em-pos'}>{sinal(a.saldo)}</b></span>
      </div>
      {doAno.length > 1 && <><p className="cc-rot">Saldo de cada mês do ano · toque num mês</p>
        <Saldos meses={doAno} vs={doAno.map((m) => m.saldo)} abrir={(m) => trocar({ tipo: 'mes', comp: m.comp })} alto={120} /></>}
    </>
  } else {
    const st = SETORES_EMPREGO.find((x) => x.id === alvo.id)!
    const sid = st.id
    const t = meses.reduce((a, m) => { const s = setorDe(m, sid); return { adm: a.adm + s.adm, des: a.des + s.des, saldo: a.saldo + s.saldo } }, { adm: 0, des: 0, saldo: 0 })
    tag = 'Setor'; sub = `últimos ${meses.length} meses`
    titulo = `${st.nome}: ${vagas(t.saldo)} em ${meses.length} meses`
    corpo = <>
      <div className="em-tres">
        <span><small>Contratados</small><b>{n(t.adm)}</b></span>
        <span><small>Desligados</small><b>{n(t.des)}</b></span>
        <span><small>Saldo</small><b className={t.saldo < 0 ? 'urg' : 'em-pos'}>{sinal(t.saldo)}</b></span>
      </div>
      <p className="cc-rot">Saldo de cada mês · toque num mês</p>
      <Saldos meses={meses} vs={meses.map((m) => setorDe(m, sid).saldo)} abrir={(m) => trocar({ tipo: 'mes', comp: m.comp })} alto={120} />
    </>
  }
  return (
    <div className="cc-fundo" onClick={fechar}>
      <div className="cc-folha" role="dialog" aria-modal="true" aria-labelledby="em-folha-t" tabIndex={-1} ref={caixa} onClick={(e) => e.stopPropagation()}>
        <span className="cc-pega" aria-hidden="true" />
        <div className="cc-folha-cab"><span className="ed-tag">{tag}</span><small>Novo Caged · {sub}</small><button type="button" className="dp-bt" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></div>
        <h2 id="em-folha-t">{titulo}</h2>
        {corpo}
        <p className="cc-quem">{local}</p>
        <a className="primario cc-pncp" href={LINK_CAGED} target="_blank" rel="noopener noreferrer"><span>Ver o Novo Caged no site do Ministério do Trabalho</span><Icone n="seta" t={16} /></a>
      </div>
    </div>
  )
}

export function PainelEmprego({ d, local }: { d: EmpregoCaged | null | undefined; local: string }) {
  const [alvo, setAlvo] = useState<Alvo | null>(null)
  if (d === undefined) return null
  const meses = d?.meses ?? []
  const ult = meses[meses.length - 1]
  if (!d || !ult) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Emprego formal</b><small>contratados, desligados e saldo de cada mês</small></div>
        <p className="dica">{d && d.erro ? 'A busca no site do Ministério do Trabalho não deu certo desta vez; ela tenta de novo na próxima coleta automática (dias úteis às 6h).' : 'Os números aparecem aqui depois da primeira coleta automática (dias úteis às 6h).'}</p>
      </section>
    )
  }
  const mes = (m: MesEmprego) => setAlvo({ tipo: 'mes', comp: m.comp })
  const ano = d.ano
  return (
    <section className="bloco dp-card dp-pagina em-a">
      <div className="dp-tit"><b>Emprego formal</b><small>com carteira assinada, só {local.startsWith('Governo') ? 'do estado' : `de ${local.replace(/^Prefeitura de /, '')}`}</small></div>
      <div className="em-a-grid">
        <div>
          <button type="button" className={'em-a-heroi' + (ult.saldo < 0 ? ' neg' : '')} onClick={() => mes(ult)}>
            <small>{nomeMes(ult.comp)} · o mês mais novo</small>
            <b>{sinal(ult.saldo)}</b>
            <span>{ult.saldo > 0 ? 'vagas com carteira a mais no mês' : ult.saldo < 0 ? 'vagas com carteira a menos no mês' : 'contratou tanto quanto desligou'}</span>
            <span className="em-a-dois"><em><i className="em-bola ent" />{n(ult.adm)} contratados</em><em><i className="em-bola sai" />{n(ult.des)} desligados</em></span>
          </button>
          {meses.length > 1 && <>
            <p className="cc-rot">Últimos {meses.length} meses · toque num mês</p>
            <Saldos meses={meses} vs={meses.map((m) => m.saldo)} abrir={mes} marcar={ult.comp} />
          </>}
          {ano && <button type="button" className="em-a-ano" onClick={() => setAlvo({ tipo: 'ano' })}><span><b>{vagas(ano.saldo)}</b><small>no ano de {ano.ano}, de janeiro a {nomeMes(ult.comp, true)}</small></span><Icone n="seta" t={16} /></button>}
        </div>
        <div>
          <p className="dp-sec">SETORES EM {nomeMes(ult.comp).split(' ')[0].toUpperCase()}</p>
          <Setores m={ult} abrir={(id) => setAlvo({ tipo: 'setor', id })} />
        </div>
      </div>
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · Novo Caged, Ministério do Trabalho · sai no fim do mês seguinte</span></p>
      <Desatualizado d={d} />
      {alvo && <Folha alvo={alvo} d={d} local={local} fechar={() => setAlvo(null)} trocar={setAlvo} />}
    </section>
  )
}
