/*
 * Sugestão 27 (dono escolheu a opção A, 15/12): segurança pública do Sinesp, as vidas primeiro.
 *  - No alto, as mortes violentas do ano (homicídio, feminicídio, latrocínio e lesão seguida de morte) em número grande,
 *    comparadas com o mesmo período do ano anterior.
 *  - Embaixo, os meses do ano em colunas, com uma marca fina no mesmo mês do ano anterior.
 *  - Ao lado (tablet) ou embaixo (celular), os outros indicadores numa lista.
 *  Tudo é clicável (regra do dono): o número grande, cada mês, cada indicador e (governo) cada cidade abrem uma folha
 *  com os detalhes e o botão do site oficial.
 * Lê o que functions/sinesp.js guarda em instituicoes_extensoes/{inst}/indicadores/seguranca_sinesp. Só lê.
 * Só o cliente (regra do dono): a Prefeitura vê a cidade dela; o Governo vê o estado e as cidades do próprio estado.
 * Crime que cai é bom (verde); arma apreendida e prisão que sobem é bom (verde).
 */
import { useEffect, useRef, useState } from 'react'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'
import { numBR } from '../lib/numero'

type Par = [number, number]
type IndId = 'cvli' | 'homicidio' | 'feminicidio' | 'latrocinio' | 'lesao' | 'tent_hom' | 'tent_fem' | 'mandados' | 'policial' | 'armas' | 'roubo_veic' | 'furto_veic' | 'estupro' | 'trafico'
  | 'suicidio' | 'esclarecer' | 'transito' | 'desaparecidas' | 'localizadas' | 'roubo_carga' | 'roubo_banco' | 'incendios' | 'resgates'
export type CidadeSeguranca = { nome: string } & Partial<Record<'cvli' | 'tent_hom' | 'feminicidio' | 'tent_fem' | 'mandados', Par>>
export type SegurancaSinesp = {
  meses?: string[]; mes_mais_novo?: string; escopo?: 'estado' | 'municipio'; uf?: string
  ind?: Partial<Record<IndId, number[]>>; resumo?: { ano: number; ate: string }
  cidades?: CidadeSeguranca[]; coletado_em?: number; erro?: string; fonte?: string
}

/** Só este endereço oficial vira botão: a página da base do Sinesp no site do Ministério da Justiça. */
export const LINK_SINESP = 'https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/dados-nacionais-1/base-de-dados-e-notas-metodologicas-dos-gestores-estaduais-sinesp-vde-2022-e-2023'

type Ind = { id: IndId; nome: string; un: string; bom: 'menos' | 'mais'; frase: string; partes?: [IndId, string][]; partesRot?: string; cidades?: boolean }
const INDS: Ind[] = [
  { id: 'cvli', nome: 'Mortes violentas', un: 'vítimas', bom: 'menos', cidades: true, frase: 'Homicídios, feminicídios, latrocínios e lesões seguidas de morte.',
    partes: [['homicidio', 'Homicídios'], ['feminicidio', 'Feminicídios'], ['latrocinio', 'Latrocínios'], ['lesao', 'Lesões seguidas de morte']], partesRot: 'Dentro deste número' },
  { id: 'tent_hom', nome: 'Tentativas de homicídio', un: 'vítimas', bom: 'menos', cidades: true, frase: 'Pessoas que sobreviveram a uma tentativa de homicídio.' },
  { id: 'feminicidio', nome: 'Feminicídios', un: 'vítimas', bom: 'menos', cidades: true, frase: 'Mulheres mortas por serem mulheres.',
    partes: [['feminicidio', 'Feminicídios'], ['tent_fem', 'Tentativas de feminicídio']], partesRot: 'Junto com as mortes' },
  { id: 'roubo_veic', nome: 'Roubos de veículo', un: 'ocorrências', bom: 'menos', frase: 'Carros e motos levados com violência ou ameaça.',
    partes: [['roubo_veic', 'Roubos'], ['furto_veic', 'Furtos, sem violência']], partesRot: 'Junto com os roubos' },
  { id: 'armas', nome: 'Armas apreendidas', un: 'armas', bom: 'mais', frase: 'Armas de fogo tiradas de circulação pelas polícias do estado.' },
  { id: 'mandados', nome: 'Mandados de prisão cumpridos', un: 'mandados', bom: 'mais', cidades: true, frase: 'Ordens de prisão da Justiça cumpridas pelas polícias do estado.' },
  // 23/12 (varredura): já vinham na mesma base do Ministério; a cidade recebe os três primeiros, o resto é só do estado
  { id: 'transito', nome: 'Mortes no trânsito', un: 'vítimas', bom: 'menos', frase: 'Mortes no trânsito ou por causa dele, registradas pelas polícias do estado.' },
  { id: 'suicidio', nome: 'Suicídios', un: 'mortes', bom: 'menos', frase: 'Mortes registradas como suicídio. Quem precisa de ajuda pode ligar para o CVV, no 188, a qualquer hora.' },
  { id: 'esclarecer', nome: 'Mortes a esclarecer', un: 'mortes', bom: 'menos', frase: 'Mortes que a polícia ainda não classificou, sem indício de crime até agora.' },
  { id: 'desaparecidas', nome: 'Pessoas desaparecidas', un: 'pessoas', bom: 'menos', frase: 'Registros de desaparecimento no estado.',
    partes: [['desaparecidas', 'Desaparecidas'], ['localizadas', 'Localizadas']], partesRot: 'Junto com as localizadas' },
  { id: 'roubo_carga', nome: 'Roubos de carga', un: 'ocorrências', bom: 'menos', frase: 'Cargas roubadas no estado.' },
  { id: 'roubo_banco', nome: 'Roubos a banco', un: 'ocorrências', bom: 'menos', frase: 'Roubos a instituição financeira no estado.' },
  { id: 'incendios', nome: 'Incêndios combatidos', un: 'ocorrências', bom: 'menos', frase: 'Chamados de incêndio atendidos pelo Corpo de Bombeiros.' },
  { id: 'resgates', nome: 'Buscas e salvamentos', un: 'ocorrências', bom: 'mais', frase: 'Buscas e salvamentos feitos pelo Corpo de Bombeiros.' },
]
const IND = Object.fromEntries(INDS.map((i) => [i.id, i])) as Record<string, Ind>
const BOM: Partial<Record<IndId, 'menos' | 'mais'>> = { armas: 'mais', mandados: 'mais', localizadas: 'mais', resgates: 'mais' }

const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
/** "2026-10" → "outubro de 2026" (curto: "out"). */
function nomeMes(comp: string, curto = false) {
  const k = Number(String(comp).slice(5, 7)) - 1
  if (!(k >= 0 && k < 12)) return String(comp)
  return curto ? NOMES_MES[k].slice(0, 3) : `${NOMES_MES[k]} de ${String(comp).slice(0, 4)}`
}
const n = (v: number) => numBR(Math.round(Math.abs(v || 0)))
const dia = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : 0)

/** O que a tela compara: os meses do ano mais novo e os mesmos meses do ano anterior. */
function periodo(d: SegurancaSinesp) {
  const meses = d.meses ?? []
  const ult = d.mes_mais_novo || meses[meses.length - 1] || ''
  const ano = ult.slice(0, 4), antes = String(Number(ano) - 1)
  const kAno = meses.map((m, k) => (m.startsWith(ano) ? k : -1)).filter((k) => k >= 0)
  const kAntes = kAno.map((k) => meses.indexOf(antes + meses[k].slice(4)))
  return { meses, ult, ano, antes, kAno, kAntes, ate: `janeiro a ${nomeMes(ult).split(' ')[0]}` }
}
type Per = ReturnType<typeof periodo>
const serie = (d: SegurancaSinesp, id: IndId) => d.ind?.[id] ?? []
const soma = (s: number[], ks: number[]) => ks.reduce((t, k) => t + (k >= 0 ? s[k] || 0 : 0), 0)
const tem = (d: SegurancaSinesp, id: IndId) => Array.isArray(d.ind?.[id])

/** Diferença para o ano anterior: "−7%" bom quando o crime caiu, ruim quando subiu (ao contrário para armas e prisões). */
export function tomDif(id: IndId, a: number, b: number) {
  const p = pct(a, b), bom = BOM[id] ?? 'menos'
  const tom = !b || p === 0 ? 'igual' : (p < 0) === (bom === 'menos') ? 'bom' : 'ruim'
  const txt = !b ? (a ? 'novo' : 'igual') : p === 0 ? 'igual' : `${p > 0 ? '+' : '−'}${Math.abs(p)}%`
  return { tom, txt, seta: b && p > 0 ? 'sobe' : b && p < 0 ? 'desce' : '' }
}
function Dif({ id, a, b, longo, ano }: { id: IndId; a: number; b: number; longo?: boolean; ano?: string }) {
  const t = tomDif(id, a, b)
  return <span className={`sg-dif ${t.tom}${t.seta ? ' ' + t.seta : ''}`}>{t.seta ? <Icone n="seta" t={11} /> : null}{t.txt}{longo && b ? ` que em ${ano}` : ''}</span>
}

/** Colunas dos meses do ano; a marca fina é o mesmo mês do ano anterior. Cada coluna abre o mês. */
function Meses({ d, p, id, abrir, alto = 120 }: { d: SegurancaSinesp; p: Per; id: IndId; abrir: (comp: string) => void; alto?: number }) {
  const s = serie(d, id)
  const a = p.kAno.map((k) => s[k] || 0), b = p.kAntes.map((k) => (k >= 0 ? s[k] || 0 : 0))
  const max = Math.max(1, ...a, ...b)
  return (
    <div className="sg-meses" style={{ height: alto, ['--n' as string]: a.length }} role="list" aria-label={`${IND[id]?.nome ?? ''}, mês a mês`}>
      {p.kAno.map((k, j) => (
        <button key={p.meses[k]} type="button" role="listitem" className="sg-mes" onClick={() => abrir(p.meses[k])} style={{ ['--d' as string]: `${j * 40}ms` }}
          aria-label={`${nomeMes(p.meses[k])}: ${n(a[j])}; ${n(b[j])} no mesmo mês de ${p.antes}`}>
          <i style={{ height: `${(a[j] / max) * 100}%` }} /><em style={{ bottom: `${(b[j] / max) * 100}%` }} />
          <small>{nomeMes(p.meses[k], true)[0]}</small>
        </button>
      ))}
    </div>
  )
}

type Alvo = { tipo: 'ind'; id: IndId } | { tipo: 'mes'; comp: string } | { tipo: 'cidade'; nome: string }
/** Folha com o indicador, o mês ou a cidade aberta; Esc e o fundo fecham, o foco volta para quem abriu. */
function Folha({ alvo, d, local, fechar, trocar }: { alvo: Alvo; d: SegurancaSinesp; local: string; fechar: () => void; trocar: (a: Alvo) => void }) {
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
  const p = periodo(d)
  const lugar = local.replace(/^Prefeitura de /, '').replace(/^Governo do Estado$/, 'no estado')
  const estado = d.escopo === 'estado'
  const lista = INDS.filter((i) => tem(d, i.id))
  let tag = 'Indicador', sub = `${p.ate} de ${p.ano}`, titulo = '', corpo
  if (alvo.tipo === 'ind') {
    const i = IND[alvo.id] ?? INDS[0], a = soma(serie(d, i.id), p.kAno), b = soma(serie(d, i.id), p.kAntes)
    const cid = estado && i.cidades ? (d.cidades ?? []).filter((c) => (c[i.id as 'cvli']?.[0] || 0) > 0).sort((x, y) => (y[i.id as 'cvli']?.[0] || 0) - (x[i.id as 'cvli']?.[0] || 0)).slice(0, 5) : []
    titulo = `${i.nome}${estado ? '' : ` em ${lugar}`}: ${n(a)} ${i.un} de ${p.ate} de ${p.ano}`
    corpo = <>
      <div className="em-tres">
        <span><small>{p.ano}</small><b>{n(a)}</b></span>
        <span><small>Mesmo período de {p.antes}</small><b>{n(b)}</b></span>
        <span><small>Diferença</small><b><Dif id={i.id} a={a} b={b} /></b></span>
      </div>
      <p className="ed-frase">{i.frase}</p>
      {p.kAno.length > 1 && <><p className="cc-rot">Mês a mês · a marca fina é {p.antes} · toque num mês</p>
        <Meses d={d} p={p} id={i.id} abrir={(comp) => trocar({ tipo: 'mes', comp })} /></>}
      {i.partes && i.partes.some(([id]) => tem(d, id)) && <>
        <p className="cc-rot">{i.partesRot}</p>
        <div className="sg-partes">{i.partes.filter(([id]) => tem(d, id)).map(([id, nm]) => {
          const x = soma(serie(d, id), p.kAno), y = soma(serie(d, id), p.kAntes)
          return <span key={id}><small>{nm}</small><b>{n(x)}</b><Dif id={id} a={x} b={y} /></span>
        })}</div>
      </>}
      {cid.length > 0 && <>
        <p className="cc-rot">Cidades com mais casos · toque numa cidade</p>
        <div className="em-lista">{cid.map((c) => {
          const [x, y] = c[i.id as 'cvli'] ?? [0, 0], top = cid[0][i.id as 'cvli']?.[0] || 1
          return (
            <button key={c.nome} type="button" className="em-linha" onClick={() => trocar({ tipo: 'cidade', nome: c.nome })} aria-label={`${c.nome}: ${n(x)} em ${p.ano}, ${n(y)} em ${p.antes}`}>
              <span><b>{c.nome}</b><small>{n(y)} em {p.antes}</small></span><span className="sg-barra" aria-hidden="true"><i style={{ width: `${(x / top) * 100}%` }} /></span><strong>{n(x)}</strong><Icone n="seta" t={14} />
            </button>
          )
        })}</div>
      </>}
    </>
  } else if (alvo.tipo === 'mes') {
    const k = p.meses.indexOf(alvo.comp), kb = p.meses.indexOf(String(Number(alvo.comp.slice(0, 4)) - 1) + alvo.comp.slice(4))
    const v = (id: IndId) => (k >= 0 ? serie(d, id)[k] || 0 : 0), vb = (id: IndId) => (kb >= 0 ? serie(d, id)[kb] || 0 : 0)
    tag = 'Mês'; sub = nomeMes(alvo.comp)
    titulo = `Em ${nomeMes(alvo.comp)}, ${n(v('cvli'))} ${v('cvli') === 1 ? 'morte violenta' : 'mortes violentas'}${estado ? '' : ` em ${lugar}`}`
    corpo = <>
      <p className="cc-rot">Comparado com {nomeMes(alvo.comp).split(' ')[0]} de {Number(alvo.comp.slice(0, 4)) - 1} · toque num indicador</p>
      <div className="em-lista">{lista.map((i) => (
        <button key={i.id} type="button" className="em-linha" onClick={() => trocar({ tipo: 'ind', id: i.id })} aria-label={`${i.nome}: ${n(v(i.id))}; ${n(vb(i.id))} um ano antes`}>
          <span><b>{i.nome}</b><small>{n(vb(i.id))} um ano antes</small></span><Dif id={i.id} a={v(i.id)} b={vb(i.id)} /><strong>{n(v(i.id))}</strong><Icone n="seta" t={14} />
        </button>
      ))}</div>
    </>
  } else {
    const c = (d.cidades ?? []).find((x) => x.nome === alvo.nome)
    tag = 'Cidade'
    titulo = `${alvo.nome}: ${n(c?.cvli?.[0] ?? 0)} mortes violentas de ${p.ate} de ${p.ano}`
    corpo = <>
      <div className="em-lista">{INDS.filter((i) => i.cidades).map((i) => {
        const [x, y] = c?.[i.id as 'cvli'] ?? [0, 0]
        return (
          <button key={i.id} type="button" className="em-linha" onClick={() => trocar({ tipo: 'ind', id: i.id })} aria-label={`${i.nome} em ${alvo.nome}: ${n(x)}; ${n(y)} em ${p.antes}`}>
            <span><b>{i.nome}</b><small>{n(y)} em {p.antes}</small></span><Dif id={i.id} a={x} b={y} /><strong>{n(x)}</strong><Icone n="seta" t={14} />
          </button>
        )
      })}</div>
      <p className="dica">O Ministério só dá por cidade as mortes, as tentativas e as prisões. Roubos, armas e estupros vêm do estado inteiro.</p>
    </>
  }
  return (
    <div className="cc-fundo" onClick={fechar}>
      <div className="cc-folha" role="dialog" aria-modal="true" aria-labelledby="sg-folha-t" tabIndex={-1} ref={caixa} onClick={(e) => e.stopPropagation()}>
        <span className="cc-pega" aria-hidden="true" />
        <div className="cc-folha-cab"><span className="ed-tag">{tag}</span><small>Sinesp · {sub}</small><button type="button" className="dp-bt" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></div>
        <h2 id="sg-folha-t">{titulo}</h2>
        {corpo}
        <p className="cc-quem">{local} · só as polícias do estado</p>
        <a className="primario cc-pncp" href={LINK_SINESP} target="_blank" rel="noopener noreferrer"><span>Ver a base do Sinesp no site do Ministério da Justiça</span><Icone n="seta" t={16} /></a>
      </div>
    </div>
  )
}

export function statusSeguranca(d: SegurancaSinesp | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.meses?.length || !tem(d, 'cvli')) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const p = periodo(d), a = soma(serie(d, 'cvli'), p.kAno)
  return `${n(a)} ${a === 1 ? 'morte violenta' : 'mortes violentas'} em ${p.ano}`
}

export function PainelSeguranca({ d, local }: { d: SegurancaSinesp | null | undefined; local: string }) {
  const [alvo, setAlvo] = useState<Alvo | null>(null)
  if (d === undefined) return null
  if (!d || !d.meses?.length || !tem(d, 'cvli')) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Segurança pública</b><small>mortes violentas, tentativas, roubos e prisões</small></div>
        <p className="dica">{d && d.erro ? 'A busca no site do Ministério da Justiça não deu certo desta vez; ela tenta de novo na próxima coleta automática (dias úteis às 6h).' : 'Os números aparecem aqui depois da primeira coleta automática (dias úteis às 6h).'}</p>
      </section>
    )
  }
  const p = periodo(d)
  const a = soma(serie(d, 'cvli'), p.kAno), b = soma(serie(d, 'cvli'), p.kAntes)
  const outros = INDS.filter((i) => i.id !== 'cvli' && tem(d, i.id))
  const de = local.startsWith('Governo') ? 'do estado' : `de ${local.replace(/^Prefeitura de /, '')}`
  return (
    <section className="bloco dp-card dp-pagina sg-a">
      <div className="dp-tit"><b>Segurança pública</b><small>polícias do estado, só {de} · {p.ate} de {p.ano}</small></div>
      <div className="sg-a-grid">
        <div>
          <button type="button" className="sg-a-heroi" onClick={() => setAlvo({ tipo: 'ind', id: 'cvli' })}>
            <small>Mortes violentas em {p.ano}</small>
            <b>{n(a)}</b>
            <span><Dif id="cvli" a={a} b={b} longo ano={p.antes} />{b ? <> · eram {n(b)} no mesmo período</> : null}</span>
          </button>
          {p.kAno.length > 1 && <>
            <p className="cc-rot">Mês a mês · a marca fina é {p.antes} · toque num mês</p>
            <Meses d={d} p={p} id="cvli" abrir={(comp) => setAlvo({ tipo: 'mes', comp })} />
          </>}
        </div>
        <div className="em-lista">
          {outros.map((i) => {
            const x = soma(serie(d, i.id), p.kAno), y = soma(serie(d, i.id), p.kAntes)
            return (
              <button key={i.id} type="button" className="em-linha sg-a-linha" onClick={() => setAlvo({ tipo: 'ind', id: i.id })} aria-label={`${i.nome}: ${n(x)} em ${p.ano}, ${n(y)} em ${p.antes}`}>
                <span><b>{i.nome}</b><small>{n(y)} em {p.antes}</small></span><Dif id={i.id} a={x} b={y} /><strong>{n(x)}</strong><Icone n="seta" t={14} />
              </button>
            )
          })}
        </div>
      </div>
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · Sinesp, Ministério da Justiça · {nomeMes(p.ult)} é o mês mais novo (sai com uns dois meses de atraso)</span></p>
      <Desatualizado d={d} />
      {alvo && <Folha alvo={alvo} d={d} local={local} fechar={() => setAlvo(null)} trocar={setAlvo} />}
    </section>
  )
}
