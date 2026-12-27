/*
 * Central, aba Reunião (dono 23/12 21h57 e 23h44). Várias reuniões até o prazo da meta, nos dias que o chefe escolher; a pauta já
 * vem pronta, do mais grave ao menos, e ele muda, tira, põe e reordena. Cada assunto se apresenta na tela inteira, um por vez.
 * Decisão da reunião não é função nova: é um comando com responsável e prazo (chega para a pessoa como sempre), marcado com
 * da_reuniao; por isso a tela sabe sozinha se foi cumprida.
 */
import { OndeReuniao } from './OndeReuniao'
import { linkDaReuniao, linkDaSala, modoDe } from '../lib/salaVideo'
import { ondeTrabalha } from '../lib/responsaveis'
import { BuscaPessoa } from './BuscaPessoa'
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import { INST, ORG } from '../lib/firebase'
import { situacaoAta } from '../lib/ata'
import { QuemFazAta, querMarcar } from './Ata'
import { criarItem, criarReuniao, mudarReuniao, remarcarReuniao, escolherQuemFazAta, escutarComandosFora, escutarSecretarias, escutarPessoasDe, type SecretarioInst } from '../lib/dados'
import { doCampo, paraCampo, podeMarcar, type AssuntoPauta, type Item, type Membro, type Reuniao } from '../lib/modelo'
import { DIA, riscosDe, type ProjetoG } from '../lib/gestao'
import { cobrancaPronta, diasSemNovidade, ehMonitoramento, lerDecisao, montarPauta, porQue, SEM_OBJETIVO, separarDecisoes, situacaoProjeto } from '../lib/arvore'
import { datasAte, fraseChegada } from '../lib/metaCentral'
import { atributos, chaveVisual, type Visual } from '../lib/diferente'
import type { MetaNaTela } from './CentralMetas'
import { JanelaCentral } from './CentralCaminho'
import { Escolher } from './Gestao'
import { FazerDiferente } from './FazerDiferente'
import { CabeNaTela } from './CabeNaTela'
import { ApresViva, BotaoLayoutApres, useVistaApres, type Quadro } from './inicio/ApresViva'
import { Paginas } from './TelaFixa'
import type { ItemCena } from './inicio/CenaDados'
import { CenaDaCentral, itemDoProjeto, tomDoEstado, useCenaDaAba } from './inicio/CenaMetas'
import './central-arvore.css'
import { Ajuda } from './Ajuda'

const curta = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')
const quando = (t: number) => { const d = new Date(t); return `${d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}, ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` }
const hora = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const isoLocal = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10)

type Fora = Item & { org?: string; org_nome?: string }
/** Um assunto da pauta: um projeto da Central ou uma frase escrita por quem chamou a reunião. */
type Assunto = { x?: ProjetoG; t: string; a: AssuntoPauta }
const doProjeto = (x: ProjetoG): Assunto => ({ x, t: x.i.titulo, a: { item: x.i.id, t: x.i.titulo.slice(0, 200) } })
/** A pauta que o chefe arrumou; enquanto ele não mexe, a que o Nosso Time monta, do mais grave ao menos, só com os projetos da meta. */
export function pautaDe(r: Reuniao | undefined, projs: ProjetoG[], desde: number): Assunto[] {
  if (r?.assuntos) return Object.values(r.assuntos).flatMap((a): Assunto[] => { const x = a.item ? projs.find((y) => y.i.id === a.item) : undefined; return x ? [{ x, t: a.t || x.i.titulo, a }] : a.t ? [{ t: a.t, a }] : [] })
  const ps = r?.meta ? projs.filter((x) => x.plano.id === r.meta) : projs
  return montarPauta(ps, riscosDe(ps), desde).map(doProjeto)
}

export function CentralReuniao({ eu, projs, itens, reunioes, membros, ir, topo, metas }: { eu: Membro; projs: ProjetoG[]; itens: Item[]; reunioes: Reuniao[]; membros: Membro[]; ir: (h: string) => void; topo: boolean; metas: MetaNaTela[] }) {
  const agora = Date.now()
  const doPlano = reunioes.filter((r) => r.meta || ehMonitoramento(r))
  // a reunião de hoje continua sendo "a reunião" até o fim do dia
  const d0 = new Date(agora); d0.setHours(0, 0, 0, 0)
  const futuras = doPlano.filter((r) => r.status !== 'encerrada' && (r.status === 'ativa' || r.quando >= d0.getTime())).sort((a, b) => a.quando - b.quando)
  const ultima = doPlano.filter((r) => r.status === 'encerrada').sort((a, b) => b.quando - a.quando)[0]
  const [qual, setQual] = useState<string | null>(null)
  const reuniao = futuras.find((r) => r.id === qual) ?? futuras[0]
  const pauta = useMemo(() => pautaDe(reuniao, projs, ultima?.quando ?? 0), [reuniao, projs, ultima?.quando])
  const [k, setK] = useState(0)
  const [tela, setTela] = useState(false)
  const { cena, verTudo, volta } = useCenaDaAba(), [quer, setQuer] = useState<'dias' | 'pauta' | 'hoje' | 'antes' | null>(null)
  const [marcando, setMarcando] = useState<'nova' | 'mudar' | null>(() => (querMarcar() ? 'nova' : null))
  const [escolher, setEscolher] = useState(false), [frase, setFrase] = useState(''), [erro, setErro] = useState('')
  // o topo decide com qualquer pessoa, de qualquer secretaria e função (dono 27/12 17h14): elas entram na lista, e o que foi mandado para a pasta deles volta para cá
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  const [secretarios, setSecretarios] = useState<SecretarioInst[]>([])
  const [fora, setFora] = useState<Fora[]>([])
  const deFora = topo
  useEffect(() => (deFora ? escutarSecretarias((l) => setSecs(l.filter((s) => s.org !== ORG))) : undefined), [deFora])
  useEffect(() => (secs.length ? escutarPessoasDe(secs, (l) => setSecretarios(l.filter((m) => podeMarcar(eu, m)))) : undefined), [secs, eu])
  useEffect(() => (secs.length ? escutarComandosFora(eu.id, secs, setFora) : undefined), [secs, eu.id])
  const dec = separarDecisoes<Fora>([...itens, ...fora], agora)
  const n = Math.min(k, Math.max(0, pauta.length - 1)), x = pauta[n]
  const cumpridas = dec.antes.filter((i) => lerDecisao(i, agora).k === 'cumprida').length
  const minha = reuniao?.criador === eu.id
  const guardar = (l: Assunto[]) => { if (!reuniao) return; setErro(''); void mudarReuniao(reuniao.id, { assuntos: l.length ? l.map((y) => y.a) : [{ t: '' }] }).catch(() => setErro('Não deu para mudar a pauta agora. Tente de novo.')) }
  const mover = (de: number, para: number) => { const l = [...pauta]; const [y] = l.splice(de, 1); l.splice(para, 0, y); guardar(l); setK(para) }
  const nomeMeta = (id?: string) => metas.find((y) => y.o.p.id === id)?.m.titulo
  const pessoas = useMemo(() => [...membros.filter((m) => m.ativo && m.id !== eu.id && !m.dono).map((m) => ({ m, org: undefined as string | undefined, r: m.nome })), ...secretarios.filter((m) => m.id !== eu.id).map((m) => ({ m: m as Membro, org: m.org as string | undefined, r: `${m.nome}, ${m.org_nome}` }))], [membros, secretarios, eu.id])
  const partes = [['dias', 'Marcadas', futuras.length], ['pauta', 'Pauta', pauta.length], ['hoje', 'Decidido hoje', dec.hoje.length], ['antes', 'Prometido antes', dec.antes.length]] as const
  const parte = quer && partes.some(([p, , q]) => p === quer && q > 0) ? quer : partes.find(([, , q]) => q > 0)?.[0] ?? 'dias'
  const daDecisao = (i: Fora): ItemCena => { const l = lerDecisao(i, agora), v = l.k === 'vencida' ? /há (.+)$/.exec(l.t)?.[1] : l.k === 'noprazo' ? /faltam (.+)$/.exec(l.t)?.[1] : ''; return { k: i.id, nome: i.titulo, valor: v || l.t, tom: tomDoEstado(l.e), seta: '', acao: 'Abrir o comando', detalhe: `${l.k === 'vencida' ? 'Venceu e não foi cumprida' : l.k === 'noprazo' ? 'No prazo' : l.t}. ${i.responsavel_nome || 'Sem responsável'}` } }
  const itensDaCena = (): ItemCena[] => parte === 'dias' ? futuras.map((r) => { const l = pautaDe(r, projs, ultima?.quando ?? 0), d = new Date(r.quando); return { k: r.id, nome: `${d.toLocaleDateString('pt-BR', { weekday: 'long' })}, ${hora(r.quando)}`, valor: curta(r.quando), detalhe: `${r.assunto}. ${l.length === 1 ? 'Um assunto' : `${l.length || 'Nenhum'} assunto${l.length > 1 ? 's' : ''}`} na pauta`, tom: '', seta: '', acao: 'Ver a pauta' } })
    : parte === 'pauta' ? pauta.map((y, i) => (y.x ? { ...itemDoProjeto(y.x), k: 'p' + i, acao: 'Apresentar este assunto' } : { k: 'p' + i, nome: y.t, valor: String(i + 1), detalhe: 'Assunto escrito para esta reunião', tom: '' as const, seta: '' as const, acao: 'Apresentar este assunto' }))
    : (parte === 'hoje' ? dec.hoje : dec.antes).map(daDecisao)
  const agirNaCena = (i: ItemCena) => { if (parte === 'dias') { setQual(i.k); setK(0); setQuer('pauta') } else if (parte === 'pauta') { setK(Number(i.k.slice(1))); setTela(true) } else { const d = [...dec.hoje, ...dec.antes].find((y) => y.id === i.k); if (d) ir(rotaDecisao(d)) } }
  return (
    <>{cena ? <div className="gv-cena-caixa"><CenaDaCentral vista={cena} itens={itensDaCena()} chave={`reuniao|${parte}|${reuniao?.id ?? ''}`} agir={agirNaCena} vazio="Nenhuma reunião marcada. O dia e a hora são seus."
      extra={(i) => parte === 'dias' ? <button type="button" className="ini-bt" onClick={() => ir('#reuniao/' + i.k)}>Abrir a reunião e a ata</button> : parte === 'pauta' ? <button type="button" className="ini-bt" onClick={() => { setK(Number(i.k.slice(1))); verTudo() }}>Decidir e arrumar a pauta</button> : null}>
      {partes.filter(([, , q]) => q > 0).map(([p, t, q]) => <button key={p} type="button" className={parte === p ? 'on' : ''} aria-pressed={parte === p} onClick={() => setQuer(p)}>{t} ({q})</button>)}
      <button type="button" onClick={() => setMarcando('nova')}>Marcar reunião</button>
      {ultima && <button type="button" onClick={() => ir('#reuniao/' + ultima.id)}>Ata da última, {curta(ultima.quando)}</button>}
      <button type="button" onClick={verTudo}>Arrumar a pauta e decidir</button>
    </CenaDaCentral></div> : <>{volta}<div className="ca-reun rv">
      <section className="rv-dias" aria-label="Reuniões marcadas">
        <button type="button" className="gs-sec rv-nova" onClick={() => setMarcando('nova')}><Icone n="mais" t={16} />Marcar reunião<Ajuda chave="g1-marcar" /></button>
        {futuras.length ? <Paginas niveis={1} ver={reuniao?.id} nome="Páginas das reuniões"><ol>{futuras.map((r) => { const d = new Date(r.quando), on = r === reuniao; return (
          <li key={r.id}><button type="button" className={on ? 'on' : ''} aria-current={on ? 'true' : undefined} onClick={() => { setQual(r.id); setK(0) }}><strong>{d.toLocaleDateString('pt-BR', { day: '2-digit' })}</strong><span><b>{d.toLocaleDateString('pt-BR', { month: 'long', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) })}</b><small>{d.toLocaleDateString('pt-BR', { weekday: 'long' })}, {hora(r.quando)}</small><small>{nomeMeta(r.meta) ?? r.assunto}</small></span></button></li>) })}</ol></Paginas>
          : <p className="gs-mut">Nenhuma reunião marcada. O dia e a hora são seus: marque uma ou várias até o prazo da meta.</p>}
        {ultima && <button type="button" className="gs-link" onClick={() => ir('#reuniao/' + ultima.id)}>{situacaoAta(ultima).t === 'Ata pronta' ? 'Ata da última' : situacaoAta(ultima).t}, {curta(ultima.quando)}</button>}
      </section>
      <section className="rv-pauta" aria-label="Pauta">
        <div className="rv-cab"><div><h2>{reuniao ? quando(reuniao.quando) : 'Pauta de hoje'}</h2><p className="gs-mut">{reuniao ? (minha ? (reuniao.assuntos ? 'Pauta arrumada por você.' : 'Pauta pronta, do mais grave ao menos. Mude o que quiser.') : `Quem chamou: ${reuniao.criador_nome}.`) + (reuniao.ata_de ? ` ${reuniao.ata_de.nome} faz a ata.` : '') : 'Do mais grave ao menos. Marque a reunião para arrumar a pauta.'}</p></div>
          {pauta.length > 0 && <button type="button" className="gs-prim" onClick={() => setTela(true)}><Icone n="tv" t={17} />Apresentar na tela<Ajuda chave="g1-apresentar" /></button>}</div>
        {!pauta.length ? <div className="gs-vazio-c"><Icone n="alvo" t={30} /><b>{reuniao?.assuntos ? 'A pauta está vazia' : 'Tudo no ritmo'}</b><span className="gs-mut">{reuniao?.assuntos ? 'Ponha um projeto ou escreva um assunto.' : 'Quando um projeto sair do ritmo, ele entra aqui sozinho. Para tratar de um mesmo assim, use “Levar à reunião” no projeto.'}</span></div>
          : <Paginas niveis={2} ver={String(n)} nome="Páginas da pauta"><ol className="rv-lista">{pauta.map((y, i) => { const s = y.x && situacaoProjeto(y.x, agora), levou = y.x?.i.plano?.pauta && y.x.i.plano.pauta.em > (ultima?.quando ?? 0) ? y.x.i.plano.pauta.por : ''; return (
            <li key={(y.a.item ?? '') + y.t + i} className={(i === n ? 'on ' : '') + (s ? 'e-' + s.e : '')}>
              <button type="button" className="rv-a" aria-current={i === n ? 'true' : undefined} onClick={() => setK(i)}><i>{i + 1}</i><span><b>{y.t}</b><small>{y.x ? `${porQue(y.x, agora).causa}${y.x.i.responsavel_nome ? ` Responde: ${y.x.i.responsavel_nome}.` : ''}${levou ? ` Levado por ${levou}.` : ''}` : 'Assunto escrito para esta reunião.'}</small></span>{s && <em>{s.t}</em>}</button>
              {minha && <span className="rv-mexe"><button type="button" aria-label={`Subir ${y.t}`} disabled={i === 0} onClick={() => mover(i, i - 1)}><Icone n="seta" t={15} /></button><button type="button" aria-label={`Descer ${y.t}`} disabled={i === pauta.length - 1} onClick={() => mover(i, i + 1)}><Icone n="seta" t={15} /></button><button type="button" aria-label={`Tirar ${y.t} da pauta`} onClick={() => guardar(pauta.filter((_, j) => j !== i))}><Icone n="lixo" t={15} /></button></span>}
            </li>) })}</ol></Paginas>}
        {erro && <p className="erro" role="alert">{erro}</p>}
        {reuniao && <div className="rv-pe">
          {minha && <><form onSubmit={(e) => { e.preventDefault(); const t = frase.trim(); if (t) { guardar([...pauta, { t, a: { t: t.slice(0, 200) } }]); setFrase('') } }}><input className="gs-campo" aria-label="Escrever um assunto" placeholder="Escrever um assunto" value={frase} maxLength={200} onChange={(e) => setFrase(e.target.value)} /><button className="gs-sec" disabled={!frase.trim()}>Pôr</button></form>
            <button type="button" className="gs-sec" onClick={() => setEscolher(true)}><Icone n="mais" t={15} />Projeto</button></>}
          {minha && reuniao.assuntos && <button type="button" className="gs-link" onClick={() => void mudarReuniao(reuniao.id, { assuntos: null })}>Voltar à pauta pronta</button>}
          {minha && reuniao.status !== 'ativa' && <button type="button" className="gs-link" onClick={() => setMarcando('mudar')}>Mudar dia e hora</button>}
          <button type="button" className="gs-link" onClick={() => ir('#reuniao/' + reuniao.id)}>Abrir a reunião e a ata</button>
        </div>}
      </section>
      <div className="ca-reun-d">
        <section aria-label="O que foi decidido">
          {/* dono 25/12: a reunião ainda vai acontecer; o quadro não pode dizer que algo já foi decidido */}
          <h2>{dec.hoje.length ? 'Decidido hoje' : 'O que for decidido'}</h2>
          {!dec.hoje.length && <p className="gs-mut">{reuniao?.ata_de ? `${reuniao.ata_de.nome} põe na ata e você manda. Se preferir, escreva aqui: vira comando na hora.` : 'Na reunião, escreva aqui o que ficou decidido. Vira um comando para o responsável, com prazo.'}</p>}
          {dec.hoje.length > 0 && <Paginas niveis={0} nome="Páginas do que foi decidido hoje">{dec.hoje.map((i) => <Decisao key={i.id} i={i} ir={ir} />)}</Paginas>}
          <Decidir eu={eu} pessoas={pessoas} sobre={x?.x} reuniao={reuniao} />
        </section>
        <section aria-label="Prometido antes">
          <h2>Prometido antes</h2>
          {dec.antes.length > 0 && <p className="gs-mut">{cumpridas} de {dec.antes.length} {cumpridas === 1 ? 'cumprida' : 'cumpridas'}.</p>}
          {!dec.antes.length && <p className="gs-mut">As decisões das reuniões passadas aparecem aqui, com o que foi cumprido e o que venceu.</p>}
          {dec.antes.length > 0 && <Paginas niveis={0} nome="Páginas do que foi prometido antes">{dec.antes.slice(0, 12).map((i) => <Decisao key={i.id} i={i} ir={ir} />)}</Paginas>}
        </section>
      </div>
    </div></>}
      {marcando && <Marcar eu={eu} metas={metas} reunioes={reunioes} membros={membros} muda={marcando === 'mudar' ? reuniao : undefined} pronta={(r) => pautaDe({ meta: r.meta } as Reuniao, projs, ultima?.quando ?? 0).map((y) => y.a)} fechar={() => setMarcando(null)} />}
      {escolher && <Escolher titulo="Que projeto entra na pauta?" vazio="Nenhum projeto na Central ainda." multiplo opcoes={projs.map((y) => ({ id: y.i.id, t: y.i.titulo, s: `${y.plano.objetivo}, ${situacaoProjeto(y).t.toLowerCase()}`, marcado: pauta.some((z) => z.a.item === y.i.id) }))} escolher={(id) => { const j = pauta.findIndex((z) => z.a.item === id), y = projs.find((z) => z.i.id === id); if (j >= 0) guardar(pauta.filter((_, i) => i !== j)); else if (y) guardar([...pauta, doProjeto(y)]) }} fechar={() => setEscolher(false)} />}
      {tela && x && <Apresentar titulo={reuniao ? `Reunião de ${new Date(reuniao.quando).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}` : 'Reunião de hoje'} pauta={pauta} metas={metas} k={n} mudar={setK} fechar={() => setTela(false)} />}
    </>
  )
}

/** Marca uma reunião ou várias até o prazo da meta. O dia e a hora são de quem chama (dono 23/12 19h30): o campo abre vazio, sem sugestão nossa. */
function Marcar({ eu, metas, reunioes, membros, muda, pronta, fechar }: { /** a pauta que o Nosso Time monta: quem vai preencher já recebe com ela */ pronta: (r: { meta?: string }) => AssuntoPauta[]; eu: Membro; metas: MetaNaTela[]; reunioes: Reuniao[]; membros: Membro[]; muda?: Reuniao; fechar: () => void }) {
  const [data, setData] = useState(muda ? paraCampo(muda.quando) : ''), [meta, setMeta] = useState(''), [cada, setCada] = useState(0), [chamar, setChamar] = useState(true), [ataDe, setAtaDe] = useState(muda?.ata_de?.id ?? ''), [modo, setModo] = useState(muda ? modoDe(muda) : 'presencial' as const)
  const [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('')
  const m = metas.find((x) => x.o.p.id === meta), q = data ? doCampo(data) ?? NaN : NaN
  const datas = m && cada && q > 0 ? datasAte(q, cada, m.o.p.prazo) : [q]
  const cuidam = m ? membros.filter((y) => y.id !== eu.id && m.o.ps.some((x) => (!x.i.org || x.i.org === ORG) && x.i.participantes?.[y.id])) : []
  const noDia = data ? reunioes.filter((r) => r.status !== 'encerrada' && r.id !== muda?.id && (r.criador === eu.id || (r.participantes?.[eu.id] && r.participantes[eu.id].status !== 'recusado')) && paraCampo(r.quando).slice(0, 10) === data.slice(0, 10)).sort((a, b) => a.quando - b.quando) : []
  const gravar = async () => {
    setErro('')
    if (!(q > Date.now())) { setErro(data ? 'Escolha um dia e uma hora que ainda não passaram.' : 'Escolha o dia e a hora.'); return }
    setOcupado(true)
    try {
      const quemAta = membros.find((y) => y.id === ataDe)
      if (muda) { await remarcarReuniao(muda, eu, q, { modo, link: linkDaReuniao(modo, muda.link, linkDaSala(INST, ORG, muda.id)) ?? null }); if (ataDe !== (muda.ata_de?.id ?? '')) await escolherQuemFazAta({ ...muda, quando: q }, eu, quemAta ?? null, pronta(muda)) }
      else for (const [i, d] of datas.entries()) await criarReuniao(eu, { assunto: (m ? `Reunião de monitoramento: ${m.m.titulo}` : 'Reunião de monitoramento dos projetos').slice(0, 140), pauta: '', quando: d, modo, local: '', link: '', ...(m ? { meta: m.o.p.id } : {}), ...(quemAta ? { ata_de: { id: quemAta.id, nome: quemAta.nome }, assuntos: pronta({ meta: m?.o.p.id }) } : {}) }, m && chamar ? cuidam : [], i > 0)
      fechar()
    } catch (e) { setErro((e as Error).message || 'Não deu para marcar agora.'); setOcupado(false) }
  }
  return (
    <JanelaCentral titulo={muda ? 'Mudar a reunião' : 'Marcar reunião'} fechar={fechar}>
      <form className="ca-marcar" onSubmit={(e) => { e.preventDefault(); void gravar() }}>
        <label>Dia e hora<input type="datetime-local" value={data} min={paraCampo(Date.now())} onChange={(e) => { setData(e.target.value); setErro('') }} autoFocus required /></label>
        {noDia.length > 0 && <p className="gs-mut">Nesse dia você já tem: {noDia.map((r) => `${hora(r.quando)}, ${r.assunto}`).join('; ')}.</p>}
        {!muda && <>
          <label>Sobre qual meta<select className="gs-campo" value={meta} onChange={(e) => setMeta(e.target.value)}><option value="">Todas as metas</option>{metas.filter((x) => !x.o.p.id.startsWith('_')).map((x) => <option key={x.o.p.id} value={x.o.p.id}>{x.m.titulo}</option>)}</select></label>
          {m && <label>Repetir até o prazo da meta<select className="gs-campo" value={cada} onChange={(e) => setCada(Number(e.target.value))}><option value={0}>Não, só esta</option><option value={7}>Toda semana</option><option value={15}>A cada 15 dias</option><option value={30}>A cada 30 dias</option><option value={60}>A cada 60 dias</option></select></label>}
          {m && cuidam.length > 0 && <label className="rv-chama"><input type="checkbox" checked={chamar} onChange={(e) => setChamar(e.target.checked)} />Chamar quem cuida: {cuidam.map((y) => y.nome.split(' ')[0]).join(', ')}</label>}
          {datas.length > 1 && <p>São {datas.length} reuniões: {datas.map(curta).join('; ')}. Depois você muda ou tira qualquer uma.</p>}</>}
        <OndeReuniao valor={modo} mudar={setModo} trava={ocupado} />
        <label>Quem faz a ata<QuemFazAta valor={ataDe} mudar={setAtaDe} membros={membros} eu={eu} trava={ocupado} /></label>
        {ataDe && <p className="gs-mut">A pessoa recebe o aviso e faz a ata na própria tela, por voz, com fotos e documentos.</p>}
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="ca-acoes"><button className="gs-prim" disabled={ocupado} aria-busy={ocupado}>{ocupado ? 'Guardando…' : muda ? 'Guardar' : datas.length > 1 ? `Marcar as ${datas.length}` : 'Marcar'}<Ajuda chave="g1-marcar-ok" /></button></div>
      </form>
    </JanelaCentral>
  )
}

const rotaDecisao = (i: Fora) => (i.org ? `#fora/${i.org}/${i.id}` : '#item/' + i.id)
function Decisao({ i, ir }: { i: Fora; ir: (h: string) => void }) {
  const s = lerDecisao(i), quem = i.responsavel_nome || Object.values(i.participantes ?? {})[0]?.nome || 'sem responsável'
  return <button type="button" className="ca-linha ca-dec" onClick={() => ir(rotaDecisao(i))}><span><b>{i.titulo}</b><small>{quem}, até {curta(i.prazo)}</small></span><em className={'e-' + s.e}>{s.t}</em></button>
}

function Decidir({ eu, pessoas, sobre, reuniao }: { eu: Membro; pessoas: { m: Membro; org?: string; r: string }[]; sobre?: ProjetoG; reuniao?: Reuniao }) {
  const [t, setT] = useState('')
  const [quem, setQuem] = useState('')
  const [ate, setAte] = useState(() => isoLocal(Date.now() + 7 * DIA))
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const p = pessoas.find((y) => (y.org ?? '') + '/' + y.m.id === quem)
  const prazo = ate ? new Date(ate + 'T18:00:00').getTime() : 0
  const ok = t.trim().length >= 5 && Boolean(p) && prazo > Date.now()
  const guardar = async () => {
    if (!ok || !p || ocupado) return
    setOcupado(true); setMsg(null)
    try {
      await criarItem(eu, { tipo: 'comando', nivel: 'normal', formato: 'simples', titulo: t.trim().slice(0, 120), descricao: `Decidido na reunião de monitoramento${sobre ? `, sobre ${sobre.i.titulo}` : ''}.${t.trim().length > 120 ? '\n' + t.trim() : ''}`, prazo, responsaveis: [p.m.id],
        da_reuniao: { ...(reuniao ? { id: reuniao.id, assunto: reuniao.assunto } : {}), em: Date.now(), ...(sobre ? { sobre: sobre.i.id } : {}) } }, [p.m], [], p.org)
      setMsg({ ok: true, t: `Enviado para ${p.m.nome}.` }); setT('')
    } catch (e) { setMsg({ ok: false, t: (e as Error).message || 'Não deu para guardar agora.' }) } finally { setOcupado(false) }
  }
  return (
    <form className="ca-decidir" onSubmit={(e) => { e.preventDefault(); void guardar() }}>
      <textarea rows={2} aria-label="O que foi decidido" placeholder="O que foi decidido" value={t} onChange={(e) => setT(e.target.value)} maxLength={600} disabled={ocupado} />
      <div><BuscaPessoa pessoas={pessoas.map((y) => ({ id: (y.org ?? '') + '/' + y.m.id, nome: y.m.nome, usuario: y.m.usuario, sub: ondeTrabalha(y.m) }))} valor={quem} escolher={setQuem} rotulo="Responsável" vazio="Quem vai fazer" trava={ocupado} />
        <input type="date" aria-label="Até quando" value={ate} min={isoLocal(Date.now())} onChange={(e) => setAte(e.target.value)} disabled={ocupado} /></div>
      {msg && <p className={msg.ok ? 'ca-aviso' : 'erro'} role="status">{msg.t}</p>}
      <button type="submit" className="gs-prim" disabled={!ok || ocupado} aria-busy={ocupado}>{ocupado ? 'Enviando…' : 'Guardar e avisar'}<Ajuda chave="g1-decidir" /></button>
    </form>
  )
}

const pergunta = (x: ProjetoG) => { const p = cobrancaPronta(x).match(/[^.]*\?$/)?.[0].trim() ?? ''; return diasSemNovidade(x) > 7 ? `Por que não há notícia? ${p}` : p }
const curtinho = (t: string, n = 26) => (t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, '') + '…')

/** O caminho do problema, do projeto até a meta, em quatro desenhos: o padrão é a fita; "Fazer diferente" traz os outros. */
function Caminho({ x, m, a }: { x: ProjetoG; m?: MetaNaTela; a: number | null }) {
  const e = situacaoProjeto(x).e, grupo = Object.values(x.plano.programas ?? {}).find((g) => g.itens?.[x.i.id])?.nome ?? x.programa
  const pts: [string, number, number][] = m && x.plano.id !== SEM_OBJETIVO ? [[x.i.titulo, 24, 86], [grupo, 412, 103], [m.m.curto, 776, 45], [m.m.alvo, 1116, 86]] : [[x.i.titulo, 24, 86], [`${x.l.feito}% feito`, 1116, 86]]
  if (a === 1 || a === 3) return <div className={'rv-num e-' + e}><strong>{x.l.feito}%</strong><span>feito, e devia estar em {x.l.previsto}%{m && x.plano.id !== SEM_OBJETIVO ? <small>{m.m.titulo}</small> : null}</span></div>
  if (a === 4) return <div className={'rv-anel e-' + e} style={{ '--p': x.l.feito } as CSSProperties}><strong>{x.l.feito}%</strong></div>
  if (a === 2) return <div className={'rv-reta e-' + e}>{pts.map(([t], i) => <span key={i}><i />{curtinho(t, 34)}</span>)}</div>
  const d = 'M24 86C240 20 360 150 560 86S920 30 1116 86'
  return <svg className={'rv-fita e-' + e} viewBox="0 0 1140 190" aria-hidden="true"><path className="halo" d={d} pathLength={100} /><path className="fio" d={d} pathLength={100} /><path className="pulso" d={d} pathLength={100} />
    {pts.map(([t, px, py], i) => <g key={i} style={{ '--i': i } as CSSProperties}><circle cx={px} cy={i === 1 && pts.length > 2 ? 101 : i === 2 ? 54 : py} r={14} /><text x={i === 0 ? px - 14 : i === pts.length - 1 ? px + 14 : px} y={i === 2 ? 108 : 154} textAnchor={i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}>{curtinho(t)}</text></g>)}</svg>
}

/** O que se diz de cada assunto na tela: vale para a apresentação de sempre e para as em cena. */
function falaDe({ x }: Assunto, metas: MetaNaTela[]) {
  const agora = Date.now(), s = x && situacaoProjeto(x, agora), pq = x && porQue(x, agora), m = x && metas.find((y) => y.o.p.id === x.plano.id)
  return { s, m, quem: (x?.i.responsavel_nome ?? '').split(/[ ,(]/)[0] || 'quem responde',
    olho: !x || !s ? 'Assunto da reunião' : s.e === 'bom' ? 'Segue no ritmo' : m && m.m.e !== 'bom' ? 'É aqui que a meta trava' : 'É aqui que o trabalho trava',
    causa: pq ? `${pq.causa} ${m && m.m.chega && m.m.e !== 'bom' ? fraseChegada(m.m) : pq.seNada}` : '' }
}
function quadroDe(y: Assunto, i: number, metas: MetaNaTela[]): Quadro {
  const { x } = y, { s, m, quem, olho, causa } = falaDe(y, metas)
  return { k: (x?.i.id ?? 'frase') + i, olho, titulo: y.t.replace(/\.$/, ''), tom: !s ? '' : s.e === 'bom' ? 'bom' : s.e === 'reg' ? 'atencao' : 'ruim',
    ...(x && s ? { valor: `${x.l.feito}%`, apoio: causa, itens: [{ nome: 'é onde devia estar hoje', valor: `${x.l.previsto}%` }, { nome: 'situação', valor: s.t }, ...(m && x.plano.id !== SEM_OBJETIVO ? [{ nome: m.m.titulo, valor: m.m.alvo }] : [])],
      ...(s.t !== 'Entregue' ? { pergunta: { a: quem, q: pergunta(x) } } : {}) } : {}) }
}
type PropsApres = { titulo: string; pauta: Assunto[]; metas: MetaNaTela[]; k: number; mudar: (n: number) => void; fechar: () => void }
function Apresentar(p: PropsApres) {
  const vista = useVistaApres()
  return vista ? <ApresViva vista={vista} tipo="reuniao" titulo={p.titulo} quadros={p.pauta.map((y, i) => quadroDe(y, i, p.metas))} k={p.k} ir={p.mudar} fechar={p.fechar} /> : <ApresentarDeSempre {...p} />
}

/** Tela inteira para mostrar na reunião: um assunto por vez, com as setas do teclado; Esc fecha. */
function ApresentarDeSempre({ titulo, pauta, metas, k, mudar, fechar }: PropsApres) {
  const ir = useCallback((n: number) => mudar(Math.max(0, Math.min(pauta.length - 1, n))), [mudar, pauta.length])
  const [visual, setVisual] = useState<Visual | null>(null)
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (document.querySelector('.ini-veu')) return; if (e.key === 'Escape') fechar(); else if (e.key === 'ArrowRight' || e.key === 'PageDown') ir(k + 1); else if (e.key === 'ArrowLeft' || e.key === 'PageUp') ir(k - 1) }
    addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true)
  }, [k, ir, fechar])
  const { x, t } = pauta[k], { s, m, quem, olho, causa } = falaDe(pauta[k], metas)
  // fora da Central, para cobrir a tela toda em qualquer navegador
  return createPortal(
    <div className="ca-tela ca rv-tela" role="dialog" aria-modal="true" aria-label="Apresentação da reunião" {...atributos(visual)}>
      <header><span><b>{titulo}</b> Assunto {k + 1} de {pauta.length}</span><span className="rv-ctl"><BotaoLayoutApres /><FazerDiferente tipo="reuniao" visual={visual} mudar={setVisual} classe="gs-sec" /><button type="button" className="gs-sec" autoFocus onClick={fechar}><Icone n="fechar" t={16} />Fechar</button></span></header>
      <main key={k + (visual ? chaveVisual(visual) : '')} className="rv-cena"><CabeNaTela><div className="rv-slide">
        {x && <Caminho x={x} m={m} a={visual ? visual.a : null} />}
        <p className="rv-olho">{olho}</p>
        <h1 className="rv-frase">{t.replace(/\.$/, '')}</h1>
        {causa && <p className="rv-causa">{causa}</p>}
        {x && s?.t !== 'Entregue' && <div className="rv-perg"><small>Pergunte a {quem}</small><b>{pergunta(x)}</b></div>}
      </div></CabeNaTela></main>
      <footer><button type="button" className="gs-sec" disabled={k === 0} onClick={() => ir(k - 1)}>Anterior</button><button type="button" className="gs-prim" disabled={k === pauta.length - 1} onClick={() => ir(k + 1)}>Próximo</button></footer>
    </div>, document.body)
}
