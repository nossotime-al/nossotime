import { useEffect, useState } from 'react'
import { onValue, ref, set } from 'firebase/database'
import { auth, db, INST } from '../lib/firebase'
import { Icone } from '../icones'
import { BotaoRelatorio, type DadosRelatorio } from './Relatorio'
import { areaDoOrgao } from './DadosTela'
import './dados-publicos.css'

/*
 * B1-07: alertas de recursos recebidos (Modelo A · Faixas verdes, escolhido pelo dono em 06/12).
 * O robô da coleta diária (functions/alertas.js) cria cada alerta quando aparece valor novo PAGO
 * (emenda, repasse). No painel: até 3 faixas soltas; o resto empilhado, abre com um toque.
 * O X marca "ciente" (quem e quando). Compartilhar pelo WhatsApp, baixar e relatório. Sem IA.
 * Secretário vê só a área dele (e o que é de todas as áreas); Prefeito/Governador, Vice e Gabinete veem tudo.
 */
export type Alerta = {
  id: string; tipo: string; titulo: string; origem?: string; area: string; area_nome?: string
  valor: number; data: string; criado_em: number; fonte: string
  /** B1-09 (alertas de saúde): frase pronta, ex.: "210 casos na semana 47 (média de 126,5 por semana no ano anterior)" */
  texto?: string; media?: number
  cientes?: Record<string, { nome?: string; em: number }>
}

const reais = (v: number) => v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  : v >= 1e3 ? `R$ ${Math.round(v / 1e3).toLocaleString('pt-BR')} mil` : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const cheio = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const texto = (a: Alerta) => a.texto ? `*Alerta de saúde: ${a.titulo}*\n${a.texto}\n${a.origem || ''}\nData: ${a.data}\n\n_Nosso Time_`
  : `*Recurso recebido: ${cheio(a.valor)}*\n${a.titulo}\nOrigem: ${a.origem || '-'}\nÁrea: ${a.area_nome || '-'}\nData: ${a.data}\n\n_Nosso Time_`

function compartilhar(a: Alerta) {
  const t = texto(a)
  if (navigator.share) { void navigator.share({ title: a.texto ? 'Alerta de saúde' : 'Recurso recebido', text: t.replace(/[*_]/g, '') }).catch(() => {}); return }
  window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank', 'noopener')
}
function baixar(a: Alerta) {
  const linhas = a.texto ? ['Alerta de saúde', a.titulo, a.texto, a.origem || '', `Data: ${a.data}`, '', 'Nosso Time']
    : ['Recurso recebido', `Valor: ${cheio(a.valor)}`, a.titulo, `Origem: ${a.origem || '-'}`, `Área: ${a.area_nome || '-'}`, `Data: ${a.data}`, '', 'Nosso Time']
  const url = URL.createObjectURL(new Blob([linhas.join('\n')], { type: 'text/plain;charset=utf-8' }))
  const el = document.createElement('a'); el.href = url; el.download = `${a.texto ? 'alerta-saude' : 'recurso'}-${a.data.replace(/\//g, '-')}-${a.id.slice(0, 20)}.txt`; el.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** Lê os alertas e filtra pela área de quem está vendo. */
export function useAlertas(todas: boolean, nomeOrg: string, noAlertas = 'alertas_recursos') {
  const [lista, setLista] = useState<Alerta[] | null>(null)
  useEffect(() => onValue(ref(db, `instituicoes_extensoes/${INST}/${noAlertas}`), (s) => {
    const v = (s.val() || {}) as Record<string, Omit<Alerta, 'id'>>
    setLista(Object.entries(v).map(([id, a]) => ({ ...a, id })).sort((x, y) => y.criado_em - x.criado_em))
  }, () => setLista([])), [noAlertas])
  const area = todas ? null : areaDoOrgao(nomeOrg)
  return (lista || []).filter((a) => todas || a.area === 'todas' || (area != null && a.area === area))
}

function relatorio(lista: Alerta[], desde: number): DadosRelatorio {
  const l = lista.filter((a) => a.criado_em >= desde)
  const total = l.reduce((t, a) => t + a.valor, 0)
  return {
    titulo: 'Recursos recebidos', sub: 'Emendas e repasses pagos (Portal da Transparência e Governo do Estado)',
    numeros: [{ rotulo: 'Recursos', valor: l.length }, { rotulo: 'Total', valor: cheio(total), cor: '#1f9d6b' }],
    secoes: [{
      titulo: 'Lista', colunas: ['Data', 'Recurso', 'Origem', 'Área', 'Valor', 'Ciente'], barra: undefined,
      linhas: l.map((a) => [a.data, a.titulo, a.origem || '-', a.area_nome || '-', cheio(a.valor), Object.values(a.cientes || {}).map((c) => c.nome).filter(Boolean).join(', ') || 'ninguém ainda']),
      vazio: 'Nenhum recurso recebido no período.',
    }],
  }
}

function Faixa({ a, eu, noAlertas }: { a: Alerta; eu: { nome: string }; noAlertas: string }) {
  const ciente = () => {
    const uid = auth.currentUser?.uid
    if (uid) void set(ref(db, `instituicoes_extensoes/${INST}/${noAlertas}/${a.id}/cientes/${uid}`), { nome: eu.nome || '', em: Date.now() })
  }
  return (
    <div className={'ar-faixa' + (['abaixo_minimo', 'vacina', 'doenca', 'pobreza_subiu'].includes(a.tipo) ? ' ruim' : ['meta_alcancada', 'normalizou', 'pobreza_caiu'].includes(a.tipo) ? ' bom' : '')}>
      <span className="ar-ic"><Icone n={a.texto ? 'alerta' : 'dinheiro'} t={18} /></span>
      {a.texto ? (
        <div className="ar-m">
          <b>{a.titulo}</b>
          <small>{a.texto}</small>
          <small>{a.origem} · aviso de {a.data}</small>
        </div>
      ) : (
        <div className="ar-m">
          <b>{reais(a.valor)}</b>
          <small>{a.titulo}{a.origem && a.tipo === 'emenda' ? ` · ${a.origem}` : ''}</small>
          <small>{a.area_nome || 'Todas as áreas'} · pago em {a.data}</small>
        </div>
      )}
      <div className="ar-ac">
        <button aria-label="Compartilhar no WhatsApp" title="Compartilhar" onClick={() => compartilhar(a)}><Icone n="conversa" t={15} /></button>
        <button aria-label="Baixar" title="Baixar" onClick={() => baixar(a)}><Icone n="baixar" t={15} /></button>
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
  const [aberto, setAberto] = useState(false)
  const uid = auth.currentUser?.uid ?? ''
  const novos = lista.filter((a) => !(a.cientes && a.cientes[uid]))
  const soltas = aberto ? novos : novos.slice(0, 3)
  const resto = novos.length - soltas.length
  const nome = saude ? ['alerta de saúde', 'alertas de saúde'] : ['recurso recebido', 'recursos recebidos']
  if (fontes && !novos.length) return null
  return (
    <section className={'bloco ar-card' + (saude ? ' ar-saude' : '')}>
      <div className="ar-sec">
        <span>{saude ? 'ALERTAS DE SAÚDE' : 'RECURSOS E CONTAS'}</span>
        {novos.length > 0 && <em>{novos.length} {novos.length === 1 ? 'novo' : 'novos'}</em>}
      </div>
      {!novos.length && <p className="dica">{saude ? 'Quando dengue, chikungunya ou zika passar da média do ano anterior, ou uma vacina ficar abaixo da meta, aparece aqui.' : 'Quando chegar emenda, repasse ou receita nova, ou um mínimo da lei mudar, aparece aqui (conferido todo dia às 6h).'}</p>}
      {soltas.map((a) => <Faixa key={a.id} a={a} eu={eu} noAlertas={noAlertas} />)}
      {resto > 0 && (
        <button className="ar-pilha" onClick={() => setAberto(true)}>
          <i className="p3" /><i className="p2" />
          <span className="p1"><span><b>+{resto} {resto === 1 ? nome[0] : nome[1]}</b><small>toque para abrir</small></span><Icone n="seta" t={18} /></span>
        </button>
      )}
      {aberto && novos.length > 3 && <button className="ar-menos" onClick={() => setAberto(false)}>Mostrar só os 3 primeiros</button>}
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
