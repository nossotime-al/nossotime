import { AJUDA } from '../ajuda'
import { COMO_FAZER } from '../comoFazer'
import { ehNucleo, type Tipo } from '../modelo'
import { conceitosDe } from '../primeiroUso'
import { base } from './ler'

/*
 * O que o agente de regras explica (dono 27/12): cada botão e cada tela com o texto do "?" (src/lib/ajuda.ts), as cinco coisas do app
 * e o passo a passo (src/lib/comoFazer.ts). Mudou o texto lá, muda aqui sozinho. Só o jeito de a pessoa chamar mora neste arquivo.
 */
const NOMES: [RegExp, string][] = [
  [/dar ciencia|\bciencia\b/, 'ciencia'], [/minha parte/, 'minha-parte'], [/vi (?:a|esta) cobranca/, 'vi-cobranca'], [/cobranca|\bcobrar\b/, 'cobrar'], [/ia-?diligencia|avaliacao da diligencia/, 'ia-diligencia'], [/diligencias?/, 'diligencias'],
  [/\bradar\b/, 'radar'], [/monitorar/, 'monitorar'], [/pedir apoio|\bapoio\b/, 'apoio'], [/repassar|passar para|passar ou pedir/, 'gente'], [/dar prazo|\bprazo\b/, 'prazo'], [/encerrar/, 'encerrar'],
  [/concluir|fechar como resolvido/, 'concluir'], [/responsavel/, 'responsavel'], [/urgencia|urgente/, 'urgencia'], [/arroba|@/, 'arroba'], [/comentar|comentario|responder/, 'comentar'], [/anexar|anexo|clipe/, 'anexar'],
  [/relatorio d[eo] (?:um )?comando/, 'relatorio-item'], [/relatorio/, 'relatorio'], [/demandas/, 'demandas'], [/secretarias/, 'secretarias'], [/\bchat\b|conversas/, 'chat'], [/agenda/, 'agenda'], [/sala de comando|\btv\b/, 'sala'],
  [/dados publicos/, 'dados'], [/analise/, 'analise'], [/reuniao com o time|tecnicos/, 'reuniao-tecnicos'], [/antessala/, 'antessala'], [/avisos? fixados?/, 'cfg-avisos'], [/\bsino\b|notificacoes/, 'sino'], [/bloque/, 'bloqueio'],
  [/2 etapas|duas etapas/, 'cfg-duas'], [/senha/, 'cfg-senha'], [/ferias|substituto/, 'cfg-ferias'], [/instalar/, 'cfg-instalar'], [/\bcor(?:es)?\b/, 'cfg-cores'], [/estilo|layout/, 'cfg-tela'], [/perfil/, 'cfg-nome'], [/configuracoes|ajustes/, 'ajustes'],
  [/\badm\b|administrador/, 'adm'], [/time em campo/, 'time-em-campo'], [/time resolve/, 'operacao'], [/ranking/, 'ranking-dir'], [/ritmo/, 'ritmo'], [/meu gabinete/, 'meu-gabinete'], [/online/, 'online'],
  [/\banel\b|circulo/, 'cel-anel'], [/recursos/, 'recursos'], [/convocac(?:ao|oes)/, 'convocacoes'], [/\btimi\b/, 'timi'], [/painel/, 'painel'], [/avisos?/, 'avisos'],
]
/** O app inteiro (dono 27/12 12h27). */
const APP = /^(?:(?:o |a |esse |essa |este |esta |d[oa] |seu |nosso )*(?:app|aplicativo|sistema|programa|plataforma|ferramenta|site)(?: (?:do )?nosso time)?|(?:o |esse |este |d[oa] )?nosso time|isso(?: aqui)?|isto(?: aqui)?|tudo(?: isso)?(?: aqui)?|aqui)$/
const oApp = (tipo?: Tipo) => (ehNucleo(tipo)
  ? 'O Nosso Time organiza o trabalho da equipe em um lugar só.\n\n1. Você me diz o que precisa, para quem e até quando.\n2. A pessoa recebe na hora e avisa que viu.\n3. Você acompanha, cobra e vê o que foi entregue.\n\nTambém marco reunião, crio lembrete e respondo sobre os dados públicos. Quer começar? Me diga o que precisa ser feito.'
  : 'O Nosso Time organiza o trabalho da equipe em um lugar só.\n\n1. O pedido do chefe chega para você, com prazo.\n2. Você toca em Dar ciência para ele saber que viu.\n3. Quando terminar, conclua no próprio comando.\n\nAqui também ficam as suas reuniões e as conversas com a equipe. Me pergunte: "O que tenho para hoje?"')
/** null = não está falando do app inteiro. */
export const explicarApp = (nome: string, tipo?: Tipo): string | null => (APP.test(nome.trim()) ? oApp(tipo) : null)
const VIDEO = /\bv[ií]deo ?-?(?:conferencias?|chamadas?|reuni(?:ao|oes))\b|\b(?:sala|reuniao|reunioes|chamada|ligacao|encontro)s? (?:de |por |em )?(?:video|online|virtua(?:l|is))\b/
/** "Como funciona a vídeo conferência?" (dono 27/12 12h28), "como entro na reunião online?" */
export const explicarVideo = (dito: string): string | null => (VIDEO.test(base(dito))
  ? 'A videoconferência é uma reunião em vídeo dentro do Nosso Time.\n\n1. Crie a reunião e escolha Online ou Os dois. A sala é criada junto.\n2. Quem foi convidado recebe o convite. A sala abre 10 minutos antes.\n3. Na hora, abra a reunião e toque em Entrar na reunião online.\n\nSó entra quem foi convidado e tem login no Nosso Time. Dá para mostrar a tela, conversar por escrito e chamar mais gente.' : null)
/** O Timi fala dele mesmo na conversa. */
const naVozDele = (t: string) => t.replace(/Diga ao Timi/g, 'Me diga').replace(/diga ao Timi/g, 'me diga').replace(/Peça ao Timi/g, 'Me peça').replace(/peça ao Timi/g, 'me peça').replace(/Pergunte ao Timi/g, 'Me pergunte').replace(/O Timi abre/g, 'Eu abro').replace(/Ele monta/g, 'Eu monto')
  .replace(/Dá para rever: /g, '')

/** "O que é ciência?", "para que serve o radar?" null = não conheço esse nome. */
export function explicar(dito: string, tipo?: Tipo): string | null {
  const b = base(dito).replace(/[?!.]/g, ' ').trim()
  if (APP.test(b)) return oApp(tipo)
  const c = [...conceitosDe(tipo), ...conceitosDe(ehNucleo(tipo) ? 'setor' : 'secretario')].find((x) => new RegExp(`^(?:(?:um|uma|o|a|os|as|botao|de|do|da) )*${base(x.nome).replace(/ao$/, '(?:ao|oes)')}s?$`).test(b))
  if (c) return `${c.frase} ${c.detalhes.join(' ')}\n\nPor exemplo: ${c.exemplo}`
  // nome comprido demais não é nome de botão: é uma pergunta sobre outra coisa
  if (b.split(/\s+/).length > 7) return null
  const k = NOMES.find(([re]) => re.test(b))?.[1]
  return k ? AJUDA[k] ?? null : null
}
/** "Como eu mando um comando?" Passo a passo, um por linha. null = não sei esse. */
export function ensinar(dito: string, tipo?: Tipo): string | null {
  const b = base(dito), p = COMO_FAZER.find((x) => (!x.so || (x.so === 'chefe') === ehNucleo(tipo)) && x.se.test(b))
  if (!p) return null
  const passos = naVozDele(p.passos).split(/(?<=[.?!"])\s+(?=[A-ZÀ-Ú"])/).reduce<string[]>((l, f) => { if (l.length && l[l.length - 1].length + f.length < 70) l[l.length - 1] += ' ' + f; else l.push(f); return l }, [])
  return passos.length > 1 ? passos.map((x, k) => `${k + 1}. ${x}`).join('\n') : passos[0]
}
