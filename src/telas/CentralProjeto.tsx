/*
 * Central, dentro de um projeto (dono 23/12 23h44, "Central viva"): as fases na linha, a que está travando acesa, o número grande,
 * a próxima etapa, as provas e a próxima reunião. Quem cuida põe foto, relatório e resultado até o prazo; quem encerra é o chefe.
 * As ações são as que o app já tem (src/telas/CentralArvore.tsx). O botão Voltar sai do zoom, para o mesmo ponto do caminho.
 */
import { abrirNaFoto, filmeDoComando, noToque } from '../lib/filmeFotos'
import { useRef, useState, type CSSProperties } from 'react'
import { Icone } from '../icones'
import { rotaItem } from '../lib/foraDoPlano'
import { comentar, enviarArquivo } from '../lib/dados'
import { diasSemNovidade, fasesNoTempo, faseAtual, porQue, situacaoProjeto } from '../lib/arvore'
import { listaCartoes } from '../lib/etapas'
import { ehDoTime } from '../lib/etapaTime'
import { SEM_OBJETIVO } from '../lib/arvore'
import type { ProjetoG } from '../lib/gestao'
import type { Membro, Reuniao } from '../lib/modelo'
import { JanelaCentral } from './CentralCaminho'
import type { ItemCena } from './inicio/CenaDados'
import { CenaDaCentral, itemDoProjeto, useCenaDaAba } from './inicio/CenaMetas'
import type { ReactNode } from 'react'
import { Ajuda } from './Ajuda'
import { ReunioesDaMeta } from './ApresDaReuniao'
import { IndiceDaMeta } from './IndiceDaMeta'
import { daMeta } from '../lib/apresReuniao'

const longa = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
const plural = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`

/** "3 fotos e 1 relatório": tudo o que foi anexado ao projeto, nas etapas e nas novidades. */
export function provasDe(x: ProjetoG) {
  const l = [...Object.values(x.i.registros ?? {}).flatMap((r) => r.anexos ?? []), ...listaCartoes(x.i.etapas).flatMap((c) => c.etapas.flatMap((e) => [...Object.values(e.notas ?? {}).flatMap((n) => n.anexos ?? []), ...(e.feito?.prova?.anexos ?? [])]))]
  const unicos = [...new Map(l.map((a) => [a.url, a])).values()], fotos = unicos.filter((a) => a.tipo?.startsWith('image/'))
  return { fotos, docs: unicos.filter((a) => !a.tipo?.startsWith('image/')), texto: unicos.length ? [fotos.length && plural(fotos.length, 'foto', 'fotos'), unicos.length - fotos.length && plural(unicos.length - fotos.length, 'arquivo', 'arquivos')].filter(Boolean).join(' e ') : 'Nenhuma ainda' }
}

export function CentralProjeto({ x, eu, reunioes, ir, maisPesa, painel }: { x: ProjetoG; eu: Membro; reunioes: Reuniao[]; ir: (h: string) => void; /** é o que mais segura a meta */ maisPesa: boolean; /** todas as ações e detalhes de sempre */ painel: ReactNode }) {
  const agora = Date.now(), s = situacaoProjeto(x, agora), fases = fasesNoTempo(x, agora), parado = diasSemNovidade(x, agora), pq = porQue(x, agora), fase = faseAtual(x), prox = fase?.etapas.find((e) => !e.feito)
  const provas = provasDe(x), entregue = s.t === 'Entregue'
  const reuniao = reunioes.filter((r) => r.status !== 'encerrada' && r.quando > agora && (r.meta === x.plano.id || (!r.meta && /monitoramento/i.test(r.assunto)))).sort((a, b) => a.quando - b.quando)[0]
  const [mais, setMais] = useState(false), [pondo, setPondo] = useState(false), [aviso, setAviso] = useState('')
  const atual = fases.findIndex((f) => f.e !== 'pronta')
  const comMeta = x.plano.id !== SEM_OBJETIVO, minhas = comMeta ? daMeta(reunioes, x.plano.id) : [], serie = x.i.indice, [ver, setVer] = useState<'reunioes' | 'indice' | null>(null)
  const linhas: [string, ReactNode][] = [
    ['Próxima etapa', entregue ? 'Tudo entregue' : prox?.texto ?? (ehDoTime(x.i) ? 'A equipe vai definir' : 'As etapas estão sendo criadas')], ['Provas enviadas', provas.texto],
    ['Próxima reunião', reuniao ? <button type="button" className="gs-link" onClick={() => ir('#reuniao/' + reuniao.id)}>{longa(reuniao.quando)}</button> : 'Nenhuma marcada'],
    ...(comMeta ? [['Reuniões e apresentações', <button type="button" className="gs-link" onClick={() => setVer('reunioes')}>{minhas.length ? `Ver ${minhas.length === 1 ? 'a reunião' : `as ${minhas.length} reuniões`}` : 'Ainda não houve'}</button>] as [string, ReactNode]] : []),
    ...(serie ? [['Número da meta', <button type="button" className="gs-link" onClick={() => setVer('indice')}>Ver a linha do tempo</button>] as [string, ReactNode]] : []),
    ['Veio de', x.i.plano?.veio === 'sugestao' ? 'Sugestão do Nosso Time, aprovada' : x.i.criador_nome ? `Criado por ${x.i.criador_nome}` : 'Criado pela equipe'], ['Quem encerra', 'Só o chefe'],
  ]
  // dono 27/12: no projeto com equipe, foto e documento só entram na tarefa da etapa; o botão leva para lá
  const botaoProva = (cl: string) => ehDoTime(x.i) ? <button type="button" className={cl} onClick={() => ir(rotaItem(x.i))}><Icone n="equipe" t={17} />Ver a etapa<Ajuda chave="g8-etapa-ver" /></button> : <button type="button" className={cl} onClick={() => setPondo(true)}><Icone n="camera" t={17} />Colocar foto ou relatório</button>
  const { cena, verTudo, volta } = useCenaDaAba()
  const TOM_FASE = { pronta: 'bom', andando: '', atrasada: 'ruim', depois: '' } as const, cartoes = listaCartoes(x.i.etapas).filter((c) => c.etapas.length)
  const janelas = <>
      {mais && <JanelaCentral larga titulo={x.i.titulo} fechar={() => setMais(false)}>{painel}</JanelaCentral>}
      {ver && <JanelaCentral larga titulo={ver === 'reunioes' ? x.plano.objetivo : 'O número da meta'} fechar={() => setVer(null)}>{ver === 'reunioes' ? <ReunioesDaMeta reunioes={reunioes} pid={x.plano.id} eu={eu} ir={ir} /> : <IndiceDaMeta item={x.i} eu={eu} />}</JanelaCentral>}
      {pondo && <PorProva x={x} eu={eu} abrir={() => ir(rotaItem(x.i))} fechar={(t) => { setPondo(false); if (t) setAviso(t) }} />}
  </>
  if (cena) return <>
    <CenaDaCentral vista={cena} chave={'projeto|' + x.i.id} agir={(i) => (i.k === x.i.id ? setMais(true) : ir(rotaItem(x.i)))}
      itens={[{ ...itemDoProjeto(x), nome: 'Feito até hoje', acao: 'Cobrar, prazo e mais' }, ...fases.map((f, k): ItemCena => ({ k: 'f' + k, nome: f.titulo, valor: `${cartoes[k]?.feitas ?? 0} de ${cartoes[k]?.etapas.length ?? 0}`, tom: TOM_FASE[f.e], seta: '', acao: 'Abrir as etapas', detalhe: f.e === 'pronta' ? 'Fase pronta' : f.e === 'atrasada' ? 'Passou da hora de terminar' : f.e === 'andando' ? 'É a fase de agora' : 'Vem depois' }))]}
      extra={() => (!entregue ? botaoProva('ini-bt') : null)}>
      {aviso && <span role="status">{aviso}</span>}
      {reuniao && <button type="button" onClick={() => ir('#reuniao/' + reuniao.id)}>Próxima reunião, {longa(reuniao.quando)}</button>}
      <button type="button" onClick={() => setMais(true)}>Cobrar, prazo e mais</button>
      {comMeta && <button type="button" onClick={() => setVer('reunioes')}>Reuniões e apresentações</button>}
      {serie && <button type="button" onClick={() => setVer('indice')}>Número da meta</button>}
      <button type="button" onClick={verTudo}>Ver tudo do projeto</button>
    </CenaDaCentral>
    {janelas}
  </>
  return (
    <div className={'gv-proj gv-dentro e-' + s.e}>
      {volta}
      <div className="gv-proj-topo"><p>{x.i.responsavel_nome ? `${x.i.responsavel_nome} cuida.` : 'Ainda sem responsável.'} Prazo: {longa(x.i.prazo)}.{x.i.local ? ` ${x.i.local}.` : ''} {s.e !== 'bom' && <b>{s.t}.</b>}</p>
        <span>{aviso && <em role="status">{aviso}</em>}<button type="button" className="gs-sec" onClick={() => setMais(true)}>Cobrar, prazo e mais</button>{!entregue && botaoProva('gs-prim')}</span></div>
      {fases.length > 0 ? <ol className="gv-fases" style={{ '--n': fases.length } as CSSProperties}>{fases.map((f, k) => { const trava = k === atual && parado > 7 && s.e !== 'bom', c = f.e === 'pronta' ? 'pronta' : k === atual ? (trava ? 'trava' : 'agora') : 'depois'; return (
        <li key={k} className={c} style={{ '--i': k } as CSSProperties}>{k < fases.length - 1 && (f.e === 'pronta' ? <i className="gv-fita" /> : <s className="gv-pontos" />)}<span className="no">{f.e === 'pronta' ? <Icone n="ok" t={24} /> : trava ? <Icone n="pausa" t={24} /> : <b>{k + 1}</b>}</span><strong>{f.titulo}</strong><small>{f.e === 'pronta' ? 'pronta' : trava ? `parada há ${parado} dias` : k === atual ? 'andando' : 'depois'}</small></li>) })}</ol>
        : <p className="gs-mut gv-semfases">As fases deste projeto ainda não foram criadas. Abra o projeto para escrever as etapas.</p>}
      <div className="gv-proj-pe">
        <div><strong className="gv-pct">{x.l.feito}%</strong><p>{pq.causa}{pq.seNada && <span>{maisPesa ? ' É este projeto que mais segura a meta.' : ` ${pq.seNada}`}</span>}</p>
          {provas.fotos.length > 0 && <div className="gv-fotos">{provas.fotos.slice(-4).map((a) => <a key={a.url} href={a.url} target="_blank" rel="noreferrer" onClick={noToque(() => abrirNaFoto('Fotos do projeto', [filmeDoComando(x.i)], a.url))}><img src={a.url} alt={a.nome || `Foto de ${x.i.titulo}`} loading="lazy" /></a>)}</div>}</div>
        <dl>{linhas.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
      </div>
      {janelas}
    </div>
  )
}

/** Foto, relatório ou resultado direto da Central. Para marcar uma etapa como feita, abre o projeto. */
function PorProva({ x, eu, abrir, fechar }: { x: ProjetoG; eu: Membro; abrir: () => void; fechar: (aviso?: string) => void }) {
  const [texto, setTexto] = useState(''), [arq, setArq] = useState<File[]>([]), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  const enviar = async () => { setOcupado(true); setErro(''); try { const pasta = `itens/${x.i.id}`; await comentar(x.i, eu, texto.trim() || 'Arquivo enviado pela Central.', await Promise.all(arq.map((f) => enviarArquivo(pasta, f)))); fechar('Guardado no projeto.') } catch (e) { setErro((e as Error).message || 'Não deu para enviar agora.'); setOcupado(false) } }
  return (
    <JanelaCentral titulo="Colocar foto, relatório ou resultado" fechar={() => fechar()}>
      <div className="ca-fazer">
        <label><b>O que aconteceu</b><textarea rows={3} value={texto} maxLength={1000} placeholder="Escreva o resultado em uma frase" onChange={(e) => setTexto(e.target.value)} disabled={ocupado} /></label>
        <input ref={campo} type="file" multiple hidden accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx" onChange={(e) => { setArq([...arq, ...(e.target.files ?? [])]); e.target.value = '' }} />
        <div className="ca-acoes"><button type="button" className="gs-sec" onClick={() => campo.current?.click()} disabled={ocupado}><Icone n="clipe" t={16} />Escolher arquivos</button>{arq.map((f, k) => <span key={k} className="gv-arq">{f.name}<button type="button" aria-label={`Tirar ${f.name}`} onClick={() => setArq(arq.filter((_, i) => i !== k))}><Icone n="fechar" t={13} /></button></span>)}</div>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="ca-acoes"><button type="button" className="gs-prim" disabled={ocupado || (!texto.trim() && !arq.length)} aria-busy={ocupado} onClick={() => void enviar()}>{ocupado ? 'Enviando…' : 'Guardar no projeto'}<Ajuda chave="g6-projeto-prova" /></button><button type="button" className="gs-link" onClick={abrir}>Marcar uma etapa como feita</button></div>
      </div>
    </JanelaCentral>
  )
}
