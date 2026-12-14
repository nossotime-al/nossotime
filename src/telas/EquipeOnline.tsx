import { useEffect, useMemo, useState } from 'react'
import type { Membro } from '../lib/modelo'
import { nomeTipo } from '../lib/modelo'
import { iniciais } from '../ui'
import { FotoOu } from '../lib/fotoPerfil'
import { Icone } from '../icones'

/*
 * Equipe online (pedido do dono, 30/11/2026): no painel fica só um botão com quantas pessoas estão online.
 * Tocou, abre a lista (com busca), que aguenta 100 pessoas ou mais sem crescer o painel.
 */
export function EquipeOnline({ pessoas, ir }: { pessoas: Membro[]; ir: (h: string) => void }) {
  const [aberta, setAberta] = useState(false)
  const n = pessoas.length
  return (
    <>
      <button type="button" className={'eo-botao' + (n ? '' : ' vazio')} onClick={() => (n ? setAberta(true) : ir('#chat'))} aria-haspopup="dialog">
        <span className="eo-ic"><Icone n="equipe" t={20} /></span>
        <span className="eo-txt"><b>{n}</b>{n === 1 ? 'pessoa online agora' : 'pessoas online agora'}</span>
        <span className="eo-ver">{n ? 'Ver quem' : 'Abrir chat'}<Icone n="seta" t={16} /></span>
      </button>
      {aberta && <ListaOnline pessoas={pessoas} ir={ir} fechar={() => setAberta(false)} />}
    </>
  )
}

function ListaOnline({ pessoas, ir, fechar }: { pessoas: Membro[]; ir: (h: string) => void; fechar: () => void }) {
  const [busca, setBusca] = useState('')
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [fechar])
  const papel = (m: Membro) => (m.tipo === 'setor' ? m.setor_nome || 'Servidor(a)' : nomeTipo(m.tipo))
  const lista = useMemo(() => {
    const b = busca.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    return [...pessoas]
      .sort((a, c) => a.nome.localeCompare(c.nome, 'pt-BR'))
      .filter((m) => !b || (m.nome + ' ' + papel(m)).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(b))
  }, [pessoas, busca])
  return (
    <div className="eo-fundo" onClick={fechar}>
      <div className="eo-janela" role="dialog" aria-modal="true" aria-label="Equipe online" onClick={(e) => e.stopPropagation()}>
        <div className="eo-topo">
          <div><b>Equipe online</b><small><i className="eo-ponto" />{pessoas.length} {pessoas.length === 1 ? 'pessoa' : 'pessoas'} agora</small></div>
          <button type="button" className="eo-x" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={20} /></button>
        </div>
        {pessoas.length > 6 && (
          <label className="eo-busca"><Icone n="busca" t={18} /><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou setor" autoFocus /></label>
        )}
        <div className="eo-lista">
          {lista.map((m) => (
            <button type="button" key={m.id} className="eo-linha" onClick={() => { fechar(); ir('#chat/' + m.id) }}>
              <span className="eo-av"><FotoOu uid={m.id}>{iniciais(m.nome)}</FotoOu></span>
              <span className="eo-nome"><b>{m.nome}</b><small>{papel(m)}</small></span>
              <span className="eo-msg">Conversar<Icone n="seta" t={14} /></span>
            </button>
          ))}
          {!lista.length && <p className="eo-nada">Ninguém com esse nome online agora.</p>}
        </div>
      </div>
    </div>
  )
}
