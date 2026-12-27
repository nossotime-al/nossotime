import { MarcaNoAlto } from './fone/Completa'
import { pedirSenha } from './PedirSenha'
/*
 * Complementos do painel (pedido do dono, 29/11): tela premium própria, separada das Configurações.
 * 3 modelos aprovados: A Vitrine em tela cheia (padrão), B Gaveta com prévia, C Catálogo por tema.
 * Cada complemento vira um bloco no painel (câmera ao vivo, painel/página ou link). Só ADM/dono monta.
 */
import { useState } from 'react'
import { Ajuda } from './Ajuda'
import { push, remove } from 'firebase/database'
import { no } from '../lib/firebase'
import { useAcao } from '../ui'
import { urlSegura, useBlocos, type Bloco } from './PainelEstilo'

type Modelo = 'A' | 'B' | 'C'
const MODELOS: { id: Modelo; nome: string }[] = [{ id: 'A', nome: 'Vitrine' }, { id: 'B', nome: 'Gaveta' }, { id: 'C', nome: 'Catálogo' }]
const ler = (): Modelo => { try { const m = localStorage.getItem('nt-complementos'); if (m === 'A' || m === 'B' || m === 'C') return m } catch { /* */ } return 'A' }

const TIPOS: { tipo: Bloco['tipo']; icone: string; nome: string; dica: string; tema: string; exemplo: string }[] = [
  { tipo: 'video', icone: '◉', nome: 'Câmera ao vivo', dica: 'Imagem de uma unidade, obra ou rua, direto no painel', tema: 'Cidade', exemplo: 'Câmeras · UBS Jacintinho' },
  { tipo: 'pagina', icone: '▤', nome: 'Painel de números', dica: 'Um painel ou página oficial (indicadores, Power BI, Looker)', tema: 'Números', exemplo: 'Indicadores da Saúde' },
  { tipo: 'link', icone: '↗', nome: 'Atalho', dica: 'Um sistema ou site que você abre todo dia', tema: 'Gestão', exemplo: 'Portal da Transparência' },
]
const iconeDe = (t: Bloco['tipo']) => TIPOS.find((x) => x.tipo === t)?.icone ?? '▣'

function Formulario({ tipo, fechar }: { tipo: Bloco['tipo']; fechar: () => void }) {
  const t = TIPOS.find((x) => x.tipo === tipo)!
  const [titulo, setTitulo] = useState('')
  const [url, setUrl] = useState('')
  const [quem, setQuem] = useState<Bloco['quem']>('todos')
  const { ocupado, executar, Mensagens } = useAcao()
  return (
    <div className="cp-form">
      <small className="cp-t">NOVO COMPLEMENTO</small>
      <h3><i>{t.icone}</i>{t.nome}</h3>
      <Mensagens />
      <label>Nome no painel<input placeholder={'Ex.: ' + t.exemplo} value={titulo} onChange={(e) => setTitulo(e.target.value)} /></label>
      <label>Link oficial de compartilhar (https)<input placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
      <div className="cp-quem">
        <button type="button" className={quem === 'todos' ? 'on' : ''} onClick={() => setQuem('todos')}>Todos veem</button>
        <button type="button" className={quem === 'nucleo' ? 'on' : ''} onClick={() => setQuem('nucleo')}>Só o Núcleo</button>
      </div>
      <p className="cp-dica">Nunca cole login nem senha: o Nosso Time não guarda senha de outros sistemas.</p>
      <div className="cp-acoes">
        <button type="button" className="cp-sec" onClick={fechar}>Cancelar</button>
        <button type="button" className="cp-ouro" disabled={ocupado || !titulo.trim() || !url.trim()} onClick={() => void executar(async () => {
          if (!urlSegura(url)) throw new Error('Use um link que comece com https:// e sem usuário ou senha dentro dele.')
          if (!(await pedirSenha(`Pôr "${titulo.trim()}" no painel de ${quem === 'nucleo' ? 'todo o Núcleo' : 'todos'}.`))) return
          await push(no('config', 'blocos'), { titulo: titulo.trim().slice(0, 80), url: url.trim().slice(0, 500), tipo, quem, criado_em: Date.now() })
          fechar()
        })}>Colocar no painel<Ajuda chave="g2-cp-colocar" /></button>
      </div>
    </div>
  )
}

function NoPainel({ bs }: { bs: Bloco[] }) {
  const { ocupado, executar, Mensagens } = useAcao()
  if (!bs.length) return null
  return (
    <div className="cp-nopainel">
      <small className="cp-t">NO SEU PAINEL · {bs.length}</small>
      <Mensagens />
      {bs.map((b) => (
        <div key={b.id} className="cp-linha"><i>{iconeDe(b.tipo)}</i><span><b>{b.titulo}</b><small>{b.quem === 'nucleo' ? 'Só o Núcleo' : 'Todos veem'}</small></span>
          <button type="button" disabled={ocupado} onClick={() => void pedirSenha(`Tirar "${b.titulo}" dos complementos do painel.`).then((ok) => { if (ok) void executar(() => remove(no('config', 'blocos', b.id))) })}>Tirar</button></div>
      ))}
    </div>
  )
}

export function Complementos({ ir }: { ir: (h: string) => void }) {
  const bs = useBlocos()
  const [modelo, setModelo] = useState<Modelo>(ler)
  const [novo, setNovo] = useState<Bloco['tipo'] | null>(null)
  const [tema, setTema] = useState('Todos')
  const cheio = bs.length >= 20
  const trocar = (
    <div className="cp-modelos" aria-label="Modelo desta tela">
      {MODELOS.map((m) => <button type="button" key={m.id} className={modelo === m.id ? 'on' : ''} onClick={() => { setModelo(m.id); try { localStorage.setItem('nt-complementos', m.id) } catch { /* */ } }}>{m.nome}</button>)}
    </div>
  )
  const fechar = <button type="button" className="cp-x" aria-label="Fechar" onClick={() => ir('#painel')}>✕</button>
  const usados = (t: Bloco['tipo']) => bs.filter((b) => b.tipo === t).length

  if (modelo === 'B') return (
    <div className="cp cp-b">
      <MarcaNoAlto />
      <div className="cp-b-fundo" onClick={() => ir('#painel')} />
      <aside className="cp-gaveta">
        {fechar}
        <small className="cp-t">COMPLEMENTOS</small>
        <h1>Adicionar ao painel<Ajuda chave="complementos" /></h1>
        {novo ? <Formulario tipo={novo} fechar={() => setNovo(null)} /> : (
          <>
            {TIPOS.map((t) => <button type="button" key={t.tipo} className="cp-l" disabled={cheio} onClick={() => setNovo(t.tipo)}><i>{t.icone}</i><span><b>{t.nome}</b><small>{t.dica}</small></span><em>+</em></button>)}
            <NoPainel bs={bs} />
          </>
        )}
        {trocar}
      </aside>
    </div>
  )
  if (modelo === 'C') {
    const temas = ['Todos', ...new Set(TIPOS.map((t) => t.tema))]
    return (
      <div className="cp cp-c">
        <MarcaNoAlto />
        <nav>
          <small className="cp-t">COMPLEMENTOS</small>
          <h2>Catálogo</h2>
          {temas.map((x) => <button type="button" key={x} className={tema === x ? 'on' : ''} onClick={() => setTema(x)}>{x}<b>{x === 'Todos' ? TIPOS.length : TIPOS.filter((t) => t.tema === x).length}</b></button>)}
          {trocar}
        </nav>
        <main>
          {fechar}
          <h1>Escolha um complemento<Ajuda chave="complementos" /></h1>
          <p className="cp-s">Cada complemento vira um bloco exclusivo no seu painel.</p>
          {novo ? <Formulario tipo={novo} fechar={() => setNovo(null)} /> : (
            <div className="cp-c-g">
              {TIPOS.filter((t) => tema === 'Todos' || t.tema === tema).map((t) => (
                <button type="button" key={t.tipo} className="cp-c-card" disabled={cheio} onClick={() => setNovo(t.tipo)}>
                  <span className="cp-c-m">{t.icone}</span><span><b>{t.nome}</b><small>{t.dica}</small><em>+ Adicionar{usados(t.tipo) ? ` · ${usados(t.tipo)} no painel` : ''}</em></span>
                </button>
              ))}
            </div>
          )}
          <NoPainel bs={bs} />
        </main>
      </div>
    )
  }
  return (
    <div className="cp cp-a">
      <MarcaNoAlto />
      {fechar}
      <small className="cp-t">COMPLEMENTOS DO PAINEL</small>
      <h1>Monte o seu painel<Ajuda chave="complementos" /></h1>
      <p className="cp-s">Escolha o que você quer ver todos os dias. Toque para adicionar.</p>
      {novo ? <Formulario tipo={novo} fechar={() => setNovo(null)} /> : (
        <div className="cp-a-g">
          {TIPOS.map((t) => (
            <button type="button" key={t.tipo} className={'cp-a-card' + (usados(t.tipo) ? ' on' : '')} disabled={cheio} onClick={() => setNovo(t.tipo)}>
              <i>{t.icone}</i><b>{t.nome}</b><span>{t.dica}</span>
              <em>{usados(t.tipo) ? `✓ ${usados(t.tipo)} no painel · + outro` : '+ Adicionar'}</em>
            </button>
          ))}
        </div>
      )}
      <NoPainel bs={bs} />
      {trocar}
    </div>
  )
}
