/*
 * Clipe com duas escolhas (dono 27/12: "quando já tem botão de tirar foto, no clipe vai colocar anexo doc ou álbum").
 * Onde já existe o botão Foto (que abre a câmera direto), o clipe não oferece câmera: pergunta Álbum ou Documento.
 *  - Álbum: só imagem (dono: "Eu não aceito vídeo no nosso time"); o menu do aparelho pode ainda mostrar a câmera,
 *    porque é do sistema e nenhum site consegue tirar.
 *  - Documento: só PDF; abre direto o Arquivos, sem câmera.
 * Vale em todos os aparelhos. Trava: scripts/travas.mjs.
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'

export const ACEITA_ALBUM = 'image/*'
export const ACEITA_DOCUMENTO = 'application/pdf'

export function ClipeDuasEscolhas({ rotulo, anexar, className }: { rotulo: string; anexar: (l: FileList | null) => void; className?: string }) {
  const [aberto, setAberto] = useState(false)
  const album = useRef<HTMLInputElement>(null), doc = useRef<HTMLInputElement>(null)
  const primeiro = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!aberto) return
    primeiro.current?.focus()
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false) }
    addEventListener('keydown', tecla); return () => removeEventListener('keydown', tecla)
  }, [aberto])
  const escolher = (r: React.RefObject<HTMLInputElement | null>) => { setAberto(false); r.current?.click() }
  const mudou = (e: React.ChangeEvent<HTMLInputElement>) => { anexar(e.target.files); e.target.value = '' }
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" aria-expanded={aberto} onClick={(e) => { e.stopPropagation(); setAberto(true) }}><Icone n="clipe" />{rotulo}</button>
      {createPortal(
        // fora da barra de botões: o toque aqui não fecha a barra nem perde o arquivo escolhido
        <div className="nt-clipe" onClick={(e) => e.stopPropagation()}>
          <input ref={album} type="file" hidden multiple accept={ACEITA_ALBUM} onChange={mudou} />
          <input ref={doc} type="file" hidden multiple accept={ACEITA_DOCUMENTO} onChange={mudou} />
          {aberto && <div className="nt-clipe-fundo" onClick={() => setAberto(false)}>
            <div className="nt-clipe-folha" role="dialog" aria-modal="true" aria-label="Anexar" onClick={(e) => e.stopPropagation()}>
              <b className="nt-clipe-titulo">Anexar</b>
              <button ref={primeiro} type="button" className="nt-clipe-item" onClick={() => escolher(album)}><Icone n="album" t={24} /><span><b>Álbum de fotos</b><small>Fotos que já estão no aparelho</small></span></button>
              <button type="button" className="nt-clipe-item" onClick={() => escolher(doc)}><Icone n="documento" t={24} /><span><b>Documento</b><small>PDF do aparelho ou da nuvem</small></span></button>
              <button type="button" className="nt-clipe-cancelar" onClick={() => setAberto(false)}>Cancelar</button>
            </div>
          </div>}
        </div>, document.body)}
    </>
  )
}
