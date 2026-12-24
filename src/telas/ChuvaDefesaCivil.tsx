/*
 * Item 7 da varredura de dados públicos (dono aprovou em 16/12): chuva e defesa civil.
 *  - No alto, o aviso mais grave em vigor (INMET ou CEMADEN), ou "nenhum aviso" em verde.
 *  - Avisos do INMET (severidade, de quando a quando, riscos e o que fazer) e alertas do CEMADEN (alagamento, deslizamento).
 *  - Reconhecimentos federais de situação de emergência ou calamidade dos últimos 12 meses (Diário Oficial).
 * Lê indicadores/chuva_defesa_civil. Só lê. Todos veem.
 */
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

type AvisoInmet = { id: string; evento: string; severidade: string; peso: number; inicio?: string | null; fim?: string | null; riscos?: string[]; instrucoes?: string[]; link: string; quantas_cidades?: number }
type AlertaCemaden = { id: string; evento: string; nivel: string; peso: number; municipio: string; emitido?: string | null }
type AvisoMar = { numero: string; tipo: string; emitido: string; texto: string; valido_ate: string; ate?: number | null }
type Reconhecimento = { titulo: string; url: string; data: string; tipo: string; trecho: string }
export type ChuvaDados = {
  local?: 'estado' | 'cidade'
  inmet?: { avisos?: AvisoInmet[]; erro?: string }; cemaden?: { alertas?: AlertaCemaden[]; erro?: string }; reconhecimentos?: { itens?: Reconhecimento[]; erro?: string }
  mar?: { area?: string; avisos?: AvisoMar[]; link?: string; erro?: string }
  aviso?: string; coletado_em?: number; erro?: string; periodo_rotulo?: string
}

/** Endereços oficiais que viram botão: a página de avisos do INMET e cada aviso dela; as portarias no Diário Oficial. */
export const LINK_CHUVA = 'https://avisos.inmet.gov.br/'
const doInmet = (u: string) => /^https:\/\/avisos\.inmet\.gov\.br\//.test(u)
const doMarinha = (u?: string) => !!u && /^https:\/\/www\.marinha\.mil\.br\//.test(u)
const doDou = (u: string) => /^https:\/\/www\.in\.gov\.br\/web\/dou\//.test(u)

const dia = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const data = (s?: string | null) => (s ? s.replace(/^(\d{4})-(\d{2})-(\d{2})[ T]?(\d{2}:\d{2})?.*$/, (_m, a, b, c, h) => `${c}/${b}/${a}${h ? ` ${h}` : ''}`) : '')
const tom = (peso: number) => (peso >= 3 ? 'ruim' : peso === 2 ? 'atencao' : 'neutro')

export function statusChuva(d: ChuvaDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || (!d.inmet && !d.cemaden)) return d && d.erro ? 'a busca falhou; tenta de novo às 6h' : 'aguardando coleta'
  const n = (d.inmet?.avisos?.length ?? 0) + (d.cemaden?.alertas?.length ?? 0)
  return n ? `${n} ${n === 1 ? 'aviso em vigor' : 'avisos em vigor'}` : 'nenhum aviso em vigor'
}

export function PainelChuva({ d }: { d: ChuvaDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || (!d.inmet && !d.cemaden)) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Chuva e defesa civil</b><small>INMET, CEMADEN e reconhecimentos federais</small></div>
        <p className="dica">{d && d.erro ? 'A busca dos avisos não deu certo desta vez; ela tenta de novo na próxima coleta (ou toque em Atualizar agora).' : 'Os avisos aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const avisos = d.inmet?.avisos ?? [], alertas = d.cemaden?.alertas ?? [], recs = d.reconhecimentos?.itens ?? []
  // dono 24/12: o alerta do CEMADEN é de um município e quem age é o prefeito dele; no Governo do Estado fica na lista, sem alarme no alto
  const doTopo = d.local === 'estado' ? [] : alertas
  const pior = Math.max(0, ...avisos.map((a) => a.peso), ...doTopo.map((a) => a.peso))
  const topo = avisos[0] && avisos[0].peso >= (doTopo[0]?.peso ?? 0) ? `${avisos[0].severidade}: ${avisos[0].evento}` : doTopo[0] ? `Risco ${doTopo[0].nivel.toLowerCase()}: ${doTopo[0].evento}` : null
  return (
    <section className="bloco dp-card dp-pagina ob-a">
      <div className="dp-tit"><b>Chuva e defesa civil</b><small>avisos em vigor agora e reconhecimentos de emergência</small></div>
      <div className={'ca-heroi' + (pior >= 2 ? ' ruim' : '')}>
        <small>INMET e CEMADEN · {dia(d.coletado_em)}</small>
        <span className="ca-heroi-l"><b>{topo ?? (alertas.length ? 'Nenhum aviso para o Estado' : 'Nenhum aviso em vigor')}</b></span>
        <span>{avisos.length} {avisos.length === 1 ? 'aviso' : 'avisos'} do INMET · {alertas.length} {alertas.length === 1 ? 'alerta' : 'alertas'} do CEMADEN.</span>
      </div>
      {avisos.length ? <>
        <p className="dp-sec">AVISOS DO INMET</p>
        <div className="em-lista">{avisos.map((a) => (
          <div key={a.id} className={'em-linha ob-cid ' + tom(a.peso)}>
            <span><b>{a.severidade}: {a.evento}</b><small>{data(a.inicio)} até {data(a.fim)}{a.quantas_cidades ? ` · ${a.quantas_cidades} cidades` : ''}{a.instrucoes?.length ? ` · O que fazer: ${a.instrucoes.slice(0, 2).join(' ')}` : ''}</small></span>
            {doInmet(a.link) ? <a className="dp-bt" href={a.link} target="_blank" rel="noopener noreferrer" aria-label={`Abrir o aviso ${a.id} no INMET`}><Icone n="seta" t={16} /></a> : null}
          </div>
        ))}</div>
      </> : null}
      {alertas.length ? <>
        <p className="dp-sec">ALERTAS DO CEMADEN (ALAGAMENTO, ENXURRADA, DESLIZAMENTO)</p>
        <div className="em-lista">{alertas.map((a) => (
          <div key={a.id} className={'em-linha ob-cid ' + (d.local === 'estado' ? 'neutro' : tom(a.peso))}><span><b>{a.evento} · {a.municipio}</b><small>{a.emitido ? `emitido ${data(a.emitido)}` : ''}</small></span><strong className={a.peso >= 2 && d.local !== 'estado' ? 'urg' : ''}>{a.nivel}</strong></div>
        ))}</div>
      </> : null}
      {d.mar && <>
        <p className="dp-sec">MAR: AVISOS DA MARINHA NA COSTA DO ESTADO</p>
        {d.mar.erro ? <p className="dica">A busca dos avisos da Marinha falhou desta vez: {d.mar.erro}.</p>
          : d.mar.avisos?.length ? <div className="em-lista">{d.mar.avisos.map((a) => (
            <div key={a.numero} className="em-linha ob-cid atencao"><span><b>{a.tipo.charAt(0) + a.tipo.slice(1).toLowerCase()}</b><small>{a.texto.slice(0, 200)}{a.ate ? ` · até ${dia(a.ate)}` : ''}</small></span><strong>Aviso {a.numero}</strong></div>
          ))}</div> : <p className="dica">Nenhum aviso de mau tempo no mar em vigor para a costa do estado.</p>}
        {doMarinha(d.mar.link) && <p className="dica"><a href={d.mar.link} target="_blank" rel="noopener noreferrer">Ver os avisos da Marinha</a></p>}
      </>}
      <p className="dp-sec">RECONHECIMENTOS FEDERAIS (ÚLTIMOS 12 MESES)</p>
      {recs.length ? <div className="em-lista">{recs.map((r) => (
        <div key={r.url} className="em-linha ob-cid">
          <span><b>{r.tipo} · {r.data}</b><small>{r.titulo} · {r.trecho.slice(0, 160)}</small></span>
          {doDou(r.url) ? <a className="dp-bt" href={r.url} target="_blank" rel="noopener noreferrer" aria-label="Abrir a portaria no Diário Oficial"><Icone n="seta" t={16} /></a> : null}
        </div>
      ))}</div> : <p className="dica">{d.reconhecimentos?.erro ? `A busca no Diário Oficial falhou desta vez: ${d.reconhecimentos.erro}.` : 'Nenhuma portaria de reconhecimento nos últimos 12 meses.'}</p>}
      {[d.inmet, d.cemaden].filter((p) => p && p.erro).map((p, k) => <p key={k} className="dica">{p!.erro}</p>)}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <a className="primario cc-pncp" href={LINK_CHUVA} target="_blank" rel="noopener noreferrer"><span>Ver o mapa de avisos do INMET</span><Icone n="seta" t={16} /></a>
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · INMET, CEMADEN, Marinha e Diário Oficial da União · todo dia às 6h e no Atualizar agora</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
