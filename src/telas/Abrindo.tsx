/*
 * O app abrindo. Dono 29/12: "aparece duas vezes o nome nosso time, eu quero que fique só um, o grande mais claro".
 * Depois de baixar a versão nova o app recomeça; aqui fica o MESMO nome, no mesmo lugar e tamanho do fim do Atualizar, já parado,
 * e a página inicial (index.html, #abertura) traz o mesmo desenho antes de o app carregar. Trava: scripts/trava-um-nome-so.mjs.
 */
import logoEscuro from '../assets/nosso-time-escuro.svg'
import './atualizar-anim.css'
import './abrindo.css'

export const Abrindo = () => (
  <div className="aa aa-ck aa-feito aa-marca aa-abrindo" role="status">
    <i className="aa-fundo" /><div className="aa-logo"><img src={logoEscuro} alt="Nosso Time" /><i className="aa-linha" /></div>
  </div>
)
