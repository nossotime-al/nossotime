import { useEffect, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react'
import { onValue, ref, remove, serverTimestamp, set } from 'firebase/database'
import { deleteObject, getDownloadURL, ref as sref, uploadBytes } from 'firebase/storage'
import { db, storage } from './firebase'
import '../fotoPerfil.css'
import { Ajuda } from '../telas/Ajuda'

/*
 * Foto do perfil (dono 14/12: "o usuário colocar a foto dele no perfil", nos 4 apps).
 * O MESMO arquivo está no Nosso Time, no Time em Campo / Time Resolve e no Time ADM: mude nos três.
 * - A foto é recortada e reduzida no próprio aparelho (quadrada, 512 px, JPEG) antes de subir.
 * - Storage: perfis/{uid}/{hora}.jpg (só a própria pessoa grava; quem entrou no app vê).
 * - Banco: fotos/{uid} = { url, caminho, em } — uma foto só para a pessoa nos 4 apps.
 * - Sem foto, cada lugar continua mostrando as iniciais (ou o ícone de linha) de antes.
 */
export const LADO_FOTO = 512
type Foto = { url: string; caminho?: string }
const cache = new Map<string, { foto: Foto | null; ouvintes: Set<(f: Foto | null) => void>; parar?: () => void }>()

function ouvir(uid: string, f: (x: Foto | null) => void) {
  let c = cache.get(uid)
  if (!c) {
    c = { foto: null, ouvintes: new Set() }
    cache.set(uid, c)
    const cc = c
    cc.parar = onValue(ref(db, `fotos/${uid}`), (s) => {
      const v = s.val() as Foto | null
      cc.foto = v && typeof v.url === 'string' && v.url.startsWith('https://') ? v : null
      cc.ouvintes.forEach((o) => o(cc.foto))
    }, () => { cc.foto = null; cc.ouvintes.forEach((o) => o(null)); cache.delete(uid) }) // sem login: escuta de novo na próxima vez
  }
  c.ouvintes.add(f)
  f(c.foto)
  return () => { c!.ouvintes.delete(f) }
}

/** Endereço da foto de uma pessoa ('' sem foto). Uma escuta por pessoa, dividida por todas as telas. */
export function useFoto(uid?: string | null): string {
  const [url, setUrl] = useState(() => (uid ? cache.get(uid)?.foto?.url ?? '' : ''))
  useEffect(() => { if (!uid || !/^[A-Za-z0-9_-]{1,128}$/.test(uid)) { setUrl(''); return } return ouvir(uid, (f) => setUrl(f?.url ?? '')) }, [uid])
  return url
}

/** Dentro de um avatar: a foto, se a pessoa tiver; senão o que já aparecia (iniciais ou ícone). */
export function FotoOu({ uid, children }: { uid?: string | null; children?: ReactNode }) {
  const url = useFoto(uid)
  const [falhou, setFalhou] = useState('')
  if (!url || falhou === url) return <>{children}</>
  return <img className="fp-img" src={url} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFalhou(url)} />
}

/** Recorta (quadrado, com zoom e posição escolhidos) e reduz para 512 px no aparelho. */
export async function recortarFoto(img: CanvasImageSource & { width: number; height: number }, zoom: number, dx: number, dy: number, lado = LADO_FOTO): Promise<Blob> {
  const c = document.createElement('canvas')
  c.width = lado; c.height = lado
  const g = c.getContext('2d')!
  desenhar(g, img, lado, zoom, dx, dy)
  const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.85))
  if (!b) throw new Error('Não deu para preparar a foto neste aparelho.')
  return b
}
/** dx e dy vão de -1 a 1 (quanto da sobra da foto se move para cada lado). */
function desenhar(g: CanvasRenderingContext2D, img: { width: number; height: number } & CanvasImageSource, lado: number, zoom: number, dx: number, dy: number) {
  const menor = Math.min(img.width, img.height)
  const tam = menor / zoom
  const sx = (img.width - tam) / 2 * (1 + dx), sy = (img.height - tam) / 2 * (1 + dy)
  g.fillStyle = 'white'; g.fillRect(0, 0, lado, lado)
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, sx, sy, tam, tam, 0, 0, lado, lado)
}

async function abrirImagem(arq: File): Promise<ImageBitmap> {
  if (!arq.type.startsWith('image/')) throw new Error('Escolha uma foto (JPG ou PNG).')
  if (arq.size > 25 * 1024 * 1024) throw new Error('Foto grande demais. Escolha outra.')
  try { return await createImageBitmap(arq, { imageOrientation: 'from-image' }) } catch { throw new Error('Este formato de foto não abriu. Escolha uma foto JPG ou PNG.') }
}

/** Sobe a foto já recortada e grava o endereço em fotos/{uid}; apaga a foto anterior. */
export async function salvarFoto(uid: string, foto: Blob, anterior?: string) {
  const caminho = `perfis/${uid}/${Date.now()}.jpg`
  const r = sref(storage, caminho)
  await uploadBytes(r, foto, { contentType: 'image/jpeg', cacheControl: 'public,max-age=31536000' })
  const url = await getDownloadURL(r)
  await set(ref(db, `fotos/${uid}`), { url, caminho, em: serverTimestamp() })
  if (anterior && anterior !== caminho && anterior.startsWith(`perfis/${uid}/`)) await deleteObject(sref(storage, anterior)).catch(() => undefined)
}
// Apagamentos revisados pelo dono (14/12): só a própria foto (fotos/{uid} e perfis/{uid}/...); as regras do banco e do
// Storage barram apagar a foto de outra pessoa. O cache.delete acima só esquece uma escuta na memória do aparelho.
export async function tirarFoto(uid: string, anterior?: string) {
  await remove(ref(db, `fotos/${uid}`))
  if (anterior && anterior.startsWith(`perfis/${uid}/`)) await deleteObject(sref(storage, anterior)).catch(() => undefined)
}

const IcCamera = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
const IcLixo = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
const IcPessoa = () => <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>

/**
 * Bloco "Foto do perfil": mostra a foto atual (ou as iniciais) e os botões Escolher foto / Tirar a foto.
 * Ao escolher, abre o recorte: arrastar para posicionar, barra de zoom, Salvar.
 */
export function TrocarFoto({ uid, nome, aoMudar }: { uid: string; nome?: string; aoMudar?: (msg: string) => void }) {
  const [atual, setAtual] = useState<Foto | null>(null)
  const [img, setImg] = useState<ImageBitmap | null>(null)
  const [zoom, setZoom] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const arquivo = useRef<HTMLInputElement>(null)
  const tela = useRef<HTMLCanvasElement>(null)
  const arraste = useRef<{ x: number; y: number; px: number; py: number } | null>(null)
  useEffect(() => ouvir(uid, setAtual), [uid])
  const ini = (nome ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()
  const PREVIA = 240
  useEffect(() => {
    const c = tela.current
    if (!img || !c) return
    const r = Math.min(2, devicePixelRatio || 1)
    c.width = PREVIA * r; c.height = PREVIA * r
    desenhar(c.getContext('2d')!, img, PREVIA * r, zoom, pos.x, pos.y)
  }, [img, zoom, pos])
  async function escolher(f?: File | null) {
    if (!f) return
    setErro('')
    try { const b = await abrirImagem(f); setImg(b); setZoom(1); setPos({ x: 0, y: 0 }) } catch (e) { setErro((e as Error).message) }
    if (arquivo.current) arquivo.current.value = ''
  }
  const limitar = (v: number) => Math.max(-1, Math.min(1, v))
  function mover(e: PE<HTMLCanvasElement>) {
    const a = arraste.current
    if (!a || !img) return
    const menor = Math.min(img.width, img.height), tam = menor / zoom
    const sobraX = (img.width - tam) / 2, sobraY = (img.height - tam) / 2
    const escala = tam / PREVIA
    setPos({ x: sobraX > 0 ? limitar(a.px - (e.clientX - a.x) * escala / sobraX) : 0, y: sobraY > 0 ? limitar(a.py - (e.clientY - a.y) * escala / sobraY) : 0 })
  }
  async function guardar() {
    if (!img) return
    setOcupado(true); setErro('')
    try {
      const b = await recortarFoto(img, zoom, pos.x, pos.y)
      await salvarFoto(uid, b, atual?.caminho)
      setImg(null); aoMudar?.('Foto do perfil salva.')
    } catch (e) { setErro(/storage\/unauthorized|permission/i.test(String((e as Error).message)) ? 'Sem permissão para salvar a foto agora. Tente de novo mais tarde.' : (e as Error).message || 'Não deu para salvar a foto.') }
    finally { setOcupado(false) }
  }
  async function apagar() {
    setOcupado(true); setErro('')
    try { await tirarFoto(uid, atual?.caminho); aoMudar?.('Foto do perfil retirada.') } catch (e) { setErro((e as Error).message || 'Não deu para tirar a foto.') }
    finally { setOcupado(false) }
  }
  return (
    <div className="fp-bloco">
      <div className="fp-linha">
        <span className="fp-grande" aria-hidden="true">{atual?.url ? <img className="fp-img" src={atual.url} alt="" /> : ini || <IcPessoa />}</span>
        <div className="fp-acoes">
          <b className="fp-tit">Foto do perfil</b>
          <small className="fp-dica">Aparece para a equipe no seu perfil e nas listas.</small>
          <div className="fp-botoes">
            <button type="button" className="fp-bt fp-bt-p" disabled={ocupado} onClick={() => arquivo.current?.click()}><IcCamera />{atual?.url ? 'Trocar foto' : 'Colocar foto'}</button>
            {atual?.url && <button type="button" className="fp-bt" disabled={ocupado} onClick={() => void apagar()}><IcLixo />Tirar</button>}
          </div>
        </div>
      </div>
      <input ref={arquivo} type="file" accept="image/*" hidden onChange={(e) => void escolher(e.target.files?.[0])} />
      {erro && <p className="fp-erro" role="alert">{erro}</p>}
      {img && (
        <div className="fp-fundo" role="dialog" aria-modal="true" aria-label="Ajustar a foto do perfil" onClick={() => !ocupado && setImg(null)}>
          <div className="fp-janela" onClick={(e) => e.stopPropagation()}>
            <b className="fp-tit">Ajustar a foto</b>
            <small className="fp-dica">Arraste a foto para posicionar e use a barra para aproximar.</small>
            <canvas ref={tela} className="fp-recorte" style={{ width: PREVIA, height: PREVIA }}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); arraste.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y } }}
              onPointerMove={mover} onPointerUp={() => { arraste.current = null }} onPointerCancel={() => { arraste.current = null }} />
            <label className="fp-zoom"><span>Aproximar</span><input type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
            <div className="fp-botoes fp-fim">
              <button type="button" className="fp-bt" disabled={ocupado} onClick={() => setImg(null)}>Cancelar</button>
              <button type="button" className="fp-bt fp-bt-p" disabled={ocupado} onClick={() => void guardar()}>{ocupado ? 'Salvando…' : 'Salvar foto'}<Ajuda chave="g6-foto-salvar" /></button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
