import { sairDaVisita } from '../lib/firebase'
import { Icone } from '../icones'
import './visita.css'

/** B2-16: faixa fixa enquanto o chefe do topo está dentro de uma secretaria. */
export function FaixaVisita({ nomeOrg }: { nomeOrg: string }) {
  return (
    <div className="vs-faixa" role="status">
      <span><Icone n="secretarias" t={18} /> Você está na <b>{nomeOrg}</b></span>
      <button onClick={() => { sairDaVisita(); location.hash = '#prefeitura'; location.reload() }}>Voltar ao meu painel</button>
    </div>
  )
}
