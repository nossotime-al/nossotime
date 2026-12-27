/*
 * De quem é o assunto, do lado da tela (dono 24/12: "cada um vê o que é seu"). Mesma regra de functions/dono-do-assunto.js:
 * uma trava em scripts/travas.mjs confere que os dois lados respondem igual.
 */
const sem = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Aviso sem área ("todas"): além dos chefes, só a secretaria que cuida do assunto. */
const CUIDA: Record<string, RegExp> = {
  chuva_defesa_civil: /defesa civil|infraestrutura|obras|urban|saneamento/,
  contas: /fazenda|sefaz|financ|planej|seplag|orcament|\beconomia\b/,
}
export const pastaCuida = (fonte: string, nomeOrgao: string) => (CUIDA[fonte] ?? CUIDA.contas).test(sem(nomeOrgao))

// a secretaria aberta (o App põe assim que lê o nome): a que cuida das contas segue com as páginas de dinheiro (dono 27/12)
let aberta = ''
export function definirPasta(nome: string) { aberta = nome }
export const cuidaDasContas = () => pastaCuida('contas', aberta)

/** Páginas que toda secretaria abre: sem dizer para quem é (leitura antiga), o número é só dos chefes. */
const DE_TODOS = ['cauc', 'obras', 'siconfi', 'transferencias', 'emendas', 'emendaspix', 'convenios', 'repasses', 'compras', 'beneficios']
/** "Precisa de você hoje" só com o que é de quem vê. area null = Governador, Prefeito, gabinetes e supersecretaria. */
export function meuNumero(i: { quadro: string; para?: string }, area: string | null): boolean {
  const para = i.para ?? (DE_TODOS.includes(i.quadro) ? 'topo' : undefined)
  return para === undefined || para === (area ?? 'topo')
}
