import { useEffect, useState } from 'react'

/** Capa: a data e a hora da edição, como num jornal. */
export function EdicaoDeHoje({ classe = 'cd-data' }: { classe?: string }) {
  const [t, setT] = useState(Date.now)
  useEffect(() => { const i = setInterval(() => setT(Date.now()), 3e4); return () => clearInterval(i) }, [])
  const f = (o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', ...o })
  return <p className={classe}><span>{f({ weekday: 'long' })}</span><span>{f({ day: 'numeric', month: 'long' })}</span><b>Edição das {f({ hour: 'numeric', minute: '2-digit' }).replace(':', 'h')}</b></p>
}
