import { VerTodos } from '../lib/verTodos'
/*
 * Item 4 da varredura de dados públicos (dono aprovou em 16/12): mortes violentas (CVLI) por bairro de Maceió, do boletim
 * mensal da Secretaria de Segurança Pública de Alagoas.
 *  - No alto: mortes do mês do boletim e do ano em Maceió (no Governo, também no estado).
 *  - Filtro por AISP (área de segurança). Cada bairro mostra o ano, o mês e a média dele; acima do dobro da média fica marcado.
 *  - Ao tocar num bairro, abre a folha com os meses guardados (cada boletim novo soma um mês) e o botão do site oficial.
 *  - Governo do Estado: as cidades com mais mortes no ano e os bairros de Maceió e Arapiraca. Outras cidades: só o total delas.
 *  - "Ano passado" = o mesmo período do ano anterior (boletim do ano passado), quando o catálogo tiver.
 * Lê instituicoes_extensoes/{inst}/indicadores/cvli_bairros. Só lê.
 */
import { useEffect, useRef, useState } from 'react'
import { Desatualizado } from './Desatualizado'
import { Referente } from './Referente'
import { Icone } from '../icones'
import { numBR } from '../lib/numero'
import { auth, INST } from '../lib/firebase'
import { enviarArquivo } from '../lib/dados'

type Conta = { mes: number; ano: number; mes_ano_passado?: number | null; ano_ano_passado?: number | null }
type Bairro = Conta & { nome: string; chave: string; aisp?: string | null; media?: number }
type CidadeBairros = { chave: string; nome: string; total: Conta; bairros?: Bairro[]; aisps?: (Conta & { aisp: string; bairros: number })[] }
/** População de cada bairro (functions/bairros-populacao.js), para a taxa por 100 mil moradores. */
export type PopulacaoBairros = { bairros?: { chave: string; total: number }[] } | null | undefined
export type CvliBairros = {
  mes_rotulo?: string; periodo_rotulo?: string; mes_ref?: string; comparado_com?: string | null; estado?: Conta; bairros_cidades?: CidadeBairros[]
  serie_bairros?: Record<string, Record<string, number>>; cidades?: (Conta & { nome: string })[]; cidade?: Conta & { nome: string }
  boletim?: { nome?: string }; aviso?: string; coletado_em?: number; erro?: string; fonte?: string; site_fora?: string
}

/** Só este endereço oficial vira botão: a busca dos boletins mensais de CVLI no portal de dados abertos de Alagoas. */
export const LINK_CVLI = 'https://dados.al.gov.br/catalogo/dataset/?q=boletim+mensal+cvli'

const NOMES_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const dia = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const alta = (b: Bairro) => b.media != null && b.mes >= 3 && b.mes >= b.media * 2
const mortes = (n: number) => `${numBR(n)} ${n === 1 ? 'morte' : 'mortes'}`
/** "contra 12 no ano passado" (mesmo período do ano anterior), quando o boletim do ano passado foi lido. */
const antes = (v?: number | null) => (v == null ? '' : ` (ano passado: ${numBR(v)})`)

/**
 * 17/12 (dono: "deixa o último publicado e avisa que a SSP não publicou mais"): o boletim é mensal e sai com uns 30 dias.
 * Quando o mais novo lido tem mais de 2 meses, a página avisa desde quando a SSP não publica, e fica o último lido.
 */
export function semBoletimNovo(d: CvliBairros | null | undefined, agora = new Date()): string | null {
  const m = d?.mes_ref?.match(/^(\d{4})-(\d{2})$/)
  if (!m) return null
  const meses = (agora.getFullYear() - Number(m[1])) * 12 + (agora.getMonth() + 1 - Number(m[2]))
  return meses > 2 ? `A Segurança Pública de Alagoas não publica boletim novo desde ${d?.mes_rotulo ?? 'o último lido'}. Aqui fica o último publicado; o robô confere nos dias úteis se saiu um novo.` : null
}

export function statusCvli(d: CvliBairros | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || (!d.bairros_cidades && !d.cidade)) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : d && d.aviso ? 'só para Alagoas' : 'aguardando coleta'
  const c = d.cidade ?? d.bairros_cidades?.[0]?.total
  return c ? `${mortes(c.mes)} em ${d.mes_rotulo ?? 'no mês'}${semBoletimNovo(d) ? ' (último publicado)' : ''}` : 'sem dado'
}

/** Moradores do bairro; bairro muito pequeno fica sem taxa (uma morte viraria um número enorme e enganoso). */
const moradoresDe = (p: PopulacaoBairros, k: string) => { const t = p?.bairros?.find((x) => x.chave === k)?.total ?? 0; return t >= 2000 ? t : undefined }

/** Folha do bairro aberto; Esc e o fundo fecham, o foco volta para quem abriu. */
function Folha({ b, c, d, moradores, fechar }: { moradores?: number; b: Bairro; c: CidadeBairros; d: CvliBairros; fechar: () => void }) {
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
  const meses = Object.keys(d.serie_bairros ?? {}).sort().map((m) => ({ m, v: d.serie_bairros![m][`${c.chave}__${b.chave}`] })).filter((x) => typeof x.v === 'number')
  const max = Math.max(1, ...meses.map((x) => x.v))
  return (
    <div className="cc-fundo" onClick={fechar}>
      <div className="cc-folha ca-folha" role="dialog" aria-modal="true" aria-labelledby="cv-folha-t" tabIndex={-1} ref={caixa} onClick={(e) => e.stopPropagation()}>
        <span className="cc-pega" aria-hidden="true" />
        <div className="cc-folha-cab"><span className="ed-tag">Bairro</span><small>SSP-AL · {c.nome}{b.aisp ? ` · ${b.aisp} AISP` : ''}</small><button type="button" className="dp-bt" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></div>
        <h2 id="cv-folha-t">{b.nome}</h2>
        <p className={'ca-sit ' + (alta(b) ? 'ruim' : b.ano ? 'atencao' : 'bom')}><i aria-hidden="true" />{alta(b) ? 'Acima do dobro da média' : b.ano ? `${mortes(b.ano)} no ano` : 'Nenhuma morte violenta no ano'}</p>
        <div className="ob-ficha">
          <p><small>{d.mes_rotulo ?? 'Mês do boletim'}</small><b>{mortes(b.mes)}{antes(b.mes_ano_passado)}</b></p>
          <p><small>No ano ({d.periodo_rotulo ?? 'acumulado'})</small><b>{mortes(b.ano)}{antes(b.ano_ano_passado)}</b></p>
          {moradores ? <p><small>Por 100 mil moradores, no ano ({numBR(moradores)} moradores)</small><b>{numBR((b.ano / moradores) * 1e5, { maximumFractionDigits: 1 })}</b></p> : null}
          <p><small>Média dos meses anteriores</small><b>{b.media != null ? `${String(b.media).replace('.', ',')} por mês` : 'ainda sem 3 meses guardados'}</b></p>
          {b.aisp ? <p><small>Área de segurança</small><b>{b.aisp} AISP</b></p> : null}
        </div>
        {meses.length > 1 && <>
          <p className="dp-sec">MÊS A MÊS (BOLETINS GUARDADOS)</p>
          <div className="cv-meses" role="img" aria-label={meses.map((x) => `${x.m}: ${x.v}`).join(', ')}>
            {meses.map((x) => <span key={x.m}><i style={{ height: `${Math.max(4, (x.v / max) * 100)}%` }} /><b>{x.v}</b><small>{NOMES_MES[Number(x.m.slice(5)) - 1]}/{x.m.slice(2, 4)}</small></span>)}
          </div>
        </>}
        <p className="cc-quem">Fonte: {d.boletim?.nome ?? 'boletim mensal de CVLI da SSP-AL'}</p>
        <a className="primario cc-pncp" href={LINK_CVLI} target="_blank" rel="noopener noreferrer"><span>Ver os boletins da SSP no portal de dados de Alagoas</span><Icone n="seta" t={16} /></a>
      </div>
    </div>
  )
}

const URL_ATUALIZAR = 'https://southamerica-east1-timeoperacao-eb6d2.cloudfunctions.net/atualizarDados'
/**
 * 17/12 (dono: "ensine um robô a baixar e coletar do que baixou"): o site de dados de Alagoas recusa máquina de nuvem.
 * Quem vê a página baixa o PDF do boletim no navegador e envia aqui; o robô (em São Paulo) lê na hora, com as mesmas travas.
 * O arquivo vai para nossotime/{inst}/{org}/boletins_cvli/ (regra que já existe: quem entrou no app, só PDF ou foto, 15 MB).
 */
type Envio = { pasta: string; quadro: string; link: string; pedir: string; baixar: string; foraTxt: string; errado: string }
const ENVIO_CVLI: Envio = {
  pasta: 'boletins_cvli', quadro: 'cvli', link: LINK_CVLI, foraTxt: 'O site de dados de Alagoas não abre para o robô. ',
  pedir: 'Baixou o boletim mensal de CVLI no site da SSP? Envie o PDF aqui e o robô lê sozinho.',
  baixar: '1. Baixar o boletim no site da SSP', errado: 'Envie o PDF do boletim mensal de CVLI.',
}
/** 20/12: o mesmo botão serve para outro boletim que só sai atrás de trava (ex.: Mapa de Empresas, TempoAbertura.tsx). */
export function EnviarBoletim({ siteFora, envio = ENVIO_CVLI }: { siteFora: boolean; envio?: Envio }) {
  const [msg, setMsg] = useState('')
  const [indo, setIndo] = useState(false)
  const entrada = useRef<HTMLInputElement>(null)
  const enviar = async (f: File | undefined) => {
    if (!f || indo) return
    if (f.type !== 'application/pdf') { setMsg(envio.errado); return }
    setIndo(true); setMsg('Enviando o boletim…')
    try {
      await enviarArquivo(envio.pasta, f)
      setMsg('Recebido. Lendo o boletim agora…')
      const token = await auth.currentUser?.getIdToken()
      const r = await fetch(URL_ATUALIZAR, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ inst: INST, quadro: envio.quadro, enviado: true }) })
      const j = (await r.json().catch(() => ({}))) as { fontes?: { ok: boolean; erro?: string }[] }
      const e = (j.fontes ?? []).find((x) => !x.ok)
      setMsg(!r.ok ? 'Boletim guardado. Os números entram na próxima coleta automática (6h).' : e ? `O boletim não pôde ser lido: ${e.erro ?? 'formato diferente'}. O último dado continua.` : 'Pronto: números do boletim atualizados.')
    } catch (x) { setMsg(x instanceof Error ? x.message : 'Não deu para enviar agora.') }
    setIndo(false)
    if (entrada.current) entrada.current.value = ''
  }
  return (
    <div className="cv-enviar">
      <p className="dica">{siteFora ? envio.foraTxt : ''}{envio.pedir}</p>
      <a className="cv-enviar-link" href={envio.link} target="_blank" rel="noopener noreferrer">{envio.baixar}</a>
      <label className={'dp-bt cv-enviar-bt' + (indo ? ' ocupado' : '')}>
        <Icone n="enviar" t={16} /><span>{indo ? 'Enviando…' : '2. Enviar boletim (PDF)'}</span>
        <input ref={entrada} type="file" accept="application/pdf" hidden disabled={indo} onChange={(e) => enviar(e.target.files?.[0])} />
      </label>
      {msg && <p className="dica" role="status">{msg}</p>}
    </div>
  )
}

export function PainelCvli({ d, estado, populacao }: { d: CvliBairros | null | undefined; estado: boolean; populacao?: PopulacaoBairros }) {
  const [cidadeSel, setCidadeSel] = useState<string | null>(null)
  const [aisp, setAisp] = useState<string | null>(null)
  const [aberto, setAberto] = useState<Bairro | null>(null)
  const [zeros, setZeros] = useState(false)
  if (d === undefined) return null
  if (!d || (!d.bairros_cidades && !d.cidade)) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Mortes violentas por bairro</b><small>boletim mensal da Segurança Pública de Alagoas</small></div>
        <p className="dica">{d && d.erro ? 'O site de dados de Alagoas não abriu para o robô hoje; ele tenta de novo nos dias úteis às 6h. Na conferência de dezembro de 2026, o boletim mais novo da SSP era o de abril de 2026: a SSP não publicou outro desde então.' : d && d.aviso ? d.aviso : 'Os bairros aparecem aqui depois da primeira coleta automática (dias úteis às 6h).'}</p>
        {!(d && d.aviso) && <EnviarBoletim siteFora={Boolean(d && d.erro)} />}
      </section>
    )
  }
  const parado = semBoletimNovo(d)
  const rodape = <>
    {parado && <p className="dica cv-parado" role="note">{parado}</p>}
    {d.comparado_com && <p className="dica">"Ano passado": o mesmo período de {d.comparado_com.replace(/^\S+ de /, '')} (boletim de {d.comparado_com}).</p>}
    {d.aviso && <p className="dica">{d.aviso}</p>}
    <EnviarBoletim siteFora={Boolean(d.site_fora)} />
    <Referente d={d as unknown as Record<string, unknown>} />
    <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · Secretaria de Segurança Pública de Alagoas (boletim mensal) · dias úteis às 6h</span></p>
    <Desatualizado d={d} />
  </>
  const listaCid = d.bairros_cidades ?? []
  if (!listaCid.length && d.cidade) {
    return (
      <section className="bloco dp-card dp-pagina ob-a">
        <div className="dp-tit"><b>Mortes violentas</b><small>{d.cidade.nome}, boletim mensal da SSP-AL</small></div>
        <div className="ca-heroi"><small>{d.mes_rotulo}</small><span className="ca-heroi-l"><b>{mortes(d.cidade.mes)}</b></span><span>{mortes(d.cidade.mes)}{antes(d.cidade.mes_ano_passado)} no mês · {mortes(d.cidade.ano)}{antes(d.cidade.ano_ano_passado)} no ano ({d.periodo_rotulo}).</span></div>
        {rodape}
      </section>
    )
  }
  const c = listaCid.find((x) => x.chave === cidadeSel) ?? listaCid[0]
  const todos = c.bairros ?? []
  const vis = aisp ? todos.filter((b) => b.aisp === aisp) : todos
  const comMorte = vis.filter((b) => b.ano > 0), semMorte = vis.filter((b) => b.ano === 0)
  const max = Math.max(1, ...vis.map((b) => b.ano))
  const altas = vis.filter(alta)
  const t = c.total
  return (
    <section className="bloco dp-card dp-pagina ob-a">
      <div className="dp-tit"><b>Mortes violentas por bairro</b><small>{c.nome}, boletim mensal da Segurança Pública de Alagoas</small></div>
      {listaCid.length > 1 && <div className="ob-chips" role="group" aria-label="Cidade">
        {listaCid.map((x) => <button key={x.chave} type="button" className={x.chave === c.chave ? 'on' : ''} onClick={() => { setCidadeSel(x.chave); setAisp(null); setZeros(false) }}>{x.nome} · {x.total.ano}</button>)}
      </div>}
      <div className={'ca-heroi' + (altas.length ? ' ruim' : '')}>
        <small>{c.nome} · {d.mes_rotulo}</small>
        <span className="ca-heroi-l"><b>{mortes(t.mes)}</b></span>
        <span>{t.mes_ano_passado != null ? `Ano passado, no mesmo mês: ${mortes(t.mes_ano_passado)}. ` : ''}{mortes(t.ano)} no ano ({d.periodo_rotulo}){antes(t.ano_ano_passado)}.{estado && d.estado ? ` No estado: ${mortes(d.estado.mes)} no mês e ${mortes(d.estado.ano)} no ano${antes(d.estado.ano_ano_passado)}.` : ''}</span>
        <span className="em-a-dois"><em><i className="ca-bola ruim" />{altas.length} {altas.length === 1 ? 'bairro' : 'bairros'} acima do dobro da média</em><em><i className="ca-bola atencao" />{comMorte.length} com mortes no ano</em><em><i className="ca-bola bom" />{semMorte.length} sem mortes no ano</em></span>
      </div>
      {(c.aisps?.length ?? 0) > 1 && <div className="ob-chips" role="group" aria-label="Área de segurança (AISP)">
        <button type="button" className={!aisp ? 'on' : ''} onClick={() => setAisp(null)}>Todas as AISP</button>
        {c.aisps!.map((a) => <button key={a.aisp} type="button" className={aisp === a.aisp ? 'on' : ''} onClick={() => setAisp(a.aisp)}>{a.aisp} AISP · {a.ano}</button>)}
      </div>}
      <div className="ob-grid">
        <div className="ob-lista">
          {comMorte.map((b) => (
            <button key={b.chave} type="button" className={'ob-linha ' + (alta(b) ? 'ruim' : 'atencao')} onClick={() => setAberto(b)} aria-label={`${b.nome}: ${mortes(b.ano)} no ano, ${mortes(b.mes)} no mês`}>
              <span className="ob-l-topo"><span className="ob-sit">{alta(b) ? 'Acima da média' : b.aisp ? `${b.aisp} AISP` : c.nome}</span><small>{d.mes_rotulo}: {mortes(b.mes)}{b.media != null ? ` · média ${String(b.media).replace('.', ',')}` : ''}</small></span>
              <b>{b.nome}</b>
              <span className="ob-l-pe"><span className="ob-trilho" aria-hidden="true"><i style={{ width: `${Math.max(2, (b.ano / max) * 100)}%` }} /></span>{b.ano_ano_passado != null && <em>ano passado: {b.ano_ano_passado}</em>}<strong>{mortes(b.ano)} no ano</strong><Icone n="seta" t={14} /></span>
            </button>
          ))}
          {!comMorte.length && <p className="dica">Nenhuma morte violenta no ano{aisp ? ` na ${aisp} AISP` : ''}.</p>}
          {semMorte.length > 0 && <button type="button" className="em-a-ano" onClick={() => setZeros(!zeros)} aria-expanded={zeros}><span><b>{semMorte.length} {semMorte.length === 1 ? 'bairro' : 'bairros'} sem mortes no ano</b><small>{zeros ? 'toque para esconder' : 'toque para ver quais'}</small></span><Icone n="seta" t={16} /></button>}
          {zeros && <p className="dica">{semMorte.map((b) => b.nome).join(', ')}.</p>}
        </div>
        <div>
          {c.aisps?.length ? <>
            <p className="dp-sec">POR ÁREA DE SEGURANÇA (AISP)</p>
            <div className="em-lista">{c.aisps.map((a) => (
              <div key={a.aisp} className="em-linha ob-cid"><span><b>{a.aisp} AISP</b><small>{a.bairros} bairros · {mortes(a.mes)} no mês</small></span><strong>{mortes(a.ano)}</strong></div>
            ))}</div>
          </> : null}
          {estado && d.cidades?.length ? <>
            <p className="dp-sec">CIDADES COM MAIS MORTES NO ANO</p>
            <VerTodos lista={d.cidades} primeiros={12} nome="cidades" art="a">{(vis) => <div className="em-lista">{vis.map((x) => (
              <div key={x.nome} className="em-linha ob-cid"><span><b>{x.nome}</b><small>{mortes(x.mes)} em {d.mes_rotulo}{x.ano_ano_passado != null ? ` · ano passado: ${x.ano_ano_passado} no período` : ''}</small></span><strong>{mortes(x.ano)}</strong></div>
            ))}</div>}</VerTodos>
          </> : null}
        </div>
      </div>
      {rodape}
      {aberto && <Folha moradores={c.chave === 'maceio' ? moradoresDe(populacao, aberto.chave) : undefined} b={aberto} c={c} d={d} fechar={() => setAberto(null)} />}
    </section>
  )
}
