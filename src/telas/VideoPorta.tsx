import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import { modoDe, podeEntrarNaSala, temSala } from '../lib/salaVideo'
import { quando, type Membro, type Reuniao } from '../lib/modelo'
import './onde-reuniao.css'

/** A porta da sala de vídeo (#video/{reunião}): é para cá que o link leva, já com a pessoa logada no Nosso Time. */
export function VideoPorta({ r, eu, chegou, aqui, ir }: { r?: Reuniao; /** a reunião é desta secretaria */ aqui: boolean; eu: Membro; chegou: boolean; ir: (h: string) => void }) {
  if (!r && !chegou) return <p className="dica">Carregando…</p>
  const [titulo, texto] = !r || !temSala(modoDe(r)) ? ['Sala não encontrada', 'Esta reunião não tem sala de vídeo ou foi excluída.']
    : !podeEntrarNaSala(r, eu) ? ['Você não foi convidado', 'Só entra nesta sala quem foi convidado para a reunião. Fale com quem chamou.']
    : r.status === 'encerrada' ? ['Reunião encerrada', 'A sala desta reunião já foi fechada.']
    : r.quando > Date.now() ? [r.assunto, `A sala abre 10 minutos antes: ${quando(r.quando - 6e5)}.`]
    : [r.assunto, 'O horário desta sala já passou.']
  const pode = Boolean(r) && podeEntrarNaSala(r!, eu)
  return (
    <section className="video-porta">
      <Icone n={pode ? 'video' : 'cadeado'} t={56} />
      <h1>{titulo}</h1>
      <p className="dica">{texto}</p>
      <button type="button" className="primario" onClick={() => ir(!pode ? '#reunioes' : aqui ? '#reuniao/' + r!.id : '#video')}>{!pode ? 'Ver minhas reuniões' : aqui ? 'Abrir a reunião' : 'Ver as salas'}<Ajuda chave="g2-video-porta" /></button>
    </section>
  )
}
