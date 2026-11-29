import { createRoot } from 'react-dom/client'
import './src/estilo.css'
import { Painel } from './src/telas/Painel'
import { aplicarModelo } from './src/telas/Ajustes'
const q = new URLSearchParams(location.search)
aplicarModelo(q.get('m') || '4')
const agora = Date.now()
const nomes = ['Reforma do telhado EM Brito', 'Merenda CMEI Sol', 'Transporte zona rural', 'Licitação de carteiras', 'Pintura da EM Pinheiro', 'Ar-condicionado da sede', 'Matrícula 2027', 'Formação de professores', 'Compra de livros', 'Quadra da EM Jatiúca', 'Internet nas escolas', 'Uniformes', 'Muro da EM Farol', 'Banheiros CMEI Lua']
const it = (n: number, st: any, prazo: number) => ({ id: 'i' + n, tipo: n % 2 ? 'comando' : 'chamado', nivel: n % 4 ? 'normal' : 'urgente', formato: n % 5 ? 'simples' : 'obra', local: 'Jatiúca', responsavel: 'b', responsavel_nome: 'Bruno', progresso: 40, titulo: nomes[n % nomes.length], prazo: agora + prazo * 864e5, criador: 'a', criador_nome: 'Ana', criador_assinatura: 'Secretária - Ana', criado_em: agora - n * 864e5, status: st, participantes: { b: { nome: n % 2 ? 'Bruno Lima' : 'Carla Souza', papel: 'destino', adicionado_por: 'a', em: 0 } } }) as any
const itens = Array.from({ length: 18 }, (_, k) => it(k, k % 6 === 5 ? 'resolvido' : k % 3 ? 'andamento' : 'aberto', [-2, 3, 1, 5, -1, 0.3][k % 6]))
itens.filter((i) => i.status === 'resolvido').forEach((i) => (i.fechamento = { uid: 'b', nome: 'Carla', em: agora - 864e5, texto: 'ok' }))
const membros = ['Ana Souza', 'Bruno Lima', 'Carla Souza', 'Davi Melo', 'Eva Rocha', 'Fábio Reis', 'Gil Prado'].map((nome, k) => ({ id: 'm' + k, nome, tipo: k ? 'setor' : 'secretario', setor_nome: ['', 'Obras', 'Merenda', 'Transporte', 'RH', 'TI', 'Pedagógico'][k], ativo: true })) as any
const eu = membros[0]
const reunioes = [{ id: 'r1', assunto: 'Reunião com diretores', quando: agora + 3600e3, criador: 'm0', criador_nome: 'Ana', criador_tipo: 'secretario', criada_em: agora, status: 'agendada' }] as any
const lat = q.get('l') || 'A'
const aba = (t: string, i: string, on?: boolean, n?: number) => <a className={on ? 'on' : ''} href="#"><i>{i}</i><span>{t}</span>{n ? <b className="contador">{n}</b> : null}</a>
createRoot(document.getElementById('r')!).render(
  <div className="app" data-lateral={lat}>
    <header className="topo"><a href="#" className="marca-topo"><span><b>Nosso Time Maceió</b><small>SEMED</small></span></a><div className="topo-acoes"><a className="so-desktop btn sala-btn">📺 Sala de Comando</a><button className="btn quieto">🔄</button><button className="btn quieto menu-btn">☰</button></div></header>
    <main className="conteudo"><Painel eu={eu} itens={itens} membros={membros} online={new Set(['m1', 'm2', 'm3'])} reunioes={reunioes} ir={() => {}} veTudo premium={q.has('p')} /></main>
    <nav className="dock">
      <a href="#" className="dock-marca so-lateral"><img src="/icone.svg" alt="" /><span><b>Nosso Time Maceió</b><small>SEMED</small></span></a>
      {aba('Painel', '🏠', true)}{aba('Caixa', '📋', false, 4)}
      <a href="#" className="central"><i>＋</i><span>Comando</span></a>
      {aba('Reuniões', '📅', false, 1)}{aba('Chat', '💬', false, 2)}
      <span className="dock-base so-lateral"><a href="#"><i>📺</i>Sala de Comando</a><a href="#"><i>⚙️</i>Configurações</a><span className="dock-eu"><b>Ana Souza</b><small>Secretária - Ana · online</small></span></span>
    </nav>
  </div>)
