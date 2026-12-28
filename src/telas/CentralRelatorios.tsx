/*
 * Central, aba Relatórios (dono 23/12 22h30: "relatório mais bonito possível do nosso time"). A folha aparece na tela como vai sair:
 * a pessoa escolhe o que entra, baixa em PDF ou Excel, ou manda para quem acompanha (vai na conversa da pessoa, dentro do app).
 * As Promessas da gestão também se cadastram aqui. O papel é branco de propósito; o resto usa as cores do app.
 */
import { emReais, financeiroDe } from '../lib/financeiro'
import { BuscaPessoa } from './BuscaPessoa'
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Icone } from '../icones'
import { enviarAnexoChat, enviarMensagem } from '../lib/dados'
import { ORG } from '../lib/firebase'
import { entregarArquivo } from '../lib/entregarArquivo'
import { csv, decisoesDeHoje, fraseSituacao, lerObjetivo, lerPromessa, riscosDe, type Estado, type ProjetoG, type Promessa } from '../lib/gestao'
import { situacaoProjeto } from '../lib/arvore'
import { fraseChegada, fraseMetas } from '../lib/metaCentral'
import { par, type Membro } from '../lib/modelo'
import { nomeDoPdf, pdfDaFolha } from '../lib/pdfDaFolha'
import { ondeTrabalha } from '../lib/responsaveis'
import { JanelaCentral } from './CentralCaminho'
import { ordenarMetas, type MetaNaTela } from './CentralMetas'
import { PromessasGestao, type ExtrasPlano } from './Gestao'
import { usePessoas } from './Responsaveis'
import type { ItemCena } from './inicio/CenaDados'
import { CenaDaCentral, useCenaDaAba } from './inicio/CenaMetas'
import { Ajuda } from './Ajuda'

type Secao = 'metas' | 'projetos' | 'riscos' | 'dinheiro' | 'promessas' | 'decisoes'
const NOME: Record<Secao, string> = { metas: 'Metas', projetos: 'Projetos', decisoes: 'O que decidir', riscos: 'Riscos', dinheiro: 'Dinheiro', promessas: 'Promessas' }
const NOME_E: Record<Estado, string> = { bom: 'No ritmo', reg: 'Atrasando', pes: 'Atrasado' }
const data = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
const longa = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
const reais = (v: number) => (Math.abs(v) >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : `R$ ${Math.round(v / 1e3).toLocaleString('pt-BR')} mil`)
const PRONTOS: { t: string; sec: Secao[] }[] = [
  { t: 'Relatório das metas', sec: ['metas', 'decisoes'] }, { t: 'Relatório da semana', sec: ['metas', 'projetos', 'decisoes', 'riscos'] },
  { t: 'Dinheiro dos projetos', sec: ['dinheiro'] }, { t: 'Promessas da gestão', sec: ['promessas'] },
]

type Props = { eu: Membro; membros: Membro[]; topo: boolean; projs: ProjetoG[]; metas: MetaNaTela[]; extras: ExtrasPlano; promessas: Promessa[]; nomeOrg: string }
/** Em cena: o principal de cada parte do relatório, com a cor de quando está ruim. Tocar abre a folha pronta, para baixar ou enviar. */
export function CentralRelatorios(p: Props) {
  const { cena, verTudo, volta } = useCenaDaAba(), [inicio, setInicio] = useState(PRONTOS[0])
  if (!cena) return <>{volta}<Folha key={inicio.t} {...p} inicio={inicio} /></>
  const agora = Date.now(), { projs, metas, promessas } = p, n = metas.length, bem = metas.filter((x) => x.m.e === 'bom').length, atrasados = projs.filter((x) => situacaoProjeto(x, agora).e === 'pes').length
  const rs = riscosDe(projs, agora), dec = decisoesDeHoje(projs, agora), orc = projs.reduce((t, x) => t + (x.orc ?? 0), 0), pct = promessas.flatMap((x) => lerPromessa(x, projs).pct ?? []), media = pct.length ? Math.round(pct.reduce((a, b) => a + b, 0) / pct.length) : null
  const abrir = (r: (typeof PRONTOS)[number]) => { setInicio(r); verTudo() }
  const item = (k: Secao, nome: string, valor: string, tom: ItemCena['tom'], detalhe: string): ItemCena => ({ k, nome, valor, tom, detalhe, seta: '', acao: 'Ver, baixar ou enviar' })
  const itens: ItemCena[] = [
    ...(n ? [item('metas', n === 1 ? 'Meta no prazo' : 'Metas no prazo', `${bem} de ${n}`, bem === n ? 'bom' : bem * 2 >= n ? 'atencao' : 'ruim', fraseMetas(metas.map((x) => x.m)))] : []),
    ...(projs.length ? [item('projetos', atrasados === 1 ? 'Projeto atrasado' : 'Projetos atrasados', String(atrasados), atrasados ? 'ruim' : 'bom', `De ${projs.length} ${projs.length === 1 ? 'projeto' : 'projetos'}. ${lerObjetivo(projs).feito}% feito no total.`),
      item('decisoes', 'O que decidir', String(dec.length), dec.length ? 'atencao' : 'bom', dec[0]?.titulo ?? 'Nada pede decisão agora'), item('riscos', 'Riscos abertos', String(rs.length), rs.length ? 'ruim' : 'bom', rs[0]?.x.i.titulo ?? 'Nenhum risco aberto'),
      item('dinheiro', 'Dinheiro dos projetos', orc ? reais(orc) : '0', '', orc ? 'Orçamento previsto' : 'Nenhum projeto com valor informado')] : []),
    ...(promessas.length ? [item('promessas', 'Promessas entregues', media == null ? String(promessas.length) : `${media}%`, media == null ? '' : media >= 70 ? 'bom' : media >= 35 ? 'atencao' : 'ruim', `${promessas.length} ${promessas.length === 1 ? 'promessa cadastrada' : 'promessas cadastradas'}`)] : []),
  ]
  return <CenaDaCentral vista={cena} itens={itens} chave="relatorios" agir={(i) => abrir({ t: `Relatório: ${NOME[i.k as Secao].toLowerCase()}`, sec: [i.k as Secao] })} vazio="Quando houver metas e projetos, o relatório aparece aqui pronto.">
    {PRONTOS.map((r) => <button key={r.t} type="button" onClick={() => abrir(r)}>{r.t}</button>)}
    <button type="button" onClick={verTudo}>Montar o meu relatório</button>
  </CenaDaCentral>
}
function Folha({ eu, membros, topo, projs, metas, extras, promessas, nomeOrg, inicio }: Props & { inicio: (typeof PRONTOS)[number] }) {
  const agora = Date.now(), rs = riscosDe(projs, agora), dec = decisoesDeHoje(projs, agora), l = ordenarMetas(metas)
  const [titulo, setTitulo] = useState(inicio.t), [secoes, setSecoes] = useState<Secao[]>(inicio.sec), [de, setDe] = useState('')
  const [fazendo, setFazendo] = useState<'pdf' | 'envio' | null>(null), [erro, setErro] = useState(''), [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false), [prom, setProm] = useState(false)
  const folha = useRef<HTMLDivElement>(null), caixa = useRef<HTMLDivElement>(null), [z, setZ] = useState(0.6)
  useLayoutEffect(() => { const c = caixa.current; if (!c) return; const f = () => setZ(Math.min(1, c.clientWidth / 794)); f(); const o = new ResizeObserver(f); o.observe(c); return () => o.disconnect() }, [])
  // o relatório pode ser de uma meta só
  const ms = de ? l.filter((x) => x.o.p.id === de) : l, ps = de ? projs.filter((x) => x.plano.id === de) : projs, decs = de ? dec.filter((d) => d.x.plano.id === de) : dec, rsc = de ? rs.filter((r) => r.x.plano.id === de) : rs
  const tem = (s: Secao) => secoes.includes(s), nome = de && ms[0] ? `${titulo}: ${ms[0].m.titulo}` : titulo
  const linhas: Record<Secao, () => (string | number)[][]> = {
    metas: () => [['Meta', 'Hoje', 'Aonde quer chegar', 'Prazo', 'Quando chega'], ...ms.map(({ m }) => [m.titulo, m.hoje, m.alvo, data(m.prazo), m.quando])],
    projetos: () => [['Projeto', 'Meta', 'Responsável', 'Feito %', 'Previsto %', 'Situação', 'Prazo'], ...ps.map((x) => [x.i.titulo, x.plano.objetivo, x.i.responsavel_nome ?? '', x.l.feito, x.l.previsto, situacaoProjeto(x, agora).t, data(x.i.prazo)])],
    decisoes: () => [['Decisão', 'Por quê', 'Atraso previsto (dias)'], ...decs.map((d) => [d.titulo, d.porque, d.atraso])],
    riscos: () => [['Risco', 'Chance (1-5)', 'Estrago (1-5)', 'Motivo'], ...rsc.map((r) => [r.x.i.titulo, r.chance, r.impacto, r.motivo])],
    dinheiro: () => [['Projeto', 'Meta', 'Previsto (R$)', 'Gasto (R$)', 'Quem lança os gastos'], ...ps.map((x) => [x.i.titulo, x.plano.objetivo, x.orc ?? '', x.gasto || '', financeiroDe(x.i)?.nome ?? ''])],
    promessas: () => [['Promessa', 'Onde foi dita', '% entregue'], ...promessas.map((p) => [p.texto, p.fonte, lerPromessa(p, projs).pct ?? ''])],
  }
  const baixarCsv = () => void entregarArquivo(new Blob([csv(secoes.flatMap((s) => [[NOME[s].toUpperCase()], ...linhas[s](), []]))], { type: 'text/csv;charset=utf-8' }), `${nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 60)}.csv`, 'text/csv', { baixar: true })
  // o papel é fotografado numa cópia fora da tela, no tamanho certo: a folha da tela está reduzida e as palavras sairiam grudadas
  const fazerPdf = async () => {
    if (!folha.current) throw new Error('A folha do relatório não abriu.')
    const fora = document.createElement('div'), copia = folha.current.cloneNode(true) as HTMLElement
    fora.className = 'gs ca gs-folha-fora'; fora.style.cssText = `zoom:${1 / (parseFloat(getComputedStyle(document.documentElement).zoom) || 1)};padding:0;margin:0;max-width:none`
    fora.append(copia); document.body.append(fora)
    try { return await pdfDaFolha(copia, nome) } finally { document.body.removeChild(fora) }
  }
  const baixarPdf = async () => { setFazendo('pdf'); setErro(''); try { await entregarArquivo(await fazerPdf(), nomeDoPdf(nome), 'application/pdf') } catch (x) { setErro((x as Error).message || 'Não deu para gerar o PDF agora.') } finally { setFazendo(null) } }
  const enviar = async (quem: { id: string; nome: string; org?: string }, texto: string) => {
    setFazendo('envio')
    try { const org = quem.org && quem.org !== ORG ? quem.org : undefined, a = await enviarAnexoChat(par(eu.id, quem.id), await fazerPdf(), nomeDoPdf(nome), org); await enviarMensagem(eu, quem, texto, a, org); setEnviando(false); setAviso(`Enviado para ${quem.nome}. Está na conversa de vocês.`) } finally { setFazendo(null) }
  }
  const feito = lerObjetivo(ps), noPrazo = ms.filter((x) => x.m.e === 'bom').length
  return (
    <div className="rl">
      <div className="rl-esc">
        <div className="rl-prontos" role="radiogroup" aria-label="Relatórios prontos">{PRONTOS.map((r) => <button key={r.t} type="button" role="radio" aria-checked={titulo === r.t} className={titulo === r.t ? 'on' : ''} onClick={() => { setTitulo(r.t); setSecoes(r.sec) }}><b>{r.t}</b><small>{r.sec.map((s) => NOME[s].toLowerCase()).join(', ')}</small></button>)}</div>
        <label className="nmt-c"><span>De qual meta</span><select className="gs-campo" value={de} onChange={(e) => setDe(e.target.value)}><option value="">Todas as metas</option>{l.map((x) => <option key={x.o.p.id} value={x.o.p.id}>{x.m.titulo}</option>)}</select></label>
        <div className="nmt-c"><span>O que entra</span><div className="gs-acoes">{(Object.keys(NOME) as Secao[]).map((s) => <button key={s} type="button" className={'gs-pill' + (tem(s) ? ' on' : '')} aria-pressed={tem(s)} onClick={() => setSecoes((v) => (v.includes(s) ? v.filter((y) => y !== s) : [...v, s]))}>{NOME[s]}</button>)}</div></div>
        <div className="rl-acoes"><button type="button" className="gs-prim" disabled={!secoes.length || Boolean(fazendo)} onClick={() => { setAviso(''); setEnviando(true) }}><Icone n="enviar" t={17} />Enviar para alguém<Ajuda chave="g6-rel-acoes" /></button><button type="button" className="gs-sec" disabled={!secoes.length || Boolean(fazendo)} aria-busy={fazendo === 'pdf'} onClick={() => void baixarPdf()}><Icone n="baixar" t={17} />{fazendo === 'pdf' ? 'Gerando…' : 'Baixar PDF'}</button><button type="button" className="gs-sec" disabled={!secoes.length} onClick={baixarCsv}>Excel</button></div>
        {aviso && <p className="ca-aviso" role="status">{aviso}</p>}{erro && <p className="erro" role="alert">{erro}</p>}
        <button type="button" className="gs-link" onClick={() => setProm(true)}>Cadastrar as promessas da gestão<Ajuda chave="g6-rel-promessas" /></button>
      </div>
      <div className="rl-ver" ref={caixa} tabIndex={0} aria-label="Como o relatório vai sair">
        <div style={{ zoom: z }}><div className="gs-folha rl-folha" ref={folha}>
          <header><div><small>NOSSO TIME</small><span>{nomeOrg}</span></div><h1>{titulo}</h1><p>{de && ms[0] ? ms[0].m.titulo : longa(agora)}{de ? `. ${longa(agora)}` : ''}</p></header>
          <p className="rl-frase">{tem('metas') && ms.length ? (de ? fraseChegada(ms[0].m) : fraseMetas(ms.map((x) => x.m))) : fraseSituacao(ps, decs)}</p>
          {!tem('promessas') || secoes.length > 1 ? <div className="rl-nums"><div><b>{noPrazo} de {ms.length}</b><span>{ms.length === 1 ? 'meta no prazo' : 'metas no prazo'}</span></div><div><b>{feito.feito}%</b><span>feito nos projetos</span></div><div><b>{ps.filter((x) => situacaoProjeto(x, agora).e === 'pes').length}</b><span>projetos atrasados</span></div></div> : null}
          {tem('metas') && <section><h2>As metas</h2>{ms.map(({ m }) => <article key={m.id} className={'rl-meta e-' + m.e}><div><b>{m.titulo}</b><small>{m.quando.charAt(0).toUpperCase() + m.quando.slice(1)}. Prazo: {data(m.prazo)}. {m.fonte}.</small></div><strong>{m.hoje}</strong><em>{m.alvo}</em></article>)}{!ms.length && <p>Nenhuma meta criada ainda.</p>}</section>}
          {tem('projetos') && <section><h2>Os projetos</h2>{ps.map((x) => { const s = situacaoProjeto(x, agora); return <article key={x.i.id} className={'rl-proj e-' + s.e}><div><b>{x.i.titulo}</b><small>{x.i.responsavel_nome || 'Sem responsável'}, até {data(x.i.prazo)}</small></div><span className="rl-barra" style={{ '--f': `${Math.max(2, x.l.feito)}%`, '--d': `${x.l.previsto}%` } as CSSProperties}><i /><u /></span><strong>{x.l.feito}%</strong><em>{s.t}</em></article> })}{!ps.length && <p>Nenhum projeto ainda.</p>}</section>}
          {tem('decisoes') && <section><h2>O que decidir</h2>{decs.map((d) => <article key={d.x.i.id} className="rl-dec"><b>{d.titulo}</b><p>{d.porque}. Atraso previsto: {d.atraso} dias.</p></article>)}{!decs.length && <p>Nada pede decisão agora.</p>}</section>}
          {tem('riscos') && <section><h2>Riscos</h2>{rsc.map((r) => <article key={r.x.i.id} className="rl-dec"><b>{r.x.i.titulo}</b><p>{r.motivo.charAt(0).toUpperCase() + r.motivo.slice(1)}.</p></article>)}{!rsc.length && <p>Nenhum risco aberto.</p>}</section>}
          {tem('dinheiro') && <section><h2>Dinheiro</h2>{ps.filter((x) => x.orc || x.gasto).map((x) => <article key={x.i.id} className={'rl-meta' + (x.orc && x.gasto > x.orc ? ' e-pes' : '')}><div><b>{x.i.titulo}</b><small>{financeiroDe(x.i) ? `${financeiroDe(x.i)!.nome} lança os gastos` : 'Sem responsável financeiro'}</small></div><strong>{emReais(x.gasto)}</strong><em>{x.orc ? `gastos de ${emReais(x.orc)} previstos` : 'gastos até agora'}</em></article>)}{!ps.some((x) => x.orc || x.gasto) && <p>Nenhum gasto lançado ainda.</p>}</section>}
          {tem('promessas') && <section><h2>Promessas da gestão</h2>{promessas.map((p) => { const r = lerPromessa(p, projs); return <article key={p.id} className={'rl-meta' + (r.pct == null ? '' : r.pct >= 70 ? ' e-bom' : r.pct >= 35 ? ' e-reg' : ' e-pes')}><div><b>{p.texto}</b><small>{p.fonte}</small></div><strong>{r.pct != null ? `${r.pct}%` : ''}</strong><em>{r.pct != null ? 'entregue' : 'nenhum projeto ligado'}</em></article> })}{!promessas.length && <p>Nenhuma promessa cadastrada.</p>}</section>}
          <footer>{NOME_E.bom}: anda como o prazo pede. As datas de chegada são a conta do ritmo de hoje.</footer>
        </div></div>
      </div>
      {enviando && <Enviar eu={eu} membros={membros} topo={topo} nome={nome} ocupado={fazendo === 'envio'} enviar={enviar} fechar={() => setEnviando(false)} />}
      {prom && <JanelaCentral larga titulo="Promessas da gestão" fechar={() => setProm(false)}><PromessasGestao extras={extras} /></JanelaCentral>}
    </div>
  )
}

function Enviar({ eu, membros, topo, nome, ocupado, enviar, fechar }: { eu: Membro; membros: Membro[]; topo: boolean; nome: string; ocupado: boolean; enviar: (q: { id: string; nome: string; org?: string }, texto: string) => Promise<void>; fechar: () => void }) {
  const pessoas = usePessoas(eu, membros, topo), [id, setId] = useState(''), [texto, setTexto] = useState(`Segue o ${nome.charAt(0).toLowerCase()}${nome.slice(1)}.`), [erro, setErro] = useState('')
  const p = pessoas.find((x) => x.id === id)
  const vai = async () => { if (!p) return; setErro(''); try { await enviar(p, texto.trim()) } catch (e) { setErro((e as Error).message || 'Não deu para enviar agora. Tente de novo.') } }
  return (
    <JanelaCentral titulo="Enviar o relatório" fechar={fechar}>
      <form className="ca-marcar" onSubmit={(e) => { e.preventDefault(); void vai() }}>
        <label>Para quem<BuscaPessoa pessoas={pessoas.map((m) => ({ id: m.id, nome: m.nome, usuario: m.usuario, sub: ondeTrabalha(m) }))} valor={id} escolher={setId} rotulo="Para quem" vazio="Escolher a pessoa" trava={ocupado} /></label>
        <label>Mensagem<textarea className="gs-campo" rows={3} maxLength={500} value={texto} onChange={(e) => setTexto(e.target.value)} disabled={ocupado} /></label>
        <p className="gs-mut">O PDF chega na conversa da pessoa, aqui no Nosso Time.</p>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="ca-acoes"><button className="gs-prim" disabled={!p || ocupado} aria-busy={ocupado}>{ocupado ? 'Enviando…' : 'Enviar'}</button></div>
      </form>
    </JanelaCentral>
  )
}
