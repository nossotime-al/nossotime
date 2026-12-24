import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../../icones'

/** Cor, página, ordem e tirar, para um bloco em cena: as mesmas mudanças dos Cartões, guardadas no mesmo lugar. */
export function ArrumarBloco({ titulo, cores, cor, pagina, paginas, mudarCor, irPara, passo, tirar, fechar }: {
  titulo: string; cores: { id: string; nome: string; fundo: string }[]; cor?: string; pagina: number; paginas: number
  mudarCor: (id?: string) => void; irPara: (n: number) => void; passo: (d: -1 | 1) => void; tirar?: () => void; fechar: () => void
}) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) })
  return createPortal(<div className="ini-solta ini"><div className="ini-veu" onClick={fechar}>
    <div className="ini-janela arr-bloco" role="dialog" aria-label={'Arrumar ' + titulo} onClick={(e) => e.stopPropagation()}>
      <header><b>{titulo}</b><button type="button" className="ini-x" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={20} /></button></header>
      <h3>Cor do bloco</h3>
      <div className="arr-cores" role="radiogroup" aria-label="Cor do bloco">
        <button type="button" role="radio" aria-checked={!cor} className={cor ? '' : 'on'} onClick={() => mudarCor()}><i className="pad" />Padrão</button>
        {cores.map((c) => <button key={c.id} type="button" role="radio" aria-checked={cor === c.id} className={cor === c.id ? 'on' : ''} onClick={() => mudarCor(c.id)}><i style={{ background: c.fundo }} />{c.nome}</button>)}
      </div>
      <h3>Em que página ele fica</h3>
      <div className="ini-atalhos">{Array.from({ length: paginas }, (_, k) => <button key={k} type="button" aria-pressed={pagina === k + 1} disabled={pagina === k + 1} onClick={() => irPara(k + 1)}>Página {k + 1}</button>)}</div>
      <h3>Ordem na página</h3>
      <div className="ini-atalhos"><button type="button" onClick={() => passo(-1)}>Para antes</button><button type="button" onClick={() => passo(1)}>Para depois</button></div>
      {tirar && <button type="button" className="ini-bt arr-tira" onClick={tirar}><Icone n="lixeira" t={18} />Tirar desta página</button>}
    </div>
  </div></div>, document.body)
}
