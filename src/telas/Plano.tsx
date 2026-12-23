/*
 * Criar um objetivo e aprovar os projetos dele (dono 21/12, item 9; dono 23/12: "página do plano só para criar e aprovar").
 * Objetivo > programas > projetos. Cada projeto é um Monitoramento do app (abre no cartão de sempre, com etapas e prova).
 * O Nosso Time propõe os projetos; nada vale antes de o chefe aprovar e escolher quem cuida. Depois disso o objetivo vive na
 * Central (Caminho, Lista, Cronograma); o resumo para a reunião e o teste de prazo estão lá (src/telas/CentralArvore.tsx).
 * Os textos não falam em "IA" (quem analisa é o Nosso Time) nem em cargo fixo: o Nosso Time tem vários clientes.
 */
import { useEffect, useRef, useState } from 'react'
import { Icone } from '../icones'
import { criarItem, montarPlano } from '../lib/dados'
import { aprovarPlano, arquivarPlano, escutarPlanos, type Plano as TPlano, type ProgramaProposto } from '../lib/plano'
import { colocarNaCentral } from '../lib/central'
import type { Membro } from '../lib/modelo'
import { sugerirPessoa } from '../lib/responsaveis'
import { SeletorPessoa, usePessoas } from './Responsaveis'
import { PromessasGestao, type ExtrasPlano } from './Gestao'
import './plano.css'

const DIA = 864e5
const data = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '')
const dataCurta = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')
const reais = (v: number) => v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : `R$ ${Math.round(v / 1e3).toLocaleString('pt-BR')} mil`
const seisMeses = () => { const d = new Date(Date.now() + 182 * DIA); return d.toISOString().slice(0, 10) }

/* dono 21/12: voz é função de celular; o Plano é de tela grande, então aqui se escreve (sem microfone) */
function Compositor({ montar, ocupado }: { montar: (objetivo: string, prazo: number) => void; ocupado: boolean }) {
  const [txt, setTxt] = useState('')
  const [prazo, setPrazo] = useState(seisMeses)
  const ok = txt.trim().length >= 8 && Boolean(prazo)
  return (
    <form className="pl-comp" onSubmit={(e) => { e.preventDefault(); if (ok && !ocupado) montar(txt.trim(), new Date(prazo + 'T12:00:00').getTime()) }}>
      <Icone n="alvo" t={18} />
      <input aria-label="Novo objetivo" placeholder="Escreva aqui o novo objetivo" value={txt} onChange={(e) => setTxt(e.target.value)} maxLength={300} disabled={ocupado} />
      <label className="pl-prazo"><span>até</span><input type="date" aria-label="Prazo do objetivo" value={prazo} onChange={(e) => setPrazo(e.target.value)} disabled={ocupado} /></label>
      <button type="submit" className="pl-ir" disabled={!ok || ocupado} aria-busy={ocupado}>{ocupado ? 'Montando…' : 'Montar os projetos'}</button>
    </form>
  )
}

/* --------------------------------------------------------------- proposta para o chefe aprovar */
function Proposta({ p, eu, membros, topo, aprovado, descartado }: { p: TPlano; eu: Membro; membros: Membro[]; topo: boolean; aprovado: () => void; descartado: () => void }) {
  const [progs, setProgs] = useState<ProgramaProposto[]>(() => p.proposta?.programas ?? [])
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const total = progs.reduce((s, x) => s + x.projetos.length, 0)
  const tirar = (a: number, b: number) => { setQuem([]); setProgs((l) => l.map((x, i) => (i === a ? { ...x, projetos: x.projetos.filter((_, j) => j !== b) } : x)).filter((x) => x.projetos.length)) }
  const renomear = (a: number, b: number, t: string) => setProgs((l) => l.map((x, i) => (i === a ? { ...x, projetos: x.projetos.map((y, j) => (j === b ? { ...y, titulo: t } : y)) } : x)))
  // dono 23/12: ao aprovar, aparece quem vai cuidar de cada projeto (segundo passo); só então os projetos são criados e a equipe avisada
  const [passo, setPasso] = useState<'plano' | 'quem'>('plano')
  const pessoas = usePessoas(eu, membros, topo)
  const [quem, setQuem] = useState<string[]>([])
  const alto = useRef<HTMLElement>(null)
  const irPara = (x: 'plano' | 'quem') => { setPasso(x); setErro(''); requestAnimationFrame(() => { alto.current?.scrollIntoView({ block: 'start' }); alto.current?.dispatchEvent(new Event('pg-inicio', { bubbles: true })) }) }
  const escolherQuem = () => { setQuem((q) => (q.length === total ? q : progs.flatMap((x) => x.projetos.map((y) => sugerirPessoa(y.responsavel, pessoas))))); irPara('quem') }
  const faltam = quem.filter((x) => !x).length, unica = [...new Set(quem.filter(Boolean))]
  const aprovar = async () => {
    setOcupado(true); setErro('')
    try {
      const lista = progs.map((x) => ({ ...x, projetos: x.projetos.map((y) => ({ ...y, titulo: y.titulo.trim() || 'Projeto' })) }))
      const ids = await aprovarPlano(p, eu, lista, async (titulo, descricao, prazo, k) => {
        // chefe de outra pasta: o projeto nasce lá, para ele marcar as etapas (a Central do topo lê de volta)
        const m = pessoas.find((x) => x.id === quem[k]), org = m?.org
        const id = await criarItem(eu, { tipo: 'comando', nivel: 'normal', formato: 'monitoramento', titulo, descricao, prazo, responsaveis: quem[k] ? [quem[k]] : [] }, m ? [m] : [], [], org)
        return { id, org }
      })
      // cada projeto entra na Central de quem aprovou, pelo mesmo "Colocar na central" (nada de função repetida)
      const nomes = lista.flatMap((x) => x.projetos.map((y) => y.titulo))
      ids.forEach((id, k) => !pessoas.find((x) => x.id === quem[k])?.org && colocarNaCentral({ tipo: 'item', ref: id, nome: nomes[k], origem: 'Central da gestão' }, { v: 0, txt: '0%', e: 'bom' }, eu.nome))
      aprovado()
    } catch (x) { setErro((x as Error).message || 'Não deu para aprovar agora.') } finally { setOcupado(false) }
  }
  if (passo === 'quem') {
    let k = -1
    return (
      <section className="pl-prop" aria-label="Responsáveis pelos projetos" ref={alto}>
        <div className="pl-alerta pl-neutro"><Icone n="pessoa" t={18} /><div><b>Quem vai cuidar de cada projeto?</b><span>A pessoa recebe o projeto no celular e no WhatsApp, marca as etapas com texto ou foto e responde quando o Nosso Time perguntar.</span></div></div>
        {!pessoas.length && <p className="pl-mut">Ainda não há outras pessoas da equipe cadastradas aqui. Você pode cuidar do projeto ou escolher depois.</p>}
        {progs.map((pr, a) => (
          <div key={a} className="pl-painel">
            <p className="pl-rot">{pr.nome}</p>
            {pr.projetos.map((j, b) => { k++; const n = k; return (
              <div key={b} className="pl-quem">
                <div><b>{j.titulo}</b><span className="pl-mut">{dataCurta(j.inicio)} a {dataCurta(j.fim)}{j.responsavel ? ` · sugestão: ${j.responsavel}` : ''}</span></div>
                <SeletorPessoa eu={eu} pessoas={pessoas} valor={quem[n] ?? ''} rotulo={`Responsável por ${j.titulo}`} trava={ocupado} mudar={(id) => setQuem((q) => q.map((v, i) => (i === n ? id : v)))} />
              </div>
            ) })}
          </div>
        ))}
        {faltam > 0 && unica.length === 1 && <button type="button" className="pl-sec pl-todos" disabled={ocupado} onClick={() => setQuem((q) => q.map((v) => v || unica[0]))}>Pôr {unica[0] === eu.id ? 'você' : pessoas.find((m) => m.id === unica[0])?.nome} {faltam === 1 ? 'no que falta' : `nos ${faltam} que faltam`}</button>}
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="pl-acoes">
          <button type="button" className={faltam ? 'pl-sec' : 'pl-ir'} onClick={() => void aprovar()} disabled={ocupado} aria-busy={ocupado}>{ocupado ? 'Criando os projetos…' : !faltam ? 'Concluir e avisar a equipe' : faltam === total ? 'Escolher depois e concluir' : `Concluir com ${faltam} sem responsável`}</button>
          <button type="button" className="pl-sec" onClick={() => irPara('plano')} disabled={ocupado}>Voltar</button>
        </div>
      </section>
    )
  }
  return (
    <section className="pl-prop" aria-label="Projetos propostos" ref={alto}>
      <div className="pl-alerta pl-neutro"><Icone n="alvo" t={18} /><div><b>Proposta do Nosso Time</b><span>{progs.length} {progs.length === 1 ? 'programa' : 'programas'} · {total} {total === 1 ? 'projeto' : 'projetos'}. Nada vale antes de você aprovar: ajuste o nome ou tire o que não quiser.</span></div></div>
      {progs.map((pr, a) => (
        <div key={a} className="pl-painel">
          <p className="pl-rot">{pr.nome}</p>
          {pr.projetos.map((j, b) => {
            const etapas = Object.values(j.cartoes).reduce((s, c) => s + Object.keys(c.etapas ?? {}).length, 0)
            return (
              <div key={b} className="pl-prop-l">
                <input aria-label="Nome do projeto" value={j.titulo} onChange={(e) => renomear(a, b, e.target.value)} maxLength={90} disabled={ocupado} />
                <span className="pl-mut">{j.responsavel || 'Responsável a definir'} · {dataCurta(j.inicio)} a {dataCurta(j.fim)} · {Object.keys(j.cartoes).length} {Object.keys(j.cartoes).length === 1 ? 'fase' : 'fases'}, {etapas} {etapas === 1 ? 'etapa' : 'etapas'}{j.orcamento ? ` · ${reais(j.orcamento)}` : ''}</span>
                {j.por_que && <small className="pl-mut">{j.por_que}</small>}
                <button type="button" className="pl-x" aria-label={`Tirar ${j.titulo}`} onClick={() => tirar(a, b)} disabled={ocupado}><Icone n="fechar" t={16} /></button>
              </div>
            )
          })}
        </div>
      ))}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="pl-acoes">
        <button type="button" className="pl-ir" onClick={escolherQuem} disabled={!total || ocupado}>{`Aprovar (${total} ${total === 1 ? 'projeto' : 'projetos'})`}</button>
        <button type="button" className="pl-sec" onClick={() => void arquivarPlano(p).then(descartado)} disabled={ocupado}>Descartar</button>
      </div>
    </section>
  )
}

/* --------------------------------------------------------------- tela */
/** Só criar e aprovar (dono 23/12 18h50 e 19h42). Objetivo aprovado se vê e se cuida no Caminho e na Lista da Central, sem página repetida. */
export function PlanoTela({ eu, extras, membros, topo, aprovado }: { eu: Membro; membros: Membro[]; topo: boolean; extras: ExtrasPlano; /** abre o objetivo aprovado na Central */ aprovado: (pid: string) => void }) {
  const [planos, setPlanos] = useState<TPlano[] | null>(null)
  const [sel, setSel] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  useEffect(() => escutarPlanos(setPlanos), [])
  const esperando = (planos ?? []).filter((p) => p.estado !== 'arquivado' && p.estado !== 'valendo')
  const p = esperando.find((x) => x.id === sel) ?? esperando[0]
  const montar = async (objetivo: string, prazo: number, pid?: string) => {
    setOcupado(true); setErro('')
    try { const r = await montarPlano(objetivo, prazo, pid); setSel(r.pid) } catch (x) { setErro((x as Error).message) } finally { setOcupado(false) }
  }
  return (
    <div className="pl pl-embutido" data-tela="plano">
      <header className="pl-cab">
        <div>
          <h1>{p ? p.objetivo : 'Aonde a gestão quer chegar?'}</h1>
          {p && <span className="pl-mut">até {data(p.prazo)} · {Math.max(0, Math.ceil((p.prazo - Date.now()) / DIA))} dias</span>}
        </div>
        <Compositor montar={(o, d) => void montar(o, d)} ocupado={ocupado} />
      </header>
      {esperando.length > 1 && (
        <div className="pl-objs" role="tablist" aria-label="Objetivos esperando aprovação">
          {esperando.map((x) => <button key={x.id} type="button" role="tab" aria-selected={x.id === p?.id} className={x.id === p?.id ? 'on' : ''} onClick={() => setSel(x.id)}>{x.objetivo}</button>)}
        </div>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {planos === null ? <p className="pl-mut pl-vazio">Carregando…</p>
        : !p ? (
          <div className="pl-painel pl-vazio-c">
            <Icone n="alvo" t={28} />
            <b>Escreva o objetivo da gestão</b>
            <span className="pl-mut">Por exemplo: "reduzir a fila da mamografia em 6 meses". O Nosso Time propõe os projetos e as etapas; você aprova antes de valer.</span>
          </div>
        )
        : p.estado === 'montando' ? <div className="pl-painel pl-vazio-c"><span className="pl-pulso" aria-hidden="true" /><b>O Nosso Time está montando os projetos…</b><span className="pl-mut">Leva menos de um minuto. Pode sair desta tela.</span></div>
        : p.estado === 'erro' ? <div className="pl-painel pl-vazio-c"><b>{p.erro || 'Não deu para montar os projetos agora.'}</b><button type="button" className="pl-ir" onClick={() => void montar(p.objetivo, p.prazo, p.id)} disabled={ocupado}>Tentar de novo</button></div>
        : <Proposta key={p.id + p.em} p={p} eu={eu} membros={membros} topo={topo} aprovado={() => aprovado(p.id)} descartado={() => setSel('')} />}
      {!p && <PromessasGestao extras={extras} />}
    </div>
  )
}
