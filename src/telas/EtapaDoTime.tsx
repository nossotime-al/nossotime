/*
 * A etapa com as tarefas de cada responsável (dono 27/12 13h18; modelo A escolhido 17h07: "uma estrada por pessoa"). Cada pessoa tem a sua
 * estrada, cada tarefa é uma parada e o portão da direita só abre quando todos chegam. Foto e documento ficam dentro da tarefa, nunca soltos.
 * Serve na Central (a cena inteira) e no projeto aberto (tela grande e celular): com pouco espaço a estrada vira uma lista por pessoa.
 */
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import { concluirEtapa, desfazerEtapa, mudarTextoEtapa, tirarEtapa } from '../lib/dados'
import { anotarTarefa, aprovarProposta, comecarEtapa, comecarSozinho, definirEmReuniao, dizerIdeia, dizerQueTerminou, maisUmaEtapa, montarProposta, mudarProposta, naoAprovar, porTarefas, trocarIntegrante, usarAta, voltarASugestao } from '../lib/etapaDados'
import { jaResolvemos, levarSugestao, tirarSugestao } from '../lib/analiseDados'
import { sugestoesAbertas, type Sugestao } from '../lib/analiseMeta'
import { EQUIPE, etapaDeAgora, etapasDoTime, faltaAprovar, fraseDaEtapa, genteDo, lerTarefas, MAX_TAREFAS, montarSozinho, nomesCurtos, passouATodos, tarefasDoTexto, type EtapaT, type Faixa, type Pessoinha } from '../lib/etapaTime'
import { MIN_PROVA, type EtapaV } from '../lib/etapas'
import { posicao } from '../lib/posicao'
import { fechado, type Item, type Membro } from '../lib/modelo'
import { ondeTrabalha } from '../lib/responsaveis'
import { Anexos, EscolherArquivos, useAcao } from '../ui'
import { Ajuda } from './Ajuda'
import { BuscaPessoa } from './BuscaPessoa'
import { usePessoasDoProjeto } from './Responsaveis'
import { faltaQuemAlimenta } from '../lib/indiceMeta'
import { IndiceDaMeta, PedirQuemAlimenta } from './IndiceDaMeta'
import { PorCima, useTelaFixa } from './TelaFixa'
import './etapa-do-time.css'

type Aberta = { q: 'concluir' | 'anotar' | 'tarefa'; id?: string } | { q: 'por' | 'trocar' | 'ideia' | 'texto' | 'nao' | 'reuniao' | 'terminou' | 'sugestoes' }
const quando = (t: number) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const conta = (n: number, t: number) => `${n} de ${t} ${t === 1 ? 'tarefa' : 'tarefas'}`
/** O número da tarefa se repete de uma etapa para outra: a chave junta as duas. */
const chave = (t: Pick<EtapaV, 'id' | 'cartao'>) => `${t.cartao}/${t.id}`
/** Na Central nada rola: com muita gente, a estrada mostra um grupo por vez. */
const POR_VEZ = 5

export function Janela({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: ReactNode }) {
  const fixa = useTelaFixa(), caixa = useRef<HTMLDivElement>(null), f = useRef(fechar)
  f.current = fechar
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    caixa.current?.focus()
    const k = (e: KeyboardEvent) => { const js = document.querySelectorAll('[aria-modal="true"]'); if (e.key === 'Escape' && js[js.length - 1] === caixa.current) { e.stopPropagation(); f.current() } }
    addEventListener('keydown', k, true)
    return () => { removeEventListener('keydown', k, true); antes?.focus?.() }
  }, [])
  const dentro = <div className="ep-fundo" onClick={fechar}><div className="gs-janela ep-janela" role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} ref={caixa} onClick={(e) => e.stopPropagation()}>
    <header><h3>{titulo}</h3><button type="button" className="ep-x" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></header>{children}
  </div></div>
  return fixa ? <PorCima>{dentro}</PorCima> : createPortal(dentro, document.body)
}

/** Uma estrada: as paradas feitas vêm primeiro, para a faixa acender até onde a pessoa chegou. */
function Estrada({ f, eu, tocar, vazio }: { f: Faixa; eu: string; tocar: (t: EtapaV) => void; vazio: string }) {
  const l = [...f.tarefas].sort((a, b) => Number(Boolean(b.feito)) - Number(Boolean(a.feito)) || (a.feito?.em ?? a.ordem) - (b.feito?.em ?? b.ordem))
  return (
    <li className={'ep-faixa' + (f.tudo ? ' tudo' : '') + (f.id === eu ? ' eu' : '')}>
      <div className="ep-quem"><b>{f.nome}</b><small>{f.tarefas.length ? conta(f.feitas, f.tarefas.length) : 'sem tarefa ainda'}</small></div>
      <div className="ep-via" style={{ '--p': f.tudo ? 1 : f.feitas ? (f.feitas - 0.5) / l.length : 0 } as CSSProperties}>
        <i className="ep-pista" aria-hidden="true"><i /></i>
        {l.length ? <ol>{l.map((t) => { const n = Object.keys(t.notas ?? {}).length; return (
          <li key={t.id}><button type="button" className={t.feito ? 'feita' : ''} onClick={() => tocar(t)}><span>{t.texto}{n > 0 && !t.feito && <em>{n === 1 ? '1 registro' : `${n} registros`}</em>}</span><i aria-hidden="true">{t.feito && <Icone n="ok" t={18} />}</i><small className="ep-so">{t.feito ? 'Concluída' : 'Falta concluir'}</small></button></li>) })}</ol>
          : <p className="ep-vazio">{vazio}</p>}
      </div>
    </li>
  )
}
/** Na próxima etapa cada estrada leva o texto da pessoa e acende quando ela aprova. */
function EstradaNova({ p, linhas, aceso, diz, eu }: { p: Pessoinha; linhas: string[]; aceso: boolean; diz: string; eu: string }) {
  return (
    <li className={'ep-faixa nova' + (aceso ? ' tudo' : '') + (p.id === eu ? ' eu' : '')}>
      <div className="ep-quem"><b>{p.nome}</b><small>{diz}</small></div>
      <div className="ep-via" style={{ '--p': aceso ? 1 : 0 } as CSSProperties}>
        {linhas.length > 0 && <ul className="ep-textos">{linhas.map((t, k) => <li key={k}>{t}</li>)}</ul>}
        <i className="ep-pista" aria-hidden="true"><i /></i>
      </div>
    </li>
  )
}

export function EtapaDoTime({ item, eu, membros, manda, voltar, rotuloVoltar = 'Voltar' }: { item: Item; eu: Membro; membros: Membro[]; /** quem criou, o chefe da pasta e o ADM */ manda: boolean; voltar?: () => void; rotuloVoltar?: string }) {
  const fixa = useTelaFixa(), { ocupado, executar, Mensagens } = useAcao(), [aberta, setAberta] = useState<Aberta | null>(null), [vista, setVista] = useState(''), [grupo, setGrupo] = useState(0), titulo = useId()
  const gente = genteDo(item), souUm = gente.some((p) => p.id === eu.id), vivo = !fechado(item), etapas = etapasDoTime(item), agora = etapaDeAgora(etapas), p = item.proxima, so = gente.length === 1
  const semQuem = vivo && faltaQuemAlimenta(item)
  const mostra = etapas.find((e) => e.id === vista) ?? agora
  const fechar = () => setAberta(null), fazer = (f: () => Promise<unknown>) => void executar(async () => { await f(); fechar() })
  const sugestoes = vivo ? sugestoesAbertas(item.sugestoes) : []
  // dois aprovaram no mesmo instante: quem abrir a tela com todos os aprovos começa a etapa (o nome dela sai da versão, nunca duas)
  const comecou = useRef(0), pronta = vivo && souUm && !agora && Boolean(p?.titulo) && !(semQuem && !etapas.length) && p?.jeito === 'sugestao' && passouATodos(p, gente)
  useEffect(() => { if (pronta && p?.versao && comecou.current !== p.versao) { comecou.current = p.versao; void comecarEtapa(item, eu, p).catch(() => undefined) } }, [pronta, p?.versao]) // eslint-disable-line react-hooks/exhaustive-deps

  const nav = (etapas.length > 0 && (etapas.length > 1 || !agora)) && <nav className="ep-passos" aria-label="Etapas do projeto">
    {etapas.slice(-8).map((e) => <button key={e.id} type="button" aria-pressed={mostra?.id === e.id} className={e.pronta ? 'feita' : ''} aria-label={`Etapa ${e.n}: ${e.titulo}${e.pronta ? ', concluída' : ''}`} title={e.titulo} onClick={() => { setVista(e.id); setGrupo(0) }}>{e.pronta ? <Icone n="ok" t={14} /> : null}Etapa {e.n}</button>)}
    {!agora && vivo && <button type="button" aria-pressed={!mostra} onClick={() => { setVista(''); setGrupo(0) }}>{item.etapas?.fim ? 'Situação' : 'Próxima'}</button>}
  </nav>
  const topo = (t: string, sub: string) => <header className="ep-topo">
    {voltar && <button type="button" className="ep-link ep-volta" onClick={voltar}>‹ {rotuloVoltar}</button>}
    <div className="ep-linha">{/* não é h2: o cartão do painel encolhe todo h2 que mora dentro dele */}<div role="heading" aria-level={2} className="ep-h" id={titulo}>{t}</div>{nav}</div><p>{sub}</p>
    {sugestoes.length > 0 && <button type="button" className="ep-sug" onClick={() => setAberta({ q: 'sugestoes' })}><Icone n="ia" t={17} /><span><b>{sugestoes.length === 1 ? 'Uma sugestão' : `${sugestoes.length} sugestões`} para o projeto</b><small>{sugestoes[0].texto}</small></span><em>Ver</em></button>}
  </header>
  // a minha estrada vem primeiro
  const dividir = <T extends { id: string }>(todos: T[]) => { const l = [...todos].sort((a, b) => Number(b.id === eu.id) - Number(a.id === eu.id)); return (fixa && l.length > POR_VEZ ? l.slice((grupo * POR_VEZ) % l.length, ((grupo * POR_VEZ) % l.length) + POR_VEZ) : l) }
  const maisGente = (n: number) => fixa && n > POR_VEZ && <button type="button" className="ep-link" onClick={() => setGrupo((grupo + 1) % Math.ceil(n / POR_VEZ))}>Ver mais pessoas ({grupo + 1} de {Math.ceil(n / POR_VEZ)})</button>
  const portao = (a: string, b: string, abre = false) => <div className={'ep-portao' + (abre ? ' abre' : '')}><i aria-hidden="true" /><div><b>{a}</b><small>{b}</small></div></div>
  const trocar = manda && vivo && gente.length > 0 && <button type="button" className="ep-link" onClick={() => setAberta({ q: 'trocar' })}>Trocar integrante<Ajuda chave="g8-etapa-trocar" /></button>

  let corpo: ReactNode
  if (mostra) corpo = deAgora(mostra)
  else if (item.etapas?.fim) corpo = <>
    {topo('As etapas terminaram', `${item.etapas.fim.nome} avisou em ${quando(item.etapas.fim.em)}. O chefe confere e encerra o projeto.`)}
    {vivo && (manda || souUm) && <footer className="ep-acoes"><button type="button" className="ep-bt" disabled={ocupado} onClick={() => fazer(() => maisUmaEtapa(item))}>Fazer mais uma etapa<Ajuda chave="g8-etapa-mais-uma" /></button></footer>}
  </>
  else if (!vivo) corpo = topo('Etapas do projeto', etapas.length ? 'O projeto foi encerrado. Toque numa etapa para ver o que foi feito.' : 'O projeto foi encerrado sem etapas.')
  else corpo = daProxima()

  function deAgora(e: EtapaT) {
    const minha = e.faixas.find((f) => f.id === eu.id) ?? (souUm ? e.faixas.find((f) => f.id === EQUIPE) : undefined), abertas = minha?.tarefas.filter((t) => !t.feito) ?? [], mexe = vivo && !e.pronta && souUm
    const frase = `${voltar ? `${item.titulo}, etapa ${e.n}. ` : ''}${fraseDaEtapa(e, eu.id)}${e.origem?.jeito === 'reuniao' ? ' Definida em reunião.' : ''}`
    return <>
      {topo(e.titulo === 'Etapas' ? `Etapa ${e.n}` : e.titulo, frase)}
      <div className="ep-cena"><ol className="ep-faixas">{dividir(e.faixas).map((f) => <Estrada key={f.id || 'equipe'} f={f} eu={eu.id} tocar={(t) => setAberta({ q: 'tarefa', id: chave(t) })} vazio={f.id === eu.id ? 'Ponha aqui as suas tarefas' : 'Ainda vai pôr as tarefas'} />)}</ol>
        {e.pronta ? portao('Portão aberto', e.origem ? `começou em ${new Date(e.origem.em).toLocaleDateString('pt-BR')}` : 'etapa concluída', true) : portao(`Etapa ${e.n + 1}`, 'abre sozinha')}</div>
      <footer className="ep-acoes">
        {mexe && (abertas.length ? <>
          <button type="button" className="ep-bt cheio" onClick={() => setAberta({ q: 'concluir' })}><Icone n="ok" t={18} />Concluir minha tarefa<Ajuda chave="g8-etapa-concluir" /></button>
          <button type="button" className="ep-bt" onClick={() => setAberta({ q: 'anotar' })}><Icone n="clipe" t={18} />Escrever ou anexar<Ajuda chave="g8-etapa-anotar" /></button></>
          : null)}
        {mexe && <button type="button" className={abertas.length || minha?.tarefas.length ? 'ep-link' : 'ep-bt cheio'} onClick={() => setAberta({ q: 'por' })}>{abertas.length || minha?.tarefas.length ? 'Mais uma tarefa' : <><Icone n="mais" t={18} />Pôr as minhas tarefas</>}<Ajuda chave="g8-etapa-por" /></button>}
        {maisGente(e.faixas.length)}{!e.pronta && trocar}
      </footer>
    </>
  }

  function daProxima() {
    const n = etapas.length + 1, nome = n === 1 ? 'Primeira etapa' : 'Próxima etapa', mexe = souUm || manda, minhaIdeia = p?.ideias?.[eu.id]?.texto
    if (!gente.length) return topo(nome, 'Escolha primeiro os responsáveis pelo projeto. Eles põem as etapas e as tarefas.')
    // dono 28/12: meta que o Nosso Time não mede só começa a primeira etapa com quem alimenta o índice
    if (n === 1 && semQuem) return <>{topo(nome, 'Antes de começar, falta uma escolha da equipe.')}<PedirQuemAlimenta item={item} eu={eu} /></>
    const terminou = etapas.length > 0 && mexe && <button type="button" className="ep-link" onClick={() => setAberta({ q: 'terminou' })}>O projeto terminou</button>
    const reuniao = mexe && !so && <button type="button" className="ep-bt" onClick={() => setAberta({ q: 'reuniao' })}><Icone n="reunioes" t={18} />Definir em reunião<Ajuda chave="g8-etapa-reuniao" /></button>
    if (p?.titulo) {
      const l = lerTarefas(p), faltam = faltaAprovar(p, gente), daAta = p.jeito === 'reuniao', eu_ = souUm && !daAta && faltam.some((g) => g.id === eu.id)
      return <>
        {topo(`${nome}: ${p.titulo}`, daAta ? 'Escrita com o que ficou na ata. Confira, mude o que quiser e comece.' : p.nao ? `${p.nao.nome} não aprovou: ${p.nao.motivo}` : `O Nosso Time montou com o que cada um escreveu. Vale quando ${gente.length === 2 ? 'os dois' : 'todos'} aprovarem.`)}
        <div className="ep-cena"><ol className="ep-faixas">{dividir(gente).map((g) => { const ok = daAta || !faltam.some((f) => f.id === g.id); return <EstradaNova key={g.id} p={g} eu={eu.id} aceso={ok} diz={daAta ? 'pela ata' : ok ? 'aprovou' : p.nao?.uid === g.id ? 'pediu mudança' : 'falta aprovar'} linhas={l.filter((t) => t.de === g.id).map((t) => t.texto)} /> })}</ol>
          {daAta ? portao(`Etapa ${n}`, 'pronta para começar') : portao(`${gente.length - faltam.length} de ${gente.length}`, gente.length - faltam.length === 1 ? 'aprovou' : 'aprovaram')}</div>
        <footer className="ep-acoes">
          {daAta && mexe && <button type="button" className="ep-bt cheio" disabled={ocupado} onClick={() => fazer(() => comecarEtapa(item, eu, p))}><Icone n="play" t={18} />Começar a etapa<Ajuda chave="g8-etapa-comecar" /></button>}
          {eu_ && <button type="button" className="ep-bt cheio" disabled={ocupado} onClick={() => fazer(() => aprovarProposta(item, eu))}><Icone n="ok" t={18} />Aprovar a etapa<Ajuda chave="g8-etapa-aprovar" /></button>}
          {mexe && <button type="button" className="ep-bt" onClick={() => setAberta({ q: 'texto' })}><Icone n="lapis" t={18} />Mudar<Ajuda chave="g8-etapa-mudar" /></button>}
          {!daAta && reuniao}{maisGente(gente.length)}
          {souUm && !daAta && <button type="button" className="ep-link" onClick={() => setAberta({ q: 'nao' })}>Não aprovo<Ajuda chave="g8-etapa-nao" /></button>}{!souUm && trocar}
        </footer>
      </>
    }
    if (p?.jeito === 'reuniao') return <>
      {topo(nome, 'Será definida em reunião. Quando a ata for enviada, o Nosso Time escreve a etapa com o que ficou decidido.')}
      <footer className="ep-acoes">
        {mexe && <><button type="button" className="ep-bt cheio" disabled={ocupado} aria-busy={ocupado} onClick={() => fazer(() => usarAta(item))}><Icone n="documento" t={18} />{ocupado ? 'Lendo a ata…' : 'Usar a ata'}<Ajuda chave="g8-etapa-ata" /></button>
          <button type="button" className="ep-bt" onClick={() => setAberta({ q: 'texto' })}><Icone n="lapis" t={18} />Escrever eu mesmo<Ajuda chave="g8-etapa-mudar" /></button>
          <button type="button" className="ep-link" disabled={ocupado} onClick={() => fazer(() => voltarASugestao(item))}>Não vai ter reunião</button></>}
        {trocar}
      </footer>
    </>
    const disseram = gente.filter((g) => p?.ideias?.[g.id]), faltam = gente.filter((g) => !p?.ideias?.[g.id])
    if (so) return <>
      {topo(nome, souUm ? 'Escreva o nome da etapa e as tarefas que você vai fazer.' : `${gente[0].nome} vai escrever a etapa e as tarefas.`)}
      <footer className="ep-acoes">{mexe && <button type="button" className="ep-bt cheio" onClick={() => setAberta({ q: 'texto' })}><Icone n="lapis" t={18} />Escrever a etapa<Ajuda chave="g8-etapa-mudar" /></button>}{trocar}{terminou}</footer>
    </>
    return <>
      {topo(nome, faltam.length ? `Cada um diz o que vai fazer. O Nosso Time junta tudo e escreve a etapa. ${disseram.length ? `Falta ${nomesCurtos(faltam)}.` : ''}` : 'Todos já disseram. Agora é montar a etapa.')}
      <div className="ep-cena"><ol className="ep-faixas">{dividir(gente).map((g) => <EstradaNova key={g.id} p={g} eu={eu.id} aceso={Boolean(p?.ideias?.[g.id])} diz={p?.ideias?.[g.id] ? 'já disse' : 'ainda vai dizer'} linhas={tarefasDoTexto(p?.ideias?.[g.id]?.texto ?? '').slice(0, 3)} />)}</ol>{portao(`${disseram.length} de ${gente.length}`, disseram.length === 1 ? 'já disse' : 'já disseram')}</div>
      <footer className="ep-acoes">
        {souUm && <button type="button" className={'ep-bt' + (minhaIdeia ? '' : ' cheio')} onClick={() => setAberta({ q: 'ideia' })}><Icone n="lapis" t={18} />{minhaIdeia ? 'Mudar o que eu disse' : 'Dizer o que vou fazer'}<Ajuda chave="g8-etapa-ideia" /></button>}
        {mexe && !faltam.length && <button type="button" className="ep-bt cheio" disabled={ocupado} aria-busy={ocupado} onClick={() => fazer(() => montarProposta(item, eu))}>{ocupado ? 'Montando…' : 'Montar a etapa'}<Ajuda chave="g8-etapa-montar" /></button>}
        {reuniao}{maisGente(gente.length)}{trocar}{terminou}
      </footer>
    </>
  }

  const alvo = aberta && 'id' in aberta ? etapas.flatMap((e) => e.faixas.flatMap((f) => f.tarefas.map((t) => ({ t, f, e })))).find((x) => chave(x.t) === aberta.id) : undefined
  const minhas = (agora?.faixas ?? []).filter((f) => f.id === eu.id || (f.id === EQUIPE && souUm)).flatMap((f) => f.tarefas).filter((t) => !t.feito)
  const comum = { item, eu, ocupado, fechar, fazer }
  return (
    <section className="bloco et ep" aria-labelledby={titulo}>
      {corpo}{!(semQuem && !etapas.length) && <IndiceDaMeta item={item} eu={eu} curto />}<Mensagens />
      {aberta?.q === 'tarefa' && alvo && <Janela titulo={alvo.t.texto} fechar={fechar}><VerTarefa {...comum} {...alvo} minha={vivo && !alvo.e.pronta && souUm && (alvo.f.id === eu.id || alvo.f.id === EQUIPE)} manda={vivo && manda} abrir={(q) => setAberta({ q, id: chave(alvo.t) })} /></Janela>}
      {(aberta?.q === 'concluir' || aberta?.q === 'anotar') && minhas.length > 0 && <Janela titulo={aberta.q === 'concluir' ? 'Concluir a tarefa' : 'Escrever ou anexar'} fechar={fechar}><Alimentar {...comum} tarefas={minhas} comeca={aberta.id} concluir={aberta.q === 'concluir'} /></Janela>}
      {aberta?.q === 'por' && agora && <Janela titulo="As minhas tarefas" fechar={fechar}><UmTexto {...comum} rotulo="Uma tarefa por linha" dica={`Escreva o que você vai fazer nesta etapa, até ${MAX_TAREFAS} de cada vez.`} botao="Pôr na etapa" min={3} gravar={(t) => porTarefas(item, eu, agora.id, t)} /></Janela>}
      {aberta?.q === 'ideia' && <Janela titulo="O que você vai fazer?" fechar={fechar}><UmTexto {...comum} rotulo="Na próxima etapa eu vou" comeca={p?.ideias?.[eu.id]?.texto} dica="Escreva do seu jeito. O Nosso Time transforma em tarefas e você confere antes de valer." botao={ocupado ? 'Guardando…' : 'Guardar'} min={3} gravar={(t) => dizerIdeia(item, eu, t)} /></Janela>}
      {aberta?.q === 'nao' && <Janela titulo="Não aprovo" fechar={fechar}><UmTexto {...comum} rotulo="O que precisa mudar?" dica="Todos leem o seu motivo. Quem quiser muda o texto e pede o aprovo de novo." botao="Enviar" min={MIN_PROVA} gravar={(t) => naoAprovar(item, eu, t)} /></Janela>}
      {aberta?.q === 'texto' && <Janela titulo={so ? 'A etapa' : 'Mudar a etapa'} fechar={fechar}><EscreverEtapa {...comum} gente={gente} /></Janela>}
      {aberta?.q === 'reuniao' && <Janela titulo="Definir em reunião" fechar={fechar}><MarcarReuniao {...comum} membros={membros} /></Janela>}
      {aberta?.q === 'trocar' && <Janela titulo="Trocar integrante" fechar={fechar}><Trocar {...comum} membros={membros} gente={gente} /></Janela>}
      {aberta?.q === 'sugestoes' && <Janela titulo="Sugestões para o projeto" fechar={fechar}>{sugestoes.length ? <Sugestoes {...comum} l={sugestoes} souUm={souUm} manda={manda} cartao={agora?.id} /> : <p>Todas as sugestões já foram vistas.</p>}</Janela>}
      {aberta?.q === 'terminou' && <Janela titulo="O projeto terminou?" fechar={fechar}><p>Todas as etapas ficam no histórico e o chefe recebe o aviso para encerrar.</p><div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado} onClick={() => fazer(() => dizerQueTerminou(item, eu))}>Sim, terminou<Ajuda chave="g8-etapa-terminou" /></button></div></Janela>}
    </section>
  )
}

type Comum = { item: Item; eu: Membro; ocupado: boolean; fechar: () => void; fazer: (f: () => Promise<unknown>) => void }
function UmTexto({ rotulo, dica, botao, min, comeca = '', gravar, ocupado, fazer }: Comum & { rotulo: string; dica: string; botao: string; min: number; comeca?: string; gravar: (t: string) => Promise<unknown> }) {
  const [t, setT] = useState(comeca)
  return <><label className="ep-campo">{rotulo}<textarea rows={4} maxLength={1000} value={t} autoFocus onChange={(e) => setT(e.target.value)} /></label><p className="ep-dica">{dica}</p>
    <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado || t.trim().length < min} aria-busy={ocupado} onClick={() => fazer(() => gravar(t))}>{botao}<Ajuda chave="g8-etapa-guardar" /></button></div></>
}
/** Escrever e anexar quantas vezes quiser; ou concluir, sempre com a justificativa. */
function Alimentar({ item, eu, tarefas, comeca, concluir, ocupado, fazer }: Comum & { tarefas: EtapaV[]; comeca?: string; concluir: boolean }) {
  const [id, setId] = useState(comeca ?? chave(tarefas[0])), [t, setT] = useState(''), [arqs, setArqs] = useState<File[]>([]), x = tarefas.find((y) => chave(y) === id) ?? tarefas[0]
  const falta = concluir ? t.trim().length < MIN_PROVA : !t.trim() && !arqs.length
  return <>
    {tarefas.length > 1 ? <div className="ep-escolha" role="radiogroup" aria-label="Qual tarefa?">{tarefas.map((y) => <button key={chave(y)} type="button" role="radio" aria-checked={y === x} onClick={() => setId(chave(y))}><i aria-hidden="true" />{y.texto}</button>)}</div> : <p className="ep-qual">{x.texto}</p>}
    <label className="ep-campo">{concluir ? 'Como você concluiu?' : 'O que aconteceu?'}<textarea rows={4} maxLength={2000} value={t} autoFocus onChange={(e) => setT(e.target.value)} /></label>
    <EscolherArquivos arquivos={arqs} mudar={setArqs} rotulo="Foto ou documento" />
    <p className="ep-dica">{concluir ? 'A tarefa só conclui com a explicação. A foto é opcional.' : 'Fica dentro desta tarefa. Pode voltar aqui quantas vezes quiser.'}</p>
    <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado || falta} aria-busy={ocupado} onClick={() => fazer(async () => (concluir ? concluirEtapa(item, eu, x, t, arqs, item.formato === 'obra' ? await posicao() : undefined) : anotarTarefa(item, eu, x, t, arqs)))}>{ocupado ? 'Enviando…' : concluir ? 'Concluir' : 'Guardar'}<Ajuda chave={concluir ? 'g8-etapa-concluir' : 'g8-etapa-anotar'} /></button></div>
  </>
}
function VerTarefa({ item, eu, t, f, e, minha, manda, abrir, ocupado, fazer }: Comum & { t: EtapaV; f: Faixa; e: EtapaT; minha: boolean; manda: boolean; abrir: (q: 'concluir' | 'anotar') => void }) {
  const [muda, setMuda] = useState<string | null>(null), notas = Object.values(t.notas ?? {}).sort((a, b) => a.em - b.em), ajusta = !t.feito && !e.pronta && (minha || manda)
  return <>
    <p className="ep-dica">{f.id ? `Tarefa de ${f.nome}` : 'Tarefa da equipe'}, etapa {e.n}. {t.feito ? `Concluída em ${quando(t.feito.em)}.` : 'Ainda não concluída.'}</p>
    {(notas.length > 0 || t.feito) && <ol className="ep-notas">
      {notas.map((n, k) => <li key={k}><small>{n.nome}, {quando(n.em)}</small>{n.texto && <p>{n.texto}</p>}<Anexos lista={n.anexos} titulo={t.texto} /></li>)}
      {t.feito && <li className="fim"><small>{t.feito.nome} concluiu, {quando(t.feito.em)}</small>{t.feito.prova?.texto && <p>{t.feito.prova.texto}</p>}<Anexos lista={t.feito.prova?.anexos} titulo={t.texto} /></li>}
    </ol>}
    {muda !== null && <><label className="ep-campo">Texto da tarefa<input value={muda} maxLength={200} autoFocus onChange={(x) => setMuda(x.target.value)} /></label>
      <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado || muda.trim().length < 3} onClick={() => fazer(() => mudarTextoEtapa(item, t, muda))}>Salvar<Ajuda chave="g8-etapa-guardar" /></button></div></>}
    {muda === null && <div className="ep-fim">
      {minha && !t.feito && <><button type="button" className="ep-bt cheio" onClick={() => abrir('concluir')}>Concluir<Ajuda chave="g8-etapa-concluir" /></button><button type="button" className="ep-bt" onClick={() => abrir('anotar')}>Escrever ou anexar<Ajuda chave="g8-etapa-anotar" /></button></>}
      {ajusta && <button type="button" className="ep-link" onClick={() => setMuda(t.texto)}>Mudar o texto</button>}
      {ajusta && !notas.length && <button type="button" className="ep-link" disabled={ocupado} onClick={() => fazer(() => tirarEtapa(item, t))}>Tirar a tarefa</button>}
      {t.feito && !e.pronta && (minha || manda) && <button type="button" className="ep-link" disabled={ocupado} onClick={() => fazer(() => desfazerEtapa(item, eu, t))}>Desfazer a conclusão</button>}
    </div>}
  </>
}
/** O que o chefe mandou da análise da meta (dono 27/12): todos veem; o responsável leva para as tarefas dele ou diz que já resolveu. */
function Sugestoes({ item, eu, l, souUm, manda, cartao, ocupado }: Comum & { l: (Sugestao & { id: string })[]; souUm: boolean; manda: boolean; cartao?: string }) {
  const { executar, Mensagens, ocupado: indo } = useAcao(), preso = ocupado || indo
  return <><ol className="ep-notas ep-sugs">{l.map((s) => <li key={s.id}><small>{s.nome}, {quando(s.em)}</small><p>{s.texto}</p><div className="ep-fim">
    {souUm && cartao && <button type="button" className="ep-bt" disabled={preso} onClick={() => void executar(() => levarSugestao(item, eu, s, cartao))}>Levar para as minhas tarefas<Ajuda chave="g8-sugestao-levar" /></button>}
    {souUm && <button type="button" className="ep-link" disabled={preso} onClick={() => void executar(() => jaResolvemos(item, eu, s.id))}>Já resolvemos</button>}
    {(manda || s.uid === eu.id) && <button type="button" className="ep-link" disabled={preso} onClick={() => void executar(() => tirarSugestao(item, s.id))}>Tirar</button>}
  </div></li>)}</ol>{souUm && !cartao && <p className="ep-dica">Use na próxima etapa: diga o que você vai fazer.</p>}<Mensagens /></>
}
/** O nome da etapa e as tarefas de cada um, uma por linha. Tudo o que veio pronto se muda aqui. */
function EscreverEtapa({ item, eu, gente, ocupado, fazer }: Comum & { gente: Pessoinha[] }) {
  const p = item.proxima, veio = p?.titulo ? lerTarefas(p) : montarSozinho(gente, p?.ideias).tarefas, so = gente.length === 1
  const [nome, setNome] = useState(p?.titulo ?? ''), [txt, setTxt] = useState<Record<string, string>>(() => Object.fromEntries(gente.map((g) => [g.id, veio.filter((t) => t.de === g.id).map((t) => t.texto).join('\n')])))
  const tarefas = gente.flatMap((g) => tarefasDoTexto(txt[g.id] ?? '').map((texto) => ({ de: g.id, texto }))), falta = nome.trim().length < 3 || gente.some((g) => !tarefas.some((t) => t.de === g.id))
  return <>
    <label className="ep-campo">Nome da etapa<input value={nome} maxLength={80} autoFocus onChange={(e) => setNome(e.target.value)} /></label>
    <div className="ep-cada">{gente.map((g) => <label key={g.id} className="ep-campo">{so ? 'Tarefas, uma por linha' : `${g.nome}, uma tarefa por linha`}<textarea rows={3} value={txt[g.id] ?? ''} onChange={(e) => setTxt({ ...txt, [g.id]: e.target.value })} /></label>)}</div>
    <p className="ep-dica">{so ? 'A etapa começa assim que você salvar.' : p?.jeito === 'reuniao' ? 'Vale o que foi decidido na reunião.' : 'Mudou o texto, todos aprovam de novo.'}</p>
    <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado || falta} aria-busy={ocupado} onClick={() => fazer(() => (so ? comecarSozinho(item, eu, nome, tarefas) : mudarProposta(item, eu, nome, tarefas)))}>{so ? 'Começar a etapa' : 'Salvar'}<Ajuda chave={so ? 'g8-etapa-comecar' : 'g8-etapa-guardar'} /></button></div>
  </>
}
function MarcarReuniao({ item, eu, membros, ocupado, fazer }: Comum & { membros: Membro[] }) {
  const [dia, setDia] = useState(''), [hora, setHora] = useState('09:00'), [local, setLocal] = useState(''), q = dia && hora ? new Date(`${dia}T${hora}`).getTime() : 0
  const deFora = genteDo(item).filter((g) => g.id !== eu.id && !membros.some((m) => m.id === g.id))
  return <>
    <div className="ep-dois"><label className="ep-campo">Dia<input type="date" value={dia} onChange={(e) => setDia(e.target.value)} /></label><label className="ep-campo">Hora<input type="time" value={hora} onChange={(e) => setHora(e.target.value)} /></label></div>
    <label className="ep-campo">Onde<input value={local} maxLength={120} placeholder="Sala, endereço ou vídeo" onChange={(e) => setLocal(e.target.value)} /></label>
    <p className="ep-dica">Os responsáveis são convidados. O que ficar na ata vira a próxima etapa, sem pedir o aprovo de cada um.{deFora.length ? ` ${nomesCurtos(deFora)}, de outra secretaria, ${deFora.length === 1 ? 'recebe' : 'recebem'} o aviso com o dia e a hora.` : ''}</p>
    <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado || !(q > Date.now())} onClick={() => fazer(() => definirEmReuniao(item, eu, q, local, membros))}>Marcar e convidar<Ajuda chave="g8-etapa-reuniao" /></button></div>
  </>
}
function Trocar({ item, eu, membros, gente, ocupado, fazer }: Comum & { membros: Membro[]; gente: Pessoinha[] }) {
  const pessoas = usePessoasDoProjeto(item, eu, membros).filter((m) => !gente.some((g) => g.id === m.id)), [sai, setSai] = useState(gente.length === 1 ? gente[0].id : ''), [entra, setEntra] = useState(''), quem = pessoas.find((m) => m.id === entra), s = gente.find((g) => g.id === sai)
  const herda = Object.values(item.etapas?.cartoes ?? {}).flatMap((c) => Object.values(c.etapas ?? {})).filter((t) => t.de === sai && !t.feito).length
  return <>
    <div className="ep-escolha" role="radiogroup" aria-label="Quem sai?"><span>Quem sai?</span>{gente.map((g) => <button key={g.id} type="button" role="radio" aria-checked={g.id === sai} onClick={() => setSai(g.id)}><i aria-hidden="true" />{g.nome}</button>)}</div>
    <div className="ep-campo"><span>Quem entra?</span><BuscaPessoa pessoas={pessoas.map((m) => ({ id: m.id, nome: m.nome, usuario: m.usuario, sub: ondeTrabalha(m) }))} valor={entra} escolher={setEntra} rotulo="Quem entra no lugar" vazio="Escreva o nome" trava={ocupado} /></div>
    {s && quem && <p className="ep-dica">{quem.nome} {herda ? `continua ${herda === 1 ? 'a tarefa aberta' : `as ${herda} tarefas abertas`} de ${s.nome}` : `entra no lugar de ${s.nome}`}. O que já foi concluído continua no nome de quem fez.</p>}
    <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado || !s || !quem} aria-busy={ocupado} onClick={() => fazer(() => trocarIntegrante(item, eu, sai, quem!))}>Trocar e avisar<Ajuda chave="g8-etapa-trocar" /></button></div>
  </>
}

/** O resumo ao lado do caminho: a etapa de agora e quanto falta para cada um. */
export function ResumoDaEtapa({ item, eu, abrir }: { item: Item; eu: Membro; abrir: () => void }) {
  const l = etapasDoTime(item), e = etapaDeAgora(l), p = item.proxima, gente = genteDo(item), passaram = l.filter((x) => x.pronta).length
  const cab = e ? { t: e.titulo === 'Etapas' ? `Etapa ${e.n}` : e.titulo, s: fraseDaEtapa(e, eu.id) } : item.etapas?.fim ? { t: 'As etapas terminaram', s: 'Falta o chefe encerrar o projeto.' } : p?.titulo ? { t: `Próxima: ${p.titulo}`, s: p.jeito === 'reuniao' ? 'Pronta para começar.' : `Falta aprovar: ${nomesCurtos(faltaAprovar(p, gente))}.` } : { t: l.length ? 'Próxima etapa' : 'Primeira etapa', s: p?.jeito === 'reuniao' ? 'Será definida em reunião.' : 'Cada responsável diz o que vai fazer.' }
  return (
    <div className="ep-resumo">
      <small>{e ? `Etapa ${e.n}` : 'Etapas'}{passaram > 0 ? `, ${passaram === 1 ? '1 já concluída' : `${passaram} já concluídas`}` : ''}</small><h3>{cab.t}</h3><p>{cab.s}</p>
      {e && <ol>{e.faixas.slice(0, 5).map((f) => <li key={f.id || 'equipe'} className={f.tudo ? 'tudo' : ''} style={{ '--p': f.tarefas.length ? f.feitas / f.tarefas.length : 0 } as CSSProperties}><span>{f.nome}</span><small>{f.tarefas.length ? conta(f.feitas, f.tarefas.length) : 'sem tarefa ainda'}</small><i aria-hidden="true"><i /></i></li>)}</ol>}
      <button type="button" className="ep-bt cheio" onClick={abrir}>{e ? 'Ver a etapa' : 'Abrir as etapas'}<Ajuda chave="g8-etapa-ver" /></button>
    </div>
  )
}
