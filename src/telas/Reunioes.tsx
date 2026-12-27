import { abrirNaFoto, filmeDosAnexos, noToque } from '../lib/filmeFotos'
import { CenaDaReuniao, tempoDaReuniao } from './CenaDoItem'
import { Ajuda } from './Ajuda'
import { TopoDaAta, TopoDaReuniao } from './fone/Completa'
import { pedirSenha } from './PedirSenha'
import { BotaoCentral, nomeQuem, VigiarNoCartao } from './NaCentral'
import { lerReuniao, temCentral } from '../lib/central'
import { useState } from 'react'
import { OpcoesDoItem } from './fone/Escolha'
import { maiuscula } from '../lib/inicio'
import { ReuniaoEmOrbita, ReunioesEmLista } from './fone/Telas'
import { Mais, useOrbita } from './fone/Orbita'
import { criarReuniao, excluirReuniao, iniciarReuniao, mudarReuniao, remarcarReuniao, responderReuniao } from '../lib/dados'
import { OndeReuniao } from './OndeReuniao'
import { veioDeNovaSala } from '../lib/salasAoVivo'
import { abreLink, ehLinkDaSala, linkDaReuniao, linkDaSala, modoDe, temSala } from '../lib/salaVideo'
import { cartao, doCampo, paraCampo, quando, type Item, type Membro, type Reuniao } from '../lib/modelo'
import { Icone } from '../icones'
import { Avatar, EscolherPessoas, Titulo, useAcao } from '../ui'
import { enviarVarios } from '../lib/dados'
import { INST, no, ORG } from '../lib/firebase'
import { set as dbSet } from 'firebase/database'
import { CartaoReuniao } from './Painel'
import { DecisoesDaAta, FazerAta, TrocarQuemFazAta } from './Ata'
import { AgendaOficial } from './AgendaOficial'
import { BotaoRelatorio, relatorioReunioes } from './Relatorio'
import type { PreReuniao } from './ComandoVoz'
import { NaAgendaA } from './NaAgenda'
import { LinkDaReuniao } from './LinkDaReuniao'
import { deReuniao } from '../lib/naAgenda'
import { emOutroDia } from '../lib/reuniaoData'
import { comPauta, PassarOuTrocar, PautaDaReuniao, PedidoDeTroca, type Gestao } from './PautaDaReuniao'
import { DataMudou, IniciarOutroDia } from './DataDaReuniao'

/** Reunião falada no botão Criar (Por voz, 14/12): chega pronta e abre o formulário preenchido. */
function lerPreReuniao(): PreReuniao | undefined {
  try { const x = sessionStorage.getItem('pre_reuniao'); sessionStorage.removeItem('pre_reuniao'); return x ? (JSON.parse(x) as PreReuniao) : undefined } catch { return undefined }
}

const STATUS: Record<string, string> = { convidado: 'aguardando resposta', pedido: 'pediu para participar', ciente: 'ciente', aceito: 'aceitou', recusado: 'recusou', participando: 'participando' }

export function Reunioes({ eu, reunioes, membros, online, ir }: { eu: Membro; reunioes: Reuniao[]; membros: Membro[]; online: Set<string>; ir: (h: string) => void }) {
  const [pre] = useState(lerPreReuniao), orbita = useOrbita()
  const [comSala] = useState(veioDeNovaSala)
  const [nova, setNova] = useState(Boolean(pre) || comSala)
  const abertas = reunioes.filter((r) => r.status !== 'encerrada').sort((a, b) => a.quando - b.quando)
  const encerradas = reunioes.filter((r) => r.status === 'encerrada').sort((a, b) => b.quando - a.quando)
  if (nova) return <NovaReuniao eu={eu} membros={membros} online={online} fim={() => setNova(false)} pre={pre} comSala={comSala} />
  const status = (r: Reuniao) => [r.criador_nome, r.participantes?.[eu.id] && STATUS[r.participantes[eu.id].status]].filter(Boolean).join(' · ')
  const relatorio = <BotaoRelatorio gerar={(d) => relatorioReunioes(reunioes, d)} />
  return (
    <>
      <Titulo sobre="AGENDA" titulo="Reuniões"><span className="linha-botoes"><button className="primario" onClick={() => setNova(true)}>+ Nova reunião<Ajuda chave="g5-reu-nova" /></button>{!orbita && relatorio}</span></Titulo>
      {orbita && <ReuniaoEmOrbita lista={abertas} ir={ir} status={status} />}
      {orbita && !abertas.length && <p className="dica">Nenhuma reunião marcada.</p>}
      <Mais>
      {orbita && abertas.length > 1 && <ReunioesEmLista lista={abertas} ir={ir} status={status} />}
      <AgendaOficial eu={eu} />
      {!orbita && !abertas.length && <p className="dica">Nenhuma reunião marcada.</p>}
      {!orbita && abertas.map((r) => { const t = tempoDaReuniao(r); return (
        <button key={r.id} className={'item it-tempo reuniao-mini ' + cartao(r)} data-cor={t.cor} onClick={() => ir('#reuniao/' + r.id)}>
          <span className="l1"><b className="it-num">{t.grande}</b><VigiarNoCartao eu={eu} r={r} /></span>
          <small className="it-sub">{t.sub}</small><strong>{r.assunto}</strong><small className="resp-cartao">{[r.local, r.criador_nome].filter(Boolean).join(' · ')}</small>
          <span className="it-marcas"><em>{cartao(r) === 'vermelho' ? 'Secretário(a)' : 'Inter-setor'}</em>{r.participantes?.[eu.id] && <em>{maiuscula(STATUS[r.participantes[eu.id].status])}</em>}</span>
        </button>) })}
      {encerradas.length > 0 && <details className="bloco"><summary>Encerradas ({encerradas.length})</summary>
        {encerradas.map((r) => <button key={r.id} className="item" onClick={() => ir('#reuniao/' + r.id)}><strong>{r.assunto}</strong><small>{quando(r.quando)} · ata registrada</small></button>)}
      </details>}
      {orbita && relatorio}
      </Mais>
    </>
  )
}

function NovaReuniao({ eu, membros, online, fim, editar, pre, comSala }: { eu: Membro; membros: Membro[]; online: Set<string>; fim: () => void; editar?: Reuniao; pre?: PreReuniao; /** veio do botão Nova sala */ comSala?: boolean }) {
  const [assunto, setAssunto] = useState(editar?.assunto ?? pre?.assunto ?? '')
  const [pauta, setPauta] = useState(editar?.pauta ?? pre?.pauta ?? '')
  const [data, setData] = useState(paraCampo(editar?.quando ?? (pre?.quando || Date.now() + 864e5)))
  const [local, setLocal] = useState(editar?.local ?? pre?.local ?? '')
  // link de fora (Meet, Zoom) só aparece se a reunião já veio com um; senão a sala é a do Nosso Time e o link nasce sozinho
  const deFora = ehLinkDaSala(editar?.link) ? '' : editar?.link ?? pre?.link ?? ''
  const [link, setLink] = useState(deFora)
  const [modo, setModo] = useState(modoDe({ modo: editar?.modo ?? (comSala ? 'online' : undefined), link: editar?.link ?? pre?.link, local: editar?.local ?? pre?.local }))
  // participantes que a IA achou: só entram os desta secretaria (a reunião fica nela)
  const podem = membros.filter((m) => m.ativo && m.id !== eu.id)
  const [conv, setConv] = useState<string[]>(() => (pre?.participantes ?? []).filter((id) => podem.some((m) => m.id === id)))
  const outraSec = (pre?.participantes ?? []).filter((id) => !podem.some((m) => m.id === id)).length
  const { ocupado, executar, Mensagens } = useAcao()
  return (
    <>
      <Titulo sobre={eu.tipo === 'secretario' ? 'CARTÃO VERMELHO · só Ciente' : 'CARTÃO AMARELO · Aceitar / Recusar'} titulo={editar ? 'Editar reunião' : 'Nova reunião'} />
      {pre && <p className="dica">O Nosso Time preencheu a reunião pelo que você falou. Confira e toque em Salvar.{outraSec > 0 && ` ${outraSec === 1 ? '1 pessoa citada é' : `${outraSec} pessoas citadas são`} de outra secretaria e não entra${outraSec === 1 ? '' : 'm'} nesta reunião; convide pelo chat ou peça para a secretaria dela marcar.`}</p>}
      <Mensagens />
      <form className="form" onSubmit={(e) => {
        e.preventDefault()
        void executar(async () => {
          if (!assunto.trim()) throw new Error('Escreva o assunto.')
          const q = doCampo(data)
          const dados = { assunto: assunto.trim(), pauta: pauta.trim() || undefined, quando: q, modo, local: modo === 'online' ? undefined : local.trim() || undefined, link: link.trim() || undefined }
          // null apaga o que saiu: quem trocou para presencial não pode ficar com o link antigo
          if (editar) await remarcarReuniao(editar, eu, q, { ...dados, pauta: dados.pauta ?? null, local: dados.local ?? null, link: linkDaReuniao(modo, dados.link, linkDaSala(INST, ORG, editar.id)) ?? null })
          else { if (!conv.length) throw new Error('Escolha quem participa.'); await criarReuniao(eu, dados, membros.filter((m) => conv.includes(m.id))) }
          fim()
        })
      }}>
        <label className="campo">Assunto<input value={assunto} onChange={(e) => setAssunto(e.target.value)} required /></label>
        <label className="campo">Pauta<textarea value={pauta} onChange={(e) => setPauta(e.target.value)} rows={3} /></label>
        <label className="campo">Quando<input type="datetime-local" value={data} onChange={(e) => setData(e.target.value)} required /></label>
        <div className="campo">Como vai ser<OndeReuniao valor={modo} mudar={setModo} trava={ocupado} /></div>
        {modo !== 'online' && <label className="campo">Local<input value={local} onChange={(e) => setLocal(e.target.value)} /></label>}
        {deFora && temSala(modo) && <label className="campo">Link de fora (apague para usar a sala do Nosso Time)<input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://meet…" /></label>}
        {!editar && <div className="campo">Participantes<EscolherPessoas membros={podem} escolhidos={conv} mudar={setConv} online={online} /></div>}
        <div className="linha-botoes"><button className="primario" disabled={ocupado}>Salvar<Ajuda chave="g5-reu-salvar" /></button><button type="button" className="quieto" onClick={fim}>Cancelar</button></div>
      </form>
    </>
  )
}

export function ReuniaoTela({ r, eu, membros, online, adm, ir, reunioes, itens, gestao }: { reunioes: Reuniao[]; itens: Item[]; /** só para quem vê as metas */ gestao?: Gestao; r?: Reuniao; eu: Membro; membros: Membro[]; online: Set<string>; adm: boolean; ir: (h: string) => void }) {
  const orbita = useOrbita()
  const [editar, setEditar] = useState(false)
  const [ata, setAta] = useState(r?.ata?.texto ?? '')
  const [ataLink, setAtaLink] = useState(r?.ata?.link ?? '')
  const [mais, setMais] = useState<string[]>([])
  const [outroDia, setOutroDia] = useState(false)
  const [convidar, setConvidar] = useState(false), [erroDoAnexo, setErroDoAnexo] = useState('')
  // na tela grande, a ata, quem vai e os anexos ficam do lado, um de cada vez
  const [lado, setLado] = useState(''), [opcoes, setOpcoes] = useState(false)
  const { ocupado, executar, Mensagens } = useAcao()
  if (!r) return <p className="dica">Carregando…</p>
  if (editar) return <NovaReuniao eu={eu} membros={membros} online={online} fim={() => setEditar(false)} editar={r} />
  const dono = r.criador === eu.id || adm
  // dono 27/12: em outro dia, primeiro a observação de que a data muda e de quem vai ser avisado
  const iniciar = () => { if (emOutroDia(r, Date.now())) setOutroDia(true); else void executar(() => iniciarReuniao(r, eu)) }
  const meu = r.participantes?.[eu.id], fazAta = r.ata_de?.id === eu.id && r.status !== 'encerrada'
  const ps = Object.entries(r.participantes ?? {})
  const pedidos = ps.filter(([, p]) => p.status === 'pedido')
  // no celular de quem faz a ata, o microfone vem antes da agenda; com link da reunião online, os botões continuam no alto
  const agendaDepois = orbita && fazAta && !r.link
  const agenda = (r.link || r.status !== 'encerrada') && <p className="linha-botoes">{r.link && <a className="btn" {...abreLink(r.link)}><Icone n="video" t={18} /> Entrar na reunião online</a>}{r.link && r.status !== 'encerrada' && <LinkDaReuniao r={r} />}{r.status !== 'encerrada' && <NaAgendaA evento={deReuniao(r)} modo="botao" />}</p>
  const marcas = <><span className={'tag ' + (cartao(r) === 'vermelho' ? 'u' : 'a')}>{cartao(r) === 'vermelho' ? 'Cartão vermelho · Secretário(a)' : 'Cartão amarelo · Inter-setor'}</span>
        <span className="tag">{r.status === 'encerrada' ? 'Encerrada' : r.status === 'ativa' ? 'Ativa agora' : 'Agendada'}</span></>
  const comAta = dono || Boolean(r.ata) || fazAta, comP = comPauta(r), antes = r.status === 'agendada' && r.quando > Date.now()
  // antes da reunião a missão é a pauta; na hora dela e depois, a ata
  const vendo = lado || (comP && (antes || !comAta) ? 'pauta' : comAta ? 'ata' : 'gente'), lados: [string, string, number][] = [...(comP ? [['pauta', 'Pauta', 0] as [string, string, number]] : []), ...(comAta ? [['ata', 'Ata', 0] as [string, string, number]] : []), ['gente', 'Participantes', ps.length], ['anexos', 'Anexos', r.anexos?.length ?? 0]]
  const pauta = comP ? <PautaDaReuniao r={r} eu={eu} membros={membros} adm={adm} reunioes={reunioes} itens={itens} gestao={gestao} /> : null
  const comRodape = (dono && r.status !== 'encerrada') || temCentral(eu)
  return (
    <article className={'detalhe' + (fazAta ? ' faz-ata' : '')} data-cena={orbita ? undefined : ''} data-lado={orbita ? undefined : vendo}>
      <button className="quieto voltar" onClick={() => history.back()}>‹ Voltar</button>
      <div className="it-a">
      {orbita && <div className="l1">{marcas}</div>}
      {orbita && fazAta ? <TopoDaAta assunto={r.assunto} quando={[new Date(r.quando).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }), r.local].filter(Boolean).join(' · ')} /> : orbita ? <TopoDaReuniao ativa={r.status === 'ativa'} encerrada={r.status === 'encerrada'} assunto={r.assunto} sub={`${r.criador_nome}${r.local ? ' · ' + r.local : ''}`}
        hora={new Date(r.quando).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' })} dia={new Date(r.quando).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: 'numeric', month: 'long' })} /> : <>
        <CenaDaReuniao r={r} marcas={marcas} botoes={<>
          {r.link && r.status !== 'encerrada' && <a className="orb-bt cheio" {...abreLink(r.link)}><Icone n="video" t={20} /> Entrar na reunião online</a>}
          {r.link && r.status !== 'encerrada' && <LinkDaReuniao r={r} />}
          {dono && r.status === 'agendada' && <button type="button" className={'orb-bt' + (r.link ? '' : ' cheio')} disabled={ocupado} onClick={iniciar}>Iniciar agora</button>}
          {r.status !== 'encerrada' && <NaAgendaA evento={deReuniao(r)} modo="botao" />}
          {comRodape && <button type="button" className="orb-bt" aria-haspopup="dialog" onClick={() => setOpcoes(true)}>Mais opções</button>}
        </>} /></>}
      {outroDia && <IniciarOutroDia r={r} eu={eu} ocupado={ocupado} iniciar={() => void executar(() => iniciarReuniao(r, eu)).then(() => setOutroDia(false))} outraData={() => { setOutroDia(false); setEditar(true) }} fechar={() => setOutroDia(false)} />}
      {opcoes && <OpcoesDoItem fechar={() => setOpcoes(false)} />}
      {/* sugestão 11 (14/12, desenho A): pôr na agenda do celular, ao lado do link da reunião online */}
      {(orbita ? !agendaDepois : Boolean(r.link) && r.status === 'encerrada') && agenda}
      {/* 27/12: no celular o rodapé fica guardado; sem este botão não havia como iniciar, editar nem excluir a reunião por lá */}
      {orbita && comRodape && <button type="button" className="fo-mais re-mais" aria-haspopup="dialog" onClick={() => setOpcoes(true)}>Mais opções</button>}
      {orbita && meu?.status !== 'convidado' && <DataMudou r={r} />}
      {r.pauta && <p className="descricao">{r.pauta}</p>}
      <Mensagens />
      {orbita && <PedidoDeTroca r={r} eu={eu} membros={membros} />}
      {/* dono 27/12: a pauta e a ata no mesmo cartão de quem recebeu a missão */}
      {orbita && comP && fazAta && <div className="rpa-abas" role="group" aria-label="O que fazer">{[['pauta', 'Pauta'], ['ata', 'Ata']].map(([id, t]) => <button key={id} type="button" aria-pressed={vendo === id} onClick={() => setLado(id)}>{t}</button>)}</div>}
      {orbita && comP && (!fazAta || vendo === 'pauta') && pauta}
      {orbita && fazAta && (!comP || vendo !== 'pauta') && <><FazerAta r={r} eu={eu} membros={membros} />{!comP && <div className="rpa"><PassarOuTrocar r={r} eu={eu} membros={membros} /></div>}</>}
      {agendaDepois && agenda}
      {meu?.status === 'convidado' && r.status !== 'encerrada' && <CartaoReuniao r={r} eu={eu} ir={ir} />}
      {!meu && r.criador !== eu.id && r.status !== 'encerrada' && (
        eu.tipo === 'secretario'
          ? <button className="primario" disabled={ocupado} onClick={() => void executar(() => responderReuniao(r.id, eu, 'participando'))}>Participar<Ajuda chave="g5-reu-participar" /></button>
          : <button disabled={ocupado} onClick={() => void executar(() => responderReuniao(r.id, eu, 'pedido'))}>Pedir para participar<Ajuda chave="g5-reu-pedir" /></button>
      )}
      {meu?.status === 'pedido' && <p className="dica">Seu pedido está com {r.criador_nome}.</p>}

      {dono && pedidos.length > 0 && (
        <section className="bloco destaque"><h2>Pedidos para participar</h2>
          {pedidos.map(([id, p]) => (
            <div key={id} className="pessoa-linha"><span>{p.nome}</span>
              <button className="mini" disabled={ocupado} onClick={() => void executar(() => mudarReuniao(r.id, { [`participantes/${id}`]: { nome: p.nome, status: 'aceito', em: Date.now() } }))}>Aprovar</button>
              <button className="mini" disabled={ocupado} onClick={() => void executar(() => mudarReuniao(r.id, { [`participantes/${id}`]: null }))}>Negar</button>
            </div>
          ))}
        </section>
      )}

      </div>
      <div className="it-b">
      {!orbita && <PedidoDeTroca r={r} eu={eu} membros={membros} />}
      {!orbita && <div className="it-lados" role="group" aria-label="O que ver">{lados.map(([id, t, n]) => <button key={id} type="button" aria-pressed={vendo === id} onClick={() => setLado(id)}>{t}{n > 0 && <i>{n}</i>}</button>)}</div>}
      {!orbita && comP && <div data-lado="pauta">{pauta}</div>}
      {!orbita && fazAta && <div data-lado="ata"><FazerAta r={r} eu={eu} membros={membros} />{!comP && <div className="rpa"><PassarOuTrocar r={r} eu={eu} membros={membros} /></div>}</div>}
      <section className="bloco" data-lado="gente"><h2>Participantes</h2>
        {ps.map(([id, p]) => <div key={id} className="pessoa-linha"><Avatar nome={p.nome} uid={id} /><span>{p.nome}<small data-status={p.status}>{STATUS[p.status]}{p.justificativa ? ` · "${p.justificativa}"` : ''}</small></span></div>)}
        {dono && r.status !== 'encerrada' && (convidar ? (
          <>
            <EscolherPessoas membros={membros.filter((m) => m.ativo && m.id !== r.criador && !r.participantes?.[m.id])} escolhidos={mais} mudar={setMais} online={online} />
            <button className="primario" disabled={ocupado || !mais.length} onClick={() => void executar(async () => {
              await mudarReuniao(r.id, Object.fromEntries(membros.filter((m) => mais.includes(m.id)).map((m) => [`participantes/${m.id}`, { nome: m.nome, status: 'convidado' }]))); setMais([]); setConvidar(false)
            })}>Convidar</button>
          </>
        ) : <button className="mini" onClick={() => setConvidar(true)}>+ Convidar mais</button>)}
      </section>

      <section className="bloco" data-lado="anexos"><h2>Fotos e anexos</h2>
        <p className="dica">Foto ou PDF. Aparece para quem está na reunião.</p>
        {(r.anexos ?? []).map((a) => /^image\//.test(a.tipo) ? <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" title="Ver em tela cheia" onClick={noToque(() => abrirNaFoto('Fotos da reunião', [filmeDosAnexos(r.anexos ?? [], { nome: r.assunto })], a.url))}><img src={a.url} alt={a.nome} style={{ maxWidth: '100%' }} /></a> : <div key={a.url}><a className="nta-doc" href={a.url} target="_blank" rel="noopener noreferrer"><i><Icone n="documento" t={22} /></i><span>{a.nome}</span></a>{!orbita && <iframe src={a.url} title={a.nome} style={{ width: '100%', height: 420, border: 0 }} />}</div>)}
        {/* dono 25/12: só vê o botão quem consegue gravar (quem chamou, o ADM e quem faz a ata); erro aparece, não some calado */}
        {erroDoAnexo && <p className="erro" role="alert">{erroDoAnexo}</p>}
        {dono && <label className="btn re-anexar"><Icone n="clipe" t={17} /> Anexar foto ou PDF<input type="file" multiple accept="image/*,application/pdf" onChange={(e) => { const arqs = Array.from(e.target.files ?? []); if (!arqs.length) return; void enviarVarios('reunioes', arqs).then((novos) => dbSet(no('reunioes', r.id, 'anexos'), [...(r.anexos ?? []), ...novos])).then(() => setErroDoAnexo(''), (x: Error) => setErroDoAnexo(/foto ou PDF/i.test(x.message) ? x.message : 'Não deu para guardar o arquivo agora. Tente de novo.')) }} /></label>}
      </section>
      {(dono || r.ata) && (
        <section className="bloco" data-lado="ata"><h2>Ata {r.ata ? `· ${quando(r.ata.em)}` : '(obrigatória para encerrar)'}</h2>
          {r.criador === eu.id && r.status !== 'encerrada' && <TrocarQuemFazAta r={r} eu={eu} membros={membros} />}
          {dono && r.status !== 'encerrada' ? (
            <>
              <textarea rows={6} value={ata} onChange={(e) => setAta(e.target.value)} placeholder="O que foi decidido, responsáveis e prazos" />
              <input value={ataLink} onChange={(e) => setAtaLink(e.target.value)} placeholder="Link da ata ou da gravação (opcional)" />
              <div className="linha-botoes">
                <button disabled={ocupado} onClick={() => void executar(() => mudarReuniao(r.id, { ata: { texto: ata.trim(), link: ataLink.trim() || undefined, em: Date.now(), por: eu.nome } }))}>Salvar ata</button>
                <button className="primario" disabled={ocupado} onClick={() => void executar(async () => {
                  if (!ata.trim()) throw new Error('A ata é obrigatória para encerrar.')
                  await mudarReuniao(r.id, { ata: { texto: ata.trim(), link: ataLink.trim() || undefined, em: Date.now(), por: eu.nome }, status: 'encerrada' })
                })}>Encerrar reunião</button>
              </div>
            </>
          ) : <><p className="descricao">{r.ata?.texto}</p>{r.ata?.link && <a href={r.ata.link} target="_blank" rel="noopener noreferrer">Link da ata</a>}<DecisoesDaAta r={r} eu={eu} membros={membros} ir={ir} /></>}
        </section>
      )}

      {comRodape && (
        <div className="linha-botoes rodape">
          {dono && r.status !== 'encerrada' && r.status === 'agendada' && <button disabled={ocupado} onClick={iniciar}><Icone n="play" t={17} /> Iniciar agora</button>}
          {dono && r.status !== 'encerrada' && <button onClick={() => setEditar(true)}><Icone n="lapis" t={17} /> Editar</button>}
          {dono && r.status !== 'encerrada' && <button className="perigo quieto" onClick={() => void pedirSenha('Excluir esta reunião. Ela vai para a lixeira e o ADM pode restaurar em até 30 dias.').then((ok) => { if (ok) void executar(async () => { await excluirReuniao(r.id); ir('#reunioes') }) })}>Excluir</button>}
          {temCentral(eu) && <BotaoCentral onde="reuniao" quem={nomeQuem(eu.nome)} ler={() => lerReuniao(r)} base={{ tipo: 'reuniao', ref: r.id, nome: r.assunto, origem: `Reunião de ${new Date(r.quando).toLocaleDateString('pt-BR')}` }} />}
        </div>
      )}
      </div>
    </article>
  )
}
