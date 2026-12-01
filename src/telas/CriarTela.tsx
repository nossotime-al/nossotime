import { useState } from 'react'
import { Titulo } from '../ui'
import type { Membro } from '../lib/modelo'

type Visao = 'lista' | 'numeros' | 'mapa'

/** Criar Tela, opção 2: passo a passo (1. o que mostrar, 2. detalhes). Ainda não salva no banco. */
export function CriarTela({ eu }: { eu: Membro }) {
  const [passo, setPasso] = useState<1 | 2>(1)
  const [visao, setVisao] = useState<Visao>('lista')
  const [titulo, setTitulo] = useState('')
  const [quemVe, setQuemVe] = useState('')

  const visoes: { id: Visao; rotulo: string }[] = [
    { id: 'lista', rotulo: '📋 Lista' },
    { id: 'numeros', rotulo: '🔢 Números' },
    { id: 'mapa', rotulo: '🗺️ Mapa' },
  ]

  return (
    <>
      <Titulo sobre={eu.nome} titulo="Criar Tela" />
      {passo === 1 && (
        <div className="cartao">
          <b>Passo 1 · O que mostrar</b>
          <div className="opcoes" style={{ marginTop: 8 }}>
            {visoes.map((v) => (
              <button key={v.id} type="button" className={'opcao' + (visao === v.id ? ' on' : '')} onClick={() => setVisao(v.id)}>{v.rotulo}</button>
            ))}
          </div>
          <button type="button" className="botao-principal" style={{ width: '100%', marginTop: 12 }} onClick={() => setPasso(2)}>Próximo</button>
        </div>
      )}
      {passo === 2 && (
        <div className="cartao">
          <b>Passo 2 · Detalhes</b>
          <div className="form" style={{ marginTop: 8 }}>
            <label className="campo">Título da tela<input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Vistorias da semana" /></label>
            <label className="campo">Quem vê<input value={quemVe} onChange={(e) => setQuemVe(e.target.value)} placeholder="Escolha as pessoas" /></label>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button type="button" className="botao" onClick={() => setPasso(1)}>Voltar</button>
            <button type="button" className="botao-principal" style={{ flex: 1 }} disabled={!titulo.trim()}>Criar tela</button>
          </div>
        </div>
      )}
    </>
  )
}
