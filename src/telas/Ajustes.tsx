import { useState } from 'react'
import { GuiaIphone, precisaGuiaIphone } from './GuiaIphone'
import { marcaGuardada } from '../lib/marcaApp'
import { sair } from '../lib/acesso'
import { ativarAlertas, alertar, ativos, bloqueados, instalado, instalar, passosInstalacao, podeInstalar, prefs, suportado } from '../lib/alertas'
import { mudarMembro } from '../lib/acesso'
import { assinatura, type Membro } from '../lib/modelo'
import { Titulo, useAcao } from '../ui'

export const MODELOS = [
  { id: '1', nome: 'Modelo 1 · Institucional Azul', cores: ['#103656', '#f5a623', '#f3f6fa'] },
  { id: '2', nome: 'Modelo 2 · Sala de Comando', cores: ['#0b1220', '#38bdf8', '#7b5cff'] },
  { id: '3', nome: 'Modelo 3 · Minimalista Claro', cores: ['#ffffff', '#0f766e', '#e11d48'] },
]
export function modeloAtual(): string { try { return localStorage.getItem('nt-modelo') || '1' } catch { return '1' } }
export function aplicarModelo(id = modeloAtual()) {
  document.documentElement.dataset.modelo = id
  const cor = id === '2' ? '#0b1220' : id === '3' ? '#ffffff' : '#103656'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', cor)
}

export function Ajustes({ eu }: { eu: Membro }) {
  const [modelo, setModelo] = useState(modeloAtual())
  const [vib, setVib] = useState(prefs.vibrar)
  const [som, setSom] = useState(prefs.som)
  const [nome, setNome] = useState(eu.nome)
  const [, forca] = useState(0)
  const [guiaIos, setGuiaIos] = useState(false)
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  return (
    <>
      <Titulo sobre={assinatura(eu)} titulo="Configurações" />
      <Mensagens />
      <section className="bloco">
        <h2>Modelo de layout</h2>
        <div className="modelos">
          {MODELOS.map((m) => (
            <button key={m.id} className={'modelo' + (modelo === m.id ? ' on' : '')} onClick={() => { try { localStorage.setItem('nt-modelo', m.id) } catch { /* */ } aplicarModelo(m.id); setModelo(m.id) }}>
              <span className="amostra">{m.cores.map((c) => <i key={c} style={{ background: c }} />)}</span>{m.nome}
            </button>
          ))}
        </div>
      </section>
      <section className="bloco">
        <h2>Alertas no aparelho</h2>
        <p className="dica">{ativos() ? '✅ Alertas ativados neste aparelho.' : bloqueados() ? '⛔ Alertas bloqueados. Libere as notificações deste site nos ajustes do aparelho.' : suportado() ? 'Os alertas ainda não foram ativados.' : precisaGuiaIphone() ? 'No iPhone, os alertas precisam do app instalado na Tela de Início. Toque em Ativar Alertas para ver como.' : 'Este navegador não mostra alertas.'}</p>
        <div className="linha-botoes">
          {!ativos() && <button className="primario" disabled={ocupado} onClick={() => { if (precisaGuiaIphone()) { setGuiaIos(true); return } void executar(async () => { await ativarAlertas(); forca((x) => x + 1) }) }}>🔔 Ativar Alertas</button>}
          <button disabled={ocupado} onClick={() => void executar(async () => { await alertar('Teste do Nosso Time', 'Se você está vendo isto, os alertas funcionam.'); setAviso('Teste enviado.') })}>Testar</button>
          <button disabled={ocupado} onClick={() => void executar(async () => { await alertar('Teste URGENTE', 'Urgente vibra forte.', true) })}>Testar urgente</button>
        </div>
        {guiaIos && <GuiaIphone nome={'Nosso Time ' + (marcaGuardada() || '')} fechar={() => setGuiaIos(false)} />}
        <label className="troca"><input type="checkbox" checked={vib} onChange={(e) => { prefs.vibrar = e.target.checked; setVib(e.target.checked) }} /> Vibrar</label>
        <label className="troca"><input type="checkbox" checked={som} onChange={(e) => { prefs.som = e.target.checked; setSom(e.target.checked) }} /> Som</label>
      </section>
      {!instalado() && (
        <section className="bloco">
          <h2>Instalar como aplicativo</h2>
          {podeInstalar() ? <button className="primario" onClick={() => void instalar()}>📲 Instalar</button> : <p className="dica">{passosInstalacao()}</p>}
        </section>
      )}
      <section className="bloco">
        <h2>Meu nome</h2>
        <div className="linha-botoes"><input value={nome} onChange={(e) => setNome(e.target.value)} />
          <button disabled={ocupado || !nome.trim()} onClick={() => void executar(async () => { await mudarMembro(eu.id, { nome: nome.trim() }); setAviso('Nome salvo.') })}>Salvar</button></div>
        <p className="dica">Senha: use "Esqueci a senha" na tela de entrada. Ninguém (nem o ADM) vê a sua senha.</p>
      </section>
      <button className="quieto largo" onClick={() => void sair()}>Sair do Nosso Time</button>
    </>
  )
}
