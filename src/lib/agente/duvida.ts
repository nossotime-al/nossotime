import type { Item } from '../modelo'
import { ehPergunta } from './agenda'
import { base, lerData, lerPessoas, palavras } from './ler'
import { gente, type Contexto, type Entendido } from './regras'

/*
 * O Timi entendeu, mas pode ter entendido outra coisa (dono 29/12 11h12, depois da rodada em que 8 dos 9 erros foram respostas certas demais).
 * Na dúvida, quem responde é o apoio (apoio.ts, passaAVez); sem ele, vale o que as regras entenderam. Só olha pedido solto: no meio de uma
 * conversa ou de um formulário, a fala é a resposta do que foi perguntado.
 */
const NOVO = /\b(?:cri[ae]r?|nov[oa]|abr[ae]|comando|tarefa|lembrete|me (?:lembr|avis)\w*|lembrar|nao (?:me )?(?:deix\w+ )?esquec\w*|marc(?:a|e|ar|que|ou)|agend\w+|convoc\w+)\b/
const CONSULTA = /\b(?:mostr\w+|list\w+|ver|veja|abr\w+|resum\w+|diga|diz|fala|fale|cont[ae]|saber|procur\w+|busc\w+|como|qual|quais|quant\w+|cade)\b/
/** Palavras que não dizem de qual cartão se fala. */
const VAGA = /^(?:fazer|enviar|mandar|levantar|revisar|responder|comprar|consertar|limpar|limpeza|reforma|visitar|entregar|relatorio|escola|escolas|equipe|semana|cidade|geral|novo|nova)$/
const dele = (titulo: string) => palavras(titulo).filter((w) => w.length > 4 && !VAGA.test(w))
const fechado = (i: Item) => i.status !== 'aberto'

export function emDuvida(r: Entendido, dito: string, c: Contexto): boolean {
  if (r.calma || r.sei || r.fraco || r.contra || c.pendente || c.comFicha || c.aviso?.length || c.sozinho) return false
  const b = base(dito).trim(), suas = new Set(palavras(dito)), j = r.j
  if (j.formato === 'simples' || j.formato === 'lembrete' || (j.formato === 'acao' && j.acao === 'mensagem')) {
    // "manda aquele ofício pra Rita", "avisa que não vou à reunião do orçamento": fala de algo que já existe, e ia nascer outra coisa
    // com dia dito, ou "cria", "tarefa", "me lembra", é coisa nova mesmo
    if (NOVO.test(b) || lerData(dito, c.agora ?? Date.now()).temDia) return false
    // recado que fala do prazo que alguém pediu: pode ser a resposta do pedido
    if (j.formato === 'acao') return /\b(?:prazo|tempo|dias)\b/.test(b) && c.vida.itens.some((i) => i.pedido_prazo && dele(i.titulo).some((w) => suas.has(w)))
    return [...c.vida.itens.filter((i) => !fechado(i)).map((i) => i.titulo), ...c.vida.reunioes.filter((x) => x.status === 'agendada').map((x) => x.assunto)].some((t) => dele(t).some((w) => suas.has(w)))
  }
  if (j.formato !== 'resposta' || j.abrir || /^Isso eu ainda não/.test(j.resposta) || r.pendente || /\b(?:monitor\w+|obras?)\b/.test(b)) return false
  // "quantas cadeiras já chegaram?": ele ia dizer com quem está o cartão, sem o número
  const qt = /\bquant[oa]s ([a-z]{4,})/.exec(b)
  if (qt && j.itens.length === 1 && !/^(?:dias?|horas?|semanas?|comandos?|tarefas?|cartoes|cartao|reuni\w+|lembretes?|pessoas|mensagens|vezes|atrasad\w+)$/.test(qt[1]) && !/^\d/.test(j.resposta)) return true
  // "Carlos, a chave tá na recepção": é recado, e ele ia contar os cartões do Carlos
  if (!ehPergunta(dito) && !/\?\s*$/.test(dito)) return !CONSULTA.test(b) && suas.size > 2 && lerPessoas(dito, gente(c)).achadas.length === 1
  // perguntou quem, e a resposta não tem ninguém
  return /^(?:(?:timi|e|me diz|me fala)[ ,]+)*(?:foi )?quem\b/.test(b) && (/^\d+ /.test(j.resposta) || !/\b(?:ninguem|voce)\b/.test(base(j.resposta))) && !gente(c).some((m) => j.resposta.includes(m.nome.split(' ')[0]))
}
