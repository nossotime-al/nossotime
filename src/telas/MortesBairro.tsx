/*
 * Item 4 da varredura de dados públicos (dono aprovou em 16/12): mortes violentas (CVLI) por bairro, do boletim mensal
 * da SSP-AL. As vidas primeiro, como na página Segurança pública:
 *  - No alto, as mortes do mês na cidade (ou no estado), comparadas com o mesmo mês do ano anterior, e o ano até agora.
 *  - Bairros em ordem (mais mortes no ano primeiro), com o mês, o ano e a comparação; filtro por AISP.
 *  - Governo do Estado: as cidades e os bairros de Maceió e Arapiraca. Série 2012 a 2024 por bairro, quando houver.
 * Só lê instituicoes_extensoes/{inst}/indicadores/mortes_bairro. Gabinete e Segurança.
 */
import { useState } from 'react'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'
import { numBR } from '../lib/numero'

type Linha = { nome: string; chave?: string; mes: number; ano: number; aisp?: number | null; mes_ano_passado?: number | null; ano_ano_passado?: number | null }
export type MortesBairroDados = {
  ano?: number; mes?: number; mes_rotulo?: string; comparado_com?: string | null; estado?: { mes?: number | null; variacao?: number | null; mes_ano_passado?: number | null }
  cidade?: Linha; cidades?: Linha[]; bairros?: Record<string, Linha[]>; sem_bairro?: string; historico?: { ate: string; bairros: Record<string, Record<string, number>> }
  aviso?: string; coletado_em?: number; erro?: string; boletim?: string
}

/** Só este endereço oficial vira botão: os conjuntos de CVLI no portal de dados abertos de Alagoas. */
export const LINK_CVLI = 'https://dados.al.gov.br/catalogo/dataset/?q=cvli'

const dia = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const titulo = (t: string) => t.toLowerCase().replace(/(^|\s|\()(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (x) => x.toLowerCase())
function Compara({ agora, antes, rotulo }: { agora: number; antes?: number | null; rotulo?: string | null }) {
  if (antes == null || !rotulo) return null
  const d = agora - antes
  return <small className={d > 0 ? 'urg' : d < 0 ? 'ok' : ''}>{d === 0 ? `igual a ${rotulo}` : `${d > 0 ? '+' : ''}${d} que em ${rotulo} (${antes})`}</small>
}

export function statusMortesBairro(d: MortesBairroDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.mes_rotulo) return d && d.erro ? 'a busca falhou; tenta de novo às 6h' : 'aguardando coleta'
  const n = d.cidade ? d.cidade.mes : d.estado?.mes
  return n != null ? `${numBR(n)} em ${d.mes_rotulo}` : d.mes_rotulo
}

export function PainelMortesBairro({ d, estado }: { d: MortesBairroDados | null | undefined; estado: boolean }) {
  const cidades = Object.keys(d?.bairros ?? {})
  const [cid, setCid] = useState<string | null>(null)
  const [aisp, setAisp] = useState<number | null>(null)
  const [mais, setMais] = useState(25)
  if (d === undefined) return null
  if (!d || !d.mes_rotulo) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Mortes violentas por bairro</b><small>boletim mensal da SSP-AL</small></div>
        <p className="dica">{d && d.erro ? 'A leitura do boletim da SSP-AL não deu certo desta vez; ela tenta de novo na próxima coleta automática (todo dia às 6h).' : 'Os números aparecem aqui depois da primeira coleta automática (todo dia às 6h).'}</p>
      </section>
    )
  }
  const alvo = d.cidade ?? (d.estado ? { nome: 'Alagoas', mes: d.estado.mes ?? 0, ano: 0, mes_ano_passado: d.estado.mes_ano_passado } : null)
  const cidadeSel = cid ?? cidades[0] ?? null
  const todos = cidadeSel ? d.bairros?.[cidadeSel] ?? [] : []
  const aisps = [...new Set(todos.map((b) => b.aisp).filter((x): x is number => !!x))].sort((a, b) => a - b)
  const bairros = aisp ? todos.filter((b) => b.aisp === aisp) : todos
  const hist = cidadeSel && d.historico ? d.historico.bairros : null
  return (
    <section className="bloco dp-card dp-pagina ob-a">
      <div className="dp-tit"><b>Mortes violentas por bairro</b><small>homicídio, feminicídio, latrocínio e lesão seguida de morte · as vidas primeiro</small></div>
      {alvo && <div className={'ca-heroi' + (alvo.mes_ano_passado != null && alvo.mes > alvo.mes_ano_passado ? ' ruim' : '')}>
        <small>{titulo(alvo.nome)} · {d.mes_rotulo}</small>
        <span className="ca-heroi-l"><b>{numBR(alvo.mes)} {alvo.mes === 1 ? 'vida perdida' : 'vidas perdidas'}</b></span>
        <Compara agora={alvo.mes} antes={alvo.mes_ano_passado} rotulo={d.comparado_com} />
        {d.cidade ? <span>No ano até agora: {numBR(d.cidade.ano)}{d.cidade.ano_ano_passado != null ? ` (no mesmo período do ano anterior: ${numBR(d.cidade.ano_ano_passado)})` : ''}.</span> : null}
      </div>}
      {estado && d.cidades?.length ? <>
        <p className="dp-sec">CIDADES COM MAIS MORTES NO ANO</p>
        <div className="em-lista">{d.cidades.slice(0, 15).map((c) => (
          <div key={c.nome} className="em-linha ob-cid"><span><b>{titulo(c.nome)}</b><small>{c.mes} em {d.mes_rotulo}{c.mes_ano_passado != null ? ` · ${c.mes_ano_passado} em ${d.comparado_com}` : ''}</small></span><strong className={c.mes_ano_passado != null && c.mes > c.mes_ano_passado ? 'urg' : ''}>{numBR(c.ano)} no ano</strong></div>
        ))}</div>
      </> : null}
      {cidades.length > 1 && <div className="ob-chips" role="group" aria-label="Cidade">
        {cidades.map((c) => <button key={c} type="button" className={cidadeSel === c ? 'on' : ''} onClick={() => { setCid(c); setAisp(null); setMais(25) }}>{titulo(c)}</button>)}
      </div>}
      {aisps.length > 1 && <div className="ob-chips ob-situ" role="group" aria-label="Área integrada de segurança (AISP)">
        <button type="button" className={!aisp ? 'on' : ''} onClick={() => setAisp(null)}>Todas as AISPs</button>
        {aisps.map((a) => <button key={a} type="button" className={aisp === a ? 'on' : ''} onClick={() => setAisp(a)}>{a}ª AISP</button>)}
      </div>}
      {bairros.length ? <>
        <p className="dp-sec">BAIRROS{cidadeSel ? ` DE ${cidadeSel}` : ''}, MAIS MORTES NO ANO PRIMEIRO</p>
        <div className="em-lista">{bairros.slice(0, mais).map((b) => {
          const serie = hist?.[b.nome.normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase()]
          const anos = serie ? Object.keys(serie).sort().slice(-3) : []
          return (
            <div key={b.nome} className="em-linha ob-cid">
              <span><b>{titulo(b.nome)}</b><small>{b.mes} em {d.mes_rotulo}{b.mes_ano_passado != null ? ` · ${b.mes_ano_passado} em ${d.comparado_com}` : ''}{b.aisp ? ` · ${b.aisp}ª AISP` : ''}{anos.length ? ` · antes: ${anos.map((a) => `${a}: ${serie![a]}`).join(', ')}` : ''}</small></span>
              <strong className={b.mes_ano_passado != null && b.mes > b.mes_ano_passado ? 'urg' : ''}>{numBR(b.ano)} no ano</strong>
            </div>
          )
        })}</div>
        {bairros.length > mais && <button type="button" className="em-a-ano" onClick={() => setMais(mais + 50)}><span><b>Ver mais bairros</b><small>{bairros.length - mais} ainda não mostrados</small></span><Icone n="seta" t={16} /></button>}
      </> : d.sem_bairro ? <p className="dica">{d.sem_bairro}</p> : null}
      {d.aviso && <p className="dica">{d.aviso}{d.historico ? ` A série antes de 2025 vem da base de microdados da SSP-AL (até ${d.historico.ate}).` : ''}</p>}
      <a className="primario cc-pncp" href={LINK_CVLI} target="_blank" rel="noopener noreferrer"><span>Ver os boletins no portal de dados de Alagoas</span><Icone n="seta" t={16} /></a>
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · SSP-AL, Núcleo de Estatística e Análise Criminal · todo dia às 6h</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
