import { useEffect, useState } from 'react'
import { onValue, set } from 'firebase/database'
import { no } from '../lib/firebase'
import type { Membro, Reuniao } from '../lib/modelo'
import { Titulo } from '../ui'
import { paraRadar } from './RadarReunioes'

export type ConteudoTV = { mostrarReunioes: boolean; mostrarAgenda: boolean; recado: string; anexo?: string }

/** Painel do gabinete: escolhe o que aparece na TV do chefe e escreve o recado. Salvar ainda não está ligado. */
const VAZIO: ConteudoTV = { mostrarReunioes: true, mostrarAgenda: true, recado: '' }

export function ModoTVChefe({ eu, reunioes }: { eu: Membro; reunioes: Reuniao[] }) {
  const [c, setC] = useState<ConteudoTV>(VAZIO)
  // carrega o que já está salvo para o órgão
  useEffect(() => onValue(no('tv'), (snap) => { if (snap.exists()) setC({ ...VAZIO, ...(snap.val() as ConteudoTV) }) }), [])
  // grava ao mudar (quem tem acesso ao órgão escreve)
  const ao = (n: ConteudoTV) => { setC(n); void set(no('tv'), { ...n, atualizado_por: eu.nome, atualizado_em: Date.now() }) }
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
export function TelaTVChefe({ orgao, reunioes, conteudo }: { orgao: string; reunioes: Reuniao[]; conteudo: ConteudoTV }) {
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
        {conteudo.mostrarAgenda && <div style={{ background: '#fff', color: '#1d2b3a', borderRadius: 18, padding: 22 }}><b>Agenda de hoje</b></div>}
      </div>
      {(conteudo.recado || conteudo.anexo) && (
        <div style={{ background: '#fff8e1', color: '#4a3800', borderRadius: 18, padding: 20, marginTop: 24, fontSize: 24 }}>
          {conteudo.recado}{conteudo.anexo && <div style={{ marginTop: 8 }}>📎 {conteudo.anexo}</div>}
        </div>
      )}
    </div>
  )
}
