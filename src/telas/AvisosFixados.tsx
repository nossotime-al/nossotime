import { AltoDaJanela } from './fone/Completa'
import { useEffect, useState } from 'react'
import { INST } from '../lib/firebase'
import {
  carregarEnviados, enviarFixado, fecharFixado, pendentesPara, retirarFixado,
  type Enviado, type Fixado, type ModeloAviso,
} from '../lib/fixados'
import { nomeGoverno, type Membro } from '../lib/modelo'
import { Titulo, useAcao } from '../ui'
import { pedirSenha } from './PedirSenha'
import './avisos-fixados.css'
import { BotaoRelatorio } from './Relatorio'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'

const quando = (t: number) => {
  const d = new Date(t); const hoje = new Date()
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === hoje.toDateString()) return `hoje, ${hora}`
  const ontem = new Date(hoje.getTime() - 864e5)
  if (d.toDateString() === ontem.toDateString()) return `ontem, ${hora}`
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${hora}`
}
const Ic = ({ d, s = 18 }: { d: string; s?: number }) => <svg className="fx-ic" width={s} height={s} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: d }} />
const IC = {
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  meg: '<path d="M3 11v2a1 1 0 001 1h2l5 4V6L6 10H4a1 1 0 00-1 1z"/><path d="M15 9a4 4 0 010 6M18 6a8 8 0 010 12"/>',
  pin: '<path d="M9 4h6l-1 6 3 3H7l3-3z"/><path d="M12 13v7"/>',
  clip: '<path d="M21 11l-8.5 8.5a5 5 0 01-7-7L14 4a3.3 3.3 0 014.7 4.7L10 17.4a1.7 1.7 0 01-2.4-2.4l7.8-7.8"/>',
  ok: '<path d="M5 12l5 5L20 7"/>',
  bld: '<path d="M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6M9 11h.01M15 11h.01"/>',
  olho: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  send: '<path d="M4 12l16-8-6 16-3-7z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
}
const Anexo = ({ a }: { a: Fixado }) => a.anexo ? <a className="fx-anexo" href={a.anexo.url} target="_blank" rel="noopener"><Ic d={IC.clip} s={15} />{a.anexo.nome}</a> : null

/* ------------------------------------------------------------------ o aviso na tela de quem recebe */
/**
 * Modelos B (janela) e C (comunicado) cobrem a tela ao abrir o app; o A (faixa) fica no topo do Painel.
 * "Depois" (só no B) esconde até a próxima vez que o app abrir; só "Fechar aviso" grava que a pessoa fechou.
 */
export function AvisosNaTela({ eu, lista, modelo, rota, marca, nomeOrg, logo }: { eu: Membro; lista: Fixado[]; modelo: ModeloAviso; rota: string; marca: string; nomeOrg: string; logo: string }) {
  const [adiados, setAdiados] = useState<Set<string>>(new Set())
  const pend = pendentesPara(lista, eu.id).filter((a) => !adiados.has(a.id))
  if (!pend.length) return null
  const fechar = (a: Fixado) => { void fecharFixado(a, eu.id); setAdiados((s) => new Set(s).add(a.id)) }
  if (modelo === 'A') {
    if (rota && rota !== 'painel') return null
    return (
      <div className="fx-faixas">
        {pend.map((a) => (
          <div key={a.id} className={'fx-faixa' + (a.urgente ? ' urg' : '')} role="alert">
            <div className="de"><Ic d={a.urgente ? IC.pin : IC.meg} s={14} />{a.por_cargo}{a.urgente ? ' · Urgente' : ''}</div>
            <button className="x" aria-label="Fechar aviso" title="Fechar aviso" onClick={() => fechar(a)}><Ic d={IC.x} s={15} /></button>
            <b>{a.titulo}</b>{a.texto && <p>{a.texto}</p>}
            <div className="rod"><span>{a.por_nome} · {quando(a.em)}</span>{a.anexo ? <a href={a.anexo.url} target="_blank" rel="noopener">Ver anexo</a> : <span>{a.para_nome}</span>}</div>
          </div>
        ))}
      </div>
    )
  }
  const a = pend[0]
  const total = pendentesPara(lista, eu.id).length
  const pos = total - pend.length + 1
  if (modelo === 'C') return (
    <div className="fx-oficio" role="dialog" aria-modal="true" aria-label="Aviso">
      <div className="folha">
        {logo ? <img src={logo} alt="" className="bras-img" /> : <div className="bras"><Ic d={IC.bld} s={22} /></div>}
        <div className="org">{nomeGoverno()} de {marca}<br />{a.por_cargo}</div>
        <div className="tit">Comunicado{a.urgente ? ' · Urgente' : ''}</div>
        <h2>{a.titulo}</h2><hr />
        {a.texto && <p>{a.texto}</p>}
        <Anexo a={a} />
        <div className="ass"><i />{a.por_nome}<small>{a.por_cargo} · {quando(a.em)} · {a.para_nome}</small></div>
      </div>
      <div className="pe">{total > 1 && <span className="cnt">{pos} de {total}</span>}<button className="primario" onClick={() => fechar(a)}><Ic d={IC.ok} s={17} />Li o aviso</button></div>
    </div>
  )
  return (
    <div className="fx-veu" role="dialog" aria-modal="true" aria-label="Aviso">
      <div className="fx-jan"><AltoDaJanela />
        <div className="pos"><span>AVISO {pos} DE {total}</span><span className="pts">{Array.from({ length: Math.min(total, 6) }, (_, i) => <i key={i} className={i === pos - 1 ? 'on' : ''} />)}</span></div>
        <div className="de"><i><Ic d={IC.meg} /></i><div><b>{a.por_cargo}</b><small>{a.por_nome} · {quando(a.em)}</small></div>{a.urgente && <span className="fx-urg">Urgente</span>}</div>
        <h2>{a.titulo}</h2>
        {a.texto && <p>{a.texto}</p>}
        <Anexo a={a} />
        <div className="acoes"><button onClick={() => setAdiados((s) => new Set(s).add(a.id))}>Depois</button><button className="primario" onClick={() => fechar(a)}>Fechar aviso</button></div>
        <small className="fx-org">{nomeOrg}</small>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ #avisos: criar e acompanhar */
export function AvisosTela({ eu, cargo, secretarias, gabineteOrg }: { eu: Membro; cargo: string; secretarias: { org: string; nome: string }[]; gabineteOrg: string }) {
  const [novo, setNovo] = useState(false)
  const [enviados, setEnviados] = useState<Enviado[] | null>(null)
  const [v, setV] = useState(0)
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  // secretaria única: o aviso só vai para a própria secretaria
  const destinos = secretarias.filter((s) => s.org !== gabineteOrg)
  useEffect(() => { void carregarEnviados(secretarias).then(setEnviados) }, [secretarias, v, INST])
  if (novo) return <NovoAviso eu={eu} cargo={cargo} destinos={destinos} voltar={(ok) => { setNovo(false); if (ok) { setAviso('Aviso enviado. Ele fica na tela de cada pessoa até ela fechar.'); setV((n) => n + 1) } }} />
  const noAr = enviados?.filter((e) => !e.a.retirado_em) ?? []
  const fora = enviados?.filter((e) => e.a.retirado_em) ?? []
  return (
    <div className="fx-tela">
      <Titulo sobre={cargo} titulo="Avisos"><BotaoRelatorio rotulo={<><Icone n="documento" t={15} /> Relatório</>} gerar={(d) => {
        const l = (enviados ?? []).filter((e) => e.a.em >= (d || 0))
        return { titulo: 'Avisos fixados', sub: cargo, numeros: [{ rotulo: 'Avisos', valor: l.length }, { rotulo: 'No ar', valor: l.filter((e) => !e.a.retirado_em).length }],
          secoes: [{ titulo: 'Quem já viu', colunas: ['Aviso', 'Para', 'Enviado', 'Por', 'Fecharam', 'Situação'], linhas: l.map((e) => [e.a.titulo + (e.a.urgente ? ' (urgente)' : ''), e.a.para_nome, quando(e.a.em), e.a.por_nome, `${e.fecharam} de ${e.total}`, e.a.retirado_em ? 'Retirado' : 'No ar']), barra: undefined }] }
      }} /></Titulo>
      <Mensagens />
      <button className="primario largo" onClick={() => setNovo(true)}>+ Novo aviso <Ajuda chave="g4-novo-aviso" /></button>
      {enviados === null ? <p className="suave">Carregando…</p> : <>
        <h3 className="fx-sec">No ar <span>{noAr.length}</span></h3>
        {!noAr.length && <p className="suave">Nenhum aviso no ar agora.</p>}
        {noAr.map((e) => (
          <div key={e.id} className="fx-card">
            <div className="lin">{e.a.urgente ? <span className="fx-urg">Urgente</span> : <span className="fx-nor">Normal</span>}
              <button className="link" disabled={ocupado} onClick={() => void executar(async () => { if (!(await pedirSenha(`Retirar o aviso "${e.a.titulo}" da tela de todos`))) return; await retirarFixado(e.id, e.orgs); setAviso('Aviso retirado.'); setV((n) => n + 1) })}>Retirar</button></div>
            <b>{e.a.titulo}</b><p>{e.a.para_nome} · {quando(e.a.em)} · {e.a.por_nome}</p>
            <div className="barra"><i style={{ width: `${e.total ? Math.min(100, Math.round((e.fecharam / e.total) * 100)) : 0}%` }} /></div>
            <div className="mt"><Ic d={IC.olho} s={13} />Fechado por {e.fecharam} de {e.total} {e.total === 1 ? 'pessoa' : 'pessoas'}</div>
          </div>
        ))}
        {fora.length > 0 && <h3 className="fx-sec">Retirados <span>{fora.length}</span></h3>}
        {fora.slice(0, 20).map((e) => <div key={e.id} className="fx-card apagado"><b>{e.a.titulo}</b><p>Retirado em {new Date(e.a.retirado_em!).toLocaleDateString('pt-BR')} · fechado por {e.fecharam} de {e.total}</p></div>)}
      </>}
    </div>
  )
}

function NovoAviso({ eu, cargo, destinos, voltar }: { eu: Membro; cargo: string; destinos: { org: string; nome: string }[]; voltar: (ok: boolean) => void }) {
  const [titulo, setTitulo] = useState('')
  const [texto, setTexto] = useState('')
  const [urgente, setUrgente] = useState(false)
  const [todas, setTodas] = useState(true)
  const [escolha, setEscolha] = useState<Set<string>>(new Set())
  const [arquivo, setArquivo] = useState<File | null>(null)
  const { ocupado, executar, Mensagens } = useAcao()
  const temSecretarias = destinos.length > 0
  const orgs = !temSecretarias ? [] : todas ? destinos.map((d) => d.org) : [...escolha]
  const paraNome = !temSecretarias ? 'Toda a equipe' : todas ? 'Todas as secretarias' : orgs.length ? destinos.filter((d) => escolha.has(d.org)).map((d) => d.nome).join(', ') : 'Só o Gabinete'
  const enviar = () => executar(async () => {
    if (!titulo.trim()) throw new Error('Escreva o título do aviso.')
    if (!(await pedirSenha(`Mandar o aviso "${titulo.trim()}" para ${paraNome}. Ele fica na tela de cada pessoa.`))) return
    await enviarFixado(eu, cargo, { titulo, texto, urgente, orgs, para_nome: paraNome }, arquivo)
    voltar(true)
  })
  return (
    <form className="fx-tela" onSubmit={(e) => { e.preventDefault(); void enviar() }}>
      <button type="button" className="link voltar" onClick={() => voltar(false)}>‹ Voltar</button>
      <Titulo sobre={cargo} titulo="Novo aviso" />
      <Mensagens />
      <label className="campo">Título<input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={140} required placeholder="Ex.: Ponto facultativo na sexta-feira" /></label>
      <label className="campo">Mensagem<textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={4000} rows={4} /></label>
      {temSecretarias && <div className="campo">Para quem
        <div className="fx-chips">
          <button type="button" className={todas ? 'on' : ''} aria-pressed={todas} onClick={() => setTodas(true)}>Todas as secretarias</button>
          {destinos.map((d) => <button type="button" key={d.org} className={!todas && escolha.has(d.org) ? 'on' : ''} aria-pressed={!todas && escolha.has(d.org)}
            onClick={() => { setTodas(false); setEscolha((s) => { const n = new Set(s); if (n.has(d.org)) n.delete(d.org); else n.add(d.org); return n }) }}>{d.nome}</button>)}
          <button type="button" className={!todas && !escolha.size ? 'on' : ''} onClick={() => { setTodas(false); setEscolha(new Set()) }}>Só o Gabinete</button>
        </div>
      </div>}
      <div className="campo">Importância
        <div className="fx-seg"><button type="button" className={!urgente ? 'on' : ''} onClick={() => setUrgente(false)}>Normal</button><button type="button" className={urgente ? 'on urg' : ''} onClick={() => setUrgente(true)}>Urgente</button></div>
      </div>
      <div className="campo">Anexo (opcional)
        <label className="fx-arquivo"><Ic d={IC.clip} s={16} />{arquivo ? arquivo.name : 'Escolher foto ou PDF'}<input type="file" accept="image/*,application/pdf" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} /></label>
      </div>
      <button className="primario largo" disabled={ocupado}><Ic d={IC.send} s={17} />{ocupado ? 'Enviando…' : 'Enviar aviso'} <Ajuda chave="g4-enviar-aviso" /></button>
      <p className="fx-nota"><Ic d={IC.info} s={15} />Fica na tela de cada pessoa ao abrir o app até ela fechar. Quem tem os alertas ligados recebe também no celular.</p>
    </form>
  )
}
