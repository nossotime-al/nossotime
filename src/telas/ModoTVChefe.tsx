import { useState } from 'react'
import type { Membro, Reuniao } from '../lib/modelo'
import { Titulo } from '../ui'
import { paraRadar } from './RadarReunioes'

export type ConteudoTV = { mostrarReunioes: boolean; mostrarAgenda: boolean; recado: string; anexo?: string }
/** B2-18: compromisso de hoje da agenda do chefe, para a TV da antessala. */
export type CompromissoTV = { id: string; titulo: string; quando: number; local?: string; tipo?: string }

/** Painel do gabinete: escolhe o que aparece na TV do chefe e escreve o recado. Salvar ainda não está ligado. */
export function ModoTVChefe({ eu, reunioes, valor, aoMudar }: { eu: Membro; reunioes: Reuniao[]; valor: ConteudoTV; aoMudar: (c: ConteudoTV) => void }) {
  const [c, setC] = useState(valor)
  const ao = (n: ConteudoTV) => { setC(n); aoMudar(n) }
  const vivas = paraRadar(reunioes).filter((r) => r.status === 'ao vivo')
  return (
    <>
      <Titulo sobre={eu.nome} titulo="Modo TV do chefe" />
      <div className="cartao">
        <label><input type="checkbox" checked={c.mostrarReunioes} onChange={(e) => ao({ ...c, mostrarReunioes: e.target.checked })} /> Reuniões acontecendo agora ({vivas.length})</label><br />
        <label><input type="checkbox" checked={c.mostrarAgenda} onChange={(e) => ao({ ...c, mostrarAgenda: e.target.checked })} /> Agenda de hoje</label>
      </div>
      <div className="cartao" style={{ marginTop: 10 }}>
        <label className="campo">Recado para a TV<textarea value={c.recado} onChange={(e) => ao({ ...c, recado: e.target.value })} rows={3} /></label>
        <label className="campo">Anexo (nome do arquivo)<input value={c.anexo ?? ''} onChange={(e) => ao({ ...c, anexo: e.target.value || undefined })} placeholder="Ex.: cronograma.pdf" /></label>
      </div>
    </>
  )
}

/** Tela da TV (ocupa a tela toda). Reuniões em violeta que pisca, agenda e recado. */
export function TelaTVChefe({ orgao, reunioes, conteudo, agenda = [] }: { orgao: string; reunioes: Reuniao[]; conteudo: ConteudoTV; agenda?: CompromissoTV[] }) {
  const vivas = paraRadar(reunioes).filter((r) => r.status === 'ao vivo')
  return (
    <div style={{ minHeight: '100vh', background: '#1f1036', color: '#fff', padding: 40, boxSizing: 'border-box' }}>
      <h1 style={{ margin: 0, fontSize: 34 }}>{orgao}</h1>
      <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 24, marginTop: 24 }}>
        <div>
          {conteudo.mostrarReunioes && vivas.map((r) => (
            <div key={r.id} className="reuniao-ao-vivo" style={{ padding: 22, marginBottom: 14 }}>
              <span className="etiqueta-vivo">● AO VIVO</span>
              <div style={{ fontSize: 30, fontWeight: 700, marginTop: 8 }}>{r.titulo}</div>
              <small>{r.presentes} de {r.total} presentes</small>
            </div>
          ))}
        </div>
        {conteudo.mostrarAgenda && <div style={{ background: '#fff', color: '#1d2b3a', borderRadius: 18, padding: 22 }}>
          <b style={{ fontSize: 24 }}>Agenda de hoje</b>
          {!agenda.length && <p style={{ fontSize: 18, color: '#5b6b7c' }}>Nenhum compromisso hoje.</p>}
          {agenda.map((c) => <div key={c.id} className="tv-agenda-l"><b>{new Date(c.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</b><span>{c.titulo}{(c.local || c.tipo) && <small>{[c.tipo, c.local].filter(Boolean).join(' · ')}</small>}</span></div>)}
        </div>}
      </div>
      {(conteudo.recado || conteudo.anexo) && (
        <div style={{ background: '#fff8e1', color: '#4a3800', borderRadius: 18, padding: 20, marginTop: 24, fontSize: 24 }}>
          {conteudo.recado}{conteudo.anexo && <div style={{ marginTop: 8 }}>Anexo: {conteudo.anexo}</div>}
        </div>
      )}
    </div>
  )
}
