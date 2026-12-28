import { useEffect, useState } from 'react'
import { numBR } from '../lib/numero'
import { onValue, ref, set } from 'firebase/database'
import { auth, db, INST } from '../lib/firebase'
import { Icone } from '../icones'
import { BotaoRelatorio, type DadosRelatorio } from './Relatorio'
import { areaDoOrgao } from './DadosTela'
import { pastaCuida } from '../lib/donoDoAssunto'
import './dados-publicos.css'
import { entregarArquivo } from '../lib/entregarArquivo'
import { cartaoAlertaPng, type CartaoAlerta } from '../lib/cartaoAlerta'

/*
 * B1-07: alertas de recursos recebidos (Modelo A · Faixas verdes, escolhido pelo dono em 06/12).
 * O robô da coleta diária (functions/alertas.js) cria cada alerta quando aparece valor novo PAGO
 * (emenda, repasse). Dono 16/12: no máximo 5 alertas na tela (MAX_NA_TELA), em fila (o mais antigo primeiro, então
 * alerta novo nunca empurra outro para fora); embaixo o contador "+N" com o total. Um alerta só sai da tela pelo X,
 * que marca "ciente" no banco (quem e quando), então vale entre sessões e aparelhos.
 * Compartilhar e Baixar entregam o cartão do alerta em imagem (src/lib/cartaoAlerta.ts). Sem IA.
 * Secretário vê só a área dele; o aviso do governo inteiro vai para os chefes e a pasta que cuida (dono 24/12, lib/donoDoAssunto.ts).
 */
export type Alerta = {
  id: string; tipo: string; titulo: string; origem?: string; area: string; area_nome?: string
  valor: number; data: string; criado_em: number; fonte: string
  /** B1-09 (alertas de saúde): frase pronta, ex.: "210 casos na semana 47 (média de 126,5 por semana no ano anterior)" */
  texto?: string; media?: number
  /** dono 15/12: linhas prontas de dinheiro que entrou (de onde veio, quem recebeu, para quê, o que é o valor) */
  detalhes?: string[]; para?: string; convenente?: string; destino?: string; quem?: { nome: string; valor: number }[]; mes_rotulo?: string
  cientes?: Record<string, { nome?: string; em: number }>
  /** Dono 23/12: obra federal só do município não é alerta do Governo do Estado (functions/alertas.js marca). */
  fora_do_alerta?: boolean
}

/** Dono 16/12: no máximo 5 alertas na tela ao mesmo tempo; o resto fica no contador embaixo. */
export const MAX_NA_TELA = 5

const reais = (v: number) => v >= 1e6 ? `R$ ${numBR(v / 1e6, { maximumFractionDigits: 1 })} mi`
  : v >= 1e3 ? `R$ ${Math.round(v / 1e3).toLocaleString('pt-BR')} mil` : numBR(v, { style: 'currency', currency: 'BRL' })
const cheio = (v: number) => numBR(v, { style: 'currency', currency: 'BRL' })
const ROTULO: Record<string, string> = { transferencia: 'Dinheiro novo da União', repasse_estado: 'Repasse do Estado', receita: 'Receita nova', emenda: 'Emenda paga', convenio: 'Convênio: dinheiro liberado', prazo_convenio: 'Convênio perto do fim', emenda_pix: 'Emenda PIX paga' }
/** Aviso só de frase (saúde, metas): sem as linhas de dinheiro. */
const soFrase = (a: Alerta) => !!a.texto && !a.detalhes?.length
const rotulo = (a: Alerta) => ROTULO[a.tipo] || 'Recurso recebido'
/** Linhas do detalhe: as gravadas pelo robô (alertas novos) ou as antigas (título, origem, área). */
const linhasDe = (a: Alerta) => a.detalhes?.length ? a.detalhes : [a.titulo, `Origem: ${a.origem || '-'}`, `Área: ${a.area_nome || '-'}`]
/** Para onde foi, curto, para a faixa: o maior que recebeu ou o lugar do cliente. */
const destino = (a: Alerta) => a.quem?.[0]?.nome || a.convenente || a.para || (a.destino ? a.destino.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_m, x: string, y: string) => x + y.toUpperCase()) : '')
/** Rótulo do aviso só de frase: CAUC (dono 16/12) ou saúde. */
// Itens 3 a 7 da varredura (dono 16/12): emendas PIX, educação, contas de fim de mandato e chuva
const FRASE: Record<string, [string, string]> = { cauc: ['Alerta do CAUC', 'alerta-cauc'], obras_federais: ['Alerta de obra', 'alerta-obra'], emendas_pix: ['Alerta de emenda PIX', 'alerta-emenda-pix'], cvli_bairros: ['Alerta de segurança', 'alerta-seguranca'],
  educacao_aprendizagem: ['Alerta da educação', 'alerta-educacao'], contas_mandato: ['Alerta das contas', 'alerta-contas'],
  chuva_defesa_civil: ['Alerta de chuva', 'alerta-chuva'] }
const rotuloFrase = (a: Alerta) => (FRASE[a.fonte ?? '']?.[0] ?? 'Alerta de saúde')
const texto = (a: Alerta) => soFrase(a) ? `*${rotuloFrase(a)}: ${a.titulo}*\n${a.texto}\n${a.origem || ''}\nData: ${a.data}\n\n_Nosso Time_`
  : `*${rotulo(a)}: ${cheio(a.valor)}*\n${linhasDe(a).join('\n')}\nData do aviso: ${a.data}\n\n_Nosso Time_`

const ruim = (a: Alerta) => ['abaixo_minimo', 'vacina', 'doenca', 'pobreza_subiu', 'cauc_pendente', 'cauc_vence', 'obra_parada', 'obra_atrasada',
  'pix_impedido', 'pix_prestar', 'cvli_bairro', 'aprendizagem_caiu', 'capag_caiu', 'restos_sem_caixa', 'chuva_alerta', 'emergencia_reconhecida'].includes(a.tipo)
/** O aviso que pede ação (a Sala de Comando põe em "Precisa de você"). */
export const alertaRuim = ruim
const bom = (a: Alerta) => ['meta_alcancada', 'normalizou', 'pobreza_caiu', 'cauc_regular', 'capag_subiu'].includes(a.tipo)

/** O cartão de dinheiro sempre fecha com o total: usa a linha de total do robô ou soma uma. */
const comTotal = (l: string[], v: number) => l.some((x) => /^Total\b/.test(x)) ? l : [...l, `Total: ${cheio(v)}`]
/** Dados do cartão: saúde = título, frase, fonte e data; dinheiro = total e as linhas de onde veio, quem recebeu e para quê. */
export function dadosCartao(a: Alerta, orgao?: string): CartaoAlerta {
  const fonte = [a.fonte, a.origem].filter(Boolean).join(' · ') || 'Nosso Time'
  if (soFrase(a)) return { rotulo: rotuloFrase(a), titulo: a.titulo, frase: a.texto, fonte, data: a.data, orgao, tom: bom(a) ? 'bom' : 'ruim' }
  return { rotulo: rotulo(a), titulo: a.detalhes?.length ? `${rotulo(a)}${destino(a) ? ` para ${destino(a)}` : ''}` : a.titulo, valor: cheio(a.valor),
    linhas: comTotal(linhasDe(a), a.valor), fonte, data: a.data, orgao, tom: ruim(a) ? 'ruim' : 'bom' }
}
const nomeArq = (a: Alerta) => `${soFrase(a) ? (FRASE[a.fonte ?? '']?.[1] ?? 'alerta-saude') : 'recurso'}-${a.data.replace(/\//g, '-')}-${a.id.slice(0, 20)}.png`

/** Compartilhar: manda o cartão em imagem; onde o aparelho não compartilha imagem, vai o texto pelo WhatsApp. */
async function compartilhar(a: Alerta, orgao?: string) {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  let png: Blob | null = null
  try { png = await cartaoAlertaPng(dadosCartao(a, orgao)) } catch { png = null }
  let podeImagem = false
  try { podeImagem = !!png && !!nav.canShare?.({ files: [new File([png], nomeArq(a), { type: 'image/png' })] }) } catch { podeImagem = false }
  if (png && podeImagem) { void entregarArquivo(png, nomeArq(a), 'image/png'); return }
  const t = texto(a)
  if (navigator.share) { void navigator.share({ title: soFrase(a) ? rotuloFrase(a) : rotulo(a), text: t.replace(/[*_]/g, '') }).catch(() => {}); return }
  window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener')
}
/** Baixar: salva o cartão do alerta em imagem (PNG), pronto para mandar ao time. */
async function baixar(a: Alerta, orgao?: string) {
  const png = await cartaoAlertaPng(dadosCartao(a, orgao))
  void entregarArquivo(png, nomeArq(a), 'image/png', { baixar: true })
}

/** Lê os alertas e filtra pela área de quem está vendo. */
export function useAlertas(todas: boolean, nomeOrg: string, noAlertas = 'alertas_recursos') {
  const [lista, setLista] = useState<Alerta[] | null>(null)
  useEffect(() => onValue(ref(db, `instituicoes_extensoes/${INST}/${noAlertas}`), (s) => {
    const v = (s.val() || {}) as Record<string, Omit<Alerta, 'id'>>
    setLista(Object.entries(v).map(([id, a]) => ({ ...a, id })).sort((x, y) => y.criado_em - x.criado_em))
  }, () => setLista([])), [noAlertas])
  const area = todas ? null : areaDoOrgao(nomeOrg)
  return (lista || []).filter((a) => !a.fora_do_alerta).filter((a) => todas || (a.area === 'todas' ? pastaCuida(a.fonte, nomeOrg) : area != null && a.area === area))
}

function relatorio(lista: Alerta[], desde: number): DadosRelatorio {
  const l = lista.filter((a) => a.criado_em >= desde)
  const total = l.reduce((t, a) => t + a.valor, 0)
  return {
    titulo: 'Recursos recebidos', sub: 'Emendas e repasses pagos (Portal da Transparência e Governo do Estado)',
    numeros: [{ rotulo: 'Recursos', valor: l.length }, { rotulo: 'Total', valor: cheio(total), cor: '#1f9d6b' }],
    secoes: [{
      titulo: 'Lista', colunas: ['Data', 'Recurso', 'Origem', 'Área', 'Valor', 'Ciente'], barra: undefined,
      linhas: l.map((a) => [a.data, a.detalhes?.length ? `${rotulo(a)}${destino(a) ? ` para ${destino(a)}` : ''}${a.mes_rotulo ? ` (${a.mes_rotulo})` : ''}` : a.titulo, a.origem || '-', a.area_nome || '-', cheio(a.valor), Object.values(a.cientes || {}).map((c) => c.nome).filter(Boolean).join(', ') || 'ninguém ainda']),
      vazio: 'Nenhum recurso recebido no período.',
    }],
  }
}

function Faixa({ a, eu, noAlertas, orgao }: { a: Alerta; eu: { nome: string }; noAlertas: string; orgao?: string }) {
  const [ver, setVer] = useState(false)
  const ciente = () => {
    const uid = auth.currentUser?.uid
    if (uid) void set(ref(db, `instituicoes_extensoes/${INST}/${noAlertas}/${a.id}/cientes/${uid}`), { nome: eu.nome || '', em: Date.now() })
  }
  return (
    <div className={'ar-faixa' + (ruim(a) ? ' ruim' : bom(a) ? ' bom' : '')}>
      <span className="ar-ic"><Icone n={soFrase(a) ? 'alerta' : 'dinheiro'} t={18} /></span>
      {soFrase(a) ? (
        <div className="ar-m">
          <b>{a.titulo}</b>
          <small>{a.texto}</small>
          <small>{a.origem} · aviso de {a.data}</small>
        </div>
      ) : (
        <div className="ar-m">
          <b>{reais(a.valor)}{a.detalhes?.length ? <span className="ar-rot"> · {rotulo(a)}</span> : null}</b>
          {a.detalhes?.length ? (
            <>
              <small>{a.origem || '-'}{destino(a) ? <> <span aria-label="para">→</span> {destino(a)}</> : null}</small>
              <small>{a.area_nome || 'Todas as áreas'} · {a.tipo === 'receita' ? 'entrou no caixa' : a.tipo === 'prazo_convenio' ? 'prazo' : 'já pago'}{a.mes_rotulo ? ` em ${a.mes_rotulo}` : ''} · aviso de {a.data}</small>
              <button className="ar-ver" aria-expanded={ver} onClick={() => setVer(!ver)}>{ver ? 'Fechar detalhes' : 'Ver de onde veio e para onde foi'}</button>
              {ver && <ul className="ar-det">{a.detalhes.map((l, i) => {
                const k = l.indexOf(': ')
                return <li key={i}>{k > 0 && k < 20 ? <><b>{l.slice(0, k)}:</b> {l.slice(k + 2)}</> : l}</li>
              })}</ul>}
            </>
          ) : (
            <>
              <small>{a.titulo}{a.origem && a.tipo === 'emenda' ? ` · ${a.origem}` : ''}</small>
              <small>{a.area_nome || 'Todas as áreas'} · pago em {a.data}</small>
            </>
          )}
        </div>
      )}
      <div className="ar-ac">
        <button aria-label="Compartilhar no WhatsApp" title="Compartilhar" onClick={() => void compartilhar(a, orgao)}><Icone n="conversa" t={15} /></button>
        <button aria-label="Baixar cartão do alerta" title="Baixar cartão para o time" onClick={() => void baixar(a, orgao)}><Icone n="baixar" t={15} /></button>
        <button aria-label="Ciente" title="Ciente (tira do painel)" onClick={ciente}><Icone n="fechar" t={15} /></button>
      </div>
    </div>
  )
}

/** Card do painel (peça arrastável). "recursos" = Recursos recebidos (B1-07, verde); "saude" = Alertas de saúde (B1-09, vermelho). */
export function AlertasRecursos({ eu, todas, nomeOrg, tipo = 'recursos', fontes }: { eu: { nome: string }; todas: boolean; nomeOrg: string; tipo?: 'recursos' | 'saude'; /** página de um dado só (dono 08/12): só os alertas dessas fontes, e nada quando não houver */ fontes?: string[] }) {
  const saude = tipo === 'saude'
  const noAlertas = saude ? 'alertas_saude' : 'alertas_recursos'
  const todos = useAlertas(todas, nomeOrg, noAlertas)
  const lista = fontes ? todos.filter((a) => fontes.includes(a.fonte)) : todos
  const uid = auth.currentUser?.uid ?? ''
  // fila: o mais antigo primeiro, assim um alerta que chega não tira outro da tela; só o X tira (ciente no banco)
  const novos = lista.filter((a) => !(a.cientes && a.cientes[uid])).sort((x, y) => x.criado_em - y.criado_em)
  const soltas = novos.slice(0, MAX_NA_TELA)
  const resto = novos.length - soltas.length
  const nome = saude ? ['alerta de saúde', 'alertas de saúde'] : ['recurso recebido', 'recursos recebidos']
  if (fontes && !novos.length) return null
  return (
    <section className={'bloco ar-card' + (saude ? ' ar-saude' : '')}>
      <div className="ar-sec">
        <span>{saude ? 'ALERTAS DE SAÚDE' : 'RECURSOS E CONTAS'}</span>
        {novos.length > 0 && <em>{novos.length} {novos.length === 1 ? 'novo' : 'novos'}</em>}
      </div>
      {!novos.length && <p className="dica">{saude ? 'Quando dengue, chikungunya ou zika passar da média do ano anterior, ou uma vacina ficar abaixo da meta, aparece aqui.' : 'Quando chegar emenda, repasse ou receita nova, ou um mínimo da lei mudar, aparece aqui (conferido nos dias úteis às 6h).'}</p>}
      {soltas.map((a) => <Faixa key={a.id} a={a} eu={eu} noAlertas={noAlertas} orgao={nomeOrg} />)}
      {resto > 0 && (
        <div className="ar-pilha" role="status">
          <i className="p3" /><i className="p2" />
          <span className="p1"><span><b>+{resto} {resto === 1 ? nome[0] : nome[1]}</b><small>{novos.length} no total · feche no X para ver o próximo</small></span></span>
        </div>
      )}
      {lista.length > 0 && <BotaoRelatorio rotulo={<><Icone n="documento" t={15} /> Relatório</>} classe="ar-rel" gerar={(d) => (saude ? relatorioSaude(lista, d) : relatorio(lista, d))} />}
    </section>
  )
}

function relatorioSaude(lista: Alerta[], desde: number): DadosRelatorio {
  const l = lista.filter((a) => a.criado_em >= desde)
  return {
    titulo: 'Alertas de saúde', sub: 'Doenças de notificação acima da média do ano anterior (SINAN via InfoDengue)',
    numeros: [{ rotulo: 'Alertas', valor: l.length, cor: '#c0392b' }],
    secoes: [{
      titulo: 'Lista', colunas: ['Data', 'Alerta', 'Semana', 'Detalhe', 'Ciente'],
      linhas: l.map((a) => [a.data, a.titulo, a.origem || '-', a.texto || '-', Object.values(a.cientes || {}).map((c) => c.nome).filter(Boolean).join(', ') || 'ninguém ainda']),
      vazio: 'Nenhum alerta no período.',
    }],
  }
}
