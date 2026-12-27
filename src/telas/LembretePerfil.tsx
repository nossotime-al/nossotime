import { useEffect, useState } from 'react'
import { lerMeuWhats, semArroba } from '../lib/perfil'
import type { Membro } from '../lib/modelo'
import { Ajuda } from './Ajuda'

/** B2-20: quem entrou antes do @usuário e do WhatsApp vê um lembrete no topo até preencher (pode fechar até amanhã). */
export function LembretePerfil({ eu, ir }: { eu: Membro; ir: (h: string) => void }) {
  const [semWhats, setSemWhats] = useState(false)
  const chave = 'nt_lembrete_perfil_' + eu.id
  const [fechado, setFechado] = useState(() => { try { return Number(localStorage.getItem(chave) || 0) > Date.now() } catch { return false } })
  useEffect(() => { void lerMeuWhats(eu.id).then((w) => setSemWhats(!w)) }, [eu.id, eu.usuario])
  const semUsuario = !semArroba(eu.tipo) && !eu.usuario
  if (fechado || eu.dono || (!semUsuario && !semWhats)) return null
  const falta = [semUsuario && 'seu @usuário', semWhats && 'seu WhatsApp'].filter(Boolean).join(' e ')
  return (
    <div className="lembrete-perfil" role="status">
      <span>Complete o perfil: falta {falta}.</span>
      <button className="primario" onClick={() => ir('#ajustes/perfil')}>Completar <Ajuda chave="g4-completar-perfil" /></button>
      <button className="quieto" aria-label="Lembrar depois" onClick={() => { try { localStorage.setItem(chave, String(Date.now() + 864e5)) } catch { /* */ } setFechado(true) }}>Depois</button>
    </div>
  )
}
