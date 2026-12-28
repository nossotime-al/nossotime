/*
 * Item 1 da varredura de dados públicos (dono aprovou em 16/12): situação do cliente no CAUC do Tesouro Nacional.
 * Responde uma pergunta só, em cima: "estamos liberados para receber convênio e transferência voluntária da União?".
 *  - No alto, a resposta grande (liberado ou quantas pendências), com a data da pesquisa do Tesouro.
 *  - Secretário: primeiro os requisitos da área dele (Saúde: SIOPS e mínimo da saúde; Educação: SIOPE, 25% e Fundeb).
 *  - Depois: pendências (há quantos dias), o que vence em até 15 dias e, por grupo, o que está em dia.
 *  Tudo é clicável (regra do dono): cada requisito abre uma folha com o nome oficial, a validade, o que fazer e o site oficial.
 * Lê o que functions/cauc.js guarda em instituicoes_extensoes/{inst}/indicadores/cauc. Só lê. Só o cliente.
 */
import { useEffect, useRef, useState } from 'react'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

type Situacao = 'em_dia' | 'vence_logo' | 'vencido' | 'pendente' | 'desabilitado' | 'sem_info'
export type ItemCauc = { codigo: string; nome: string; oficial: string; area: string | null; grupo: string; situacao: Situacao; validade: string | null; dias?: number; pendente_desde?: string; dias_pendente?: number; valor_original?: string }
export type CaucDados = {
  liberado?: boolean; pendentes?: number; vence_logo?: number; em_dia?: number; desabilitados?: number; data_pesquisa?: string; ente?: string
  itens?: ItemCauc[]; liberado_desde?: string | null; aviso?: string; coletado_em?: number; erro?: string; fonte?: string
}

/** Só este endereço oficial vira botão: a página do CAUC no site do Tesouro Nacional. */
export const LINK_CAUC = 'https://www.gov.br/tesouronacional/pt-br/estados-e-municipios/cauc'

/** O que fazer para resolver, em uma frase, por requisito (o começo do código decide quando não há frase própria). */
const FAZER: Record<string, string> = {
  '1.1': 'Tirar a certidão negativa de débitos federais (Receita Federal e Procuradoria da Fazenda). Débito em aberto precisa ser pago ou parcelado.',
  '1.2': 'Pôr em dia os precatórios com o Tribunal de Justiça.',
  '1.3': 'Regularizar o FGTS dos servidores celetistas com a Caixa (certificado de regularidade do FGTS).',
  '1.4': 'Pagar as parcelas atrasadas de empréstimos com a União.',
  '1.5': 'Ver no Cadin qual órgão federal registrou a pendência e resolver com ele.',
  '2.1.1': 'Entregar a prestação de contas dos convênios antigos no SIAFI, com o órgão federal que repassou.',
  '2.1.2': 'Entregar a prestação de contas no Transferegov.',
  '3.2.3': 'Enviar o Anexo 8 do relatório do orçamento ao SIOPE (FNDE). Quem cuida é a Educação com a contabilidade.',
  '3.2.4': 'Enviar o Anexo 12 do relatório do orçamento ao SIOPS (Ministério da Saúde). Quem cuida é a Saúde com a contabilidade.',
  '3.6': 'Deixar o portal da transparência no ar com despesas e receitas em tempo real.',
  '3.7': 'Usar um sistema financeiro único e integrado (Siafic), como pede o decreto.',
  '4.1': 'Instituir e cobrar todos os impostos próprios (IPTU, ISS, ITBI).',
  '4.2': 'Renovar o Certificado de Regularidade Previdenciária (CRP) no CADPREV.',
  '5.1': 'Aplicar pelo menos 25% dos impostos na educação.',
  '5.2': 'Aplicar o mínimo da lei na saúde (15% na cidade, 12% no estado).',
  '5.5': 'Usar pelo menos 70% do Fundeb nos salários dos profissionais da educação.',
}
const fazer = (c: string) => FAZER[c] ?? (c.startsWith('3.') ? 'Publicar e enviar o relatório ou a matriz ao Tesouro (Siconfi) no prazo. Quem cuida é a contabilidade.' : c.startsWith('5.') ? 'Cumprir o limite ou o mínimo da lei no relatório do ano.' : 'Resolver com o órgão federal responsável e conferir de novo no CAUC.')

const NOME_AREA: Record<string, string> = { saude: 'Saúde', educacao: 'Educação' }
const br = (iso?: string | null) => (iso ? iso.split('-').reverse().join('/') : '')
const dia = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const problema = (i: ItemCauc) => i.situacao === 'pendente' || i.situacao === 'vencido'
/** Frase curta da situação de um requisito. */
export function fraseItem(i: ItemCauc, pesquisa?: string): string {
  if (problema(i)) return i.dias_pendente ? `pendente há ${i.dias_pendente} ${i.dias_pendente === 1 ? 'dia' : 'dias'}` : 'pendente'
  if (i.situacao === 'vence_logo') return `vence em ${i.dias} ${i.dias === 1 ? 'dia' : 'dias'} (${br(i.validade)})`
  // data igual ou anterior à pesquisa = o Tesouro conferiu naquele dia (não é "vale até hoje")
  if (i.situacao === 'em_dia') return !i.validade ? 'em dia' : pesquisa && i.validade <= pesquisa ? `em dia, conferido em ${br(i.validade)}` : `em dia até ${br(i.validade)}`
  if (i.situacao === 'desabilitado') return 'não está sendo cobrado hoje'
  return 'sem informação'
}

/** Dono 27/12: a secretaria vê só os requisitos da área dela; os chefes e a pasta das contas ('org:...'), todos. */
export const itensDaPasta = (itens: ItemCauc[], area: string | null) => (area && !area.startsWith('org:') ? itens.filter((i) => i.area === area) : itens)
export function statusCauc(d: CaucDados | null | undefined, area: string | null) {
  if (d === undefined) return 'carregando'
  if (!d || !d.itens?.length) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const l = itensDaPasta(d.itens, area), soPasta = l.length < d.itens.length
  const pendentes = soPasta ? l.filter(problema).length : d.pendentes, vence = soPasta ? l.filter((i) => i.situacao === 'vence_logo').length : d.vence_logo
  if (pendentes) return `${pendentes} ${pendentes === 1 ? 'pendência' : 'pendências'}`
  const bem = soPasta ? 'em dia' : 'liberado'
  return vence ? `${bem} · ${vence} vence logo` : bem
}

function Linha({ i, abrir, pesquisa }: { i: ItemCauc; abrir: (i: ItemCauc) => void; pesquisa?: string }) {
  const tom = problema(i) ? 'ruim' : i.situacao === 'vence_logo' ? 'atencao' : i.situacao === 'em_dia' ? 'bom' : 'neutro'
  return (
    <button type="button" className={'em-linha ca-linha ' + tom} onClick={() => abrir(i)} aria-label={`${i.nome}: ${fraseItem(i, pesquisa)}`}>
      <i className="ca-bola" aria-hidden="true" />
      <span><b>{i.nome}</b><small>{fraseItem(i, pesquisa)}</small></span>
      <Icone n="seta" t={14} />
    </button>
  )
}

/** Folha do requisito aberto; Esc e o fundo fecham, o foco volta para quem abriu. */
function Folha({ i, ente, fechar, pesquisa }: { i: ItemCauc; ente: string; fechar: () => void; pesquisa?: string }) {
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
  const ruim = problema(i)
  return (
    <div className="cc-fundo" onClick={fechar}>
      <div className="cc-folha ca-folha" role="dialog" aria-modal="true" aria-labelledby="ca-folha-t" tabIndex={-1} ref={caixa} onClick={(e) => e.stopPropagation()}>
        <span className="cc-pega" aria-hidden="true" />
        <div className="cc-folha-cab"><span className="ed-tag">Item {i.codigo}</span><small>CAUC · {i.grupo}</small><button type="button" className="dp-bt" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></div>
        <h2 id="ca-folha-t">{i.nome}</h2>
        <p className={'ca-sit ' + (ruim ? 'ruim' : i.situacao === 'vence_logo' ? 'atencao' : i.situacao === 'em_dia' ? 'bom' : 'neutro')}><i aria-hidden="true" />{fraseItem(i, pesquisa)}{ruim && i.pendente_desde ? ` (desde ${br(i.pendente_desde)})` : ''}</p>
        <p className="cc-rot">Nome oficial no Tesouro</p>
        <p className="ed-frase">{i.oficial}</p>
        {(ruim || i.situacao === 'vence_logo') && <>
          <p className="cc-rot">O que fazer</p>
          <p className="ed-frase">{fazer(i.codigo)}</p>
        </>}
        {ruim && <p className="em-alerta"><Icone n="alerta" t={16} /><span>Enquanto esta pendência existir, {ente} não recebe convênio nem transferência voluntária da União.</span></p>}
        {i.area && <p className="cc-quem">Área: {NOME_AREA[i.area] ?? i.area}</p>}
        <a className="primario cc-pncp" href={LINK_CAUC} target="_blank" rel="noopener noreferrer"><span>Ver o CAUC no site do Tesouro Nacional</span><Icone n="seta" t={16} /></a>
      </div>
    </div>
  )
}

export function PainelCauc({ d, local, area }: { d: CaucDados | null | undefined; local: string; area: string | null }) {
  const [aberto, setAberto] = useState<ItemCauc | null>(null)
  const [verDia, setVerDia] = useState(false)
  if (d === undefined) return null
  const itens = itensDaPasta(d?.itens ?? [], area), soPasta = itens.length < (d?.itens?.length ?? 0)
  if (!d || !itens.length) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Situação no CAUC</b><small>liberado para receber convênio da União?</small></div>
        <p className="dica">{d && d.erro ? 'A busca no site do Tesouro não deu certo desta vez; ela tenta de novo na próxima coleta automática (dias úteis às 6h).' : 'A situação aparece aqui depois da primeira coleta automática (dias úteis às 6h).'}</p>
      </section>
    )
  }
  const ente = d.ente || local
  const pend = itens.filter(problema).sort((a, b) => (b.dias_pendente ?? 0) - (a.dias_pendente ?? 0))
  const logo = itens.filter((i) => i.situacao === 'vence_logo').sort((a, b) => (a.dias ?? 0) - (b.dias ?? 0))
  const emDia = itens.filter((i) => i.situacao === 'em_dia')
  const fora = itens.filter((i) => i.situacao === 'desabilitado' || i.situacao === 'sem_info')
  const grupos = [...new Set(emDia.map((i) => i.grupo))]
  const n = itens.filter(problema).length
  const nDia = itens.filter((i) => i.situacao === 'em_dia').length, nLogo = itens.filter((i) => i.situacao === 'vence_logo').length
  return (
    <section className="bloco dp-card dp-pagina ca-a">
      <div className="dp-tit"><b>Situação no CAUC</b><small>{soPasta ? `só os requisitos da área ${NOME_AREA[area!] ?? 'da sua pasta'}` : 'requisitos do Tesouro para receber convênio e transferência voluntária da União'}</small></div>
      <div className="ca-grid">
        <div>
          <div className={'ca-heroi' + (n ? ' ruim' : '')}>
            <small>Pesquisa do Tesouro de {br(d.data_pesquisa)}</small>
            <span className="ca-heroi-l"><Icone n={n ? 'cadeado' : 'cadeado-aberto'} t={30} /><b>{n ? `${n} ${n === 1 ? 'pendência' : 'pendências'}` : soPasta ? 'Em dia' : 'Liberado'}</b></span>
            <span>{n ? `${ente} não pode receber convênio nem transferência voluntária da União até resolver.` : soPasta ? 'Sua pasta está em dia em todos os requisitos dela cobrados hoje.' : `${ente} está em dia em todos os requisitos cobrados hoje.`}</span>
            <span className="em-a-dois"><em><i className="ca-bola bom" />{nDia} em dia</em>{nLogo > 0 && <em><i className="ca-bola atencao" />{nLogo} vence{nLogo === 1 ? '' : 'm'} logo</em>}{n > 0 && <em><i className="ca-bola ruim" />{n} pendente{n === 1 ? '' : 's'}</em>}</span>
          </div>
          {pend.length > 0 && <>
            <p className="dp-sec">PENDÊNCIAS · TOQUE PARA VER O QUE FAZER</p>
            <div className="em-lista">{pend.map((i) => <Linha key={i.codigo} i={i} abrir={setAberto} pesquisa={d.data_pesquisa} />)}</div>
          </>}
          {logo.length > 0 && <>
            <p className="dp-sec">VENCE EM ATÉ 15 DIAS</p>
            <div className="em-lista">{logo.map((i) => <Linha key={i.codigo} i={i} abrir={setAberto} pesquisa={d.data_pesquisa} />)}</div>
          </>}
        </div>
        <div>
          <button type="button" className="em-a-ano" onClick={() => setVerDia(!verDia)} aria-expanded={verDia}>
            <span><b>{emDia.length} {emDia.length === 1 ? 'requisito' : 'requisitos'} em dia</b><small>{verDia ? 'toque para fechar' : 'toque para ver cada um, por grupo'}</small></span><Icone n="seta" t={16} />
          </button>
          {verDia && grupos.map((g) => (
            <div key={g}>
              <p className="dp-sec">{g.toUpperCase()}</p>
              <div className="em-lista">{emDia.filter((i) => i.grupo === g).map((i) => <Linha key={i.codigo} i={i} abrir={setAberto} pesquisa={d.data_pesquisa} />)}</div>
            </div>
          ))}
          {fora.length > 0 && <p className="dica">{fora.length} {fora.length === 1 ? 'requisito não está sendo cobrado' : 'requisitos não estão sendo cobrados'} hoje pelo Tesouro ({fora.map((i) => i.codigo).join(', ')}).</p>}
        </div>
      </div>
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · CAUC, Tesouro Nacional · atualizado todo dia útil</span></p>
      <Desatualizado d={d} />
      {aberto && <Folha i={aberto} ente={ente} pesquisa={d.data_pesquisa} fechar={() => setAberto(null)} />}
    </section>
  )
}
