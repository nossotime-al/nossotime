import { pedirSenha } from './PedirSenha'
import { useState } from 'react'
import { push } from 'firebase/database'
import { no } from '../lib/firebase'
import { useAcao } from '../ui'
import { enviarVarios } from '../lib/dados'
import { urlSegura, type Bloco } from './PainelEstilo'
import { Ajuda } from './Ajuda'

/*
 * "+ Novo cartão" do painel (item 01, opção 2): painel deslizante padrão, tamanho pequeno ou grande,
 * texto e anexos (somente foto e PDF, pedido do dono). Salva em config/blocos com tipo 'cartao'.
 */
export function NovoCartao({ fechar }: { fechar: () => void }) {
  const [titulo, setTitulo] = useState('')
  const [texto, setTexto] = useState('')
  const [tamanho, setTamanho] = useState<'pequeno' | 'grande'>('pequeno')
  const [arquivos, setArquivos] = useState<File[]>([])
  const [link, setLink] = useState('')
  const [quem, setQuem] = useState<Bloco['quem']>('todos')
  const { ocupado, executar, Mensagens } = useAcao()

  return (
    <div className="cp-overlay" onClick={fechar}>
      <aside className="cp-folha" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Novo cartão">
        <small className="cp-t">NOVO CARTÃO</small>
        <h3>Criar cartão no painel</h3>
        <Mensagens />
        <label>Nome do cartão<input value={titulo} maxLength={80} onChange={(e) => setTitulo(e.target.value)} /></label>
        <label>Texto<textarea rows={5} value={texto} maxLength={2000} onChange={(e) => setTexto(e.target.value)} /></label>
        <div className="cp-quem">
          <button type="button" className={tamanho === 'pequeno' ? 'on' : ''} onClick={() => setTamanho('pequeno')}>Pequeno</button>
          <button type="button" className={tamanho === 'grande' ? 'on' : ''} onClick={() => setTamanho('grande')}>Grande</button>
        </div>
        <label>Site para fixar (opcional, https)<input placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} /></label>
        <label>Anexos (foto ou PDF)<input type="file" multiple accept="image/*,application/pdf" onChange={(e) => setArquivos(Array.from(e.target.files ?? []))} /></label>
        <div className="cp-quem">
          <button type="button" className={quem === 'todos' ? 'on' : ''} onClick={() => setQuem('todos')}>Todos veem</button>
          <button type="button" className={quem === 'nucleo' ? 'on' : ''} onClick={() => setQuem('nucleo')}>Só o Núcleo</button>
        </div>
        <div className="cp-acoes">
          <button type="button" className="cp-sec" onClick={fechar}>Cancelar</button>
          <button type="button" className="cp-ouro" disabled={ocupado || !titulo.trim()} onClick={() => void executar(async () => {
            if (link.trim() && !urlSegura(link)) throw new Error('Use um link https sem usuário e senha.')
            if (!(await pedirSenha(`Pôr o cartão "${titulo.trim()}" no painel de ${quem === 'nucleo' ? 'todo o Núcleo' : 'todos'}.`))) return
            const anexos = arquivos.length ? await enviarVarios('cartoes', arquivos) : []
            await push(no('config', 'blocos'), { tipo: 'cartao', url: link.trim() ? urlSegura(link) : '', titulo: titulo.trim(), texto: texto.trim(), tamanho, anexos, quem, criado_em: Date.now() })
            fechar()
          })}>Criar cartão <Ajuda chave="g4-criar-cartao" /></button>
        </div>
      </aside>
    </div>
  )
}
