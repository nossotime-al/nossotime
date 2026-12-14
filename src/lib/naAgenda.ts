/*
 * Sugestão 11 (14/12): pôr compromissos e reuniões na agenda do celular.
 * Puro (sem React, sem banco): monta o arquivo de agenda (.ics, padrão RFC 5545, que o iPhone,
 * o Outlook e o Google abrem) e o link do Google Agenda. Testado pela trava em scripts/travas.mjs.
 */

export type Evento = {
  /** id do compromisso ou da reunião: a agenda do celular usa para não duplicar e para atualizar. */
  id: string
  titulo: string
  inicio: number
  /** padrão: 1 hora depois do início */
  fim?: number
  local?: string
  descricao?: string
  /** só https entra (link de reunião online) */
  link?: string
}

export type Aparelho = 'iphone' | 'android' | 'outro'

export const DURACAO_PADRAO = 60 * 60 * 1000
/** aviso no celular antes do compromisso */
export const AVISO_MIN = 30
export const DOMINIO_UID = 'nossotime.app'

export function aparelho(ua: string, toque = 0): Aparelho {
  if (/iPhone|iPad|iPod/.test(ua)) return 'iphone'
  // iPad novo se apresenta como Mac, mas tem tela de toque
  if (/Macintosh/.test(ua) && toque > 1) return 'iphone'
  if (/Android/i.test(ua)) return 'android'
  return 'outro'
}

const linkSeguro = (l?: string) => (l && /^https:\/\/[^\s]+$/i.test(l.trim()) ? l.trim() : undefined)

/** 20261214T183000Z (hora de Brasília vira UTC, e o celular mostra no fuso dele) */
export function horaUtc(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

/** texto de campo do .ics: escapa \ ; , e quebra de linha (RFC 5545, 3.3.11) */
export function escapar(t: string): string {
  return t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** dobra a linha a cada 75 bytes sem partir letra acentuada nem emoji (RFC 5545, 3.1) */
export function dobrar(linha: string): string {
  const enc = new TextEncoder()
  const partes: string[] = []
  let atual = ''
  let bytes = 0
  for (const ch of linha) {
    const n = enc.encode(ch).length
    const limite = partes.length ? 74 : 75 // linhas de continuação começam com um espaço
    if (bytes + n > limite) { partes.push(atual); atual = ''; bytes = 0 }
    atual += ch; bytes += n
  }
  partes.push(atual)
  return partes.join('\r\n ')
}

function descricaoCompleta(e: Evento): string {
  const l = linkSeguro(e.link)
  return [e.descricao?.trim(), l && `Entrar: ${l}`].filter(Boolean).join('\n\n')
}

/** Arquivo de agenda com um ou vários eventos. O mesmo id gera o mesmo UID: pôr de novo atualiza, não duplica. */
export function arquivoIcs(eventos: Evento[], agora = Date.now(), nomeAgenda = 'Nosso Time'): string {
  const ls = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nosso Time//Agenda//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${escapar(nomeAgenda)}`]
  for (const e of eventos) {
    const fim = e.fim && e.fim > e.inicio ? e.fim : e.inicio + DURACAO_PADRAO
    const desc = descricaoCompleta(e)
    const l = linkSeguro(e.link)
    ls.push('BEGIN:VEVENT', `UID:${e.id.replace(/[^A-Za-z0-9_-]/g, '')}@${DOMINIO_UID}`, `DTSTAMP:${horaUtc(agora)}`, `DTSTART:${horaUtc(e.inicio)}`, `DTEND:${horaUtc(fim)}`, `SUMMARY:${escapar(e.titulo.trim() || 'Compromisso')}`)
    if (e.local?.trim()) ls.push(`LOCATION:${escapar(e.local.trim())}`)
    if (desc) ls.push(`DESCRIPTION:${escapar(desc)}`)
    if (l) ls.push(`URL:${l}`)
    ls.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapar(e.titulo.trim() || 'Compromisso')}`, `TRIGGER:-PT${AVISO_MIN}M`, 'END:VALARM', 'END:VEVENT')
  }
  ls.push('END:VCALENDAR')
  return ls.map(dobrar).join('\r\n') + '\r\n'
}

/** Link que abre o Google Agenda já com o evento preenchido; a pessoa só toca em Salvar. */
export function linkGoogle(e: Evento): string {
  const fim = e.fim && e.fim > e.inicio ? e.fim : e.inicio + DURACAO_PADRAO
  const p = new URLSearchParams({ action: 'TEMPLATE', text: e.titulo.trim() || 'Compromisso', dates: `${horaUtc(e.inicio)}/${horaUtc(fim)}` })
  const desc = descricaoCompleta(e)
  if (desc) p.set('details', desc)
  if (e.local?.trim()) p.set('location', e.local.trim())
  return `https://calendar.google.com/calendar/render?${p.toString()}`
}

export const nomeArquivo = (titulo: string) =>
  (titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) || 'compromisso') + '.ics'

/** compromisso da Agenda Oficial vira evento */
export const deCompromisso = (c: { id: string; titulo: string; quando: number; local?: string; tipo?: string; obs?: string }): Evento => ({
  id: 'ag-' + c.id, titulo: c.titulo, inicio: c.quando, local: c.local, descricao: [c.tipo, c.obs].filter(Boolean).join(' · ') || undefined,
})

/** reunião vira evento (pauta na descrição, link de reunião online só se for https) */
export const deReuniao = (r: { id: string; assunto: string; quando: number; local?: string; pauta?: string; link?: string }): Evento => ({
  id: 're-' + r.id, titulo: r.assunto, inicio: r.quando, local: r.local, descricao: r.pauta, link: r.link,
})
